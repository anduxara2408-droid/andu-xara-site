const PRODUCTS=[
{id:"azawad-bleu",name:"Azawad Bleu",category:"ensembles",price:600,description:"La pièce bleue signature. Une silhouette confortable et affirmée, relevée par le caractère de sa couleur.",images:["../images/produits/pull-bleu-01.jpg","../images/produits/pull-bleu-02.jpg","../images/produits/pull-bleu-03.jpg","../images/accueil/Bleu-broderie.JPEG"]},
{id:"sahel-beige",name:"Sahel Beige",category:"ensembles",price:600,description:"Une nuance naturelle et une allure intemporelle, inspirées par les tons du Sahel.",images:["../images/produits/pull-beige-01.jpg","../images/produits/pull-beige-02.jpg","../images/second/beige-tshirt.jpeg"]},
{id:"tagant-gris",name:"Tagant Gris",category:"pulls",price:600,description:"Un essentiel gris, sobre et polyvalent, pensé pour accompagner le quotidien.",images:["../images/produits/pull-gris-01.jpg","../images/produits/pull-gris-02.jpg","../images/second/Tagant--noir.jpeg"]},
{id:"tichitt-noir",name:"Tichitt Noir",category:"ensembles",price:600,description:"Le noir intemporel revisité dans une pièce au caractère affirmé.",images:["../images/produits/pull-noir-01.jpg","../images/produits/pull-noir-02.jpg","../images/produits/pull-noir-03.jpg","../images/second/Tichitt-Noir.jpeg"]},
{id:"ouadane-noir",name:"Ouadane Noir",category:"tshirts",price:400,description:"Le t-shirt noir essentiel : une pièce simple, expressive et facile à porter.",images:["../images/second/Ouadane-Noir-1.jpeg","../images/second/Ouadane-Noir-2.jpeg","../images/second/Ouadane-Noir-3.jpeg","../images/produits/tshirt-noir-01.png"]},
{id:"tshirt-blanc",name:"T-shirt ANDU-XARA",category:"tshirts",price:349,description:"T-shirt blanc à l'emblème ANDU-XARA, coupe essentielle et identité affirmée.",images:["images/catalogue/tshirt-blanc.svg"]},
{id:"capuchon-beige",name:"Capuchon Andu-Xara",category:"capuchons",price:599,description:"Capuchon beige avec emblème doré ANDU-XARA et poche kangourou.",images:["images/catalogue/capuchon-beige.svg"]},
{id:"tshirt-culture",name:"T-shirt Culture",category:"tshirts",price:350,description:"T-shirt noir de la collection Culture, marqué de l'emblème doré.",images:["images/catalogue/tshirt-culture.svg"]},
{id:"polo-bleu",name:"Polo Andu-Xara",category:"polos",price:600,description:"Polo bleu profond avec emblème doré ANDU-XARA.",images:["images/catalogue/polo-bleu.svg"]},
{id:"sweatshirt-noir",name:"Sweatshirt Andu-Xara",category:"sweatshirts",price:599,description:"Sweatshirt noir à capuche, emblème doré et coupe confortable.",images:["images/catalogue/sweatshirt-noir.svg"]},
{id:"jogging-gris",name:"Jogging Andu-Xara",category:"joggings",price:750,description:"Jogging gris confortable, finition resserrée et emblème ANDU-XARA.",images:["images/catalogue/jogging-gris.svg"]},
{id:"pull-tagant-gris",name:"Pull Tagant Gris",category:"pulls",price:600,description:"Pull beige sable de la ligne Tagant, sobre et confortable.",images:["images/catalogue/pull-tagant-gris.svg"]},
{id:"casquette-premium",name:"Casquette Premium",category:"casquettes",price:200,description:"Casquette noire ornée de l'emblème doré ANDU-XARA.",images:["images/catalogue/casquette-premium.svg"]}
];
const API_BASE=(location.hostname==="andu-xara-affiliate-preview-branch.onrender.com"||new URLSearchParams(location.search).get("api")==="preview")?"https://andu-xara-affiliate-preview.anduxara2408.workers.dev":"https://andu-xara-orders-api.anduxara2408.workers.dev";
async function loadAnduXaraHeroBanner(){
  const banner=document.querySelector(".ax-collection-banner-image");
  if(!banner)return;
  try{
    const response=await fetch(API_BASE+"/api/site-settings",{cache:"no-store"});
    if(!response.ok)return;
    const settings=await response.json();
    if(settings.hero_image_url)banner.src=settings.hero_image_url;
  }catch(error){console.warn("Bannière personnalisée indisponible",error);}
}
loadAnduXaraHeroBanner();
const PRODUCT_IDS={"azawad-bleu":1,"sahel-beige":2,"tagant-gris":3,"tichitt-noir":4};
const money=n=>new Intl.NumberFormat("fr-FR").format(n)+" MRU";
function productAge(p){if(!p.createdAt)return "";const ms=Date.now()-new Date(p.createdAt).getTime();if(!Number.isFinite(ms)||ms<0)return "";const days=Math.floor(ms/86400000);return days===0?"Ajouté aujourd’hui":days===1?"Ajouté il y a 1 jour":"Ajouté il y a "+days+" jours";}
const grid=document.querySelector("#product-grid"),cartCount=document.querySelector("#cart-count");let activeProduct=null,catalogReady=false;
const readCart=()=>{try{return JSON.parse(localStorage.getItem("panier")||"[]")}catch{return[]}};
const saveCart=cart=>{localStorage.setItem("panier",JSON.stringify(cart));renderCart()};
let visibleProducts=[],photoTimer=null,activeFilter="all",searchTerm="",sortMode="featured";function stopPhotoRotation(){if(photoTimer){clearInterval(photoTimer);photoTimer=null}}function startPhotoRotation(){stopPhotoRotation();photoTimer=setInterval(()=>{if(document.hidden||document.body.classList.contains("modal-open"))return;grid.querySelectorAll(".product-image[data-product]").forEach(box=>{const p=PRODUCTS.find(item=>item.id===box.dataset.product),img=box.querySelector("img");if(!p||!img||p.images.length<2)return;const next=((Number(box.dataset.photoIndex)||0)+1)%p.images.length;img.classList.add("photo-changing");window.setTimeout(()=>{img.src=p.images[next];img.onload=()=>img.classList.remove("photo-changing");},180);const colorLabel=box.querySelector(".product-color-current");if(colorLabel&&p.photoColors&&p.photoColors[next])colorLabel.textContent=p.photoColors[next];box.dataset.photoIndex=String(next)})},4000)}function renderProducts(){let items=PRODUCTS.filter(p=>(activeFilter==="all"||p.category===activeFilter)&&(!searchTerm||p.name.toLocaleLowerCase("fr").includes(searchTerm)));if(sortMode==="price-asc")items.sort((a,b)=>a.price-b.price);if(sortMode==="price-desc")items.sort((a,b)=>b.price-a.price);if(sortMode==="name")items.sort((a,b)=>a.name.localeCompare(b.name,"fr"));visibleProducts=items;grid.innerHTML=visibleProducts.map(p=>`<article class="product-card"><div class="product-image" data-product="${p.id}" data-photo-index="0"><img src="${p.images[0]}" alt="${p.name}" loading="lazy"><span class="product-tag">${({tshirts:"T-SHIRT",capuchons:"CAPUCHON",polos:"POLO",sweatshirts:"SWEATSHIRT",joggings:"JOGGING",pulls:"PULL",casquettes:"CASQUETTE",ensembles:"ENSEMBLE"})[p.category]||"ANDU-XARA"}</span>${p.photoColors&&p.photoColors[0]?'<span class="product-color-current">'+p.photoColors[0]+'</span>':""}${p.createdAt&&Date.now()-new Date(p.createdAt).getTime()<86400000?`<span class="product-new-badge">NOUVEAUTÉ</span>`:""}</div><div class="product-meta"><div><h3>${p.name}</h3><p>${p.colors&&p.colors.length?"COULEURS "+p.colors.join(" · "):"TAILLES S · M · L · XL"}</p>${productAge(p)?`<small class="product-age">${productAge(p)}</small>`:""}</div><span class="product-price">${money(p.price)}</span></div><div class="product-actions">${p.seoSlug?'<a class="product-detail-link" style="display:inline-block;color:#c9a84c;font-size:10px;letter-spacing:.08em;text-decoration:none;text-transform:uppercase;margin:0 0 8px" href="produits/'+p.seoSlug+'.html">Fiche détaillée ↗</a>':""}<button data-product="${p.id}">Découvrir ↗</button><button data-add="${p.id}" ${catalogReady?"":"disabled"}>${catalogReady?"Ajouter +":"Chargement…"}</button></div></article>`).join("");const count=document.querySelector("#ax-result-count");if(count)count.textContent=items.length+" pièce"+(items.length>1?"s":"");const empty=document.querySelector("#ax-no-products");if(empty)empty.hidden=items.length>0;initScrollReveal();startPhotoRotation()}
function openProduct(id){activeProduct=PRODUCTS.find(p=>p.id===id);if(!activeProduct)return;document.querySelector("#modal-add").disabled=!catalogReady;stopPhotoRotation();const image=document.querySelector("#modal-image"),thumbs=document.querySelector("#modal-thumbs");image.src=activeProduct.images[0];image.alt=activeProduct.name;thumbs.innerHTML=activeProduct.images.map((src,i)=>`<button type="button" class="modal-thumb${i===0?" active":""}" data-image-index="${i}" aria-label="Voir la photo ${i+1} de ${activeProduct.name}"><img src="${src}" alt=""></button>`).join("");document.querySelector("#modal-title").textContent=activeProduct.name;document.querySelector("#modal-description").textContent=activeProduct.description;document.querySelector("#modal-price").textContent=money(activeProduct.price);loadProductReviews(activeProduct);document.body.classList.add("modal-open");document.querySelector("#product-modal").setAttribute("aria-hidden","false")}

