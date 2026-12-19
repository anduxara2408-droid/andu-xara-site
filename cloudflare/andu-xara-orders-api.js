const ALLOWED = new Set(["https://andu-xara.com","https://www.andu-xara.com","https://andu-xara-refonte-preview.onrender.com"]);
const json=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store",...headers}});
const enc=new TextEncoder();
function b64u(bytes){let s="";for(const b of bytes)s+=String.fromCharCode(b);return btoa(s).replaceAll("=","").replaceAll("+","-").replaceAll("/","_");}
function unb64u(s){s=s.replaceAll("-","+").replaceAll("_","/");while(s.length%4)s+="=";const raw=atob(s);return Uint8Array.from(raw,c=>c.charCodeAt(0));}
async function sign(value,secret){const key=await crypto.subtle.importKey("raw",enc.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);return new Uint8Array(await crypto.subtle.sign("HMAC",key,enc.encode(value)));}
async function token(secret){const payload=String(Date.now()+8*60*60*1000)+"."+crypto.randomUUID();return payload+"."+b64u(await sign(payload,secret));}
async function authorized(request,secret){const h=request.headers.get("Authorization")||"";if(!h.startsWith("Bearer "))return false;const parts=h.slice(7).split(".");if(parts.length!==3||Number(parts[0])<Date.now())return false;const payload=parts[0]+"."+parts[1];const expected=await sign(payload,secret);let got;try{got=unb64u(parts[2]);}catch{return false;}if(got.length!==expected.length)return false;let diff=0;for(let i=0;i<got.length;i++)diff|=got[i]^expected[i];return diff===0;}
function clean(v,n=180){return String(v??"").trim().replace(/[\u0000-\u001f\u007f]/g," ").slice(0,n);}
function cors(origin){return {"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"GET,POST,PATCH,OPTIONS","Access-Control-Allow-Headers":"Content-Type,Authorization","Vary":"Origin"};}
export default {async fetch(request,env){
 const origin=request.headers.get("Origin")||"";
 if(!ALLOWED.has(origin))return json({error:"Origine non autorisée."},403);
 const headers=cors(origin);
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers});
 const path=new URL(request.url).pathname;
 if(path==="/api/health"&&request.method==="GET")return json({ok:true,service:"andu-xara-orders"},200,headers);
 if(path==="/api/orders"&&request.method==="POST"){
  const len=Number(request.headers.get("Content-Length")||0);if(len>20000)return json({error:"Commande trop volumineuse."},413,headers);
  let body;try{body=await request.json();}catch{return json({error:"Données invalides."},400,headers);}
  const name=clean(body.name,100),phone=clean(body.phone,40),address=clean(body.address,300);
  if(!name||!phone||!address||!Array.isArray(body.items)||body.items.length<1||body.items.length>20)return json({error:"Coordonnées ou articles incomplets."},400,headers);
  const items=[];let total=0;
  for(const raw of body.items){const nom=clean(raw.nom,100),taille=clean(raw.taille,24),prix=Number(raw.prix),quantite=Number(raw.quantite);
   if(!nom||![400,600].includes(prix)||!Number.isInteger(quantite)||quantite<1||quantite>20)return json({error:"Un article contient des informations non valides."},400,headers);
   items.push({nom,taille,prix,quantite});total+=prix*quantite;
  }
  const reference="AX-"+new Date().toISOString().slice(0,10).replaceAll("-","")+"-"+crypto.randomUUID().slice(0,6).toUpperCase();
  try{await env.DB.prepare("INSERT INTO orders(reference,customer_name,phone,address,items_json,total_mru) VALUES(?,?,?,?,?,?)").bind(reference,name,phone,address,JSON.stringify(items),total).run();}
  catch{return json({error:"Enregistrement impossible pour le moment. Réessayez."},503,headers);}
  return json({ok:true,reference,total,status:"pending"},201,headers);
 }
 if(path==="/api/admin/login"&&request.method==="POST"){
  let body;try{body=await request.json();}catch{return json({error:"Requête invalide."},400,headers);}
  const supplied=String(body.password||"");
  const a=new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(supplied)));
  const b=new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(env.ADMIN_PASSWORD)));
  let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];
  if(diff!==0)return json({error:"Mot de passe incorrect."},401,headers);
  return json({ok:true,token:await token(env.SESSION_SECRET),expiresIn:28800},200,headers);
 }
 if(path.startsWith("/api/admin/")){
  if(!await authorized(request,env.SESSION_SECRET))return json({error:"Session expirée ou accès refusé."},401,headers);
  if(path==="/api/admin/orders"&&request.method==="GET"){
   const result=await env.DB.prepare("SELECT id,reference,customer_name,phone,address,items_json,total_mru,status,created_at,updated_at FROM orders ORDER BY id DESC LIMIT 300").all();
   return json({orders:result.results||[]},200,headers);
  }
  const match=path.match(/^\/api\/admin\/orders\/(\d+)$/);
  if(match&&request.method==="PATCH"){
   let body;try{body=await request.json();}catch{return json({error:"Requête invalide."},400,headers);}
   const status=String(body.status||"");if(!["pending","confirmed","preparing","shipped","delivered","cancelled"].includes(status))return json({error:"Statut non valide."},400,headers);
   const result=await env.DB.prepare("UPDATE orders SET status=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(status,Number(match[1])).run();
   if(!result.meta?.changes)return json({error:"Commande introuvable."},404,headers);
   return json({ok:true},200,headers);
  }
 }
 return json({error:"Route introuvable."},404,headers);
}};
