const API_BASE=location.hostname==="andu-xara-refonte-preview.onrender.com"?"https://195a45b9-andu-xara-orders-api.anduxara2408.workers.dev":"https://andu-xara-orders-api.anduxara2408.workers.dev";
let PRODUCTS=[
{id:"azawad-bleu",name:"Azawad Bleu",category:"ensembles",price:600,description:"La pièce bleue signature. Une silhouette confortable et affirmée, relevée par le caractère de sa couleur.",images:["../images/produits/pull-bleu-01.jpg","../images/produits/pull-bleu-02.jpg","../images/produits/pull-bleu-03.jpg","../images/accueil/Bleu-broderie.JPEG"]},
{id:"sahel-beige",name:"Sahel Beige",category:"ensembles",price:600,description:"Une nuance naturelle et une allure intemporelle, inspirées par les tons du Sahel.",images:["../images/produits/pull-beige-01.jpg","../images/produits/pull-beige-02.jpg","../images/second/beige-tshirt.jpeg"]},
{id:"tagant-gris",name:"Tagant Gris",category:"ensembles",price:600,description:"Un essentiel gris, sobre et polyvalent, pensé pour accompagner le quotidien.",images:["../images/produits/pull-gris-01.jpg","../images/produits/pull-gris-02.jpg","../images/second/Tagant--noir.jpeg"]},
{id:"tichitt-noir",name:"Tichitt Noir",category:"ensembles",price:600,description:"Le noir intemporel revisité dans une pièce au caractère affirmé.",images:["../images/produits/pull-noir-01.jpg","../images/produits/pull-noir-02.jpg","../images/produits/pull-noir-03.jpg","../images/second/Tichitt-Noir.jpeg"]},
{id:"ouadane-noir",name:"Ouadane Noir",category:"tshirts",price:400,description:"Le t-shirt noir essentiel : une pièce simple, expressive et facile à porter.",images:["../images/second/Ouadane-Noir-1.jpeg","../images/second/Ouadane-Noir-2.jpeg","../images/second/Ouadane-Noir-3.jpeg","../images/produits/tshirt-noir-01.png"]},
{id:"beige-tissu",name:"Beige Tissu",category:"tshirts",price:400,description:"T-shirt beige, une pièce sobre et facile à associer.",images:["../images/second/beige-tshirt.jpeg","../images/second/beige-tshirt-1.jpeg","../images/second/beige-tshirt-2.jpeg"]},
{id:"tichitt-blanc",name:"Tichitt Blanc",category:"tshirts",price:400,description:"T-shirt blanc, une pièce essentielle de la collection.",images:["../images/second/Tichitt-blanc.jpeg","../images/second/blanctshirt.jpeg"]},
{id:"tichitt-blanc-enfant",name:"Tichitt Blanc Enfant",category:"tshirts",price:250,description:"T-shirt blanc pour enfant.",images:["../images/second/Tichitt-Noir-enfant-.jpeg"]},
];
const money=n=>new Intl.NumberFormat("fr-FR").format(n)+" MRU";
async function syncCatalog(){
 try{
  const response=await fetch(API_BASE+"/api/catalog");
  if(!response.ok)return;
  const data=await response.json(),rows=Array.isArray(data.products)?data.products:[];
  if(!rows.length)return;
  const fallbackImage="../images/produits/pull-gris-01.jpg";
  PRODUCTS=rows.map(row=>{
   const rowName=String(row.name||"");
   const old=PRODUCTS.find(p=>p.name.toLowerCase()===rowName.toLowerCase());
   const rawDescription=String(row.description||"");
   const metaMatch=rawDescription.match(/\\[\\[AXMETA:(\\{[\\s\\S]*?\\})\\]\\]/);
   let meta={};try{if(metaMatch)meta=JSON.parse(metaMatch[1]);}catch{}
   const description=rawDescription.replace(/\\s*\\[\\[AXMETA:[\\s\\S]*?\\]\\]/,"").trim();
   const category=meta.category||old?.category||(/t-?shirt|tee/i.test(rowName)?"tshirts":"ensembles");
   const images=meta.image_url?[meta.image_url,...(old?.images||[]).filter(src=>src!==meta.image_url)]:old?.images||[fallbackImage];
   return {id:old?.id||("catalog-"+row.id),catalogId:Number(row.id),catalogName:rowName,seoSlug:({1:"azawad-bleu",2:"sahel-beige",3:"tagant-gris",4:"tichitt-noir",9:"t-shirt-noir",10:"t-shirt-blanc",11:"capuchon",12:"t-shirt-culture",13:"polo-bleu",14:"pull-noir",15:"jogging-gris",16:"pull-tagant-gris",17:"casquette-premium",18:"sweat",19:"short-noir"})[Number(row.id)]||null,name:old?.name||rowName,category,price:Number(row.price_mru),description:description||old?.description||"",images,stock:Number(row.stock)||0};
  });
  const active=document.querySelector(".filter.active")?.dataset.filter||"all";
  renderProducts(active);
 }catch(error){console.warn("Catalogue distant indisponible, affichage du catalogue local.",error)}
}