async function loadProductReviews(product){
 const section=document.querySelector("#ax-product-reviews"),id=PRODUCT_IDS[product.id];
 if(!id){section.innerHTML="<h3>Avis clients</h3><p>Les avis ne sont pas encore disponibles pour cette pièce.</p>";return;}
 section.innerHTML='<h3>Avis clients</h3><p class="ax-review-loading">Chargement des avis…</p><div class="ax-review-list"></div><form class="ax-review-form"><h4>Partager votre expérience</h4><p class="ax-review-note">Seuls les clients ayant reçu leur commande peuvent publier un avis. Votre avis sera vérifié avant publication.</p><label>Référence de commande<input name="order_reference" required autocomplete="off" placeholder="Ex. AX-2026-0001"></label><label>Téléphone utilisé lors de la commande<input name="phone" required autocomplete="tel" placeholder="+222…"></label><label>Votre note<select name="rating" required><option value="">Choisir une note</option><option value="5">5 — Excellent</option><option value="4">4 — Très bien</option><option value="3">3 — Bien</option><option value="2">2 — Moyen</option><option value="1">1 — Décevant</option></select></label><label>Votre avis<textarea name="review_text" maxlength="1200" required placeholder="Parlez-nous de votre expérience…"></textarea></label><button type="submit">Envoyer mon avis</button><p class="ax-review-feedback" role="status"></p></form>';
 const list=section.querySelector(".ax-review-list"),loading=section.querySelector(".ax-review-loading");
 try{const response=await fetch(API_BASE+"/api/reviews?product_id="+id);if(!response.ok)throw new Error("Chargement indisponible");const data=await response.json();const reviews=Array.isArray(data.reviews)?data.reviews:[];loading.textContent=reviews.length?"Avis publiés":"Aucun avis publié pour le moment.";list.innerHTML=reviews.map(r=>'<article class="ax-review"><strong>'+escapeReview(r.customer_name||"Client")+'</strong><span class="ax-review-stars">'+("★".repeat(Number(r.rating)||0))+("☆".repeat(5-(Number(r.rating)||0)))+'</span><p>'+escapeReview(r.review_text||"")+'</p></article>').join("");}
 catch(error){loading.textContent="Les avis ne peuvent pas être chargés pour le moment.";}
 const form=section.querySelector(".ax-review-form");
 form.addEventListener("submit",async e=>{e.preventDefault();const button=form.querySelector("button"),feedback=form.querySelector(".ax-review-feedback"),fd=new FormData(form);button.disabled=true;feedback.textContent="Envoi en cours…";
 try{const response=await fetch(API_BASE+"/api/reviews",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({product_id:id,reference:String(fd.get("order_reference")).trim(),phone:String(fd.get("phone")).trim(),rating:Number(fd.get("rating")),review_text:String(fd.get("review_text")).trim()})});const result=await response.json();if(!response.ok)throw new Error(result.error||"Impossible d'envoyer l’avis.");feedback.textContent="Merci ! Votre avis a été envoyé et sera publié après vérification.";form.reset();}
 catch(error){feedback.textContent=error.message||"Erreur d’envoi. Réessayez plus tard.";}
 finally{button.disabled=false;}
 });
}
function escapeReview(value){return String(value).replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));}
function addProduct(p,size="M"){if(!p||!catalogReady)return;const cart=readCart(),item=cart.find(i=>i.id===p.id&&i.taille===size);if(item)item.quantite=(item.quantite||1)+1;else cart.push({id:p.id,catalogName:p.catalogName||p.name,nom:p.name,prix:p.price,taille:size,quantite:1,image:p.images[0]});saveCart(cart)}
function renderCart(){const cart=readCart();cartCount.textContent=cart.reduce((s,i)=>s+(Number(i.quantite)||1),0);const target=document.querySelector("#cart-items");if(!cart.length)target.innerHTML='<p class="empty-cart">Votre panier est encore vide.</p>';else target.innerHTML=cart.map((i,index)=>`<div class="cart-line"><img src="${i.image}" alt=""><div class="cart-line-info"><strong>${i.nom}</strong><small>Taille : ${i.taille||"—"}</small><div class="cart-quantity"><button type="button" data-cart-action="minus" data-index="${index}" aria-label="Diminuer la quantité">−</button><span>${i.quantite||1}</span><button type="button" data-cart-action="plus" data-index="${index}" aria-label="Augmenter la quantité">＋</button></div><small class="cart-line-price">${money(i.prix*(i.quantite||1))}</small></div><button type="button" class="cart-remove" data-cart-action="remove" data-index="${index}" aria-label="Retirer ${i.nom} du panier">Retirer ×</button></div>`).join("");document.querySelector("#cart-total").textContent=money(cart.reduce((s,i)=>s+i.prix*(i.quantite||1),0))}
document.querySelector("#cart-items").addEventListener("click",e=>{const button=e.target.closest("[data-cart-action]");if(!button)return;const index=Number(button.dataset.index),cart=readCart(),item=cart[index];if(!item)return;const action=button.dataset.cartAction;if(action==="remove")cart.splice(index,1);else if(action==="plus")item.quantite=(Number(item.quantite)||1)+1;else if(action==="minus"){item.quantite=(Number(item.quantite)||1)-1;if(item.quantite<=0)cart.splice(index,1)}saveCart(cart)});
function closeCart(){document.body.classList.remove("cart-open");document.querySelector("#cart-drawer").setAttribute("aria-hidden","true")}
grid.addEventListener("click",e=>{const add=e.target.closest("[data-add]"),view=e.target.closest("[data-product]");if(add){addProduct(PRODUCTS.find(p=>p.id===add.dataset.add));document.body.classList.add("cart-open");document.querySelector("#cart-drawer").setAttribute("aria-hidden","false")}else if(view)openProduct(view.dataset.product)});
document.querySelectorAll(".filter").forEach(b=>b.addEventListener("click",()=>{activeFilter=b.dataset.filter;document.querySelectorAll(".filter").forEach(x=>x.classList.toggle("active",x===b));document.querySelectorAll(".ax-category-check").forEach(x=>x.checked=x.value===activeFilter);renderProducts()}));
const searchInput=document.querySelector("#ax-product-search");if(searchInput)searchInput.addEventListener("input",()=>{searchTerm=searchInput.value.trim().toLocaleLowerCase("fr");renderProducts()});
const sortSelect=document.querySelector("#ax-product-sort");if(sortSelect)sortSelect.addEventListener("change",()=>{sortMode=sortSelect.value;renderProducts()});
document.querySelectorAll(".ax-category-check").forEach(x=>x.addEventListener("change",()=>{activeFilter=x.checked?x.value:"all";document.querySelectorAll(".filter").forEach(b=>b.classList.toggle("active",b.dataset.filter===activeFilter));document.querySelectorAll(".ax-category-check").forEach(y=>y.checked=y.value===activeFilter);renderProducts()}));
const resetFilters=document.querySelector("#ax-reset-filters");if(resetFilters)resetFilters.addEventListener("click",()=>{activeFilter="all";searchTerm="";sortMode="featured";if(searchInput)searchInput.value="";if(sortSelect)sortSelect.value="featured";document.querySelectorAll(".ax-category-check").forEach(x=>x.checked=false);document.querySelectorAll(".filter").forEach(b=>b.classList.toggle("active",b.dataset.filter==="all"));renderProducts()});

