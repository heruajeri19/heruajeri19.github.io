// ============================================================================
//  data-visualize.js — Halaman "Data Visualize" PRMS.
//  TERPISAH dari halaman "Dashboard" (slideshow) yang fungsinya berbeda.
//
//  Basis waktu  : PRODUCTION DATE.
//  Cakupan data : B2C saja (difilter di server, sama seperti tabel utama).
//  Semua chart = SVG ringan buatan sendiri (tanpa library/CDN) + tooltip hover.
//
//  ======================== PERUBAHAN v4 =====================================
//   Status baru "Need ECO" (ungu) ikut tampil di kartu statistik, Global
//   Overview, Status Breakdown, dan Top PIC by Workload.
//
//  ======================== PERUBAHAN v5 =====================================
//   BARU: kartu "GLOBAL OVERVIEW" kini punya pilihan rentang waktu sendiri
//   (All Time / This Week / Next 2 Weeks / Next 1 Month), sebelumnya selalu
//   menghitung seluruh data tanpa bisa difilter.
//
//   Rentangnya INDEPENDEN terhadap Production Trend, Status Breakdown, dan
//   Top PIC — sama seperti ketiga selector yang sudah ada — sehingga masing
//   masing bagian bisa dilihat pada periode yang berbeda secara bersamaan.
//   Default "All Time" agar tampilan awal persis seperti sebelumnya.
// ============================================================================
(function () {
  const $ = (s, r = document) => r.querySelector(s);

  const CAT_COLORS = ["#1f6f8f", "#4b3fd0", "#0f766e", "#b4530a", "#7c3aed", "#2f8fd0", "#1a7f4b", "#e6a500", "#8a919e"];
  const NEEDECO = "#7c3aed";

  let scope = "all";
  let trendRange = "2weeks";
  let statusRange = "all";
  let picRange = "all";
  let kpiRange = "all";        // BARU v5 — rentang kartu Global Overview
  let loaded = false;

  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function nf(n) { return Number(n || 0).toLocaleString("en-US"); }

  const tipEl = () => $("#chartTip");
  function showTip(html, ev) {
    const t = tipEl(); if (!t) return;
    t.innerHTML = html; t.classList.add("show"); moveTip(ev);
  }
  function moveTip(ev) {
    const t = tipEl();
    if (!t || !t.classList.contains("show")) return;
    const pad = 14;
    let x = ev.pageX + pad, y = ev.pageY + pad;
    const w = t.offsetWidth, h = t.offsetHeight;
    if (x + w > window.scrollX + window.innerWidth - 8) x = ev.pageX - w - pad;
    if (y + h > window.scrollY + window.innerHeight - 8) y = ev.pageY - h - pad;
    t.style.left = Math.max(8, x) + "px";
    t.style.top = Math.max(8, y) + "px";
  }
  function hideTip() { const t = tipEl(); if (t) t.classList.remove("show"); }
  function bindTips(root) {
    root.querySelectorAll("[data-tip-html]").forEach((el) => {
      el.addEventListener("mouseenter", (e) => showTip(el.dataset.tipHtml, e));
      el.addEventListener("mousemove", moveTip);
      el.addEventListener("mouseleave", hideTip);
    });
  }

  function barChart(items) {
    if (!items || !items.length) return `<div class="chart-empty">No production schedule in this range.</div>`;
    const W = 720, H = 240, padL = 44, padR = 10, padT = 12, padB = 32;
    const innerW = W - padL - padR, innerH = H - padT - padB;
    const max = Math.max(1, ...items.map((d) => d.count));
    const step = innerW / items.length;
    const bw = Math.max(4, Math.min(38, step * 0.62));
    let grid = "";
    for (let i = 0; i <= 4; i++) {
      const y = padT + (innerH / 4) * i;
      const val = Math.round(max - (max / 4) * i);
      grid += `<line class="grid" x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}"/>`;
      grid += `<text class="ax" x="${padL - 7}" y="${y + 3.5}" text-anchor="end">${nf(val)}</text>`;
    }
    const bars = items.map((d, i) => {
      const h = Math.round((d.count / max) * innerH);
      const x = padL + step * i + (step - bw) / 2;
      const y = padT + innerH - h;
      const tip = `<div class="tip-k"><i style="background:${d.isToday ? "#a6192e" : "#d8a3ac"}"></i>${esc(d.label)}</div><b>${nf(d.count)}</b> model(s)<small>Production date ${esc(d.date)}</small>`;
      return `<rect class="bar ${d.isToday ? "today" : ""}" x="${x}" y="${y}" width="${bw}" height="${Math.max(h, 2)}" rx="3" data-tip-html="${esc(tip)}"/>`;
    }).join("");
    const everyN = items.length > 16 ? Math.ceil(items.length / 14) : 1;
    const labels = items.map((d, i) => {
      if (i % everyN !== 0) return "";
      const x = padL + step * i + step / 2;
      return `<text class="ax" x="${x}" y="${H - 10}" text-anchor="middle">${esc(d.short)}</text>`;
    }).join("");
    return `<svg class="bars" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="height:clamp(200px,16vw,330px)">${grid}${bars}${labels}</svg>`;
  }

  function donutChart(items, opts) {
    const o = opts || {};
    const palette = o.palette || CAT_COLORS;
    const total = items.reduce((s, x) => s + (x.count || 0), 0);
    if (!total) return `<div class="chart-empty">${esc(o.empty || "No data to display.")}</div>`;
    const size = 168, cx = size / 2, cy = size / 2, r = 72, rIn = o.pie ? 0 : 44;
    let angle = -Math.PI / 2;
    const paths = items.map((it, i) => {
      const color = it.color || palette[i % palette.length];
      const frac = (it.count || 0) / total;
      if (frac <= 0) return "";
      const a0 = angle, a1 = angle + frac * Math.PI * 2;
      angle = a1;
      const large = a1 - a0 > Math.PI ? 1 : 0;
      const x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0);
      const x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
      const pct = Math.round(frac * 1000) / 10;
      const tip = `<div class="tip-k"><i style="background:${color}"></i>${esc(it.name)}</div><b>${nf(it.count)}</b> (${pct}%)`;
      if (frac >= 0.9999) {
        const d = rIn
          ? `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r} Z M ${cx} ${cy - rIn} A ${rIn} ${rIn} 0 1 0 ${cx - 0.01} ${cy - rIn} Z`
          : `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r} Z`;
        return `<path d="${d}" fill="${color}" fill-rule="evenodd" data-tip-html="${esc(tip)}"/>`;
      }
      const xi1 = cx + rIn * Math.cos(a1), yi1 = cy + rIn * Math.sin(a1);
      const xi0 = cx + rIn * Math.cos(a0), yi0 = cy + rIn * Math.sin(a0);
      const d = rIn
        ? `M ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1} L ${xi1} ${yi1} A ${rIn} ${rIn} 0 ${large} 0 ${xi0} ${yi0} Z`
        : `M ${cx} ${cy} L ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1} Z`;
      return `<path d="${d}" fill="${color}" data-tip-html="${esc(tip)}"/>`;
    }).join("");
    const legend = items.filter((it) => (it.count || 0) > 0).map((it, i) => {
      const color = it.color || palette[i % palette.length];
      return `<div class="lg-row"><i style="background:${color}"></i><span class="lg-name" title="${esc(it.name)}">${esc(it.name)}</span><b>${nf(it.count)}</b></div>`;
    }).join("");
    return `<div class="pie-wrap">
      <svg class="pie-svg" viewBox="0 0 ${size} ${size}">${paths}</svg>
      <div class="pie-legend">${legend}</div>
    </div>`;
  }

  function hBars(items) {
    if (!items || !items.length) return `<div class="chart-empty">No PIC assignment in this range.</div>`;
    const max = Math.max(1, ...items.map((d) => d.total));
    return items.map((d) => {
      const wTotal = (d.total / max) * 100;
      const seg = (n, color, label) => {
        if (!n) return "";
        const w = (n / d.total) * 100;
        const tip = `<div class="tip-k"><i style="background:${color}"></i>${esc(d.name)} — ${label}</div><b>${nf(n)}</b> of ${nf(d.total)}`;
        return `<div class="hbar-fill" style="width:${w}%;background:${color}" data-tip-html="${esc(tip)}"></div>`;
      };
      return `<div class="hbar-row">
        <span class="hbar-name" title="${esc(d.name)}">${esc(d.name)}</span>
        <div class="hbar-track" style="width:${Math.max(wTotal, 4)}%">
          ${seg(d.released, "#1a7f4b", "Released")}${seg(d.working, "#1f1f1f", "Working")}${seg(d.processing, "#e6a500", "Processing")}${seg(d.needeco, NEEDECO, "Need ECO")}${seg(d.delayed, "#d33a2c", "Delayed")}
        </div>
        <span class="hbar-val">${nf(d.total)}</span>
      </div>`;
    }).join("");
  }

  function donutMini(percent, color) {
    const r = 24, c = 2 * Math.PI * r, off = c * (1 - percent / 100);
    return `<svg class="donut-mini" viewBox="0 0 60 60">
      <circle cx="30" cy="30" r="${r}" fill="none" stroke="#eef0f3" stroke-width="6"/>
      <circle cx="30" cy="30" r="${r}" fill="none" stroke="${color}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${off}" transform="rotate(-90 30 30)"/>
      <text x="30" y="34.5" text-anchor="middle" font-size="13" font-weight="700" fill="${color}">${percent}%</text></svg>`;
  }

  const RANGE_OPTS = [
    { v: "all", t: "All Time" }, { v: "week", t: "This Week" },
    { v: "2weeks", t: "Next 2 Weeks" }, { v: "month", t: "Next 1 Month" },
  ];
  function segHtml(id, current, opts, tone) {
    return `<div class="seg seg-light ${tone || ""}" id="${id}">` +
      opts.map((o) => `<button data-v="${o.v}" class="${current === o.v ? "on" : ""}">${o.t}</button>`).join("") +
      `</div>`;
  }

  function render(d) {
    const root = $("#vizRoot");
    if (!root) return;

    const ov = d.overview || {};
    const deltaVal = Number(ov.delta || 0);
    const deltaTxt = (deltaVal > 0 ? "+" : "") + nf(deltaVal);
    const deltaCls = deltaVal > 0 ? "up" : deltaVal < 0 ? "down" : "";

    const cards = [
      { key: "overall", title: "Overall" }, { key: "box", title: "Box" },
      { key: "label", title: "Label" }, { key: "manual", title: "Manual" },
    ];
    const kpiHtml = cards.map(({ key, title }) => {
      const k = (d.kpi && d.kpi[key]) || { released: 0, working: 0, processing: 0, delayed: 0, needeco: 0, percent: 0 };
      const eco = k.needeco || 0;
      const empty = !(k.released + k.working + k.processing + k.delayed + eco);
      return `<div class="kpi kpi-compact" data-type="${key}" title="Click for the per-PIC breakdown">
        <div class="kpi-compact-row">
          ${donutMini(k.percent, "#1a7f4b")}
          <div class="kpi-compact-info">
            <h4>${title}</h4>
            ${empty
              ? `<div class="kpi-mini-stats"><span>No part in this range.</span></div>`
              : `<div class="kpi-mini-stats">
              <span class="c-green"><b>${nf(k.released)}</b> Released</span>
              <span class="c-black"><b>${nf(k.working)}</b> Working</span>
              <span class="c-yellow"><b>${nf(k.processing)}</b> Processing</span>
              ${eco ? `<span class="c-violet"><b>${nf(eco)}</b> Need ECO</span>` : ""}
              <span class="c-red"><b>${nf(k.delayed)}</b> Delayed</span>
            </div>`}
          </div>
        </div>
      </div>`;
    }).join("");

    const weekCompare = [
      { name: "Last Week", count: (d.weekCompare || {}).lastWeek || 0, color: "#c2405a" },
      { name: "This Week", count: (d.weekCompare || {}).thisWeek || 0, color: "#a6192e" },
    ];

    root.innerHTML = `
      <div class="dash-hero">
        <div>
          <h2>&#128202; Production Overview &mdash; This Week &amp; Next Week</h2>
          <div class="hero-sub">${esc(ov.thisWeekRange || "-")} &nbsp;·&nbsp; Next: ${esc(ov.nextWeekRange || "-")} &nbsp;·&nbsp; B2C models only</div>
        </div>
        <div class="seg" id="scopeSeg">
          <button data-scope="all" class="${scope === "all" ? "on" : ""}">All Parts</button>
          <button data-scope="box" class="${scope === "box" ? "on" : ""}">Box</button>
          <button data-scope="label" class="${scope === "label" ? "on" : ""}">Label</button>
          <button data-scope="manual" class="${scope === "manual" ? "on" : ""}">Manual</button>
        </div>
      </div>

      <div class="stat-grid">
        <div class="stat-card">
          <div class="stat-ic ic-blue">&#128197;</div>
          <div class="stat-val">${nf(ov.totalTwoWeeks)}</div>
          <div class="stat-lbl">Models in production<br/>(this week + next week)</div>
        </div>
        <div class="stat-card">
          <div class="stat-ic ic-green">&#9650;</div>
          <div class="stat-val ${deltaCls}">${deltaTxt}</div>
          <div class="stat-lbl">This week vs next week<br/>(${nf(ov.thisWeek)} &rarr; ${nf(ov.nextWeek)})</div>
        </div>
        <div class="stat-card">
          <div class="stat-ic ic-violet">&#9998;</div>
          <div class="stat-val" style="color:${NEEDECO}">${nf(ov.needEcoParts)}</div>
          <div class="stat-lbl">Parts <b>Need ECO</b> &mdash; ${esc(ov.scopeLabel || "all")}<br/>(released P/N, model not verified)</div>
        </div>
        <div class="stat-card">
          <div class="stat-ic ic-red">&#9888;</div>
          <div class="stat-val">${nf(ov.delayedParts)}</div>
          <div class="stat-lbl">Delayed parts &mdash; ${esc(ov.scopeLabel || "all")}<br/>(all time)</div>
        </div>
      </div>

      <div class="section-label center">GLOBAL OVERVIEW &middot; <b>${esc(d.kpiRangeLabel || "All Time")}</b></div>
      <div style="display:flex;justify-content:center;margin-bottom:12px">
        ${segHtml("kpiSeg", kpiRange, RANGE_OPTS, "tone-blue")}
      </div>
      <div class="kpi-grid compact" id="vizKpi">${kpiHtml}</div>

      <div class="chart-grid two">
        <div class="chart-card">
          <div class="chart-head">
            <div>
              <h3>Production Trend</h3>
              <div class="c-sub">Number of models by Production Date</div>
            </div>
            ${segHtml("trendSeg", trendRange, [
              { v: "week", t: "This Week" }, { v: "2weeks", t: "Next 2 Weeks" }, { v: "month", t: "Next 1 Month" },
            ], "tone-blue")}
          </div>
          <div class="chart-body">${barChart(d.trend)}</div>
        </div>
        <div class="chart-card">
          <div class="chart-head">
            <div>
              <h3>Status Breakdown</h3>
              <div class="c-sub">${esc(d.scopeLabel || "All Parts")} &middot; <b>${esc(d.statusRangeLabel || "All Time")}</b></div>
            </div>
          </div>
          ${segHtml("statusSeg", statusRange, RANGE_OPTS, "tone-green")}
          <div class="chart-body">${donutChart(d.statusBreakdown || [], { empty: "No part status in this range." })}</div>
        </div>
      </div>

      <div class="chart-grid half">
        <div class="chart-card">
          <h3>Market Breakdown</h3>
          <div class="c-sub">Models per market / region (top 8 + others)</div>
          <div class="chart-body">${donutChart(d.market || [], { empty: "No market data." })}</div>
        </div>
        <div class="chart-card">
          <h3>Model Type Breakdown</h3>
          <div class="c-sub">B2C model types (top 8 + others)</div>
          <div class="chart-body">${donutChart(d.modelType || [], { empty: "No model type data." })}</div>
        </div>
      </div>

      <div class="chart-grid two">
        <div class="chart-card">
          <div class="chart-head">
            <div>
              <h3>Top PIC by Workload</h3>
              <div class="c-sub">${esc(d.scopeLabel || "All Parts")} &middot; <b>${esc(d.picRangeLabel || "All Time")}</b> &mdash; hover a bar for the breakdown</div>
            </div>
          </div>
          ${segHtml("picSeg", picRange, RANGE_OPTS, "tone-teal")}
          <div class="chart-body">${hBars(d.topPic)}</div>
          <div class="hbar-legend">
            <span><i style="background:#1a7f4b"></i>Released</span>
            <span><i style="background:#1f1f1f"></i>Working</span>
            <span><i style="background:#e6a500"></i>Processing</span>
            <span><i style="background:${NEEDECO}"></i>Need ECO</span>
            <span><i style="background:#d33a2c"></i>Delayed</span>
          </div>
        </div>
        <div class="chart-card">
          <h3>This Week vs Last Week</h3>
          <div class="c-sub">Production model count comparison</div>
          <div class="chart-body">${donutChart(weekCompare, { pie: true, empty: "No data for these two weeks." })}</div>
        </div>
      </div>

      <footer class="footer">
        <span>Data Source: ${esc(d.source || "-")}</span>
        <span>Updated ${d.updatedAt ? esc(new Date(d.updatedAt).toLocaleString("id-ID")) : "-"}</span>
      </footer>
    `;

    root.querySelectorAll("#scopeSeg button").forEach((b) => {
      b.addEventListener("click", () => { scope = b.dataset.scope; refresh(); });
    });
    // BARU v5 — selector rentang khusus Global Overview.
    root.querySelectorAll("#kpiSeg button").forEach((b) => {
      b.addEventListener("click", () => { kpiRange = b.dataset.v; refresh(); });
    });
    root.querySelectorAll("#trendSeg button").forEach((b) => {
      b.addEventListener("click", () => { trendRange = b.dataset.v; refresh(); });
    });
    root.querySelectorAll("#statusSeg button").forEach((b) => {
      b.addEventListener("click", () => { statusRange = b.dataset.v; refresh(); });
    });
    root.querySelectorAll("#picSeg button").forEach((b) => {
      b.addEventListener("click", () => { picRange = b.dataset.v; refresh(); });
    });
    root.querySelectorAll("#vizKpi .kpi").forEach((el) => {
      el.addEventListener("click", () => {
        const h4 = el.querySelector("h4");
        if (typeof window.__prmsOpenKpiModal === "function") {
          window.__prmsOpenKpiModal(el.dataset.type, h4 ? h4.textContent : "Overview", false);
        }
      });
    });
    bindTips(root);
  }

  async function refresh() {
    const root = $("#vizRoot");
    if (!root) return;
    if (!loaded) root.innerHTML = `<div class="card" style="margin-top:16px"><div class="viz-loading">Loading data visualization…</div></div>`;
    try {
      const p = new URLSearchParams({ scope, trend: trendRange, statusRange, picRange, kpiRange });
      const d = await fetch("api/visualize?" + p).then((r) => r.json());
      if (!d.ok) throw new Error(d.error || "Failed to load data.");
      loaded = true;
      render(d);
    } catch (e) {
      root.innerHTML = `<div class="card" style="margin-top:16px"><div class="viz-loading">
        <b>Failed to load Data Visualize.</b><br/><span style="font-size:12px">${esc(e.message)}</span>
      </div></div>`;
    }
  }

  document.addEventListener("prms:page-changed", (e) => {
    if (e.detail && e.detail.page === "visualize") refresh();
  });
  window.__prmsVisualizeRefresh = function () { if (loaded) refresh(); };
})();

