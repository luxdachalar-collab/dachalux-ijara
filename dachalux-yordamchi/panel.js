// DachaLux yordamchi — bitta panel: OLX | Joymee | Facebook | FB Reels bo'limlari.
// Hech qachon "Опубликовать" / "Tayyor" / "Post" tugmasini bosmaydi: buni foydalanuvchi o'zi qiladi.
(() => {
  const DLX = window.DLX;
  if (!DLX || DLX.started) return;
  DLX.started = true;

  const ORDER = ["olx", "joymee", "fb", "fbr"];
  const sites = ORDER.map((k) => DLX.sites.find((s) => s.key === k)).filter(Boolean);
  // Bir saytda bir nechta bo'lim bo'lishi mumkin (Facebook va FB Reels): forma sahifasi mos kelgani tanlanadi
  const onHost = (s) => s.host.test(location.hostname);
  const hereAll = sites.filter(onHost);
  const here = hereAll.find((s) => s.prefer && s.prefer()) || hereAll[0];
  if (!here) return;

  const PENDING = "dlxPending";
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const store = typeof chrome !== "undefined" && chrome.storage ? chrome.storage.local : null;
  const getPending = () => new Promise((r) => (store ? store.get(PENDING, (o) => r(o?.[PENDING] || null)) : r(null)));
  const setPending = (v) => new Promise((r) => (store ? store.set({ [PENDING]: v }, r) : r()));
  const clearPending = () => new Promise((r) => (store ? store.remove(PENDING, r) : r()));
  const fmt = (n) => Number(n || 0).toLocaleString("ru-RU");
  const priceText = (e) => (e.narx_ish_kuni ? (e.valyuta === "USD" ? `${fmt(e.narx_ish_kuni)} $` : `${fmt(e.narx_ish_kuni)} so'm`) : "Narx kelishuv asosida");

  // Shadow DOM: saytning o'z CSS'i panelni buzmasligi uchun
  const host = document.createElement("div");
  host.id = "dachalux-yordamchi";
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `
    <style>
      :host{all:initial}
      .wrap{position:fixed;right:16px;bottom:16px;z-index:2147483647;width:350px;font:13px/1.4 system-ui,sans-serif;color:#e8f1fa}
      .box{background:#081522;border:1px solid #26394C;border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.35);overflow:hidden}
      .hd{display:flex;align-items:center;gap:8px;padding:10px 12px;background:#101E2D;cursor:pointer;user-select:none}
      .hd b{flex:1} .hd b span{color:#D4A94F}
      .tabs{display:flex;gap:4px;padding:8px 10px 0;background:#101E2D;border-top:1px solid #26394C}
      .tab{flex:1;background:transparent;color:#8aa3ba;border:1px solid #26394C;border-bottom:0;border-radius:8px 8px 0 0;padding:6px 4px;font:600 12px system-ui,sans-serif;cursor:pointer}
      .tab.on{background:#081522;color:#D4A94F;border-color:#D4A94F}
      .tab i{font-style:normal;color:#7fd18b;font-size:10px;margin-left:3px}
      .bd{padding:10px 12px;max-height:58vh;overflow:auto}
      .note{font-size:11px;color:#8aa3ba;margin-bottom:6px}
      .it{display:flex;gap:8px;align-items:center;padding:6px;border:1px solid #26394C;border-radius:10px;margin-bottom:6px;background:#142536}
      .it img{width:48px;height:48px;object-fit:cover;border-radius:8px;background:#26394C;flex:none}
      .it .tx{flex:1;min-width:0}
      .it small{color:#8aa3ba;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .it em{color:#7fd18b;font-style:normal;font-size:11px;display:block}
      .bt{display:flex;flex-direction:column;gap:4px;flex:none}
      button.a{background:#D4A94F;color:#1a1204;border:0;border-radius:8px;padding:6px 10px;font:600 13px system-ui,sans-serif;cursor:pointer}
      button.a.s{background:#26394C;color:#e8f1fa;font-weight:500;font-size:11px;padding:4px 8px}
      button:disabled{opacity:.5}
      button.r{background:#D4A94F;border:0;border-radius:8px;padding:4px 8px;cursor:pointer}
      .log{white-space:pre-wrap;font-size:12px;color:#b9cde0;margin-top:8px;border-top:1px solid #26394C;padding-top:8px}
      .log:empty{display:none}
      .wrap.min{width:auto} .wrap.min .tabs,.wrap.min .bd{display:none}
    </style>
    <div class="wrap"><div class="box">
      <div class="hd"><b>DACHA<span>LUX</span> yordamchi</b><button class="r" data-r title="Yangilash">↻</button><span data-t>▾</span></div>
      <div class="tabs" data-tabs></div>
      <div class="bd"><div class="note" data-note></div><div data-list>Yuklanmoqda…</div><div class="log" data-log></div></div>
    </div></div>`;
  document.body.appendChild(host);
  const $ = (s) => root.querySelector(s);
  const wrap = $(".wrap"), list = $("[data-list]"), logEl = $("[data-log]"), note = $("[data-note]"), tabsEl = $("[data-tabs]");
  const log = (m) => { logEl.textContent += m + "\n"; logEl.scrollTop = 1e9; };

  // Yig'ish / ochish (har sayt o'zi eslab qoladi)
  const MIN = "dlxMin";
  const setMin = (v) => { wrap.classList.toggle("min", v); $("[data-t]").textContent = v ? "▴" : "▾"; localStorage.setItem(MIN, v ? "1" : "0"); };
  setMin(localStorage.getItem(MIN) === "1");
  $(".hd").addEventListener("click", (ev) => { if (!ev.target.closest("[data-r]")) setMin(!wrap.classList.contains("min")); });
  $("[data-r]").addEventListener("click", () => load(true));

  let items = [];
  let active = here;
  let busy = false;

  function drawTabs() {
    tabsEl.innerHTML = "";
    for (const s of sites) {
      const b = document.createElement("button");
      b.className = "tab" + (s === active ? " on" : "");
      b.textContent = s.name;
      if (onHost(s)) { const i = document.createElement("i"); i.textContent = "●"; i.title = "Hozirgi sayt"; b.appendChild(i); }
      b.addEventListener("click", () => { active = s; drawTabs(); drawList(); });
      tabsEl.appendChild(b);
    }
  }

  async function runAction(site, e, act, btn) {
    if (busy) return;
    // Boshqa sayt bo'limi: o'sha saytni yangi oynada ochadi, u yerda o'zi to'ldiradi
    if (!onHost(site) && !act.here) {
      await setPending({ key: site.key, id: e.id, act: site.actions.indexOf(act), t: Date.now() });
      window.open(site.formUrl, "_blank");
      log(`↗️ ${site.name} yangi oynada ochildi. To'ldirish o'sha yerda boshlanadi.`);
      return;
    }
    // Shu sayt, lekin forma sahifasi emas: forma sahifasiga o'tib, davom etadi
    if (!act.here && !site.onForm()) {
      await setPending({ key: site.key, id: e.id, act: site.actions.indexOf(act), t: Date.now() });
      location.href = site.formUrl;
      return;
    }
    busy = true;
    if (btn) btn.disabled = true;
    if (!act.here) logEl.textContent = "";
    try { await act.run(e, log); } catch (err) { log("❌ Xato: " + err.message); }
    if (btn) btn.disabled = false;
    busy = false;
    drawNote();
    const em = root.querySelector(`[data-id="${e.id}"] em`);
    if (em && site.badge) em.textContent = site.badge(e);
  }

  function drawNote() {
    const parts = [];
    if (!onHost(active)) parts.push(`Bosilganda ${active.name} yangi oynada ochiladi (${active.formHint}).`);
    if (active.note) parts.push(active.note());
    note.textContent = parts.join(" ");
  }

  function drawList() {
    drawNote();
    const site = active;
    const arr = items.filter((e) => !site.filter || site.filter(e));
    if (!arr.length) { list.textContent = site.empty || "Faol dacha yo'q. Botda dacha qo'shing."; return; }
    list.innerHTML = "";
    for (const e of arr) {
      const d = document.createElement("div");
      d.className = "it";
      d.dataset.id = e.id;
      d.innerHTML = `<img alt=""><div class="tx"><b></b><small></small><em></em></div><div class="bt"></div>`;
      const img = e.muqova || e.kichik || e.rasmlar?.[0];
      if (img) d.querySelector("img").src = img;
      d.querySelector("b").textContent = (e.nomi || "Dacha") + " · " + priceText(e);
      d.querySelector("small").textContent = [e.hudud, e.manzil, (e.rasmlar || []).length + " rasm"].filter(Boolean).join(", ");
      if (site.badge) d.querySelector("em").textContent = site.badge(e);
      const bt = d.querySelector(".bt");
      for (const act of site.actions) {
        const b = document.createElement("button");
        b.className = "a" + (act.small ? " s" : "");
        b.textContent = act.label;
        b.addEventListener("click", () => runAction(site, e, act, b));
        bt.appendChild(b);
      }
      list.appendChild(d);
    }
  }

  async function load(manual) {
    list.textContent = "Yuklanmoqda…";
    try {
      const j = await (await fetch(DLX.API)).json();
      items = j.items || [];
      drawList();
    } catch (err) { list.textContent = "API bilan aloqa yo'q: " + err.message; return; }
    if (manual) return;
    // Boshqa sahifadan/saytdan bosilgan bo'lsa: shu yerda davom etadi
    const p = await getPending();
    const ps = p && hereAll.find((s) => s.key === p.key);
    if (!ps || Date.now() - p.t > 3 * 60 * 1000) return;
    if (!ps.onForm()) return;
    await clearPending();
    const e = items.find((x) => String(x.id) === String(p.id));
    const act = ps.actions[p.act] || ps.actions[0];
    if (!e) { log("⚠️ Dacha topilmadi"); return; }
    setMin(false);
    if (active !== ps) { active = ps; drawTabs(); drawList(); }
    await sleep(1500); // sahifa to'liq chizilishini kutish
    runAction(ps, e, act, null);
  }

  drawTabs();
  load(false);
})();
