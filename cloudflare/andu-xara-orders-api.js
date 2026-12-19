const ALLOWED = new Set(["https://andu-xara.com","https://www.andu-xara.com","https://andu-xara-refonte-preview.onrender.com"]);
const json=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store",...headers}});
const enc=new TextEncoder();
function b64u(bytes){let s="";for(const b of bytes)s+=String.fromCharCode(b);return btoa(s).replaceAll("=","").replaceAll("+","-").replaceAll("/","_");}
function unb64u(s){s=s.replaceAll("-","+").replaceAll("_","/");while(s.length%4)s+="=";const raw=atob(s);return Uint8Array.from(raw,c=>c.charCodeAt(0));}
async function sign(value,secret){const key=await crypto.subtle.importKey("raw",enc.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);return new Uint8Array(await crypto.subtle.sign("HMAC",key,enc.encode(value)));}
async function token(secret){const payload=String(Date.now()+8*60*60*1000)+"."+crypto.randomUUID();return payload+"."+b64u(await sign(payload,secret));}
async function authorized(request,secret){const h=request.headers.get("Authorization")||"";if(!h.startsWith("Bearer "))return false;const parts=h.slice(7).split(".");if(parts.length!==3||Number(parts[0])<Date.now())return false;const payload=parts[0]+"."+parts[1];const expected=await sign(payload,secret);let got;try{got=unb64u(parts[2]);}catch{return false;}if(got.length!==expected.length)return false;let diff=0;for(let i=0;i<got.length;i++)diff|=got[i]^expected[i];return diff===0;}
function clean(v,n=180){return String(v??"").trim().replace(/[\u0000-\u001f\u007f]/g," ").slice(0,n);}
async function rateLimit(env, key, limit, windowSeconds){
 const digest=await crypto.subtle.digest("SHA-256",enc.encode(key));
 const hash=[...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,"0")).join("");
 const now=Math.floor(Date.now()/1000);
 const row=await env.DB.prepare("INSERT INTO api_rate_limits(bucket_key,window_start,hits) VALUES(?,?,1) ON CONFLICT(bucket_key) DO UPDATE SET hits=CASE WHEN window_start<=?-? THEN 1 ELSE hits+1 END,window_start=CASE WHEN window_start<=?-? THEN excluded.window_start ELSE window_start END RETURNING hits").bind(hash,now,now,windowSeconds,now,windowSeconds).first();
 return Number(row?.hits||0)<=limit;
}
function cors(origin){return {"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"GET,POST,PATCH,OPTIONS","Access-Control-Allow-Headers":"Content-Type,Authorization","Vary":"Origin"};}
export default {async fetch(request,env){
 const origin=request.headers.get("Origin")||"";
 if(!ALLOWED.has(origin))return json({error:"Origine non autorisée."},403);
 const headers=cors(origin);
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers});
 const path=new URL(request.url).pathname;
 if(path==="/api/health"&&request.method==="GET")return json({ok:true,service:"andu-xara-orders"},200,headers);
 if(path==="/api/catalog"&&request.method==="GET"){
  const result=await env.DB.prepare("SELECT id,sku,name,description,price_mru,stock,active FROM catalog WHERE active=1 ORDER BY id ASC").all();
  return json({products:result.results||[]},200,headers);
 }
 if(path==="/api/orders"&&request.method==="POST"){
  const ip=request.headers.get("CF-Connecting-IP")||"unknown";
  if(!await rateLimit(env,"order:"+ip,12,3600))return json({error:"Trop de tentatives. Réessayez dans un moment."},429,{...headers,"Retry-After":"3600"});

  const len=Number(request.headers.get("Content-Length")||0);if(len>20000)return json({error:"Commande trop volumineuse."},413,headers);
  let body;try{body=await request.json();}catch{return json({error:"Données invalides."},400,headers);}
  const name=clean(body.name,100),phone=clean(body.phone,40),address=clean(body.address,300);
  if(!name||!phone||!address||!Array.isArray(body.items)||body.items.length<1||body.items.length>20)return json({error:"Coordonnées ou articles incomplets."},400,headers);
  const items=[];const quantities=new Map();let total=0;
  for(const raw of body.items){
   const nom=clean(raw.nom,100),catalogName=clean(raw.catalogName||raw.nom,120),taille=clean(raw.taille,24),prix=Number(raw.prix),quantite=Number(raw.quantite);
   if(!nom||!catalogName||!Number.isInteger(prix)||prix<0||prix>10000000||!Number.isInteger(quantite)||quantite<1||quantite>20)return json({error:"Un article contient des informations non valides."},400,headers);
   const product=await env.DB.prepare("SELECT id,name,price_mru,stock,active FROM catalog WHERE name=? LIMIT 1").bind(catalogName).first();
   if(!product)return json({error:"Article non reconnu. Actualisez la collection."},409,headers);
   if(!product.active)return json({error:"Cet article n’est plus disponible."},409,headers);
   if(Number(product.price_mru)!==prix)return json({error:"Le prix de "+nom+" a changé. Actualisez votre panier."},409,headers);
   const id=Number(product.id),previous=quantities.get(id);
   quantities.set(id,{id,name:product.name,quantity:(previous?.quantity||0)+quantite});
   items.push({nom,catalogName:product.name,taille,prix,quantite});total+=prix*quantite;
  }
  for(const item of quantities.values())if(item.quantity>20)return json({error:"La quantité maximale par produit est de 20 pièces par commande."},400,headers);
  const reference="AX-"+new Date().toISOString().slice(0,10).replaceAll("-","")+"-"+crypto.randomUUID().slice(0,6).toUpperCase();
  const reserved=[];
  try{
   for(const item of quantities.values()){
    const row=await env.DB.prepare("UPDATE catalog SET stock=stock-?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND active=1 AND stock>=? RETURNING id").bind(item.quantity,item.id,item.quantity).first();
    if(!row)throw new Error("Stock insuffisant pour "+item.name);
    reserved.push(item);
   }
   const statements=[env.DB.prepare("INSERT INTO orders(reference,customer_name,phone,address,items_json,total_mru) VALUES(?,?,?,?,?,?)").bind(reference,name,phone,address,JSON.stringify(items),total)];
   for(const item of reserved)statements.push(env.DB.prepare("INSERT INTO stock_movements(product_id,delta,reason) VALUES(?,?,?)").bind(item.id,-item.quantity,"Commande "+reference));
   await env.DB.batch(statements);
  }catch(error){
   if(reserved.length)await env.DB.batch(reserved.map(item=>env.DB.prepare("UPDATE catalog SET stock=stock+?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(item.quantity,item.id)));
   return json({error:error?.message?.startsWith("Stock insuffisant")?error.message+". Actualisez votre panier.":"Commande non enregistrée. Le stock a été rétabli ; veuillez réessayer."},409,headers);
  }
  return json({ok:true,reference,total,status:"pending"},201,headers);
 }
 if(path==="/api/admin/login"&&request.method==="POST"){
  const ip=request.headers.get("CF-Connecting-IP")||"unknown";
  if(!await rateLimit(env,"admin-login:"+ip,8,900))return json({error:"Trop de tentatives de connexion. Réessayez dans 15 minutes."},429,{...headers,"Retry-After":"900"});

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
  if(path==="/api/admin/catalog"&&request.method==="GET"){
   const result=await env.DB.prepare("SELECT id,sku,name,description,price_mru,stock,active,created_at,updated_at FROM catalog ORDER BY id DESC").all();
   return json({products:result.results||[]},200,headers);
  }
  if(path==="/api/admin/catalog"&&request.method==="POST"){
   let body;try{body=await request.json();}catch{return json({error:"Requête invalide."},400,headers);}
   const name=clean(body.name,120),description=clean(body.description,1000),price=Number(body.price),stock=Number(body.stock);
   if(!name||!Number.isInteger(price)||price<0||price>10000000||!Number.isInteger(stock)||stock<0||stock>100000)return json({error:"Nom, prix ou stock non valide."},400,headers);
   const sku="AX-"+crypto.randomUUID().slice(0,8).toUpperCase();
   try{const result=await env.DB.prepare("INSERT INTO catalog(sku,name,description,price_mru,stock,active) VALUES(?,?,?,?,?,1)").bind(sku,name,description,price,stock).run();
    if(stock>0)await env.DB.prepare("INSERT INTO stock_movements(product_id,delta,reason) VALUES(?,?,?)").bind(result.meta.last_row_id,stock,"Stock initial").run();
    return json({ok:true,id:result.meta.last_row_id,sku},201,headers);
   }catch{return json({error:"Impossible d’ajouter ce produit."},503,headers);}
  }
  const productMatch=path.match(/^\/api\/admin\/catalog\/(\d+)$/);
  if(productMatch&&request.method==="PATCH"){
   let body;try{body=await request.json();}catch{return json({error:"Requête invalide."},400,headers);}
   const id=Number(productMatch[1]),name=clean(body.name,120),description=clean(body.description,1000),price=Number(body.price),stock=Number(body.stock),active=body.active===false?0:1;
   if(!name||!Number.isInteger(price)||price<0||price>10000000||!Number.isInteger(stock)||stock<0||stock>100000)return json({error:"Nom, prix ou stock non valide."},400,headers);
   const existing=await env.DB.prepare("SELECT stock FROM catalog WHERE id=?").bind(id).first();
   if(!existing)return json({error:"Produit introuvable."},404,headers);
   await env.DB.prepare("UPDATE catalog SET name=?,description=?,price_mru=?,stock=?,active=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(name,description,price,stock,active,id).run();
   const delta=stock-Number(existing.stock||0);
   if(delta!==0)await env.DB.prepare("INSERT INTO stock_movements(product_id,delta,reason) VALUES(?,?,?)").bind(id,delta,clean(body.reason||"Ajustement manuel",160)).run();
   return json({ok:true},200,headers);
  }
  if(path==="/api/admin/customers"&&request.method==="GET"){
   const result=await env.DB.prepare("SELECT customer_name,phone,COUNT(*) AS order_count,SUM(CASE WHEN status!='cancelled' THEN total_mru ELSE 0 END) AS total_mru,MAX(created_at) AS last_order FROM orders GROUP BY phone ORDER BY last_order DESC LIMIT 500").all();
   return json({customers:result.results||[]},200,headers);
  }
  const match=path.match(/^\/api\/admin\/orders\/(\d+)$/);
  if(match&&request.method==="PATCH"){
   let body;try{body=await request.json();}catch{return json({error:"Requête invalide."},400,headers);}
   const status=String(body.status||"");if(!["pending","confirmed","preparing","shipped","delivered","cancelled"].includes(status))return json({error:"Statut non valide."},400,headers);
   const order=await env.DB.prepare("SELECT status,items_json,reference FROM orders WHERE id=?").bind(Number(match[1])).first();
   if(!order)return json({error:"Commande introuvable."},404,headers);
   if(order.status==="cancelled"&&status!=="cancelled")return json({error:"Une commande annulée ne peut pas être réactivée. Créez une nouvelle commande."},409,headers);
   const statements=[];
   if(status==="cancelled"&&order.status!=="cancelled"){
    let lines=[];try{lines=JSON.parse(order.items_json||"[]")}catch{}
    const totals=new Map();
    for(const line of lines){const productName=clean(line.catalogName||line.nom,120),quantity=Number(line.quantite)||0;if(!productName||!Number.isInteger(quantity)||quantity<1)continue;totals.set(productName,(totals.get(productName)||0)+quantity);}
    for(const [productName,quantity] of totals){
     const product=await env.DB.prepare("SELECT id FROM catalog WHERE name=? LIMIT 1").bind(productName).first();
     if(product){statements.push(env.DB.prepare("UPDATE catalog SET stock=stock+?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(quantity,Number(product.id)));statements.push(env.DB.prepare("INSERT INTO stock_movements(product_id,delta,reason) VALUES(?,?,?)").bind(Number(product.id),quantity,"Annulation "+order.reference));}
    }
   }
   statements.push(env.DB.prepare("UPDATE orders SET status=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(status,Number(match[1])));
   await env.DB.batch(statements);
   return json({ok:true},200,headers);
  }
 }
 return json({error:"Route introuvable."},404,headers);
}};
