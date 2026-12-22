const PRODUCTS=[
{id:"azawad-bleu",name:"Azawad Bleu",category:"ensembles",price:600,description:"La pièce bleue signature. Une silhouette confortable et affirmée, relevée par le caractère de sa couleur.",images:["../images/produits/pull-bleu-01.jpg","../images/produits/pull-bleu-02.jpg","../images/produits/pull-bleu-03.jpg","../images/accueil/Bleu-broderie.JPEG"]},
{id:"sahel-beige",name:"Sahel Beige",category:"ensembles",price:600,description:"Une nuance naturelle et une allure intemporelle, inspirées par les tons du Sahel.",images:["../images/produits/pull-beige-01.jpg","../images/produits/pull-beige-02.jpg","../images/second/beige-tshirt.jpeg"]},
{id:"tagant-gris",name:"Tagant Gris",category:"ensembles",price:600,description:"Un essentiel gris, sobre et polyvalent, pensé pour accompagner le quotidien.",images:["../images/produits/pull-gris-01.jpg","../images/produits/pull-gris-02.jpg","../images/second/Tagant--noir.jpeg"]},
{id:"tichitt-noir",name:"Tichitt Noir",category:"ensembles",price:600,description:"Le noir intemporel revisité dans une pièce au caractère affirmé.",images:["../images/produits/pull-noir-01.jpg","../images/produits/pull-noir-02.jpg","../images/produits/pull-noir-03.jpg","../images/second/Tichitt-Noir.jpeg"]},
{id:"ouadane-noir",name:"Ouadane Noir",category:"tshirts",price:400,description:"Le t-shirt noir essentiel : une pièce simple, expressive et facile à porter.",images:["../images/second/Ouadane-Noir-1.jpeg","../images/second/Ouadane-Noir-2.jpeg","../images/second/Ouadane-Noir-3.jpeg","../images/produits/tshirt-noir-01.png"]}
];
const API_BASE="https://195a45b9-andu-xara-orders-api.anduxara2408.workers.dev";
const PRODUCT_IDS={"azawad-bleu":1,"sahel-beige":2,"tagant-gris":3,"tichitt-noir":4,"ouadane-noir":5};
const money=n=>new Intl.NumberFormat("fr-FR").format(n)+" MRU";
const grid=document.querySelector("#product-grid"),cartCount=document.querySelector("#cart-count");let activeProduct=null;
const readCart=()=>{try{return JSON.parse(localStorage.getItem("panier")||"[]")}catch{return[]}};
const saveCart=cart=>{localStorage.setItem("panier",JSON.stringify(cart));renderCart()};
let visibleProducts=[],photoTimer=null;function stopPhotoRotation(){if(photoTimer){clearInterval(photoTimer);photoTimer=null}}function startPhotoRotation(){stopPhotoRotation();photoTimer=setInterval(()=>{if(document.hidden||document.body.classList.contains("modal-open"))return;grid.querySelectorAll(".product-image[data-product]").forEach(box=>{const p=PRODUCTS.find(item=>item.id===box.dataset.product),img=box.querySelector("img");if(!p||!img||p.images.length<2)return;const next=((Number(box.dataset.photoIndex)||0)+1)%p.images.length;img.classList.add("photo-changing");window.setTimeout(()=>{img.src=p.images[next];img.onload=()=>img.classList.remove("photo-changing");},180);box.dataset.photoIndex=String(next)})},4000)}function renderProducts(filter="all"){visibleProducts=filter==="all"?PRODUCTS:PRODUCTS.filter(p=>p.category===filter);grid.innerHTML=visibleProducts.map(p=>`<article class="product-card"><div class="product-image" data-product="${p.id}" data-photo-index="0"><img src="${p.images[0]}" alt="${p.name}" loading="lazy"><span class="product-tag">${p.category==="tshirts"?"T-SHIRT":"ENSEMBLE"}</span></div><div class="product-meta"><div><h3>${p.name}</h3><p>TAILLES S · M · L · XL</p></div><span class="product-price">${money(p.price)}</span></div><div class="product-actions"><button data-product="${p.id}">Découvrir la pièce ↗</button><button data-add="${p.id}">Ajouter +</button></div></article>`).join("");initScrollReveal();startPhotoRotation()}
function openProduct(id){activeProduct=PRODUCTS.find(p=>p.id===id);if(!activeProduct)return;stopPhotoRotation();const image=document.querySelector("#modal-image"),thumbs=document.querySelector("#modal-thumbs");image.src=activeProduct.images[0];image.alt=activeProduct.name;thumbs.innerHTML=activeProduct.images.map((src,i)=>`<button type="button" class="modal-thumb${i===0?" active":""}" data-image-index="${i}" aria-label="Voir la photo ${i+1} de ${activeProduct.name}"><img src="${src}" alt=""></button>`).join("");document.querySelector("#modal-title").textContent=activeProduct.name;document.querySelector("#modal-description").textContent=activeProduct.description;document.querySelector("#modal-price").textContent=money(activeProduct.price);loadProductReviews(activeProduct);document.body.classList.add("modal-open");document.querySelector("#product-modal").setAttribute("aria-hidden","false")}