const grid=document.querySelector("#product-grid"),cartCount=document.querySelector("#cart-count");let activeProduct=null;
const readCart=()=>{try{return JSON.parse(localStorage.getItem("panier")||"[]")}catch{return[]}};
const saveCart=cart=>{localStorage.setItem("panier",JSON.stringify(cart));renderCart()};
let visibleProducts=[],photoTimer=null;function stopPhotoRotation(){if(photoTimer){clearInterval(photoTimer);photoTimer=null}}function startPhotoRotation(){stopPhotoRotation();photoTimer=setInterval(()=>{if(document.hidden||document.body.classList.contains("modal-open"))return;grid.querySelectorAll(".product-image[data-product]").forEach(box=>{const p=PRODUCTS.find(item=>item.id===box.dataset.product),img=box.querySelector("img");if(!p||!img||p.images.length<2)return;const next=((Number(box.dataset.photoIndex)||0)+1)%p.images.length;img.classList.add("photo-changing");window.setTimeout(()=>{img.src=p.images[next];img.onload=()=>img.classList.remove("photo-changing");},180);box.dataset.photoIndex=String(next)})},4000)}function renderProducts(filter="all"){visibleProducts=filter==="all"?PRODUCTS:filter==="ensembles"?PRODUCTS.filter(p=>p.category!=="tshirts"):PRODUCTS.filter(p=>p.category===filter);grid.innerHTML=visibleProducts.map(p=>`<article class="product-card" data-category="${p.category}" data-stock="${Number.isFinite(p.stock)?p.stock:""}"><div class="product-image" data-product="${p.id}" data-photo-index="0"><img src="${p.images[0]}" alt="${p.name}" loading="lazy"><span class="product-tag">${({"ensembles":"ENSEMBLE","pulls":"PULL","tshirts":"T-SHIRT","capuchons":"CAPUCHON","polos":"POLO","joggings":"JOGGING","casquettes":"CASQUETTE","shorts":"SHORT","sweatshirts":"SWEAT"})[p.category]||String(p.category).toUpperCase()}</span>${Number.isFinite(p.stock)?`<span class="ax-stock-badge ${p.stock>0?"is-available":"is-unavailable"}">${p.stock>0?"Disponible":"Épuisé"}</span>`:""}</div><div class="product-meta"><div><h3>${p.name}</h3><p>TAILLES S · M · L · XL${Number.isFinite(p.stock)?" · "+p.stock+" EN STOCK":""}</p></div><span class="product-price">${money(p.price)}</span></div><div class="product-actions">${p.seoSlug?`<a class="product-detail-link" href="produits/${p.seoSlug}.html">Voir la fiche ↗</a>`:""}<button data-product="${p.id}">Découvrir la pièce ↗</button><button type="button" data-share="${p.id}" aria-label="Partager ${p.name}">Partager ↗</button>${Number.isFinite(p.stock)&&p.stock<=0?`<button type="button" data-restock="${p.id}">Demander un réassort ↗</button>`:`<button data-add="${p.id}">Ajouter +</button>`}</div></article>`).join("");const countLabel=document.querySelector(".collection-count");if(countLabel)countLabel.textContent="COLLECTION · "+PRODUCTS.length+" PIÈCES";initScrollReveal();startPhotoRotation()}
function openProduct(id){activeProduct=PRODUCTS.find(p=>p.id===id);if(!activeProduct)return;try{const key="ax_recent_products";const list=JSON.parse(localStorage.getItem(key)||"[]").filter(x=>x.id!==activeProduct.id);list.unshift({id:activeProduct.id,name:activeProduct.name,price:activeProduct.price,image:activeProduct.images[0],category:activeProduct.category,url:location.origin+location.pathname+"?produit="+encodeURIComponent(activeProduct.id)});localStorage.setItem(key,JSON.stringify(list.slice(0,8)));}catch{}stopPhotoRotation();const image=document.querySelector("#modal-image"),thumbs=document.querySelector("#modal-thumbs");image.src=activeProduct.images[0];image.alt=activeProduct.name;thumbs.innerHTML=activeProduct.images.map((src,i)=>`<button type="button" class="modal-thumb${i===0?" active":""}" data-image-index="${i}" aria-label="Voir la photo ${i+1} de ${activeProduct.name}"><img src="${src}" alt=""></button>`).join("");document.querySelector("#modal-title").textContent=activeProduct.name;document.querySelector("#modal-description").textContent=activeProduct.description;renderProductReviews(activeProduct);document.querySelector("#modal-price").textContent=money(activeProduct.price);document.body.classList.add("modal-open");document.querySelector("#product-modal").setAttribute("aria-hidden","false")}
function renderProductReviews(product){
 const info=document.querySelector(".modal-info");let panel=document.querySelector("#ax-product-reviews");
 if(!panel){panel=document.createElement("section");panel.id="ax-product-reviews";panel.style.cssText="margin-top:22px;padding-top:18px;border-top:1px solid rgba(20,42,79,.16);";info.append(panel);}
 panel.innerHTML='<h3 style="font:600 24px Georgia,serif;margin:0 0 10px">Avis clients</h3><div id="ax-review-list" style="font-size:12px;line-height:1.7;margin-bottom:14px">Chargement des avis…</div><details><summary style="cursor:pointer;font-size:12px;font-weight:700">Déposer un avis après réception</summary><form id="ax-review-form" style="display:grid;gap:8px;margin-top:12px"><input name="reference" required maxlength="50" placeholder="Référence de commande"><input name="phone" required maxlength="40" placeholder="Téléphone utilisé pour la commande"><select name="rating" required><option value="">Votre note</option><option value="5">5 — Excellent</option><option value="4">4 — Très bien</option><option value="3">3 — Bien</option><option value="2">2 — Moyen</option><option value="1">1 — Décevant</option></select><textarea name="review_text" required minlength="8" maxlength="1200" placeholder="Votre expérience (8 caractères minimum)" rows="3"></textarea><button class="button button-gold" type="submit">Envoyer mon avis</button><p id="ax-review-message" role="status" style="font-size:11px"></p></form></details>';
 const list=panel.querySelector("#ax-review-list");
 if(!product.catalogId){list.textContent="Les avis seront disponibles pour cette pièce après synchronisation du catalogue.";return;}
 fetch(API_BASE+"/api/reviews?product_id="+encodeURIComponent(product.catalogId)).then(r=>r.json()).then(data=>{const rows=data.reviews||[];list.replaceChildren();if(!rows.length){list.textContent="Aucun avis publié pour le moment.";return;}rows.forEach(review=>{const article=document.createElement("article");article.style.cssText="padding:9px 0;border-bottom:1px solid rgba(20,42,79,.1)";const heading=document.createElement("strong");heading.textContent=(review.customer_name||"Client")+" · "+"★".repeat(Number(review.rating)||0);const body=document.createElement("p");body.textContent=review.review_text||"";body.style.margin="4px 0";article.append(heading,body);list.append(article);});}).catch(()=>{list.textContent="Les avis ne peuvent pas être chargés pour le moment.";});
 const form=panel.querySelector("#ax-review-form");
 form.addEventListener("submit",async e=>{e.preventDefault();const button=form.querySelector("button"),message=form.querySelector("#ax-review-message");button.disabled=true;message.textContent="Envoi…";const values=new FormData(form);try{const response=await fetch(API_BASE+"/api/reviews",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({product_id:product.catalogId,reference:values.get("reference"),phone:values.get("phone"),rating:Number(values.get("rating")),review_text:values.get("review_text")})});const data=await response.json();if(!response.ok)throw new Error(data.error||"Envoi impossible.");message.textContent=data.message||"Avis envoyé pour modération.";form.reset();}catch(error){message.textContent=error.message;}finally{button.disabled=false;}});
}
function addProduct(p,size="M"){if(!p)return;const cart=readCart(),item=cart.find(i=>i.id===p.id&&i.taille===size),next=(Number(item?.quantite)||0)+1;if(Number.isFinite(p.stock)&&next>p.stock){alert("Stock disponible insuffisant pour "+p.name+".");return;}if(item){item.quantite=next;item.stock=p.stock;item.catalogName=p.catalogName||p.name;}else cart.push({id:p.id,catalogId:p.catalogId||null,catalogName:p.catalogName||p.name,nom:p.name,prix:p.price,taille:size,quantite:1,image:p.images[0],stock:p.stock});saveCart(cart)}
function renderCart(){const cart=readCart();cartCount.textContent=cart.reduce((s,i)=>s+(Number(i.quantite)||1),0);const target=document.querySelector("#cart-items");if(!cart.length)target.innerHTML='<p class="empty-cart">Votre panier est encore vide.</p>';else target.innerHTML=cart.map((i,index)=>`<div class="cart-line"><img src="${i.image}" alt=""><div class="cart-line-info"><strong>${i.nom}</strong><small>Taille : ${i.taille||"—"}</small><div class="cart-quantity"><button type="button" data-cart-action="minus" data-index="${index}" aria-label="Diminuer la quantité">−</button><span>${i.quantite||1}</span><button type="button" data-cart-action="plus" data-index="${index}" aria-label="Augmenter la quantité" ${Number.isFinite(i.stock)&&Number(i.quantite)>=i.stock?"disabled":""}>＋</button></div><small class="cart-line-price">${money(i.prix*(i.quantite||1))}</small></div><button type="button" class="cart-remove" data-cart-action="remove" data-index="${index}" aria-label="Retirer ${i.nom} du panier">Retirer ×</button></div>`).join("");document.querySelector("#cart-total").textContent=money(cart.reduce((s,i)=>s+i.prix*(i.quantite||1),0))}
document.querySelector("#cart-items").addEventListener("click",e=>{const button=e.target.closest("[data-cart-action]");if(!button)return;const index=Number(button.dataset.index),cart=readCart(),item=cart[index];if(!item)return;const action=button.dataset.cartAction;if(action==="remove")cart.splice(index,1);else if(action==="plus")item.quantite=(Number(item.quantite)||1)+1;else if(action==="minus"){item.quantite=(Number(item.quantite)||1)-1;if(item.quantite<=0)cart.splice(index,1)}saveCart(cart)});
function closeCart(){document.body.classList.remove("cart-open");document.querySelector("#cart-drawer").setAttribute("aria-hidden","true")}
function productShareUrl(product){
 const id=String(product?.id||"");
 return id.startsWith("catalog-")?new URL("index.html?produit="+encodeURIComponent(id),location.href).toString():new URL("partage/"+encodeURIComponent(id)+"/?v=3",location.href).toString();
}
const shareImageFiles=new Map(),shareImagePromises=new Map();
function prepareShareImage(product){
 if(!product?.id)return Promise.resolve(null);
 if(shareImageFiles.has(product.id))return Promise.resolve(shareImageFiles.get(product.id));
 if(shareImagePromises.has(product.id))return shareImagePromises.get(product.id);
 const source=product.images?.[0];
 if(!source)return Promise.resolve(null);
 const task=fetch(new URL(source,document.baseURI).href,{mode:"same-origin",credentials:"same-origin",cache:"force-cache"})
  .then(response=>{if(!response.ok)throw new Error("Image indisponible ("+response.status+")");return response.blob()})
  .then(async blob=>{
   if(!blob.type.startsWith("image/"))throw new Error("Le fichier récupéré n'est pas une image");
   // Normalise toutes les photos en JPEG standard pour une compatibilité maximale avec WhatsApp.
   const bitmap=await createImageBitmap(blob);
   const scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));
   const canvas=document.createElement("canvas");
   canvas.width=Math.max(1,Math.round(bitmap.width*scale));
   canvas.height=Math.max(1,Math.round(bitmap.height*scale));
   const context=canvas.getContext("2d");
   if(!context)throw new Error("Préparation de la photo impossible");
   context.drawImage(bitmap,0,0,canvas.width,canvas.height);
   bitmap.close?.();
   const jpeg=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",0.88));
   if(!jpeg||!jpeg.size)throw new Error("Conversion de la photo impossible");
   const safeName=String(product.name||"andu-xara").normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").replace(/[^a-zA-Z0-9]+/g,"-").replace(/^-|-$/g,"").toLowerCase()||"produit";
   const file=new File([jpeg],safeName+".jpg",{type:"image/jpeg"});
   shareImageFiles.set(product.id,file);
   return file;
  })
  .finally(()=>shareImagePromises.delete(product.id));
 shareImagePromises.set(product.id,task);
 return task;
}
function prepareShareImages(){
 PRODUCTS.slice(0,24).forEach(product=>prepareShareImage(product).catch(error=>console.warn("Préparation de la photo de partage impossible :",product.name,error)));
}
function shareProduct(product,button){
 if(!product)return;
 const link=productShareUrl(product);
 const caption=product.name+" — "+money(product.price)+"\\nDécouvre cette pièce sur ANDU-XARA.\\n"+link;
 const payload={title:product.name,text:caption,url:link};
 const file=shareImageFiles.get(product.id);
 if(file&&typeof navigator.share==="function"&&navigator.canShare?.({files:[file]})){
  try{
   // Appel immédiat dans le geste du clic : Chrome conserve ainsi l'autorisation de partage.
   const sharing=navigator.share({files:[file],title:product.name,text:caption});
   sharing.catch(error=>{if(error?.name!=="AbortError")console.warn("Partage photo non effectué :",error)});
   return;
  }catch(error){console.warn("Partage photo non disponible :",error)}
 }
 if(!file){
  if(button){button.textContent="Préparation de la photo…";button.disabled=true;}
  prepareShareImage(product).then(prepared=>{
   if(button){button.disabled=false;button.textContent=prepared?"Photo prête — appuie à nouveau":"Photo indisponible";}
  }).catch(error=>{
   console.warn("Photo de partage introuvable :",error);
   if(button){button.disabled=false;button.textContent="Photo indisponible";}
  });
  return;
 }
 if(typeof navigator.share==="function"){
  try{
   const sharing=navigator.share(payload);
   sharing.catch(error=>{if(error?.name!=="AbortError")console.warn("Partage du lien non effectué :",error)});
   return;
  }catch(error){console.warn("Partage du lien impossible :",error)}
 }
 const whatsapp="https://wa.me/?text="+encodeURIComponent(caption),opened=window.open(whatsapp,"_blank");
 if(!opened)location.href=whatsapp;
}
grid.addEventListener("click",e=>{const shareButton=e.target.closest("[data-share]");if(shareButton){e.preventDefault();e.stopImmediatePropagation();shareProduct(PRODUCTS.find(item=>item.id===shareButton.dataset.share),shareButton);return;}const restock=e.target.closest("[data-restock]");if(restock){const p=PRODUCTS.find(item=>item.id===restock.dataset.restock);if(p){const contact=prompt("Recevoir une alerte de réapprovisionnement : indiquez votre e-mail ou votre numéro WhatsApp.");if(!contact||!contact.trim())return;const isEmail=/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(contact.trim());const isPhone=/^[+0-9() .-]{7,40}$/.test(contact.trim());if(!isEmail&&!isPhone){alert("Saisissez un e-mail valide ou un numéro de téléphone.");return;}fetch(API_BASE+"/api/product-alerts",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({product_id:p.catalogId,alert_type:"restock",email:isEmail?contact.trim():"",phone:isPhone?contact.trim():""})}).then(async r=>{const d=await r.json();if(!r.ok)throw new Error(d.error||"Impossible d’enregistrer l’alerte.");alert("Votre demande est enregistrée. ANDU-XARA pourra vous contacter lorsque le produit sera disponible.");}).catch(error=>alert(error.message));}return;}const add=e.target.closest("[data-add]"),view=e.target.closest("[data-product]");if(add){addProduct(PRODUCTS.find(p=>p.id===add.dataset.add));document.body.classList.add("cart-open");document.querySelector("#cart-drawer").setAttribute("aria-hidden","false")}else if(view)openProduct(view.dataset.product)});
document.querySelectorAll(".filter").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll(".filter").forEach(x=>x.classList.toggle("active",x===b));renderProducts(b.dataset.filter)}));

