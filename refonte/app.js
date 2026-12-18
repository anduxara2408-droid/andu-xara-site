const PRODUCTS=[
{id:"azawad-bleu",name:"Azawad Bleu",category:"ensembles",price:600,description:"La pièce bleue signature. Une silhouette confortable et affirmée, relevée par le caractère de sa couleur.",images:["../images/produits/pull-bleu-01.jpg","../images/produits/pull-bleu-02.jpg","../images/produits/pull-bleu-03.jpg","../images/accueil/Bleu-broderie.JPEG"]},
{id:"sahel-beige",name:"Sahel Beige",category:"ensembles",price:600,description:"Une nuance naturelle et une allure intemporelle, inspirées par les tons du Sahel.",images:["../images/produits/pull-beige-01.jpg","../images/produits/pull-beige-02.jpg","../images/second/beige-tshirt.jpeg"]},
{id:"tagant-gris",name:"Tagant Gris",category:"ensembles",price:600,description:"Un essentiel gris, sobre et polyvalent, pensé pour accompagner le quotidien.",images:["../images/produits/pull-gris-01.jpg","../images/produits/pull-gris-02.jpg","../images/second/Tagant--noir.jpeg"]},
{id:"tichitt-noir",name:"Tichitt Noir",category:"ensembles",price:600,description:"Le noir intemporel revisité dans une pièce au caractère affirmé.",images:["../images/produits/pull-noir-01.jpg","../images/produits/pull-noir-02.jpg","../images/produits/pull-noir-03.jpg","../images/second/Tichitt-Noir.jpeg"]},
{id:"ouadane-noir",name:"Ouadane Noir",category:"tshirts",price:400,description:"Le t-shirt noir essentiel : une pièce simple, expressive et facile à porter.",images:["../images/second/Ouadane-Noir-1.jpeg","../images/second/Ouadane-Noir-2.jpeg","../images/second/Ouadane-Noir-3.jpeg","../images/produits/tshirt-noir-01.png"]}
];
const money=n=>new Intl.NumberFormat("fr-FR").format(n)+" MRU";
const grid=document.querySelector("#product-grid"),cartCount=document.querySelector("#cart-count");let activeProduct=null;
const readCart=()=>{try{return JSON.parse(localStorage.getItem("panier")||"[]")}catch{return[]}};
const saveCart=cart=>{localStorage.setItem("panier",JSON.stringify(cart));renderCart()};
function renderProducts(filter="all"){const list=filter==="all"?PRODUCTS:PRODUCTS.filter(p=>p.category===filter);grid.innerHTML=list.map((p,i)=>`<article class="product-card"><div class="product-image" data-product="${p.id}"><img src="${p.images[0]}" alt="${p.name}" loading="lazy"><span class="product-tag">${p.category==="tshirts"?"T-SHIRT":"ENSEMBLE"}</span><span class="product-number">0${i+1}</span></div><div class="product-meta"><div><h3>${p.name}</h3><p>TAILLES S · M · L · XL</p></div><span class="product-price">${money(p.price)}</span></div><div class="product-actions"><button data-product="${p.id}">Découvrir la pièce ↗</button><button data-add="${p.id}">Ajouter +</button></div></article>`).join("")}
function openProduct(id){activeProduct=PRODUCTS.find(p=>p.id===id);if(!activeProduct)return;const image=document.querySelector("#modal-image");image.src=activeProduct.images[0];image.alt=activeProduct.name;document.querySelector("#modal-title").textContent=activeProduct.name;document.querySelector("#modal-description").textContent=activeProduct.description;document.querySelector("#modal-price").textContent=money(activeProduct.price);document.querySelector("#modal-thumbs").innerHTML=activeProduct.images.map((src,i)=>`<button class="${i===0?"active":""}" data-thumb="${i}" aria-label="Voir photo ${i+1}"><img src="${src}" alt=""></button>`).join("");document.body.classList.add("modal-open");document.querySelector("#product-modal").setAttribute("aria-hidden","false")}
function addProduct(p,size="M"){if(!p)return;const cart=readCart(),item=cart.find(i=>i.id===p.id&&i.taille===size);if(item)item.quantite=(item.quantite||1)+1;else cart.push({id:p.id,nom:p.name,prix:p.price,taille:size,quantite:1,image:p.images[0]});saveCart(cart)}
function renderCart(){const cart=readCart();cartCount.textContent=cart.reduce((s,i)=>s+(Number(i.quantite)||1),0);const target=document.querySelector("#cart-items");if(!cart.length)target.innerHTML='<p class="empty-cart">Votre panier est encore vide.</p>';else target.innerHTML=cart.map(i=>`<div class="cart-line"><img src="${i.image}" alt=""><div><strong>${i.nom}</strong><small>Taille : ${i.taille||"—"} · Quantité : ${i.quantite||1}</small><small>${money(i.prix*(i.quantite||1))}</small></div></div>`).join("");document.querySelector("#cart-total").textContent=money(cart.reduce((s,i)=>s+i.prix*(i.quantite||1),0))}
function closeCart(){document.body.classList.remove("cart-open");document.querySelector("#cart-drawer").setAttribute("aria-hidden","true")}
grid.addEventListener("click",e=>{const add=e.target.closest("[data-add]"),view=e.target.closest("[data-product]");if(add){addProduct(PRODUCTS.find(p=>p.id===add.dataset.add));document.body.classList.add("cart-open");document.querySelector("#cart-drawer").setAttribute("aria-hidden","false")}else if(view)openProduct(view.dataset.product)});
document.querySelectorAll(".filter").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll(".filter").forEach(x=>x.classList.toggle("active",x===b));renderProducts(b.dataset.filter)}));
document.querySelector("#modal-thumbs").addEventListener("click",e=>{const b=e.target.closest("[data-thumb]");if(!b||!activeProduct)return;const n=Number(b.dataset.thumb);document.querySelector("#modal-image").src=activeProduct.images[n];document.querySelectorAll("[data-thumb]").forEach(x=>x.classList.toggle("active",x===b))});
document.querySelector("#modal-add").addEventListener("click",()=>{if(activeProduct){addProduct(activeProduct,document.querySelector("#modal-size").value);document.body.classList.remove("modal-open");document.body.classList.add("cart-open");document.querySelector("#cart-drawer").setAttribute("aria-hidden","false")}});
document.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",()=>document.body.classList.remove("modal-open")));
document.querySelector(".cart-trigger").addEventListener("click",()=>{document.body.classList.add("cart-open");document.querySelector("#cart-drawer").setAttribute("aria-hidden","false")});
document.querySelector("#cart-close").addEventListener("click",closeCart);document.querySelector("#cart-backdrop").addEventListener("click",closeCart);
document.querySelector(".menu-toggle").addEventListener("click",e=>{const nav=document.querySelector(".main-nav"),open=nav.classList.toggle("open");e.currentTarget.setAttribute("aria-expanded",String(open))});
document.querySelectorAll(".main-nav a").forEach(a=>a.addEventListener("click",()=>document.querySelector(".main-nav").classList.remove("open")));
document.querySelector("#year").textContent=new Date().getFullYear();renderProducts();renderCart();

// Bascule entre l'affichage mobile et la mise en page ordinateur sur téléphone.
const viewModeButton=document.querySelector("#view-mode-toggle");
const viewportMeta=document.querySelector('meta[name="viewport"]');
function setDesktopView(enabled){
  document.body.classList.toggle("desktop-mode",enabled);
  viewportMeta.setAttribute("content",enabled
    ?"width=1200, initial-scale=0.34, minimum-scale=0.25, maximum-scale=2"
    :"width=device-width, initial-scale=1");
  viewModeButton.innerHTML=enabled?"▣ <span>Version mobile</span>":"▣ <span>Version ordinateur</span>";
  viewModeButton.setAttribute("aria-label",enabled?"Revenir à la version mobile":"Activer la version ordinateur");
  viewModeButton.style.display=enabled?"flex":"";
  try{localStorage.setItem("andu-xara-view-mode",enabled?"desktop":"mobile")}catch(e){}
}
viewModeButton.addEventListener("click",()=>{
  setDesktopView(!document.body.classList.contains("desktop-mode"));
});
try{
  if(localStorage.getItem("andu-xara-view-mode")==="desktop")setDesktopView(true);
}catch(e){}