async function loadProductReviews(product){
 const section=document.querySelector("#ax-product-reviews"),id=PRODUCT_IDS[product.id];
 if(!id){section.innerHTML="<h3>Avis clients</h3><p>Les avis ne sont pas encore disponibles pour cette pièce.</p>";return;}
 section.innerHTML='<h3>Avis clients</h3><p class="ax-review-loading">Chargement des avis…</p><div class="ax-review-list"></div><form class="ax-review-form"><h4>Partager votre expérience</h4><p class="ax-review-note">Seuls les clients ayant reçu leur commande peuvent publier un avis. Votre avis sera vérifié avant publication.</p><label>Référence de commande<input name="order_reference" required autocomplete="off" placeholder="Ex. AX-2026-0001"></label><label>Téléphone utilisé lors de la commande<input name="phone" required autocomplete="tel" placeholder="+222…"></label><label>Votre note<select name="rating" required><option value="">Choisir une note</option><option value="5">5 — Excellent</option><option value="4">4 — Très bien</option><option value="3">3 — Bien</option><option value="2">2 — Moyen</option><option value="1">1 — Décevant</option></select></label><label>Votre avis<textarea name="review_text" maxlength="1200" required placeholder="Parlez-nous de votre expérience…"></textarea></label><button type="submit">Envoyer mon avis</button><p class="ax-review-feedback" role="status"></p></form>';
 const list=section.querySelector(".ax-review-list"),loading=section.querySelector(".ax-review-loading");
 try{const response=await fetch(API_BASE+"/api/reviews?product_id="+id);if(!response.ok)throw new Error("Chargement indisponible");const data=await response.json();const reviews=Array.isArray(data.reviews)?data.reviews:[];loading.textContent=reviews.length?"Avis publiés":"Aucun avis publié pour le moment.";list.innerHTML=reviews.map(r=>'<article class="ax-review"><strong>'+escapeReview(r.customer_name||"Client")+'</strong><span class="ax-review-stars">'+("★".repeat(Number(r.rating)||0))+("☆".repeat(5-(Number(r.rating)||0)))+'</span><p>'+escapeReview(r.review_text||"")+'</p></article>').join("");}
 catch(error){loading.textContent="Les avis ne peuvent pas être chargés pour le moment.";}
 const form=section.querySelector(".ax-review-form");
 form.addEventListener("submit",async e=>{e.preventDefault();const button=form.querySelector("button"),feedback=form.querySelector(".ax-review-feedback"),fd=new FormData(form);button.disabled=true;feedback.textContent="Envoi en cours…";
 try{const response=await fetch(API_BASE+"/api/reviews",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({product_id:id,order_reference:String(fd.get("order_reference")).trim(),phone:String(fd.get("phone")).trim(),rating:Number(fd.get("rating")),review_text:String(fd.get("review_text")).trim()})});const result=await response.json();if(!response.ok)throw new Error(result.error||"Impossible d'envoyer l’avis.");feedback.textContent="Merci ! Votre avis a été envoyé et sera publié après vérification.";form.reset();}
 catch(error){feedback.textContent=error.message||"Erreur d’envoi. Réessayez plus tard.";}
 finally{button.disabled=false;}
 });
}
function escapeReview(value){return String(value).replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));}
function addProduct(p,size="M"){if(!p)return;const cart=readCart(),item=cart.find(i=>i.id===p.id&&i.taille===size);if(item)item.quantite=(item.quantite||1)+1;else cart.push({id:p.id,nom:p.name,prix:p.price,taille:size,quantite:1,image:p.images[0]});saveCart(cart)}
function renderCart(){const cart=readCart();cartCount.textContent=cart.reduce((s,i)=>s+(Number(i.quantite)||1),0);const target=document.querySelector("#cart-items");if(!cart.length)target.innerHTML='<p class="empty-cart">Votre panier est encore vide.</p>';else target.innerHTML=cart.map((i,index)=>`<div class="cart-line"><img src="${i.image}" alt=""><div class="cart-line-info"><strong>${i.nom}</strong><small>Taille : ${i.taille||"—"}</small><div class="cart-quantity"><button type="button" data-cart-action="minus" data-index="${index}" aria-label="Diminuer la quantité">−</button><span>${i.quantite||1}</span><button type="button" data-cart-action="plus" data-index="${index}" aria-label="Augmenter la quantité">＋</button></div><small class="cart-line-price">${money(i.prix*(i.quantite||1))}</small></div><button type="button" class="cart-remove" data-cart-action="remove" data-index="${index}" aria-label="Retirer ${i.nom} du panier">Retirer ×</button></div>`).join("");document.querySelector("#cart-total").textContent=money(cart.reduce((s,i)=>s+i.prix*(i.quantite||1),0))}
document.querySelector("#cart-items").addEventListener("click",e=>{const button=e.target.closest("[data-cart-action]");if(!button)return;const index=Number(button.dataset.index),cart=readCart(),item=cart[index];if(!item)return;const action=button.dataset.cartAction;if(action==="remove")cart.splice(index,1);else if(action==="plus")item.quantite=(Number(item.quantite)||1)+1;else if(action==="minus"){item.quantite=(Number(item.quantite)||1)-1;if(item.quantite<=0)cart.splice(index,1)}saveCart(cart)});
function closeCart(){document.body.classList.remove("cart-open");document.querySelector("#cart-drawer").setAttribute("aria-hidden","true")}
grid.addEventListener("click",e=>{const add=e.target.closest("[data-add]"),view=e.target.closest("[data-product]");if(add){addProduct(PRODUCTS.find(p=>p.id===add.dataset.add));document.body.classList.add("cart-open");document.querySelector("#cart-drawer").setAttribute("aria-hidden","false")}else if(view)openProduct(view.dataset.product)});
document.querySelectorAll(".filter").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll(".filter").forEach(x=>x.classList.toggle("active",x===b));renderProducts(b.dataset.filter)}));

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

