(() => {
 const message=document.querySelector("#orders-message"),list=document.querySelector("#orders-list");
 const labels={pending:"En attente de confirmation",confirmed:"Confirmée",preparing:"En préparation",shipped:"Expédiée",delivered:"Livrée",cancelled:"Annulée"};
 const safe=(value)=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const money=n=>new Intl.NumberFormat("fr-FR").format(Number(n)||0)+" MRU";
 const date=value=>{try{const d=value&&typeof value.toDate==="function"?value.toDate():new Date(value);return Number.isNaN(d.getTime())?"Date non précisée":d.toLocaleDateString("fr-FR")}catch{return"Date non précisée"}};
 document.querySelector("#year").textContent=new Date().getFullYear();
 auth.onAuthStateChanged(async user=>{
  list.replaceChildren();
  if(!user){message.textContent="Connectez-vous pour consulter vos commandes.";const a=document.createElement("a");a.href="compte.html";a.textContent="Accéder à mon compte";message.append(" ",a);return;}
  message.textContent="Chargement de vos commandes…";
  try{
   // Only records explicitly linked to this authenticated UID are queried.
   const snap=await db.collection("commandes").where("userId","==",user.uid).get();
   if(snap.empty){message.textContent="Aucune commande associée à ce compte pour le moment.";return;}
   const docs=snap.docs.map(doc=>({id:doc.id,...doc.data()}));
   docs.sort((a,b)=>{const ta=a.createdAt&&a.createdAt.toDate?a.createdAt.toDate().getTime():new Date(a.createdAt||0).getTime();const tb=b.createdAt&&b.createdAt.toDate?b.createdAt.toDate().getTime():new Date(b.createdAt||0).getTime();return tb-ta;});
   message.textContent=docs.length+" commande(s) retrouvée(s).";
   docs.forEach(order=>{
    const card=document.createElement("article");card.className="order-card";
    const left=document.createElement("div");
    const ref=document.createElement("strong");ref.textContent=order.reference||("Commande "+order.id.slice(0,8));
    const meta=document.createElement("p");meta.className="order-meta";meta.textContent=date(order.createdAt)+" · "+money(order.total);
    const items=document.createElement("p");items.className="order-items";
    items.textContent=(Array.isArray(order.items)?order.items:[]).map(item=>(item.nom||item.name||"Article")+" × "+(Number(item.quantite)||1)+(item.taille?" · "+item.taille:"")).join(" | ")||"Détail des articles indisponible";
    left.append(ref,meta,items);
    const status=document.createElement("span");status.className="order-status";status.textContent=labels[order.status]||"Statut non renseigné";
    card.append(left,status);list.append(card);
   });
  }catch(error){
   message.classList.add("error");
   message.textContent="Impossible de charger les commandes. L'accès Firestore a été refusé ou nécessite une règle de sécurité adaptée. Aucune donnée d'un autre client n'est affichée.";
  }
 });
})();