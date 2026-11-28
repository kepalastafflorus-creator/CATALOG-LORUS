(() => {
  "use strict";

  const cfg = window.LORUS_CONFIG || {};
  const $ = (id) => document.getElementById(id);
  const state = { products: [], filtered: [] };
  const currency = new Intl.NumberFormat("id-ID", {
    style: "currency", currency: cfg.CURRENCY || "IDR",
    maximumFractionDigits: 0
  });

  const apiReady = cfg.API_URL &&
    !cfg.API_URL.includes("https://script.google.com/macros/s/AKfycbyw-rYxhU-VXFuxGqfGLK1MDvlmhs898zb37965j6U7XcKRSezJwrYeJqVG3tosV3Qh/exec") &&
    /^https:\/\/script\.google\.com\//.test(cfg.API_URL);

  function safeText(value) {
    return String(value ?? "").trim();
  }
  function safeUrl(value) {
    const valueText = safeText(value);
    try {
      const url = new URL(valueText);
      return ["https:", "http:"].includes(url.protocol) ? url.href : "";
    } catch (_) { return ""; }
  }
  function isAvailable(product) {
    const stock = Number(String(product.Stok ?? "0").replace(/[^\d-]/g, "")) || 0;
    return stock > 0;
  }
  function formatPrice(value) {
    const numeric = Number(String(value ?? "0").replace(/[^\d-]/g, "")) || 0;
    return currency.format(numeric);
  }
  function whatsappUrl(product) {
    const number = safeText(cfg.WHATSAPP_NUMBER).replace(/\D/g, "");
    const name = safeText(product["Nama Produk"]);
    const code = safeText(product.Kode);
    const message = `Halo LORUS, saya ingin bertanya/memesan produk ${name}${code ? " (Kode: " + code + ")" : ""}. Apakah masih tersedia?`;
    return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
  }
  function setWhatsAppLinks() {
    const number = safeText(cfg.WHATSAPP_NUMBER).replace(/\D/g, "");
    const url = number ? `https://wa.me/${number}?text=${encodeURIComponent("Halo LORUS, saya ingin bertanya tentang produk.")}` : "#";
    $("headerWhatsApp").href = url;
    $("bottomWhatsApp").href = url;
  }
  function jsonpRequest(url) {
    return new Promise((resolve, reject) => {
      const callback = "__lorusProducts_" + Date.now() + "_" + Math.random().toString(36).slice(2);
      const script = document.createElement("script");
      const timeout = setTimeout(() => finish(new Error("Waktu koneksi habis. Coba muat ulang halaman.")), 20000);
      function finish(error, data) {
        clearTimeout(timeout);
        delete window[callback];
        script.remove();
        error ? reject(error) : resolve(data);
      }
      window[callback] = data => finish(null, data);
      script.onerror = () => finish(new Error("Tidak dapat mengambil data. Periksa URL Web App dan izin aksesnya."));
      script.src = url + (url.includes("?") ? "&" : "?") + "callback=" + callback;
      document.body.appendChild(script);
    });
  }
  function loadProducts() {
    if (!apiReady) {
      $("statusMessage").textContent = "Hubungkan website ke Google Sheets: isi API_URL pada file config.js.";
      $("statusMessage").classList.add("error");
      $("productCount").textContent = "Belum terhubung";
      return;
    }
    jsonpRequest(cfg.API_URL).then(data => {
      if (!Array.isArray(data)) throw new Error("Format data dari Google Sheets tidak sesuai.");
      state.products = data.filter(p => safeText(p.Status).toUpperCase() === "AKTIF");
      populateFilters();
      applyFilters();
      $("statusMessage").hidden = true;
    }).catch(error => {
      $("statusMessage").textContent = error.message;
      $("statusMessage").classList.add("error");
      $("productCount").textContent = "Gagal memuat";
    });
  }
  function populateFilters() {
    const categories = [...new Set(state.products.map(p => safeText(p.Kategori)).filter(Boolean))].sort();
    const brands = [...new Set(state.products.map(p => safeText(p.Brand)).filter(Boolean))].sort();
    fillSelect($("categoryFilter"), categories, "Semua kategori");
    fillSelect($("brandFilter"), brands, "Semua merek");
  }
  function fillSelect(select, values, firstLabel) {
    select.innerHTML = "";
    const first = document.createElement("option");
    first.value = ""; first.textContent = firstLabel; select.appendChild(first);
    values.forEach(value => {
      const option = document.createElement("option");
      option.value = value; option.textContent = value; select.appendChild(option);
    });
  }
  function applyFilters() {
    const query = safeText($("searchInput").value).toLowerCase();
    const category = $("categoryFilter").value;
    const brand = $("brandFilter").value;
    const stock = $("stockFilter").value;
    state.filtered = state.products.filter(p => {
      const haystack = [p.Kode, p["Nama Produk"], p.Brand, p.Kategori, p.Deskripsi].map(safeText).join(" ").toLowerCase();
      return (!query || haystack.includes(query)) &&
        (!category || safeText(p.Kategori) === category) &&
        (!brand || safeText(p.Brand) === brand) &&
        (!stock || (stock === "available" ? isAvailable(p) : !isAvailable(p)));
    });
    renderProducts();
  }
  function renderProducts() {
    const grid = $("productsGrid");
    grid.innerHTML = "";
    $("productCount").textContent = `${state.filtered.length} produk ditampilkan`;
    $("emptyState").hidden = state.filtered.length !== 0;
    if (!state.filtered.length) return;

    state.filtered.forEach(product => {
      const card = document.createElement("article");
      card.className = "product-card";
      const imageWrap = document.createElement("div");
      imageWrap.className = "product-image-wrap";
      const imageUrl = safeUrl(product.Foto);
      if (imageUrl) {
        const img = document.createElement("img");
        img.className = "product-image";
        img.src = imageUrl; img.alt = safeText(product["Nama Produk"]);
        img.loading = "lazy";
        img.onerror = () => { img.remove(); imageWrap.insertAdjacentHTML("beforeend", '<span class="image-placeholder" aria-hidden="true">▧</span>'); };
        imageWrap.appendChild(img);
      } else {
        const placeholder = document.createElement("span");
        placeholder.className = "image-placeholder";
        placeholder.textContent = "▧";
        imageWrap.appendChild(placeholder);
      }
      const stock = document.createElement("span");
      stock.className = "stock-badge" + (isAvailable(product) ? "" : " out");
      stock.textContent = isAvailable(product) ? "Stok tersedia" : "Stok habis";
      imageWrap.appendChild(stock);

      const info = document.createElement("div");
      info.className = "product-info";
      info.innerHTML = `<div class="product-category"></div><h3 class="product-name"></h3><p class="product-brand"></p><p class="product-price"></p>`;
      info.querySelector(".product-category").textContent = safeText(product.Kategori) || "Produk";
      info.querySelector(".product-name").textContent = safeText(product["Nama Produk"]);
      info.querySelector(".product-brand").textContent = safeText(product.Brand) || "LORUS";
      info.querySelector(".product-price").textContent = formatPrice(product.Harga);

      const actions = document.createElement("div");
      actions.className = "card-actions";
      const detail = document.createElement("button");
      detail.className = "small-button"; detail.textContent = "Detail";
      detail.addEventListener("click", () => showDetail(product));
      const order = document.createElement("a");
      order.className = "small-button solid"; order.textContent = "Pesan";
      order.href = whatsappUrl(product); order.target = "_blank"; order.rel = "noopener";
      if (!isAvailable(product)) { order.setAttribute("aria-disabled", "true"); order.style.pointerEvents = "none"; order.style.opacity = ".45"; }
      actions.append(detail, order); info.appendChild(actions);
      card.append(imageWrap, info); grid.appendChild(card);
    });
  }
  function showDetail(product) {
    const content = $("dialogContent");
    content.innerHTML = "";
    const layout = document.createElement("div"); layout.className = "detail-layout";
    const imageBox = document.createElement("div"); imageBox.className = "detail-image";
    const imageUrl = safeUrl(product.Foto);
    if (imageUrl) {
      const img = document.createElement("img"); img.src = imageUrl; img.alt = safeText(product["Nama Produk"]); imageBox.appendChild(img);
    } else { imageBox.textContent = "▧"; imageBox.style.fontSize = "55px"; imageBox.style.color = "#bbb"; }
    const copy = document.createElement("div"); copy.className = "detail-copy";
    const category = document.createElement("p"); category.className = "product-category"; category.textContent = safeText(product.Kategori);
    const name = document.createElement("h2"); name.textContent = safeText(product["Nama Produk"]);
    const price = document.createElement("p"); price.className = "product-price"; price.textContent = formatPrice(product.Harga);
    const desc = document.createElement("p"); desc.className = "detail-description"; desc.textContent = safeText(product.Deskripsi) || "Belum ada deskripsi produk.";
    const meta = document.createElement("div"); meta.className = "detail-meta";
    meta.textContent = `Kode: ${safeText(product.Kode) || "-"}\nMerek: ${safeText(product.Brand) || "-"}\nStok: ${safeText(product.Stok) || "0"} unit\nStatus: ${isAvailable(product) ? "Tersedia" : "Habis"}`;
    const order = document.createElement("a"); order.className = "primary-button"; order.textContent = "Pesan via WhatsApp ↗";
    order.href = whatsappUrl(product); order.target = "_blank"; order.rel = "noopener";
    if (!isAvailable(product)) { order.textContent = "Stok sedang habis"; order.removeAttribute("href"); order.style.opacity = ".5"; }
    copy.append(category, name, price, desc, meta, order);
    layout.append(imageBox, copy); content.appendChild(layout);
    $("productDialog").showModal();
  }
  function resetFilters() {
    $("searchInput").value = ""; $("categoryFilter").value = "";
    $("brandFilter").value = ""; $("stockFilter").value = ""; applyFilters();
  }

  $("searchInput").addEventListener("input", applyFilters);
  ["categoryFilter", "brandFilter", "stockFilter"].forEach(id => $(id).addEventListener("change", applyFilters));
  $("resetFilters").addEventListener("click", resetFilters);
  $("closeDialog").addEventListener("click", () => $("productDialog").close());
  $("productDialog").addEventListener("click", event => {
    if (event.target === $("productDialog")) $("productDialog").close();
  });
  $("year").textContent = new Date().getFullYear();
  setWhatsAppLinks();
  loadProducts();
})();