document.querySelector("#modal-thumbs").addEventListener("click",e=>{const button=e.target.closest("[data-image-index]");if(!button||!activeProduct)return;const index=Number(button.dataset.imageIndex),image=document.querySelector("#modal-image");image.src=activeProduct.images[index];document.querySelectorAll(".modal-thumb").forEach((b,i)=>b.classList.toggle("active",i===index))});
document.querySelector("#modal-share").addEventListener("click",()=>shareProduct(activeProduct,document.querySelector("#modal-share")));
document.querySelector("#modal-add").addEventListener("click",()=>{if(activeProduct){addProduct(activeProduct,document.querySelector("#modal-size").value);document.body.classList.remove("modal-open");document.body.classList.add("cart-open");document.querySelector("#cart-drawer").setAttribute("aria-hidden","false")}});
document.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",()=>{document.body.classList.remove("modal-open");startPhotoRotation()}));
document.querySelector(".cart-trigger").addEventListener("click",()=>{document.body.classList.add("cart-open");document.querySelector("#cart-drawer").setAttribute("aria-hidden","false")});
document.querySelector("#cart-close").addEventListener("click",closeCart);document.querySelector("#cart-backdrop").addEventListener("click",closeCart);
const menuButton=document.querySelector(".menu-toggle"),mainNav=document.querySelector(".main-nav");
function setMenu(open){mainNav.classList.toggle("open",open);menuButton.setAttribute("aria-expanded",String(open));menuButton.setAttribute("aria-label",open?"Fermer le menu":"Ouvrir le menu");}
menuButton.addEventListener("click",()=>setMenu(menuButton.getAttribute("aria-expanded")!=="true"));
mainNav.querySelectorAll("a").forEach(a=>a.addEventListener("click",()=>setMenu(false)));
document.addEventListener("keydown",e=>{if(e.key==="Escape"){setMenu(false);closeCart();document.body.classList.remove("modal-open");}});
document.addEventListener("click",e=>{if(!mainNav.contains(e.target)&&!menuButton.contains(e.target))setMenu(false);});
/* Apparitions progressives : également réactivées après chaque filtre produit. */
let revealObserver=null;
function initScrollReveal(){
  if(!("IntersectionObserver" in window)||window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  if(!revealObserver)revealObserver=new IntersectionObserver(entries=>entries.forEach(entry=>{
    if(!entry.isIntersecting)return;
    entry.target.classList.add("is-visible");
    revealObserver.unobserve(entry.target);
  }),{threshold:.12,rootMargin:"0px 0px -7% 0px"});
  const targets=document.querySelectorAll(".hero-shop-copy,.collection-head,.collection-tools,.product-card,.studio-strip-image,.studio-strip-copy,.xa-entry,.footer-main>div,.footer-bottom");
  targets.forEach((el,index)=>{
    if(el.classList.contains("scroll-reveal"))return;
    el.classList.add("scroll-reveal");
    if(el.classList.contains("product-card"))el.style.setProperty("--reveal-delay",((index%3)*90)+"ms");
    revealObserver.observe(el);
  });
}

function openSharedProduct(){
 const sharedId=new URLSearchParams(location.search).get("produit");
 if(!sharedId)return;
 const product=PRODUCTS.find(item=>item.id===sharedId);
 if(product){
  openProduct(sharedId);
  document.querySelector("#collection")?.scrollIntoView({behavior:"auto",block:"start"});
  history.replaceState(null,"",location.pathname+location.hash);
 }
}
document.querySelector("#year").textContent=new Date().getFullYear();renderProducts();renderCart();prepareShareImages();syncCatalog().finally(()=>{prepareShareImages();openSharedProduct();});

