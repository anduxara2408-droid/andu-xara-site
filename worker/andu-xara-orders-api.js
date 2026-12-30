const ALLOWED = new Set(["https://andu-xara.com","https://www.andu-xara.com","https://andu-xara-refonte-preview.onrender.com","https://andu-xara-affiliate-preview.anduxara2408.workers.dev","https://andu-xara-affiliate-preview-branch.onrender.com"]);
function originAllowed(origin){if(ALLOWED.has(origin))return true;try{const u=new URL(origin);return u.protocol==="https:"&&/^[a-f0-9-]+-andu-xara-orders-api\.anduxara2408\.workers\.dev$/.test(u.hostname);}catch{return false;}}
const json=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store",...headers}});
const enc=new TextEncoder();
function b64u(bytes){let s="";for(const b of bytes)s+=String.fromCharCode(b);return btoa(s).replaceAll("=","").replaceAll("+","-").replaceAll("/","_");}
function unb64u(s){s=s.replaceAll("-","+").replaceAll("_","/");while(s.length%4)s+="=";const raw=atob(s);return Uint8Array.from(raw,c=>c.charCodeAt(0));}
async function sign(value,secret){const key=await crypto.subtle.importKey("raw",enc.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);return new Uint8Array(await crypto.subtle.sign("HMAC",key,enc.encode(value)));}
async function token(secret){const payload=String(Date.now()+8*60*60*1000)+"."+crypto.randomUUID();return payload+"."+b64u(await sign(payload,secret));}
async function authorized(request,secret){const h=request.headers.get("Authorization")||"";if(!h.startsWith("Bearer "))return false;const parts=h.slice(7).split(".");if(parts.length!==3||Number(parts[0])<Date.now())return false;const payload=parts[0]+"."+parts[1];const expected=await sign(payload,secret);let got;try{got=unb64u(parts[2]);}catch{return false;}if(got.length!==expected.length)return false;let diff=0;for(let i=0;i<got.length;i++)diff|=got[i]^expected[i];return diff===0;}
function clean(v,n=180){return String(v??"").trim().replace(/[\u0000-\u001f\u007f]/g," ").slice(0,n);}
function emailSafe(v){return String(v??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");}
async function sendOrderEmail(env,to,subject,html,text){if(!env.RESEND_API_KEY)throw new Error("RESEND_API_KEY missing");const response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{"Authorization":"Bearer "+env.RESEND_API_KEY,"Content-Type":"application/json"},body:JSON.stringify({from:"Andu-Xara <contact@andu-xara.com>",to:[to],reply_to:"contact@andu-xara.com",subject,html,text})});if(!response.ok)throw new Error("Resend "+response.status+": "+(await response.text()).slice(0,500));return await response.json();}
async function rateLimit(env, key, limit, windowSeconds){
 const digest=await crypto.subtle.digest("SHA-256",enc.encode(key));
 const hash=[...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,"0")).join("");
 const now=Math.floor(Date.now()/1000);
 const row=await env.DB.prepare("INSERT INTO api_rate_limits(bucket_key,window_start,hits) VALUES(?,?,1) ON CONFLICT(bucket_key) DO UPDATE SET hits=CASE WHEN window_start<=?-? THEN 1 ELSE hits+1 END,window_start=CASE WHEN window_start<=?-? THEN excluded.window_start ELSE window_start END RETURNING hits").bind(hash,now,now,windowSeconds,now,windowSeconds).first();
 return Number(row?.hits||0)<=limit;
}
function cors(origin){return {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Methods":"GET,POST,PATCH,OPTIONS","Access-Control-Allow-Headers":"Content-Type, Authorization","Vary":"Origin"};}

function axSlug(v){return String(v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"produit";}
function axEsc(v){return String(v??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");}
function axDecode(raw){const v=String(raw||""),i=v.lastIndexOf("[[AXMETA:");if(i<0||!v.endsWith("]]"))return{description:v.trim(),meta:{}};try{return{description:v.slice(0,i).trim(),meta:JSON.parse(v.slice(i+9,-2))};}catch{return{description:v.slice(0,i).trim(),meta:{}};}}
function axImage(meta,page){const a=[meta?.image_url,...(meta?.color_variants||[]).flatMap(v=>[...(v.images||[]),v.image_url])],u=a.find(x=>typeof x==="string"&&/^https:\/\//i.test(x));if(u)return u;const m=page?.match(/<img id="product-image"[^>]*src="([^"]+)"/i);return m?.[1]&&/^https:\/\//i.test(m[1])?m[1]:"";}
function axPage(base,p,slug,image){
 const d=axDecode(p.description),name=String(p.name||"Produit"),desc=d.description||("Découvrez "+name+" chez Andu-Xara."),url="https://andu-xara.com/refonte/produits/"+slug+".html",title="Andu-Xara | "+name+" – mode en Mauritanie",summary=("Découvrez "+name+" chez Andu-Xara. "+desc).slice(0,300);
 let h=base.replace(/data-product-id="\d+"/,'data-product-id="'+p.id+'"').replace(/const id=\d+;/,'const id='+p.id+';').replaceAll("ensemble-jogging.html",slug+".html").replaceAll("Ensemble jogging",name);
 h=h.replace(/<title>[\s\S]*?<\/title>/i,"<title>"+axEsc(title)+"</title>").replace(/<meta name="description" content="[^"]*">/i,'<meta name="description" content="'+axEsc(summary)+'">');
 h=h.replace(/<meta property="og:title" content="[^"]*">/i,'<meta property="og:title" content="'+axEsc(title)+'">').replace(/<meta property="og:description" content="[^"]*">/i,'<meta property="og:description" content="'+axEsc(summary)+'">').replace(/<meta name="twitter:title" content="[^"]*">/i,'<meta name="twitter:title" content="'+axEsc(title)+'">').replace(/<meta name="twitter:description" content="[^"]*">/i,'<meta name="twitter:description" content="'+axEsc(summary)+'">');
 h=h.replace(/<link rel="canonical" href="[^"]*">/i,'<link rel="canonical" href="'+url+'">').replace(/<meta property="og:url" content="[^"]*">/i,'<meta property="og:url" content="'+url+'">').replace(/<meta property="og:image" content="[^"]*">/i,'<meta property="og:image" content="'+axEsc(image)+'">').replace(/<meta name="twitter:image" content="[^"]*">/i,'<meta name="twitter:image" content="'+axEsc(image)+'">').replace(/<meta property="product:price:amount" content="[^"]*">/i,'<meta property="product:price:amount" content="'+Number(p.price_mru)+'">');
 h=h.replace(/<nav class="breadcrumb"[^>]*>[\s\S]*?<\/nav>/i,'<nav class="breadcrumb" aria-label="Fil d’Ariane"><a href="/refonte/">Accueil</a> / <a href="/refonte/#collection">Collection</a> / '+axEsc(name)+'</nav>').replace(/<p class="eyebrow">[\s\S]*?<\/p>/i,'<p class="eyebrow">'+axEsc(d.meta.category||"Mode")+' · COLLECTION ANDU-XARA</p>').replace(/<h1>[\s\S]*?<\/h1>/i,"<h1>"+axEsc(name)+"</h1>");
 h=h.replace(/<p class="product-description" id="product-description">[\s\S]*?<\/p>/i,'<p class="product-description" id="product-description">'+axEsc(desc)+'</p>').replace(/<strong class="product-price" id="product-price">[\s\S]*?<\/strong>/i,'<strong class="product-price" id="product-price">'+Number(p.price_mru)+' MRU</strong>').replace(/<p class="product-stock" id="product-stock">[\s\S]*?<\/p>/i,'<p class="product-stock" id="product-stock">'+(Number(p.stock)>0?"Disponible · "+Number(p.stock)+" en stock":"Actuellement épuisé")+'</p>').replace(/<img id="product-image"[^>]*>/i,'<img id="product-image" alt="'+axEsc(name)+' – Andu-Xara" src="'+axEsc(image)+'">');
 h=h.replace(/<script type="application\/ld\+json" id="product-jsonld">[\s\S]*?<\/script>/i,()=>{const s={"@context":"https://schema.org","@type":"Product","name":name,"description":desc,"brand":{"@type":"Brand","name":"Andu-Xara"},"category":d.meta.category||"Mode","offers":{"@type":"Offer","url":url,"priceCurrency":"MRU","price":String(Number(p.price_mru)),"availability":Number(p.stock)>0?"https://schema.org/InStock":"https://schema.org/OutOfStock","seller":{"@type":"Organization","name":"Andu-Xara"}},"image":[image]};return '<script type="application/ld+json" id="product-jsonld">'+JSON.stringify(s)+'</script>';});
 h=h.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/i,()=>'<script type="application/ld+json">'+JSON.stringify({"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":"Accueil","item":"https://andu-xara.com/refonte/"},{"@type":"ListItem","position":2,"name":"Collection","item":"https://andu-xara.com/refonte/#collection"},{"@type":"ListItem","position":3,"name":name,"item":url}]})+'</script>');
 return h;
}
async function axSync(env){
 if(!env.GITHUB_TOKEN)throw new Error("GITHUB_TOKEN absent");
 const api="https://api.github.com/repos/anduxara2408-droid/andu-xara-site",branch="feature/affiliation-vendeur",headers={"Authorization":"Bearer "+env.GITHUB_TOKEN,"Accept":"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28","Content-Type":"application/json"};
 async function gh(path,opt={}){const r=await fetch(api+path,{...opt,headers:{...headers,...(opt.headers||{})}});if(!r.ok)throw new Error("GitHub "+r.status+" "+path);return r.status===204?null:r.json();}
 const ref=await gh("/git/ref/heads/"+branch),parent=ref.object.sha,commit=await gh("/git/commits/"+parent),tree=await gh("/git/trees/"+commit.tree.sha+"?recursive=1"),files=(tree.tree||[]).filter(x=>x.type==="blob"),pf=files.filter(x=>/^refonte\/produits\/[^/]+\.html$/.test(x.path)),raw="https://raw.githubusercontent.com/anduxara2408-droid/andu-xara-site/"+branch+"/";
 const get=async path=>{const r=await fetch(raw+path);if(!r.ok)throw new Error("Lecture GitHub impossible "+path);return r.text();};
 const [sitemap,template]=await Promise.all([get("sitemap.xml"),get("refonte/produits/ensemble-jogging.html")]),q=await env.DB.prepare("SELECT id,name,description,price_mru,stock FROM catalog WHERE active=1 ORDER BY id").all(),rows=q.results||[],byId=new Map();
 for(const f of pf){const body=await get(f.path),m=body.match(/data-product-id="(\d+)"/);if(m)byId.set(Number(m[1]),{path:f.path,body});}
 const changes=[],live=new Set(),today=new Date().toISOString().slice(0,10);
 for(const p of rows){const old=byId.get(Number(p.id)),d=axDecode(p.description),img=axImage(d.meta,old?.body);if(!img)throw new Error("Image HTTPS manquante pour produit "+p.id+" : "+p.name+". Publication suspendue pour éviter une fiche erronée.");const slug=old?old.path.split("/").pop().replace(/\.html$/,""):axSlug(p.name),path=old?old.path:"refonte/produits/"+slug+".html";if(!old&&files.some(f=>f.path===path))throw new Error("Conflit de slug : "+path);const body=axPage(old?old.body:template,p,slug,img);live.add(path);if(!old||body!==old.body)changes.push({path,content:body});}
 let sm=sitemap;
 for(const f of pf)if(!live.has(f.path))sm=sm.replace(new RegExp('<url>\\s*<loc>https://andu-xara\\.com/'+f.path.replaceAll(".","\\.")+'</loc>[\\s\\S]*?</url>\\s*',"g"),"");
 for(const path of live){const url="https://andu-xara.com/"+path,entry="<url><loc>"+url+"</loc><lastmod>"+today+"</lastmod><changefreq>weekly</changefreq><priority>0.8</priority></url>",re=new RegExp("<url>\\s*<loc>"+url.replaceAll(".","\\.")+"</loc>[\\s\\S]*?</url>","i");if(re.test(sm))sm=sm.replace(re,entry);else sm=sm.replace("</urlset>",entry+"</urlset>");}
 if(sm!==sitemap)changes.push({path:"sitemap.xml",content:sm});
 if(!changes.length)return{ok:true,changed:0,products:rows.length,message:"Déjà synchronisé."};
 const entries=[];for(const f of changes){const b=await gh("/git/blobs",{method:"POST",body:JSON.stringify({content:f.content,encoding:"utf-8"})});entries.push({path:f.path,mode:"100644",type:"blob",sha:b.sha});}
 const nt=await gh("/git/trees",{method:"POST",body:JSON.stringify({base_tree:commit.tree.sha,tree:entries})}),nc=await gh("/git/commits",{method:"POST",body:JSON.stringify({message:"SEO automatique : synchronisation du catalogue",tree:nt.sha,parents:[parent]})});
 await gh("/git/refs/heads/"+branch,{method:"PATCH",body:JSON.stringify({sha:nc.sha,force:false})});return{ok:true,changed:changes.length,products:rows.length,commit:nc.sha};
}
async function passwordHash(password,salt){const key=await crypto.subtle.importKey("raw",enc.encode(password),"PBKDF2",false,["deriveBits"]);const bits=await crypto.subtle.deriveBits({name:"PBKDF2",salt:enc.encode(salt),iterations:100000,hash:"SHA-256"},key,256);return [...new Uint8Array(bits)].map(x=>x.toString(16).padStart(2,"0")).join("");}
async function affiliateToken(id,secret){const payload="aff:"+id+":"+String(Date.now()+8*60*60*1000)+":"+crypto.randomUUID();return payload+"."+b64u(await sign(payload,secret));}
async function affiliateAuthorized(request,secret){const h=request.headers.get("Authorization")||"";if(!h.startsWith("Bearer "))return null;const raw=h.slice(7),i=raw.lastIndexOf("."),payload=raw.slice(0,i),sig=raw.slice(i+1),parts=payload.split(":");if(i<1||parts.length!==4||parts[0]!=="aff"||!/^\d+$/.test(parts[1])||Number(parts[2])<Date.now())return null;let got;try{got=unb64u(sig)}catch{return null}const expected=await sign(payload,secret);if(got.length!==expected.length)return null;let diff=0;for(let j=0;j<got.length;j++)diff|=got[j]^expected[j];return diff===0?Number(parts[1]):null;}
async function ensureAffiliateSchema(env){
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS affiliates(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL,email TEXT,phone TEXT,code TEXT NOT NULL UNIQUE,commission_rate_bps INTEGER NOT NULL DEFAULT 1000 CHECK(commission_rate_bps BETWEEN 0 AND 5000),active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))").run();
 const columns=await env.DB.prepare("PRAGMA table_info(affiliates)").all();if(!(columns.results||[]).some(x=>x.name==="password_salt"))await env.DB.prepare("ALTER TABLE affiliates ADD COLUMN password_salt TEXT").run();if(!(columns.results||[]).some(x=>x.name==="password_hash"))await env.DB.prepare("ALTER TABLE affiliates ADD COLUMN password_hash TEXT").run();if(!(columns.results||[]).some(x=>x.name==="must_change_password"))await env.DB.prepare("ALTER TABLE affiliates ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0").run();await env.DB.prepare("CREATE TABLE IF NOT EXISTS affiliate_applications(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL,phone TEXT NOT NULL,email TEXT,city TEXT NOT NULL,presentation TEXT NOT NULL,motivation TEXT NOT NULL,status TEXT NOT NULL,affiliate_id INTEGER,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,reviewed_at TEXT,FOREIGN KEY(affiliate_id) REFERENCES affiliates(id))").run();
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS affiliate_commissions(id INTEGER PRIMARY KEY AUTOINCREMENT,order_id INTEGER NOT NULL UNIQUE,affiliate_id INTEGER NOT NULL,affiliate_code TEXT NOT NULL,order_total_mru INTEGER NOT NULL,commission_rate_bps INTEGER NOT NULL,commission_amount_mru INTEGER NOT NULL,customer_payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK(customer_payment_status IN ('unpaid','paid','refunded')),payout_status TEXT NOT NULL DEFAULT 'unpaid' CHECK(payout_status IN ('unpaid','paid')),commission_status TEXT NOT NULL DEFAULT 'pending' CHECK(commission_status IN ('pending','earned','cancelled','paid','refunded')),created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),FOREIGN KEY(order_id) REFERENCES orders(id),FOREIGN KEY(affiliate_id) REFERENCES affiliates(id))").run();
}
async function ensureOrderPolicySchema(env){
 const columns=await env.DB.prepare("PRAGMA table_info(orders)").all();
 const names=new Set((columns.results||[]).map(x=>x.name));
 const additions=[["payment_method","TEXT NOT NULL DEFAULT 'unspecified'"],["payment_status","TEXT NOT NULL DEFAULT 'unpaid'"],["payment_received_at","TEXT"],["delivery_zone","TEXT"],["delivery_fee_mru","INTEGER NOT NULL DEFAULT 0"],["cod_authorized","INTEGER NOT NULL DEFAULT 0"],["terms_accepted_at","TEXT"],["ready_at","TEXT"],["customer_email","TEXT"],["email_order_sent_at","TEXT"],["email_ready_sent_at","TEXT"],["client_request_id","TEXT"]];
 for(const [name,type] of additions)if(!names.has(name))await env.DB.prepare("ALTER TABLE orders ADD COLUMN "+name+" "+type).run();
 await env.DB.prepare("CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_client_request_id ON orders(client_request_id) WHERE client_request_id IS NOT NULL").run();
}
export default {async fetch(request,env,ctx){
 const origin=request.headers.get("Origin")||"";
 // Preview-only Worker: allow cross-origin calls from the isolated preview API.
 const headers=cors(origin);
 try {
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers});
 const path=new URL(request.url).pathname;

 const reviewMatch=path.match(/^\/api\/admin\/affiliate-applications\/(\d+)\/review$/);
 if(reviewMatch&&request.method==="POST"){
  let body;try{body=await request.json()}catch{return json({error:"Requête invalide."},400,headers)}
  const authRequest=new Request(request.url,{headers:{Authorization:"Bearer "+String(body.admin_token||"")}});
  if(!await authorized(authRequest,env.SESSION_SECRET))return json({error:"Session administrateur expirée. Reconnectez-vous."},401,headers);
  try{
   await ensureAffiliateSchema(env);
   const id=Number(reviewMatch[1]),app=await env.DB.prepare("SELECT * FROM affiliate_applications WHERE id=?").bind(id).first();
   if(!app)return json({error:"Candidature introuvable."},404,headers);
   if(app.status!=="pending")return json({error:"Candidature déjà traitée."},409,headers);
   const status=String(body.status||"");
   if(status==="rejected"){await env.DB.prepare("UPDATE affiliate_applications SET status='rejected',reviewed_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending'").bind(id).run();return json({ok:true,status},200,headers)}
   if(status!=="accepted")return json({error:"Décision invalide."},400,headers);
   const code=clean(body.code,32).toUpperCase().replace(/[^A-Z0-9_-]/g,""),rate=Number(body.commission_rate_bps),password=String(body.password||"");
   if(!/^[A-Z0-9_-]{2,32}$/.test(code)||!Number.isInteger(rate)||rate<0||rate>5000||password.length<10||password.length>200)return json({error:"Code, taux ou mot de passe temporaire invalide."},400,headers);
   const duplicate=await env.DB.prepare("SELECT id FROM affiliates WHERE code=?").bind(code).first();
   if(duplicate)return json({error:"Ce code vendeur existe déjà. Réessayez."},409,headers);
   const salt=b64u(crypto.getRandomValues(new Uint8Array(16))),hash=await passwordHash(password,salt);
   const created=await env.DB.prepare("INSERT INTO affiliates(name,email,phone,code,commission_rate_bps,password_salt,password_hash,must_change_password,active) VALUES(?,?,?,?,?,?,?,1,1)").bind(app.name,app.email,app.phone,code,rate,salt,hash).run();
   const updated=await env.DB.prepare("UPDATE affiliate_applications SET status='accepted',affiliate_id=?,reviewed_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending'").bind(created.meta.last_row_id,id).run();
   if(!updated.meta.changes)throw new Error("Le compte a été créé mais la candidature n’a pas pu être liée; intervention administrateur requise.");
   return json({ok:true,status,affiliate_id:created.meta.last_row_id,code},200,headers);
  }catch(error){console.error("Affiliate review POST failed:",String(error?.message||error).slice(0,500));return json({error:"Erreur technique lors du traitement : "+String(error?.message||error).slice(0,240)},500,headers)}
 }
 
 if(path==="/api/affiliate/applications"&&request.method==="POST"){
await ensureAffiliateSchema(env);const ip=request.headers.get("CF-Connecting-IP")||"unknown";
if(!await rateLimit(env,"affiliate-application:"+ip,4,3600))return json({error:"Trop de candidatures depuis cette connexion. Réessayez plus tard."},429,headers);
let body;try{body=await request.json()}catch{return json({error:"Formulaire invalide."},400,headers)}
const name=clean(body.name,100),phone=clean(body.phone,40),email=clean(body.email,160).toLowerCase(),city=clean(body.city,100),presentation=clean(body.presentation,1200),motivation=clean(body.motivation,1200);
if(name.length<2||phone.length<6||city.length<2||presentation.length<15||motivation.length<15||(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))return json({error:"Merci de vérifier les champs obligatoires de votre candidature."},400,headers);
const result=await env.DB.prepare("INSERT INTO affiliate_applications(name,phone,email,city,presentation,motivation,status) VALUES(?,?,?,?,?,?,?)").bind(name,phone,email||null,city,presentation,motivation,"pending").run();
return json({ok:true,id:result.meta.last_row_id},201,headers);
}
if(path==="/api/health"&&request.method==="GET")return json({ok:true,service:"andu-xara-orders"},200,headers);
 if(path==="/api/catalog"&&request.method==="GET"){
  const result=await env.DB.prepare("SELECT id,sku,name,description,price_mru,stock,active,created_at FROM catalog WHERE active=1 ORDER BY id ASC").all();
  return json({products:result.results||[]},200,headers);
 }

 if(path==="/api/site-settings"&&request.method==="GET"){const row=await env.DB.prepare("SELECT value FROM site_settings WHERE key='hero_image_url'").first();return json({hero_image_url:row?.value||""},200,headers);}
 if(path==="/api/reviews"&&request.method==="GET"){
  const productId=Number(new URL(request.url).searchParams.get("product_id"));
  if(!Number.isInteger(productId)||productId<1)return json({error:"Produit non valide."},400,headers);
  const result=await env.DB.prepare("SELECT customer_name,rating,review_text,created_at FROM product_reviews WHERE product_id=? AND status='approved' ORDER BY id DESC LIMIT 50").bind(productId).all();
  return json({reviews:result.results||[]},200,headers);
 }
 if(path==="/api/reviews"&&request.method==="POST"){
  const ip=request.headers.get("CF-Connecting-IP")||"unknown";
  if(!await rateLimit(env,"review:"+ip,8,3600))return json({error:"Trop de tentatives. Réessayez plus tard."},429,headers);
  let body;try{body=await request.json();}catch{return json({error:"Données invalides."},400,headers);}
  const reference=clean(body.reference,50),phone=clean(body.phone,40),productId=Number(body.product_id),rating=Number(body.rating),reviewText=clean(body.review_text,1200);
  if(!reference||!phone||!Number.isInteger(productId)||productId<1||!Number.isInteger(rating)||rating<1||rating>5||reviewText.length<8)return json({error:"Référence, téléphone, note ou avis invalide."},400,headers);
  const order=await env.DB.prepare("SELECT id,customer_name,items_json FROM orders WHERE reference=? AND phone=? AND status='delivered' LIMIT 1").bind(reference,phone).first();
  if(!order)return json({error:"Avis réservé aux commandes livrées. Vérifiez la référence et le téléphone."},403,headers);
  const product=await env.DB.prepare("SELECT id,name FROM catalog WHERE id=? AND active=1").bind(productId).first();
  if(!product)return json({error:"Produit introuvable."},404,headers);
  let lines=[];try{lines=JSON.parse(order.items_json||"[]")}catch{}
  if(!lines.some(x=>clean(x.catalogName||x.nom,120)===clean(product.name,120)))return json({error:"Ce produit ne figure pas dans cette commande."},403,headers);
  const duplicate=await env.DB.prepare("SELECT id FROM product_reviews WHERE order_id=? AND product_id=? LIMIT 1").bind(order.id,productId).first();
  if(duplicate)return json({error:"Un avis a déjà été envoyé pour ce produit et cette commande."},409,headers);
  const result=await env.DB.prepare("INSERT INTO product_reviews(product_id,order_id,customer_name,rating,review_text,status) VALUES(?,?,?,?,?,'pending')").bind(productId,order.id,clean(order.customer_name,100),rating,reviewText).run();
  return json({ok:true,id:result.meta.last_row_id,status:"pending",message:"Merci. Votre avis sera publié après vérification."},201,headers);
 }
 if(path==="/api/product-alerts"&&request.method==="POST"){
  const ip=request.headers.get("CF-Connecting-IP")||"unknown";
  if(!await rateLimit(env,"product-alert:"+ip,10,3600))return json({error:"Trop de demandes. Réessayez plus tard."},429,headers);
  let body;try{body=await request.json();}catch{return json({error:"Données invalides."},400,headers);}
  const productId=Number(body.product_id),type=String(body.alert_type||""),email=clean(body.email,160).toLowerCase(),phone=clean(body.phone,40),target=body.target_price_mru==null?null:Number(body.target_price_mru);
  if(!Number.isInteger(productId)||productId<1||!["restock","price_drop"].includes(type)||(!email&&!phone)||(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))||(type==="price_drop"&&(!Number.isInteger(target)||target<1||target>10000000)))return json({error:"Informations d'alerte non valides."},400,headers);
  const product=await env.DB.prepare("SELECT id,stock FROM catalog WHERE id=? AND active=1").bind(productId).first();
  if(!product)return json({error:"Produit introuvable."},404,headers);
  if(type==="restock"&&Number(product.stock)>0)return json({error:"Ce produit est actuellement disponible."},409,headers);
  const duplicate=await env.DB.prepare("SELECT id FROM product_alerts WHERE product_id=? AND alert_type=? AND active=1 AND COALESCE(email,'')=? AND COALESCE(phone,'')=? LIMIT 1").bind(productId,type,email,phone).first();
  if(duplicate)return json({ok:true,message:"Cette alerte existe déjà."},200,headers);
  const result=await env.DB.prepare("INSERT INTO product_alerts(product_id,alert_type,email,phone,target_price_mru) VALUES(?,?,?,?,?)").bind(productId,type,email||null,phone||null,type==="price_drop"?target:null).run();
  return json({ok:true,id:result.meta.last_row_id,message:"Alerte enregistrée."},201,headers);
 }
 
 if(path==="/api/orders"&&request.method==="POST"){
  await ensureOrderPolicySchema(env);
  const ip=request.headers.get("CF-Connecting-IP")||"unknown";
  if(!await rateLimit(env,"order:"+ip,12,3600))return json({error:"Trop de tentatives. Réessayez dans un moment."},429,{...headers,"Retry-After":"3600"});

  const len=Number(request.headers.get("Content-Length")||0);if(len>20000)return json({error:"Commande trop volumineuse."},413,headers);
  let body;try{body=await request.json();}catch{return json({error:"Données invalides."},400,headers);}
  const clientRequestId=clean(body.client_request_id,64);
  if(!/^[A-Za-z0-9_-]{20,64}$/.test(clientRequestId))return json({error:"Identifiant de commande invalide. Actualisez la page et réessayez."},400,headers);
  const previousOrder=await env.DB.prepare("SELECT reference,total_mru,payment_method,payment_status,delivery_zone FROM orders WHERE client_request_id=? LIMIT 1").bind(clientRequestId).first();
  if(previousOrder)return json({ok:true,reference:previousOrder.reference,total:Number(previousOrder.total_mru),status:"pending",payment_status:previousOrder.payment_status,payment_method:previousOrder.payment_method,delivery_zone:previousOrder.delivery_zone,recovered:true},200,headers);
  const name=clean(body.name,100),phone=clean(body.phone,40),address=clean(body.address,300),email=clean(body.email,160).toLowerCase();
  const at=email.indexOf("@");if(email&&(at<1||at!==email.lastIndexOf("@")||email.indexOf(" ")!==-1||email.lastIndexOf(".")<at+2||email.endsWith(".")))return json({error:"Adresse e-mail invalide."},400,headers);
  const paymentMethod=String(body.payment_method||""),deliveryZone=String(body.delivery_zone||"");
  if(body.terms_accepted!==true)return json({error:"Vous devez accepter les conditions avant d’enregistrer la commande."},400,headers);
  if(!["bankily","masrvi","wave","agency_deposit","cash_on_delivery"].includes(paymentMethod))return json({error:"Choisissez un moyen de paiement valide."},400,headers);
  if(paymentMethod==="cash_on_delivery"&&body.cash_on_delivery_reason_confirmed!==true)return json({error:"Le paiement à la livraison est réservé aux clients sans possibilité de transfert ou de dépôt."},400,headers);
  if(!["nouakchott","interior-mauritania","senegal"].includes(deliveryZone))return json({error:"Choisissez une destination valide."},400,headers);
  const affiliateCode=clean(body.affiliate_code,32).toUpperCase();
  let affiliate=null;
  if(affiliateCode){await ensureAffiliateSchema(env);affiliate=await env.DB.prepare("SELECT id,code,commission_rate_bps FROM affiliates WHERE code=? AND active=1 LIMIT 1").bind(affiliateCode).first();if(!affiliate)return json({error:"Code vendeur invalide ou inactif."},400,headers);}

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
   const paymentStatus=paymentMethod==="cash_on_delivery"?"cod_requested":"unpaid";
   const statements=[env.DB.prepare("INSERT INTO orders(reference,customer_name,phone,address,items_json,total_mru,payment_method,payment_status,delivery_zone,terms_accepted_at,customer_email,client_request_id) VALUES(?,?,?,?,?,?,?,?,?,strftime('%Y-%m-%dT%H:%M:%fZ','now'),?,?)").bind(reference,name,phone,address,JSON.stringify(items),total,paymentMethod,paymentStatus,deliveryZone,email||null,clientRequestId)];
   if(affiliate){const rate=Number(affiliate.commission_rate_bps)||0,amount=Math.floor(total*rate/10000);statements.push(env.DB.prepare("INSERT INTO affiliate_commissions(order_id,affiliate_id,affiliate_code,order_total_mru,commission_rate_bps,commission_amount_mru) SELECT id,?,?,?,?,? FROM orders WHERE reference=?").bind(Number(affiliate.id),affiliate.code,total,rate,amount,reference));}
   for(const item of reserved)statements.push(env.DB.prepare("INSERT INTO stock_movements(product_id,delta,reason) VALUES(?,?,?)").bind(item.id,-item.quantity,"Commande "+reference));
   await env.DB.batch(statements);
  }catch(error){
   if(reserved.length)await env.DB.batch(reserved.map(item=>env.DB.prepare("UPDATE catalog SET stock=stock+?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(item.quantity,item.id)));
   return json({error:error?.message?.startsWith("Stock insuffisant")?error.message+". Actualisez votre panier.":"Commande non enregistrée. Le stock a été rétabli ; veuillez réessayer."},409,headers);
  }
  if(email){try{const html="<div style=\"font-family:Arial,sans-serif;color:#142a4f;max-width:600px;margin:auto\"><h2>Votre commande Andu-Xara est enregistrée</h2><p>Bonjour "+emailSafe(name)+",</p><p>Nous avons bien reçu votre demande de commande.</p><p><strong>Référence :</strong> "+emailSafe(reference)+"<br><strong>Montant des articles :</strong> "+total+" MRU</p><p>Les frais de livraison seront confirmés avant validation définitive. N’effectuez le paiement qu’après confirmation du montant total par notre équipe.</p><p>WhatsApp +222 49 03 76 97 · contact@andu-xara.com</p><p>ANDU-XARA · Mode & culture</p></div>";const plain="Bonjour "+name+", votre commande "+reference+" est enregistrée. Montant des articles : "+total+" MRU. Les frais de livraison seront confirmés avant validation définitive. Contact : +222 49 03 76 97.";await sendOrderEmail(env,email,"Confirmation de votre commande "+reference,html,plain);await env.DB.prepare("UPDATE orders SET email_order_sent_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE reference=? AND email_order_sent_at IS NULL").bind(reference).run();}catch(error){console.error("Order confirmation email failed:",String(error?.message||error).slice(0,500));}}
  return json({ok:true,reference,total,status:"pending",payment_status:paymentStatus,payment_method:paymentMethod,delivery_zone:deliveryZone,email_notification:email?"attempted":"not_requested"},201,headers);
 }
 if(path==="/api/affiliate/login"&&request.method==="POST"){
  await ensureAffiliateSchema(env);const ip=request.headers.get("CF-Connecting-IP")||"unknown";if(!await rateLimit(env,"affiliate-login:"+ip,8,900))return json({error:"Trop de tentatives. Réessayez dans 15 minutes."},429,{...headers,"Retry-After":"900"});
  let body;try{body=await request.json()}catch{return json({error:"Requête invalide."},400,headers)}
  const code=clean(body.code,32).toUpperCase(),password=String(body.password||"");if(!/^[A-Z0-9_-]{2,32}$/.test(code)||password.length<10||password.length>200)return json({error:"Code ou mot de passe invalide."},400,headers);
  const seller=await env.DB.prepare("SELECT id,name,code,password_salt,password_hash,active,must_change_password FROM affiliates WHERE code=? LIMIT 1").bind(code).first();if(!seller||!seller.active||!seller.password_salt||!seller.password_hash)return json({error:"Identifiants incorrects ou accès vendeur non activé."},401,headers);
  const hash=await passwordHash(password,seller.password_salt);if(hash!==seller.password_hash)return json({error:"Identifiants incorrects ou accès vendeur non activé."},401,headers);
  return json({ok:true,token:await affiliateToken(seller.id,env.SESSION_SECRET),must_change_password:Number(seller.must_change_password||0)===1,seller:{name:seller.name,code:seller.code}},200,headers);
 }
 if(path==="/api/affiliate/change-password"&&request.method==="POST"){await ensureAffiliateSchema(env);const id=await affiliateAuthorized(request,env.SESSION_SECRET);if(!id)return json({error:"Session vendeur expirée."},401,headers);let body;try{body=await request.json()}catch{return json({error:"Requête invalide."},400,headers)}const password=String(body.password||"");if(password.length<10||password.length>200)return json({error:"Le mot de passe doit contenir entre 10 et 200 caractères."},400,headers);const salt=b64u(crypto.getRandomValues(new Uint8Array(16))),hash=await passwordHash(password,salt);await env.DB.prepare("UPDATE affiliates SET password_salt=?,password_hash=?,must_change_password=0 WHERE id=? AND active=1").bind(salt,hash,id).run();return json({ok:true},200,headers)}
if(path==="/api/affiliate/dashboard"&&request.method==="GET"){
  await ensureAffiliateSchema(env);const id=await affiliateAuthorized(request,env.SESSION_SECRET);if(!id)return json({error:"Session vendeur expirée ou accès refusé."},401,headers);
  const seller=await env.DB.prepare("SELECT id,name,email,phone,code,commission_rate_bps,active,must_change_password FROM affiliates WHERE id=?").bind(id).first();if(!seller||!seller.active)return json({error:"Accès vendeur désactivé."},403,headers);if(Number(seller.must_change_password||0)===1)return json({error:"Veuillez remplacer votre mot de passe temporaire avant d’accéder à votre espace."},403,headers);
  const totals=await env.DB.prepare("SELECT COUNT(*) AS attributed_orders,COALESCE(SUM(c.order_total_mru),0) AS total_sales_mru,COALESCE(SUM(CASE WHEN c.customer_payment_status='paid' AND c.payout_status='unpaid' AND c.commission_status='earned' THEN c.commission_amount_mru ELSE 0 END),0) AS earned_unpaid_mru,COALESCE(SUM(CASE WHEN c.commission_status='pending' THEN c.commission_amount_mru ELSE 0 END),0) AS pending_mru,COALESCE(SUM(CASE WHEN c.payout_status='paid' THEN c.commission_amount_mru ELSE 0 END),0) AS paid_mru FROM affiliate_commissions c WHERE c.affiliate_id=?").bind(id).first();
  const result=await env.DB.prepare("SELECT o.reference,o.customer_name,o.total_mru,c.commission_rate_bps,c.commission_amount_mru,c.customer_payment_status,c.payout_status,c.commission_status,c.created_at FROM affiliate_commissions c JOIN orders o ON o.id=c.order_id WHERE c.affiliate_id=? ORDER BY c.id DESC LIMIT 100").bind(id).all();
  return json({seller:{name:seller.name,code:seller.code,commission_rate_bps:seller.commission_rate_bps},summary:totals||{},commissions:result.results||[]},200,headers);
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

  if(path==="/api/admin/affiliate-applications"&&request.method==="GET"){await ensureAffiliateSchema(env);const r=await env.DB.prepare("SELECT id,name,phone,email,city,presentation,motivation,status,affiliate_id,created_at FROM affiliate_applications ORDER BY id DESC LIMIT 300").all();return json({applications:r.results||[]},200,headers);}
const applicationMatch=path.match(/^\/api\/admin\/affiliate-applications\/(\d+)$/);
if(applicationMatch&&request.method==="PATCH"){await ensureAffiliateSchema(env);let body;try{body=await request.json()}catch{return json({error:"Requête invalide."},400,headers)}
const id=Number(applicationMatch[1]),app=await env.DB.prepare("SELECT * FROM affiliate_applications WHERE id=?").bind(id).first();if(!app)return json({error:"Candidature introuvable."},404,headers);if(app.status!=="pending")return json({error:"Candidature déjà traitée."},409,headers);
const status=String(body.status||"");if(status==="rejected"){await env.DB.prepare("UPDATE affiliate_applications SET status=?,reviewed_at=CURRENT_TIMESTAMP WHERE id=?").bind("rejected",id).run();return json({ok:true,status},200,headers)}
if(status!=="accepted")return json({error:"Décision invalide."},400,headers);
const code=clean(body.code,32).toUpperCase().replace(/[^A-Z0-9_-]/g,""),rate=Number(body.commission_rate_bps),password=String(body.password||"");if(!/^[A-Z0-9_-]{2,32}$/.test(code)||!Number.isInteger(rate)||rate<0||rate>5000||password.length<10||password.length>200)return json({error:"Code, taux ou mot de passe temporaire invalide."},400,headers);
const duplicate=await env.DB.prepare("SELECT id FROM affiliates WHERE code=?").bind(code).first();if(duplicate)return json({error:"Ce code vendeur existe déjà."},409,headers);
const salt=b64u(crypto.getRandomValues(new Uint8Array(16))),hash=await passwordHash(password,salt);
try{const created=await env.DB.prepare("INSERT INTO affiliates(name,email,phone,code,commission_rate_bps,password_salt,password_hash,must_change_password,active) VALUES(?,?,?,?,?,?,?,1,1)").bind(app.name,app.email,app.phone,code,rate,salt,hash).run();await env.DB.prepare("UPDATE affiliate_applications SET status=?,affiliate_id=?,reviewed_at=CURRENT_TIMESTAMP WHERE id=? AND status=?").bind("accepted",created.meta.last_row_id,id,"pending").run();return json({ok:true,status,affiliate_id:created.meta.last_row_id,code},200,headers)}catch(error){console.error("Affiliate application acceptance failed:",String(error?.message||error).slice(0,500));return json({error:"Erreur technique pendant la création du compte. La candidature reste à vérifier dans l’administration."},500,headers)}}
if(path==="/api/admin/site-settings"&&request.method==="PATCH"){let body;try{body=await request.json();}catch{return json({error:"Requête invalide."},400,headers);}const url=String(body.hero_image_url||"").trim();if(url.length>900000 || (url && !url.startsWith("https://") && !/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(url)))return json({error:"Image invalide ou trop volumineuse."},400,headers);await env.DB.prepare("INSERT INTO site_settings(key,value) VALUES('hero_image_url',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(url).run();return json({ok:true,hero_image_url:url},200,headers);}
  if(path==="/api/admin/reviews"&&request.method==="GET"){
   const status=new URL(request.url).searchParams.get("status");
   const valid=["pending","approved","rejected"];
   const result=status&&valid.includes(status)
    ?await env.DB.prepare("SELECT r.id,r.product_id,c.name AS product_name,r.order_id,r.customer_name,r.rating,r.review_text,r.status,r.created_at FROM product_reviews r JOIN catalog c ON c.id=r.product_id WHERE r.status=? ORDER BY r.id DESC LIMIT 300").bind(status).all()
    :await env.DB.prepare("SELECT r.id,r.product_id,c.name AS product_name,r.order_id,r.customer_name,r.rating,r.review_text,r.status,r.created_at FROM product_reviews r JOIN catalog c ON c.id=r.product_id ORDER BY r.id DESC LIMIT 300").all();
   return json({reviews:result.results||[]},200,headers);
  }
  const reviewMatch=path.match(/^\/api\/admin\/reviews\/(\d+)$/);
  if(reviewMatch&&request.method==="PATCH"){
   let body;try{body=await request.json();}catch{return json({error:"Requête invalide."},400,headers);}
   const status=String(body.status||"");
   if(!["approved","rejected"].includes(status))return json({error:"Statut non valide."},400,headers);
   const result=await env.DB.prepare("UPDATE product_reviews SET status=? WHERE id=? AND status='pending'").bind(status,Number(reviewMatch[1])).run();
   if(!result.meta.changes)return json({error:"Avis introuvable ou déjà traité."},404,headers);
   return json({ok:true,status},200,headers);
  }
  if(path==="/api/admin/product-alerts"&&request.method==="GET"){
   const result=await env.DB.prepare("SELECT a.id,a.product_id,c.name AS product_name,c.price_mru,c.stock,a.alert_type,a.email,a.phone,a.target_price_mru,a.created_at,a.active,a.notified_at,CASE WHEN a.alert_type='restock' AND c.stock>0 THEN 1 WHEN a.alert_type='price_drop' AND c.price_mru<=a.target_price_mru THEN 1 ELSE 0 END AS condition_met FROM product_alerts a JOIN catalog c ON c.id=a.product_id ORDER BY a.id DESC LIMIT 500").all();
   return json({alerts:result.results||[]},200,headers);
  }
  const alertMatch=path.match(/^\/api\/admin\/product-alerts\/(\d+)$/);
  if(alertMatch&&request.method==="PATCH"){
   let body;try{body=await request.json();}catch{return json({error:"Requête invalide."},400,headers);}
   if(typeof body.active!=="boolean")return json({error:"Valeur active invalide."},400,headers);
   const result=await env.DB.prepare("UPDATE product_alerts SET active=? WHERE id=?").bind(body.active?1:0,Number(alertMatch[1])).run();
   if(!result.meta.changes)return json({error:"Alerte introuvable."},404,headers);
   return json({ok:true},200,headers);
  }
 
  if(path.startsWith("/api/admin/affiliates")||path.startsWith("/api/admin/commissions"))await ensureAffiliateSchema(env);
  if(path==="/api/admin/affiliates"&&request.method==="GET"){
   const result=await env.DB.prepare("SELECT a.id,a.name,a.email,a.phone,a.code,a.commission_rate_bps,a.active,a.created_at,COUNT(c.id) AS attributed_orders,COALESCE(SUM(CASE WHEN c.customer_payment_status='paid' AND c.commission_status IN ('earned','paid') THEN c.commission_amount_mru ELSE 0 END),0) AS earned_commission_mru FROM affiliates a LEFT JOIN affiliate_commissions c ON c.affiliate_id=a.id GROUP BY a.id ORDER BY a.id DESC").all();
   return json({affiliates:result.results||[]},200,headers);
  }
  if(path==="/api/admin/affiliates"&&request.method==="POST"){
   let body;try{body=await request.json();}catch{return json({error:"Requête invalide."},400,headers);}
   const name=clean(body.name,100),email=clean(body.email,160).toLowerCase(),phone=clean(body.phone,40),code=clean(body.code,32).toUpperCase().replace(/[^A-Z0-9_-]/g,""),rate=Number(body.commission_rate_bps);
   if(!name||!code||!Number.isInteger(rate)||rate<0||rate>5000||(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))return json({error:"Nom, code, email ou taux invalide. Le taux maximal est de 50 %."},400,headers);
   try{const result=await env.DB.prepare("INSERT INTO affiliates(name,email,phone,code,commission_rate_bps) VALUES(?,?,?,?,?)").bind(name,email||null,phone||null,code,rate).run();return json({ok:true,id:result.meta.last_row_id,code},201,headers);}catch{return json({error:"Ce code vendeur existe déjà."},409,headers);}
  }
  const affiliateMatch=path.match(/^\/api\/admin\/affiliates\/(\d+)$/);
  if(affiliateMatch&&request.method==="PATCH"){
   let body;try{body=await request.json();}catch{return json({error:"Requête invalide."},400,headers);}
   const id=Number(affiliateMatch[1]),rate=Number(body.commission_rate_bps);
   if(typeof body.active!=="boolean"||!Number.isInteger(rate)||rate<0||rate>5000)return json({error:"Statut ou taux invalide."},400,headers);
   const seller=await env.DB.prepare("SELECT id FROM affiliates WHERE id=?").bind(id).first();if(!seller)return json({error:"Vendeur introuvable."},404,headers);
   if(body.password!==undefined&&String(body.password).length){const password=String(body.password);if(password.length<10||password.length>200)return json({error:"Le mot de passe doit contenir entre 10 et 200 caractères."},400,headers);const salt=b64u(crypto.getRandomValues(new Uint8Array(16))),hash=await passwordHash(password,salt);await env.DB.prepare("UPDATE affiliates SET active=?,commission_rate_bps=?,password_salt=?,password_hash=?,must_change_password=1 WHERE id=?").bind(body.active?1:0,rate,salt,hash,id).run();}else await env.DB.prepare("UPDATE affiliates SET active=?,commission_rate_bps=? WHERE id=?").bind(body.active?1:0,rate,id).run();
   return json({ok:true},200,headers);
  }
  if(path==="/api/admin/commissions"&&request.method==="GET"){
   const result=await env.DB.prepare("SELECT c.id,c.order_id,o.reference,o.customer_name,o.phone,o.total_mru AS order_total_mru,o.status AS order_status,c.affiliate_id,a.name AS affiliate_name,c.affiliate_code,c.commission_rate_bps,c.commission_amount_mru,c.customer_payment_status,c.payout_status,c.commission_status,c.created_at FROM affiliate_commissions c JOIN orders o ON o.id=c.order_id JOIN affiliates a ON a.id=c.affiliate_id ORDER BY c.id DESC LIMIT 500").all();
   return json({commissions:result.results||[]},200,headers);
  }
  const commissionMatch=path.match(/^\/api\/admin\/commissions\/(\d+)$/);
  if(commissionMatch&&request.method==="PATCH"){
   let body;try{body=await request.json();}catch{return json({error:"Requête invalide."},400,headers);}
   const row=await env.DB.prepare("SELECT c.id,c.customer_payment_status,c.payout_status,o.status FROM affiliate_commissions c JOIN orders o ON o.id=c.order_id WHERE c.id=?").bind(Number(commissionMatch[1])).first();
   if(!row)return json({error:"Commission introuvable."},404,headers);
   if(row.status==="cancelled"&&body.customer_payment_status!=="refunded")return json({error:"Commande annulée : seul l’enregistrement d’un remboursement client est autorisé."},409,headers);
   if(body.customer_payment_status!==undefined){
    const payment=String(body.customer_payment_status);
    if(!["unpaid","paid","refunded"].includes(payment))return json({error:"Statut de paiement client invalide."},400,headers);
    if(payment==="paid"&&row.status==="cancelled")return json({error:"Impossible de confirmer le paiement d’une commande annulée."},409,headers);
    if(payment==="unpaid"&&row.customer_payment_status==="refunded")return json({error:"Un remboursement enregistré ne peut pas être annulé depuis cette action."},409,headers);
    const commissionStatus=payment==="paid"?(row.payout_status==="paid"?"paid":"earned"):payment==="refunded"?"refunded":row.status==="cancelled"?"cancelled":"pending";
    const payout=row.payout_status;
    await env.DB.prepare("UPDATE affiliate_commissions SET customer_payment_status=?,payout_status=?,commission_status=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(payment,payout,commissionStatus,Number(commissionMatch[1])).run();
    return json({ok:true,customer_payment_status:payment,commission_status:commissionStatus},200,headers);
   }
   if(body.payout_status!==undefined){
    const payout=String(body.payout_status);
    if(!["unpaid","paid"].includes(payout))return json({error:"Statut de versement invalide."},400,headers);
    if(row.status==="cancelled")return json({error:"Aucun versement ne peut être effectué sur une commande annulée."},409,headers);
    if(payout==="paid"&&row.customer_payment_status!=="paid")return json({error:"Confirmez d’abord le paiement du client."},409,headers);
    if(row.payout_status==="paid"&&payout!=="paid")return json({error:"Un versement déjà enregistré ne peut pas être effacé. Enregistrez un remboursement ou une régularisation."},409,headers);
    const status=payout==="paid"?"paid":"earned";
    await env.DB.prepare("UPDATE affiliate_commissions SET payout_status=?,commission_status=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(payout,status,Number(commissionMatch[1])).run();
    return json({ok:true,payout_status:payout,commission_status:status},200,headers);
   }
   return json({error:"Aucune modification demandée."},400,headers);
  }
  if(path==="/api/admin/orders"&&request.method==="GET"){
   await ensureOrderPolicySchema(env);const result=await env.DB.prepare("SELECT id,reference,customer_name,phone,address,customer_email,email_order_sent_at,email_ready_sent_at,items_json,total_mru,status,created_at,updated_at,payment_method,payment_status,payment_received_at,delivery_zone,delivery_fee_mru,cod_authorized,terms_accepted_at,ready_at FROM orders ORDER BY id DESC LIMIT 300").all();
   return json({orders:result.results||[]},200,headers);
  }
  if(path==="/api/admin/catalog"&&request.method==="GET"){
   const result=await env.DB.prepare("SELECT id,sku,name,description,price_mru,stock,active,created_at,updated_at FROM catalog ORDER BY id DESC").all();
   return json({products:result.results||[]},200,headers);
  }
  if(path==="/api/admin/catalog"&&request.method==="POST"){
   let body;try{body=await request.json();}catch{return json({error:"Requête invalide."},400,headers);}
   const name=clean(body.name,120),description=clean(body.description,900000),price=Number(body.price),stock=Number(body.stock);
   if(!name||!Number.isInteger(price)||price<0||price>10000000||!Number.isInteger(stock)||stock<0||stock>100000)return json({error:"Nom, prix ou stock non valide."},400,headers);
   const sku="AX-"+crypto.randomUUID().slice(0,8).toUpperCase();
   try{const result=await env.DB.prepare("INSERT INTO catalog(sku,name,description,price_mru,stock,active) VALUES(?,?,?,?,?,1)").bind(sku,name,description,price,stock).run();
    if(stock>0)await env.DB.prepare("INSERT INTO stock_movements(product_id,delta,reason) VALUES(?,?,?)").bind(result.meta.last_row_id,stock,"Stock initial").run();
    let seoSync; try { seoSync=await axSync(env); } catch(error) { seoSync={ok:false,error:String(error?.message||error).slice(0,500)}; console.error("SEO sync failed:",seoSync.error); }
    return json({ok:true,id:result.meta.last_row_id,sku,seo_sync:seoSync||null},201,headers);
   }catch{return json({error:"Impossible d’ajouter ce produit."},503,headers);}
  }
  const productMatch=path.match(/^\/api\/admin\/catalog\/(\d+)$/);
  if(productMatch&&request.method==="PATCH"){
   let body;try{body=await request.json();}catch{return json({error:"Requête invalide."},400,headers);}
   const id=Number(productMatch[1]),name=clean(body.name,120),description=clean(body.description,900000),price=Number(body.price),stock=Number(body.stock),active=body.active===false?0:1;
   if(!name||!Number.isInteger(price)||price<0||price>10000000||!Number.isInteger(stock)||stock<0||stock>100000)return json({error:"Nom, prix ou stock non valide."},400,headers);
   const existing=await env.DB.prepare("SELECT stock FROM catalog WHERE id=?").bind(id).first();
   if(!existing)return json({error:"Produit introuvable."},404,headers);
   await env.DB.prepare("UPDATE catalog SET name=?,description=?,price_mru=?,stock=?,active=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(name,description,price,stock,active,id).run();
   const delta=stock-Number(existing.stock||0);
   if(delta!==0)await env.DB.prepare("INSERT INTO stock_movements(product_id,delta,reason) VALUES(?,?,?)").bind(id,delta,clean(body.reason||"Ajustement manuel",160)).run();
   let seoSync; try { seoSync=await axSync(env); } catch(error) { seoSync={ok:false,error:String(error?.message||error).slice(0,500)}; console.error("SEO sync failed:",seoSync.error); }
   return json({ok:true,seo_sync:seoSync||null},200,headers);
  }
  if(path==="/api/admin/customers"&&request.method==="GET"){
   const result=await env.DB.prepare("SELECT customer_name,phone,COUNT(*) AS order_count,SUM(CASE WHEN status!='cancelled' THEN total_mru ELSE 0 END) AS total_mru,MAX(created_at) AS last_order FROM orders GROUP BY phone ORDER BY last_order DESC LIMIT 500").all();
   return json({customers:result.results||[]},200,headers);
  }
  const match=path.match(/^\/api\/admin\/orders\/(\d+)$/);
  if(match&&request.method==="PATCH"){
   await ensureAffiliateSchema(env);
   let body;try{body=await request.json();}catch{return json({error:"Requête invalide."},400,headers);}
   const status=String(body.status||"");if(body.status!==undefined&&!["pending","confirmed","preparing","ready","shipped","delivered","cancelled"].includes(status))return json({error:"Statut non valide."},400,headers);
   await ensureOrderPolicySchema(env);const order=await env.DB.prepare("SELECT status,items_json,reference,payment_status,payment_received_at,ready_at,cod_authorized,customer_name,customer_email,email_ready_sent_at FROM orders WHERE id=?").bind(Number(match[1])).first();
   if(!order)return json({error:"Commande introuvable."},404,headers);
   if(order.status==="cancelled"&&status!=="cancelled")return json({error:"Une commande annulée ne peut pas être réactivée. Créez une nouvelle commande."},409,headers);
   if(status==="cancelled"&&order.ready_at)return json({error:"Cette commande est déjà prête : l’annulation n’est plus disponible."},409,headers);
   if(status==="cancelled"&&["paid","refunded"].includes(order.payment_status)){
    const paidAt=Date.parse(order.payment_received_at||"");
    if(!Number.isFinite(paidAt)||Date.now()-paidAt>3*60*60*1000)return json({error:"Le délai d’annulation de trois heures est dépassé."},409,headers);
    if(order.payment_status==="paid")return json({error:"Le remboursement intégral doit être réellement effectué et enregistré avant l’annulation."},409,headers);
   }
   if(["preparing","ready","shipped"].includes(status)&&order.payment_status!=="paid"&&Number(order.cod_authorized)!==1)return json({error:"Confirmez le paiement ou autorisez le paiement à la livraison avant de préparer cette commande."},409,headers);
   if(status==="delivered"&&order.payment_status!=="paid")return json({error:"Confirmez la réception du paiement intégral avant de marquer la commande livrée."},409,headers);
   if(body.delivery_fee_mru!==undefined){
    const fee=Number(body.delivery_fee_mru);
    if(!Number.isInteger(fee)||fee<0||fee>1000000)return json({error:"Frais de livraison invalides."},400,headers);
    await env.DB.prepare("UPDATE orders SET delivery_fee_mru=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(fee,Number(match[1])).run();
    return json({ok:true,delivery_fee_mru:fee},200,headers);
   }
   if(body.payment_status!==undefined){
    const next=String(body.payment_status);
    if(!["paid","refunded"].includes(next))return json({error:"Statut de paiement non valide."},400,headers);
    if(next==="paid"&&order.status==="cancelled")return json({error:"Une commande annulée ne peut pas être marquée payée."},409,headers);
    if(next==="refunded"&&order.payment_status!=="paid")return json({error:"Seul un paiement confirmé peut être remboursé."},409,headers);
    if(next==="refunded"&&(!Number.isFinite(Date.parse(order.payment_received_at||""))||Date.now()-Date.parse(order.payment_received_at)>3*60*60*1000))return json({error:"Le délai d’annulation de trois heures est dépassé."},409,headers);
    if(next==="refunded"&&order.ready_at)return json({error:"La commande est déjà prête ; vérifiez les droits de retour applicables."},409,headers);
    await env.DB.prepare("UPDATE orders SET payment_status=?,payment_received_at=CASE WHEN ?='paid' THEN strftime('%Y-%m-%dT%H:%M:%fZ','now') ELSE payment_received_at END,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(next,next,Number(match[1])).run();
    const commissionRow=await env.DB.prepare("SELECT id,payout_status FROM affiliate_commissions WHERE order_id=?").bind(Number(match[1])).first();
    if(commissionRow)await env.DB.prepare("UPDATE affiliate_commissions SET customer_payment_status=?,commission_status=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE order_id=?").bind(next,next==="paid"?(commissionRow.payout_status==="paid"?"paid":"earned"):"refunded",Number(match[1])).run();
    return json({ok:true,payment_status:next},200,headers);
   }
   if(body.cod_authorized===true){
    if(order.payment_status!=="cod_requested")return json({error:"Cette commande n’a pas demandé le paiement à la livraison."},409,headers);
    await env.DB.prepare("UPDATE orders SET cod_authorized=1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(Number(match[1])).run();
    return json({ok:true,cod_authorized:true},200,headers);
   }
   const commission=await env.DB.prepare("SELECT customer_payment_status,payout_status,commission_status FROM affiliate_commissions WHERE order_id=?").bind(Number(match[1])).first();
   if(status==="cancelled"&&commission?.customer_payment_status==="paid")return json({error:"Cette commande est déjà payée. Enregistrez d’abord le remboursement du client dans les commissions, puis réessayez l’annulation."},409,headers);
   if(status==="cancelled"&&order.status!=="cancelled"){
    // Atomic transition: only the request that changes the order status may restore stock.
    let lines=[];try{lines=JSON.parse(order.items_json||"[]")}catch{}
    const totals=new Map();
    for(const line of lines){const productName=clean(line.catalogName||line.nom,120),quantity=Number(line.quantite)||0;if(!productName||!Number.isInteger(quantity)||quantity<1)continue;totals.set(productName,(totals.get(productName)||0)+quantity);}
    const products=[];
    for(const [productName,quantity] of totals){const product=await env.DB.prepare("SELECT id FROM catalog WHERE name=? LIMIT 1").bind(productName).first();if(product)products.push({id:Number(product.id),quantity});}
    const statements=[env.DB.prepare("UPDATE orders SET status='cancelled',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status=? AND NOT EXISTS (SELECT 1 FROM affiliate_commissions WHERE order_id=? AND customer_payment_status='paid')").bind(Number(match[1]),order.status,Number(match[1]))];
    for(const product of products){statements.push(env.DB.prepare("INSERT INTO stock_movements(product_id,delta,reason) SELECT ?,?,? WHERE changes()=1").bind(product.id,product.quantity,"Annulation "+order.reference));statements.push(env.DB.prepare("UPDATE catalog SET stock=stock+?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND changes()=1").bind(product.quantity,product.id));}
    statements.push(env.DB.prepare("UPDATE affiliate_commissions SET commission_status='cancelled',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE order_id=? AND customer_payment_status='unpaid' AND payout_status='unpaid' AND commission_status IN ('pending','earned') AND changes()=1").bind(Number(match[1])));
    const results=await env.DB.batch(statements);
    if(Number(results?.[0]?.meta?.changes||0)===0){const latest=await env.DB.prepare("SELECT status FROM orders WHERE id=?").bind(Number(match[1])).first();if(latest?.status==="cancelled")return json({ok:true,already_cancelled:true},200,headers);const latestCommission=await env.DB.prepare("SELECT customer_payment_status FROM affiliate_commissions WHERE order_id=?").bind(Number(match[1])).first();if(latestCommission?.customer_payment_status==="paid")return json({error:"Cette commande est déjà payée. Enregistrez d’abord le remboursement du client dans les commissions, puis réessayez l’annulation."},409,headers);return json({error:"La commande a été modifiée entre-temps. Actualisez la page puis réessayez."},409,headers);}
    return json({ok:true},200,headers);
   }
   const statements=[];statements.push(env.DB.prepare("UPDATE orders SET status=?,ready_at=CASE WHEN ?='ready' THEN COALESCE(ready_at,strftime('%Y-%m-%dT%H:%M:%fZ','now')) ELSE ready_at END,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(status,status,Number(match[1])));await env.DB.batch(statements);
   let emailNotification="not_requested";if(status==="ready"&&order.customer_email&&!order.email_ready_sent_at){try{const html="<div style=\"font-family:Arial,sans-serif;color:#142a4f;max-width:600px;margin:auto\"><h2>Votre commande Andu-Xara est prête</h2><p>Bonjour "+emailSafe(order.customer_name)+",</p><p>Votre commande <strong>"+emailSafe(order.reference)+"</strong> est prête.</p><p>Contactez-nous pour convenir de la remise ou de la livraison : WhatsApp +222 49 03 76 97.</p><p>ANDU-XARA · Mode & culture</p></div>";const plain="Bonjour "+order.customer_name+", votre commande "+order.reference+" est prête. Contactez Andu-Xara au +222 49 03 76 97 pour convenir de la remise ou de la livraison.";await sendOrderEmail(env,order.customer_email,"Votre commande "+order.reference+" est prête",html,plain);await env.DB.prepare("UPDATE orders SET email_ready_sent_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND email_ready_sent_at IS NULL").bind(Number(match[1])).run();emailNotification="sent";}catch(error){console.error("Ready notification email failed:",String(error?.message||error).slice(0,500));emailNotification="failed";}}
   return json({ok:true,email_notification:emailNotification},200,headers);
  }
 }
 return json({error:"Route introuvable."},404,headers);
 } catch(error) {
  console.error("Worker request failed:",String(error?.stack||error?.message||error).slice(0,1200));
  return json({error:"Une erreur technique est survenue. Aucun résultat de commande ne peut être confirmé. Réessayez plus tard ou contactez ANDU-XARA."},500,headers);
 }
}};