document.querySelector("#modal-thumbs").addEventListener("click",e=>{const button=e.target.closest("[data-image-index]");if(!button||!activeProduct)return;const index=Number(button.dataset.imageIndex),image=document.querySelector("#modal-image");image.src=activeProduct.images[index];document.querySelectorAll(".modal-thumb").forEach((b,i)=>b.classList.toggle("active",i===index))});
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

document.querySelector("#year").textContent=new Date().getFullYear();renderProducts();renderCart();

// Synchronisation directe du catalogue depuis l'API, dans le même script que la boutique.
(async function syncAnduXaraCatalog(){
 const endpoint=API_BASE+"/api/catalog";
 function decodeCatalogDescription(raw){
  const value=String(raw||"");
  const start=value.lastIndexOf("[[AXMETA:");
  if(start<0||!value.endsWith("]]"))return{description:value,meta:{}};
  try{return{description:value.slice(0,start).trim(),meta:JSON.parse(value.slice(start+9,-2))};}
  catch(error){console.error("Métadonnées catalogue invalides",error);return{description:value.slice(0,start).trim(),meta:{}};}
 }
 function makeSlug(value){
  return String(value||"produit").toLowerCase().normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
 }
 async function refreshCatalog(){
  try{
   const response=await fetch(endpoint+"?v="+Date.now(),{cache:"no-store",mode:"cors",credentials:"omit"});
   if(!response.ok)throw new Error("Catalogue HTTP "+response.status);
   const payload=await response.json();
   if(!Array.isArray(payload.products))throw new Error("Format de catalogue inattendu");
   const rows=payload.products.filter(row=>Number(row.active)!==0);
   const next=rows.map(row=>{
    const decoded=decodeCatalogDescription(row.description);
    const meta=decoded.meta||{};
    const slug=makeSlug(row.sku||row.name);
    const productId=slug||("produit-"+row.id);
    PRODUCT_IDS[productId]=Number(row.id);
    return{
     id:productId,
     seoSlug:({1:"azawad-bleu",2:"sahel-beige",3:"tagant-gris",4:"tichitt-noir",9:"t-shirt-noir",10:"t-shirt-blanc",11:"capuchon",12:"t-shirt-culture",13:"polo-bleu",14:"pull-noir",15:"jogging-gris",16:"pull-tagant-gris",17:"casquette-premium",18:"sweat",19:"short-noir",20:"ensemble-jogging",21:"ensemble-short"})[Number(row.id)]||null,
     name:String(meta.display_name||row.name||"Produit ANDU-XARA"),
     catalogName:String(row.name||meta.display_name||"Produit ANDU-XARA"),
     category:String(meta.category||"tshirts"),
     price:Number(row.price_mru)||0,
     description:decoded.description||"",
     images:(Array.isArray(meta.color_variants)?meta.color_variants.flatMap(v=>Array.isArray(v.images)?v.images:[]):[]).length?meta.color_variants.flatMap(v=>Array.isArray(v.images)?v.images:[]):[meta.image_url||"images/catalogue/tshirt-blanc.svg",...(Array.isArray(meta.extra_images)?meta.extra_images:[])],
     photoColors:Array.isArray(meta.color_variants)?meta.color_variants.flatMap(v=>(Array.isArray(v.images)?v.images:[]).map(()=>String(v.color||""))):[],
     colors:Array.isArray(meta.color_variants)?meta.color_variants.filter(v=>Array.isArray(v.images)&&v.images.length).map(v=>String(v.color||"")):[],
     sizes:Array.isArray(meta.sizes)&&meta.sizes.length?meta.sizes:["S","M","L","XL"],
     stock:Number(row.stock)||0,
     catalogId:Number(row.id),
     createdAt:row.created_at||null
    };
   });
   if(next.length){
    PRODUCTS.splice(0,PRODUCTS.length,...next);
    catalogReady=true;
    renderProducts();
    console.info("ANDU-XARA : "+next.length+" produits chargés depuis le catalogue.");
   }else{
    console.warn("ANDU-XARA : l'API a répondu, mais aucun produit actif n'est enregistré.");
   }
  }catch(error){
   console.error("ANDU-XARA : chargement du catalogue impossible.",error);
  }
 }
 await refreshCatalog();
 // Nouvelle tentative courte si le réseau ou le Worker répond tardivement au premier chargement.
 window.setTimeout(refreshCatalog,2500);
 window.setTimeout(refreshCatalog,8000);
 window.setInterval(refreshCatalog,15000);
 document.addEventListener("visibilitychange",()=>{if(!document.hidden)refreshCatalog();});
 window.addEventListener("online",refreshCatalog);
})();

