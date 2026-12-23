(()=> {
  const API = "https://andu-xara-orders-api.anduxara2408.workers.dev";
  const fallback = new Map(PRODUCTS.map(p => [p.name, p]));
  let lastSignature = "";
  let busy = false;

  function unpack(raw) {
    const value = String(raw || "");
    const start = value.lastIndexOf("[[AXMETA:");
    if (start < 0 || !value.endsWith("]]")) return { description: value, meta: {} };
    try {
      return { description: value.slice(0, start).trim(), meta: JSON.parse(value.slice(start + 9, -2)) };
    } catch {
      return { description: value.slice(0, start).trim(), meta: {} };
    }
  }

  function slug(value) {
    return String(value || "produit").toLowerCase()
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  }

  async function refresh() {
    if (busy || !navigator.onLine) return;
    busy = true;
    try {
      const response = await fetch(API + "/api/catalog?updated=" + Date.now(), {
        cache: "no-store",
        mode: "cors",
        credentials: "omit"
      });
      if (!response.ok) throw new Error("HTTP " + response.status);
      const data = await response.json();
      if (!Array.isArray(data.products)) throw new Error("Réponse catalogue invalide");

      const next = data.products.map(row => {
        const old = fallback.get(row.name);
        const decoded = unpack(row.description);
        const meta = decoded.meta || {};
        const image = meta.image_url || old?.images?.[0] || "images/catalogue/tshirt-blanc.svg";
        const product = {
          id: old?.id || slug(row.sku || row.name),
          name: row.name,
          category: meta.category || old?.category || "tshirts",
          price: Number(row.price_mru),
          description: decoded.description || old?.description || "",
          images: [image, ...(Array.isArray(meta.extra_images) ? meta.extra_images : [])],
          sizes: Array.isArray(meta.sizes) && meta.sizes.length ? meta.sizes : ["S", "M", "L", "XL"],
          stock: Number(row.stock),
          catalogId: Number(row.id),
          createdAt: row.created_at || null
        };
        if (typeof PRODUCT_IDS !== "undefined") PRODUCT_IDS[product.id] = Number(row.id);
        return product;
      });

      const signature = JSON.stringify(next.map(p => [p.catalogId, p.name, p.price, p.stock, p.images[0], p.category, p.createdAt]));
      if (signature !== lastSignature) {
        PRODUCTS.splice(0, PRODUCTS.length, ...next);
        lastSignature = signature;
        renderProducts();
      }

      try {
        const settingsResponse = await fetch(API + "/api/site-settings?updated=" + Date.now(), {
          cache: "no-store", mode: "cors", credentials: "omit"
        });
        if (settingsResponse.ok) {
          const settings = await settingsResponse.json();
          const banner = document.querySelector(".ax-collection-banner-image");
          if (banner && settings.hero_image_url) banner.src = settings.hero_image_url;
        }
      } catch (error) {
        console.warn("ANDU-XARA bannière:", error);
      }
    } catch (error) {
      console.error("ANDU-XARA : synchronisation du catalogue impossible.", error);
    } finally {
      busy = false;
    }
  }

  refresh();
  window.setInterval(refresh, 10000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refresh();
  });
  window.addEventListener("online", refresh);
})();