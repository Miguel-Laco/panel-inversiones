/* Monitor Financiero — Frontend minimalista conectado a inv-mcp REST API */
(() => {
  const LS_PORTFOLIO = "inv_mcp_portfolio_v1";
  const LS_API_URL = "inv_mcp_api_url_v1";
  const LS_THEME = "inv_mcp_theme_v1";
  const LS_GOAL_PLAN = "inv_mcp_goal_plan_v1";
  const LS_AUTH = "inv_mcp_auth_v1";
  const LS_ALERTS = "inv_mcp_alerts_v1";
  const COLORS = ["var(--c1)", "var(--c2)", "var(--c3)", "var(--c4)", "var(--c5)", "var(--c6)"];

  const BROKERS = {
    iol_gold:     { label: "IOL Gold",      rfComm: 0.50, eqComm: 0.50, rfMkt: 0.01,  eqMkt: 0.05,  iva: 0.21 },
    iol_platinum: { label: "IOL Platinum",  rfComm: 0.30, eqComm: 0.30, rfMkt: 0.01,  eqMkt: 0.05,  iva: 0.21 },
    iol_black:    { label: "IOL Black",     rfComm: 0.10, eqComm: 0.10, rfMkt: 0.01,  eqMkt: 0.05,  iva: 0.21 },
    galicia:      { label: "Banco Galicia", rfComm: 0.48, eqComm: 1.00, rfMkt: 0.01,  eqMkt: 0.045, iva: 0.21 },
    none:         { label: "Sin comisiones",rfComm: 0.00, eqComm: 0.00, rfMkt: 0.00,  eqMkt: 0.00,  iva: 0.00 }
  };

  const state = {
    apiBase: "",
    defaultApiBase: "",
    auth: null,
    snapshot: null,
    discover: null,
    activeTab: "simulador",
    dashHorizon: "1y",
    incomeTarget: {
      mode: "monthly_income",
      targetAmount: 500,
      currency: "USD",
      horizonYears: 1,
      riskStyle: "mixto",
      availableCapital: null,
      useAvailableCapital: false,
      broker: "iol_gold",
      result: null
    },
    lastPortfolioEval: null,
    lastPortfolioCf: null,
    alerts: [],
    opSide: "buy",
    quotesLoadedAt: null,
    newsLoadedAt: null,
    sim: {
      amountUsd: 1000,
      currency: "USD",
      broker: "iol_gold",
      customFee: null,
      selectedTicker: "YM42D",
      detail: null,
      categories: new Set(),
      sectors: new Set(),
      sort: "featured"
    },
    comparador: {
      horizonYears: 3
    },
    pulse: {
      data: null,
      region: "all"
    },
    goalPlan: {
      step: 1,
      goalType: "retiro",
      currency: "USD",
      age: 35,
      targetYears: 20,
      initialAmount: 3000,
      monthlyContribution: 300,
      targetMonthlyIncome: 1500,
      targetCapital: 150000,
      emergencyFund: "parcial",
      incomeStability: "estable",
      drawdownReaction: "espero",
      experience: "basica",
      broker: "iol_gold",
      profileOverride: null,
      result: null
    },
    portfolio: []
  };

  const $ = (id) => document.getElementById(id);
  const fmtUsd = (n) => "USD " + Number(n || 0).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtArs = (n) => "$" + Math.round(Number(n || 0)).toLocaleString("es-AR");
  const fmtShortDate = (iso) => {
    if (!iso || iso.length < 7) return iso || "";
    const [y, m] = iso.split("-");
    const months = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
    return `${months[Math.max(0, Math.min(11, parseInt(m, 10) - 1))]} ${y.slice(2)}`;
  };
  const esc = (s) => String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));

  /* ---------- Tooltips flotantes ---------- */
  const tipEl = $("floating-tooltip");
  let activeTipTarget = null;
  let lastPointerType = "mouse";

  function showTip(target, text) {
    if (!text) return;
    activeTipTarget = target;
    tipEl.style.left = "12px";
    tipEl.style.top = "12px";
    tipEl.textContent = text;
    tipEl.style.opacity = "1";
    const rect = target.getBoundingClientRect();
    const w = tipEl.offsetWidth || 260;
    const h = tipEl.offsetHeight || 60;
    const left = Math.min(window.innerWidth - w - 12, Math.max(12, rect.left + rect.width / 2 - w / 2));
    let top = rect.top - h - 8;
    if (top < 10) top = rect.bottom + 8;
    top = Math.min(window.innerHeight - h - 12, Math.max(10, top));
    tipEl.style.left = `${left}px`;
    tipEl.style.top = `${top}px`;
  }
  function hideTip() {
    tipEl.style.opacity = "0";
    activeTipTarget = null;
  }

  document.addEventListener("pointerover", (e) => {
    if (e.pointerType && e.pointerType !== "mouse") return;
    const el = e.target.closest("[data-tip]");
    if (el) showTip(el, el.getAttribute("data-tip"));
  });
  document.addEventListener("pointerout", (e) => {
    if (e.pointerType && e.pointerType !== "mouse") return;
    const el = e.target.closest("[data-tip]");
    if (el && el === activeTipTarget) hideTip();
  });
  document.addEventListener("pointerdown", (e) => {
    lastPointerType = e.pointerType || "mouse";
    if (lastPointerType === "mouse") return;
    const prevTarget = activeTipTarget;
    const el = e.target.closest("[data-tip]");
    if (prevTarget) hideTip();
    if (el && !el.classList.contains("inst-card") && el !== prevTarget) {
      showTip(el, el.getAttribute("data-tip"));
    }
  });
  document.addEventListener("focusin", (e) => {
    if (lastPointerType === "touch") return;
    const el = e.target.closest("[data-tip]");
    if (el && typeof el.matches === "function" && el.matches(":focus-visible")) {
      showTip(el, el.getAttribute("data-tip"));
    }
  });
  document.addEventListener("focusout", hideTip);
  window.addEventListener("scroll", hideTip, { passive: true });
  document.addEventListener("scroll", hideTip, { capture: true, passive: true });
  window.addEventListener("touchmove", hideTip, { passive: true });
  window.addEventListener("resize", hideTip, { passive: true });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") hideTip(); });

  /* ---------- Relojes de mercado & timers de frescura ---------- */
  function getZonedClock(timeZone) {
    const now = new Date();
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).formatToParts(now);
    const map = {};
    parts.forEach((p) => { map[p.type] = p.value; });
    const h = parseInt(map.hour, 10) % 24;
    const m = parseInt(map.minute, 10);
    const isWeekend = map.weekday === "Sat" || map.weekday === "Sun";
    const isoDate = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(now);
    return { isWeekend, mins: h * 60 + m, isoDate };
  }

  function formatMarketStatus(tz, openMins, closeMins, openStr, holidays = []) {
    const { isWeekend, mins, isoDate } = getZonedClock(tz);
    const holiday = (holidays || []).find((h) => h && h.fecha === isoDate);
    if (holiday) {
      return { open: false, text: `Cerrado · Feriado (${holiday.nombre})` };
    }
    if (!isWeekend && mins >= openMins && mins < closeMins) {
      const rem = closeMins - mins;
      const h = Math.floor(rem / 60);
      const m = rem % 60;
      return { open: true, text: `Abierto · cierra en ${h > 0 ? h + "h " : ""}${m}m` };
    }
    if (!isWeekend && mins < openMins) {
      const rem = openMins - mins;
      const h = Math.floor(rem / 60);
      const m = rem % 60;
      return { open: false, text: `Cerrado · abre en ${h > 0 ? h + "h " : ""}${m}m` };
    }
    return { open: false, text: `Cerrado · abre ${openStr}` };
  }

  function fmtElapsed(ts) {
    if (!ts) return "—";
    const sec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (sec < 60) return `hace ${sec}s`;
    const min = Math.floor(sec / 60);
    if (min < 60) return `hace ${min}m`;
    return `hace ${Math.floor(min / 60)}h`;
  }

  function updateClocksAndTimers() {
    const holidaysAr = state.snapshot?.extras?.feriados_ar || [];
    const byma = formatMarketStatus("America/Argentina/Buenos_Aires", 11 * 60, 17 * 60, "11:00 ART", holidaysAr);
    $("dot-byma").className = byma.open ? "dot" : "dot closed";
    $("clk-byma").textContent = byma.text;

    const ny = formatMarketStatus("America/New_York", 9 * 60 + 30, 16 * 60, "09:30 ET");
    $("dot-ny").className = ny.open ? "dot" : "dot closed";
    $("clk-ny").textContent = ny.text;

    $("timer-quotes").textContent = `Cotiz: ${fmtElapsed(state.quotesLoadedAt)}`;
    $("timer-news").textContent = `Noticias: ${fmtElapsed(state.newsLoadedAt)}`;
  }

  /* ---------- API helper ---------- */
  async function loadFreshDefaultApiBase() {
    try {
      const cfg = await fetch(`config.json?t=${Date.now()}`, { cache: "no-store" }).then((r) => r.json());
      const fresh = (cfg.apiBaseUrl || "").trim().replace(/\/$/, "");
      if (fresh) state.defaultApiBase = fresh;
      return fresh;
    } catch {
      return state.defaultApiBase || "";
    }
  }

  async function apiFetch(path, opts = {}, _retried = false) {
    const url = `${state.apiBase}${path}`;
    const hdrs = {
      "Content-Type": "application/json",
      "Accept": "application/json",
      ...(opts.headers || {})
    };
    if (state.auth?.token && !hdrs["X-Inv-Session"]) {
      hdrs["X-Inv-Session"] = state.auth.token;
    }

    let res;
    try {
      res = await fetch(url, { ...opts, headers: hdrs });
    } catch {
      if (!_retried) {
        const fresh = await loadFreshDefaultApiBase();
        if (fresh && fresh !== state.apiBase) {
          if (state.apiBase.includes("trycloudflare.com")) localStorage.removeItem(LS_API_URL);
          state.apiBase = fresh;
          return apiFetch(path, opts, true);
        }
      }
      throw new Error("No se pudo conectar con el servidor en vivo (verificá conexión o túnel activo).");
    }

    if (!_retried && res.status >= 502) {
      const fresh = await loadFreshDefaultApiBase();
      if (fresh && fresh !== state.apiBase) {
        if (state.apiBase.includes("trycloudflare.com")) localStorage.removeItem(LS_API_URL);
        state.apiBase = fresh;
        return apiFetch(path, opts, true);
      }
    }

    const rawText = await res.text();
    let data = null;
    try {
      data = rawText ? JSON.parse(rawText) : {};
    } catch {
      throw new Error(
        res.status >= 500
          ? "El túnel del servidor cambió o se está reconectando. Recargá en unos segundos."
          : `Respuesta inválida del servidor (HTTP ${res.status}).`
      );
    }
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  }

  function calcFee(amount, kind, brokerKey, customPct) {
    if (kind === "fci" || kind === "cash_usd" || kind === "cash_ars") {
      return { feePct: 0, feeAmount: 0, netAmount: amount, note: "FCI / Liquidez: 0% suscripción y rescate" };
    }
    const b = BROKERS[brokerKey] || BROKERS.iol_gold;
    if (brokerKey === "none" && customPct === null) {
      return { feePct: 0, feeAmount: 0, netAmount: amount, note: "Sin comisiones (cálculo bruto)" };
    }
    const isEq = ["cedear", "us_stock", "arg_stock", "equity"].includes(kind);
    const comm = customPct !== null ? customPct : (isEq ? b.eqComm : b.rfComm);
    const mkt = isEq ? b.eqMkt : b.rfMkt;
    const totalPct = (comm + mkt) * (1 + b.iva);
    const feeAmount = amount * (totalPct / 100);
    return {
      feePct: totalPct,
      feeAmount,
      netAmount: Math.max(0, amount - feeAmount),
      note: `${b.label}: ${comm.toFixed(2)}% + ${mkt.toFixed(3)}% der. + 21% IVA = ${totalPct.toFixed(3)}%`
    };
  }

  /* ---------- Gráficos SVG ---------- */
  function renderBarSvg(items, { valueKey = "monto", isArs = false, color = "var(--c1)", splitToday = false } = {}) {
    if (!items || !items.length) {
      return `<div class="muted" style="padding:18px; text-align:center; font-size:12.5px;">Sin pagos programados para mostrar.</div>`;
    }
    const maxVal = Math.max(...items.map((d) => Number(d[valueKey] || 0)), 1);
    const colW = Math.max(54, Math.min(86, Math.floor(780 / items.length)));
    const width = Math.max(items.length * colW + 36, 320);
    const height = 205;
    const chartH = 132;
    const topPad = 28;
    const hasPast = items.some((d) => Boolean(d.past));
    const firstFutureIdx = items.findIndex((d) => !d.past);
    let todayLineX = null;
    let todayAnchor = "middle";
    if (splitToday && firstFutureIdx >= 0) {
      if (hasPast && firstFutureIdx > 0) {
        todayLineX = 18 + firstFutureIdx * colW;
        todayAnchor = "middle";
      } else if (!hasPast && firstFutureIdx === 0) {
        todayLineX = 14;
        todayAnchor = "start";
      }
    }

    const bars = items.map((d, i) => {
      const val = Number(d[valueKey] || 0);
      const barH = val > 0 ? Math.max(4, Math.round((val / maxVal) * chartH)) : 0;
      const x = 18 + i * colW + Math.floor(colW * 0.18);
      const bw = Math.floor(colW * 0.64);
      const y = topPad + (chartH - barH);
      const isPast = Boolean(d.past);
      const lbl = val <= 0 ? "" : (isArs
        ? "$" + (val >= 1e6 ? (val / 1e6).toFixed(1) + "M" : Math.round(val / 1000) + "k")
        : "$" + (val >= 1000 ? (val / 1000).toFixed(1) + "k" : val.toFixed(0)));
      const fill = isPast ? "var(--muted)" : color;
      const opacity = isPast ? "0.38" : "1";
      const tipDesc = `${d.fecha || d.month || d.label} (${isPast ? "ya cobrado est." : "pendiente"}): ${isArs ? fmtArs(val) : fmtUsd(val)}`;
      return `
        <g opacity="${opacity}" data-tip="${esc(tipDesc)}" style="cursor:pointer;">
          <rect x="${18 + i * colW}" y="${topPad}" width="${colW}" height="${chartH}" fill="transparent" />
          ${barH > 0 ? `<rect x="${x}" y="${y}" width="${bw}" height="${barH}" rx="5" fill="${fill}"><title>${esc(tipDesc)}</title></rect>` : ""}
          ${lbl ? `<text x="${x + bw / 2}" y="${y - 6}" text-anchor="middle" fill="${isPast ? "var(--muted)" : "var(--text)"}" font-size="11" font-weight="600">${lbl}</text>` : ""}
          <text x="${x + bw / 2}" y="${topPad + chartH + 18}" text-anchor="middle" fill="var(--muted)" font-size="11">${esc(d.label)}</text>
        </g>
      `;
    }).join("");

    const marker = todayLineX !== null
      ? `<line x1="${todayLineX}" y1="12" x2="${todayLineX}" y2="${topPad + chartH + 2}" stroke="var(--warning)" stroke-width="1.5" stroke-dasharray="4 3" />
         <text x="${todayLineX}" y="11" text-anchor="${todayAnchor}" fill="var(--warning)" font-size="10" font-weight="700">HOY</text>`
      : "";

    const svgStyle = items.length <= 8
      ? "width:100%; height:auto; display:block;"
      : `width:100%; min-width:${Math.min(width, 460)}px; height:auto; display:block;`;

    return `<svg viewBox="0 0 ${width} ${height}" style="${svgStyle}">
      <line x1="12" y1="${topPad + chartH}" x2="${width - 12}" y2="${topPad + chartH}" stroke="var(--border)" />
      ${marker}
      ${bars}
    </svg>`;
  }

  function renderLineSvg3Y(series, currency = "USD") {
    if (!series || series.length < 2) {
      return `<div class="muted" style="padding:18px; text-align:center; font-size:12.5px;">Sin histórico suficiente de 3 años para este ticker.</div>`;
    }
    const W = 720, H = 210, padL = 54, padR = 20, padT = 20, padB = 30;
    const pW = W - padL - padR, pH = H - padT - padB;
    const closes = series.map((p) => p.close);
    const minV = Math.min(...closes);
    const maxV = Math.max(...closes);
    const span = Math.max(maxV - minV, 0.01);

    const pts = series.map((p, i) => {
      const x = padL + (i / (series.length - 1)) * pW;
      const y = padT + pH - ((p.close - minV) / span) * pH;
      return [x, y, p];
    });
    const linePath = pts.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
    const areaPath = `${linePath} L${pts[pts.length - 1][0].toFixed(1)},${padT + pH} L${pts[0][0].toFixed(1)},${padT + pH} Z`;
    const isUp = closes[closes.length - 1] >= closes[0];
    const stroke = isUp ? "var(--success)" : "var(--danger)";
    const fill = isUp ? "var(--success-soft)" : "var(--danger-soft)";
    const fmtPx = (v) => currency === "ARS" ? fmtArs(v) : fmtUsd(v);

    const firstD = fmtShortDate(series[0].date);
    const midD = fmtShortDate(series[Math.floor(series.length / 2)].date);
    const lastD = fmtShortDate(series[series.length - 1].date);

    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%; height:auto; display:block;">
      <line x1="${padL}" y1="${padT + pH}" x2="${W - padR}" y2="${padT + pH}" stroke="var(--border)" />
      <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + pH}" stroke="var(--border)" />
      <path d="${areaPath}" fill="${fill}" />
      <path d="${linePath}" fill="none" stroke="${stroke}" stroke-width="2.2" />
      <text x="${padL - 6}" y="${padT + 8}" text-anchor="end" fill="var(--muted)" font-size="11">${fmtPx(maxV)}</text>
      <text x="${padL - 6}" y="${padT + pH + 3}" text-anchor="end" fill="var(--muted)" font-size="11">${fmtPx(minV)}</text>
      <text x="${padL}" y="${H - 8}" text-anchor="start" fill="var(--muted)" font-size="11">${esc(firstD)}</text>
      <text x="${padL + pW / 2}" y="${H - 8}" text-anchor="middle" fill="var(--muted)" font-size="11">${esc(midD)}</text>
      <text x="${W - padR}" y="${H - 8}" text-anchor="end" fill="var(--muted)" font-size="11">${esc(lastD)}</text>
    </svg>`;
  }

  function renderDonutSvg(weightsMap, totalUsd = 0) {
    const entries = Object.entries(weightsMap || {}).filter(([, pct]) => Number(pct) > 0);
    if (!entries.length) {
      return `<div class="muted" style="font-size:12.5px; text-align:center; padding:18px;">Agregá activos en Mi Cartera o tocá <strong>+ Operación</strong> para ver la distribución.</div>`;
    }
    const size = 158;
    const cx = size / 2, cy = size / 2, r = 56, strokeW = 20;
    const circ = 2 * Math.PI * r;
    let offset = 0;
    const segs = entries.map(([label, pct], idx) => {
      const val = Math.max(0, Number(pct));
      const len = (val / 100) * circ;
      const color = COLORS[idx % COLORS.length];
      const seg = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="transparent" stroke="${color}" stroke-width="${strokeW}" stroke-dasharray="${len.toFixed(2)} ${(circ - len).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})" data-tip="${esc(label)}: ${val.toFixed(1)}%" style="cursor:pointer;" />`;
      offset += len;
      return seg;
    }).join("");

    const centerVal = totalUsd >= 1000
      ? `$${(totalUsd / 1000).toFixed(1)}k`
      : `$${Math.round(totalUsd).toLocaleString("es-AR")}`;

    const legend = entries.map(([label, pct], idx) => `
      <span class="donut-leg-item" data-tip="${esc(label)}: ${Number(pct).toFixed(1)}% de la cartera">
        <span class="donut-dot" style="background:${COLORS[idx % COLORS.length]};"></span>
        <span>${esc(label)}</span>
        <strong class="tabular">${Number(pct).toFixed(0)}%</strong>
      </span>
    `).join("");

    return `<div class="donut-wrap">
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="display:block; flex-shrink:0;">
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="transparent" stroke="var(--surface-elev)" stroke-width="${strokeW}" />
        ${segs}
        <text x="${cx}" y="${cy - 3}" text-anchor="middle" fill="var(--text)" font-size="16" font-weight="800">${esc(centerVal)}</text>
        <text x="${cx}" y="${cy + 13}" text-anchor="middle" fill="var(--muted)" font-size="10">USD MEP</text>
      </svg>
      <div class="donut-legend">${legend}</div>
    </div>`;
  }

  function renderEmeraldAreaSvg(points, { gradId = "emArea" } = {}) {
    if (!points || points.length < 2) {
      return `<div class="muted" style="padding:26px 12px; text-align:center; font-size:12.5px;">Cargá tu cartera (o armá un plan en <strong>Mi Plan</strong>) para ver la curva de evolución.</div>`;
    }
    const W = 560, H = 210, padL = 56, padR = 20, padT = 26, padB = 30;
    const pW = W - padL - padR, pH = H - padT - padB;
    const vals = points.map((p) => Number(p.value || 0));
    const minRaw = Math.min(...vals);
    const maxRaw = Math.max(...vals);
    const span = Math.max(maxRaw - minRaw, maxRaw * 0.08, 10);
    const minV = Math.max(0, minRaw - span * 0.12);
    const maxV = maxRaw + span * 0.12;
    const n = points.length;
    const xAt = (i) => padL + (i / (n - 1)) * pW;
    const yAt = (v) => padT + pH - ((v - minV) / Math.max(maxV - minV, 1)) * pH;

    const coords = points.map((p, i) => ({ x: xAt(i), y: yAt(p.value), p }));
    let lineD = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
    for (let i = 1; i < coords.length; i++) {
      const prev = coords[i - 1], cur = coords[i];
      const cx1 = (prev.x + (cur.x - prev.x) * 0.45).toFixed(1);
      const cx2 = (cur.x - (cur.x - prev.x) * 0.45).toFixed(1);
      lineD += ` C ${cx1} ${prev.y.toFixed(1)}, ${cx2} ${cur.y.toFixed(1)}, ${cur.x.toFixed(1)} ${cur.y.toFixed(1)}`;
    }
    const areaD = `${lineD} L ${coords[n - 1].x.toFixed(1)} ${(padT + pH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padT + pH).toFixed(1)} Z`;

    const lastPt = coords[n - 1];
    const fmtCompact = (v) => v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : (v >= 1000 ? `$${Math.round(v / 1000)}k` : `$${Math.round(v)}`);
    const labelIdx = n > 5 ? [0, Math.floor((n - 1) / 3), Math.floor((2 * (n - 1)) / 3), n - 1] : points.map((_, i) => i);
    const xLbls = labelIdx.map((idx, pos) => {
      const anc = pos === 0 ? "start" : (pos === labelIdx.length - 1 ? "end" : "middle");
      return `<text x="${coords[idx].x.toFixed(1)}" y="${H - 9}" text-anchor="${anc}" fill="var(--muted)" font-size="10.5">${esc(points[idx].label)}</text>`;
    }).join("");

    const hits = coords.map(({ x, y, p }) => `
      <g data-tip="${esc(p.label)}: ${fmtUsd(p.value)}" style="cursor:pointer;">
        <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="12" fill="transparent" />
      </g>
    `).join("");

    const pillW = 104;
    const pillX = Math.max(padL, Math.min(W - padR - pillW, lastPt.x - pillW + 4));
    const pillY = Math.max(4, lastPt.y - 26);

    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%; height:auto; display:block;">
      <defs>
        <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.34" />
          <stop offset="100%" stop-color="var(--accent)" stop-opacity="0.01" />
        </linearGradient>
      </defs>
      <line x1="${padL}" y1="${padT}" x2="${W - padR}" y2="${padT}" stroke="var(--border)" stroke-dasharray="3 4" />
      <line x1="${padL}" y1="${padT + pH / 2}" x2="${W - padR}" y2="${padT + pH / 2}" stroke="var(--border)" stroke-dasharray="3 4" />
      <line x1="${padL}" y1="${padT + pH}" x2="${W - padR}" y2="${padT + pH}" stroke="var(--border)" />
      <path d="${areaD}" fill="url(#${gradId})" />
      <path d="${lineD}" fill="none" stroke="var(--accent)" stroke-width="2.6" stroke-linecap="round" />
      <circle cx="${lastPt.x.toFixed(1)}" cy="${lastPt.y.toFixed(1)}" r="5" fill="var(--surface)" stroke="var(--accent)" stroke-width="2.5" />
      <rect x="${pillX.toFixed(1)}" y="${pillY.toFixed(1)}" width="${pillW}" height="20" rx="6" fill="var(--surface-elev)" stroke="var(--border-strong)" />
      <text x="${(pillX + pillW / 2).toFixed(1)}" y="${(pillY + 13.5).toFixed(1)}" text-anchor="middle" fill="var(--text)" font-size="10.5" font-weight="700">${esc(fmtUsd(lastPt.value))}</text>
      <text x="${padL - 6}" y="${padT + 4}" text-anchor="end" fill="var(--muted)" font-size="10">${fmtCompact(maxV)}</text>
      <text x="${padL - 6}" y="${padT + pH / 2 + 4}" text-anchor="end" fill="var(--muted)" font-size="10">${fmtCompact((maxV + minV) / 2)}</text>
      <text x="${padL - 6}" y="${padT + pH}" text-anchor="end" fill="var(--muted)" font-size="10">${fmtCompact(minV)}</text>
      ${xLbls}
      ${hits}
    </svg>`;
  }

  function renderMiniSparkSvg(isPositive = true) {
    const stroke = isPositive ? "var(--success)" : "var(--danger)";
    const d = isPositive
      ? "M2 20 C 18 18, 28 14, 42 15 C 58 16, 70 9, 86 10 C 102 11, 114 4, 138 2"
      : "M2 4 C 24 6, 40 12, 62 11 C 84 10, 100 17, 138 20";
    return `<svg viewBox="0 0 140 24" style="width:100%; height:24px; display:block;">
      <path d="${d}" fill="none" stroke="${stroke}" stroke-width="2.2" stroke-linecap="round" />
    </svg>`;
  }

  /* ---------- Macro & Discover ---------- */
  function getMep() { return state.snapshot?.fx?.live_data912?.mep_mark || 1650; }
  function getCcl() { return state.snapshot?.fx?.live_data912?.ccl_mark || 1750; }

  function renderMacroStrip() {
    const snap = state.snapshot;
    if (!snap) return;
    const fx = snap.fx?.live_data912 || {};
    const spreads = snap.fx?.spreads || {};
    const macro = snap.macro || {};
    const inflList = macro.inflacion_mensual_ultimos_6m || [];
    const lastIpc = inflList[inflList.length - 1];
    const riesgo = macro.riesgo_pais;
    const spy = (snap.instruments || []).find((x) => x.id === "SPY");

    $("m-mep").textContent = fx.mep_mark ? fmtArs(fx.mep_mark) : "—";
    if ($("top-mep")) $("top-mep").textContent = fx.mep_mark ? fmtArs(fx.mep_mark) : "—";
    $("m-mep-sub").textContent = spreads.brecha_mep_vs_oficial_pct != null ? `(${spreads.brecha_mep_vs_oficial_pct}% brecha)` : "";
    $("m-ccl").textContent = fx.ccl_mark ? fmtArs(fx.ccl_mark) : "—";
    if ($("top-ccl")) $("top-ccl").textContent = fx.ccl_mark ? fmtArs(fx.ccl_mark) : "—";
    $("m-ccl-sub").textContent = spreads.canje_ccl_vs_mep_pct != null ? `(+${spreads.canje_ccl_vs_mep_pct}%)` : "";
    $("m-ipc").textContent = lastIpc ? `${lastIpc.valor}%` : "—";
    $("m-riesgo").textContent = `· EMBI ${riesgo?.valor ?? "—"}`;
    $("m-spy").textContent = spy?.price_live ? fmtUsd(spy.price_live) : (snap.spy_us?.price ? fmtUsd(snap.spy_us.price) : "—");
    $("m-spy-sub").textContent = spy?.cedear_ars ? `(${fmtArs(spy.cedear_ars)})` : "";

    const ex = snap.extras || {};
    const us10 = ex.us_10y_treasury || {};
    $("ref-us10y").textContent = us10.yield_pct != null ? `${Number(us10.yield_pct).toFixed(2)}% anual` : "—";
    $("ref-us10y-sub").textContent = us10.date ? `FRED · dato ${us10.date}` : "Tasa libre de riesgo USD";

    const cripto = ex.dolar_cripto || {};
    const blue = ex.dolar_blue || {};
    $("ref-cripto").textContent = cripto.ask ? `USDT ${fmtArs(cripto.ask)}` : (blue.venta ? `Blue ${fmtArs(blue.venta)}` : "—");
    const cParts = [];
    if (cripto.exchange) cParts.push(cripto.exchange);
    if (blue.venta) cParts.push(`Blue ${fmtArs(blue.venta)}`);
    $("ref-cripto-sub").textContent = cParts.join(" · ") || "Referencia 24/7";

    const pf = ex.plazo_fijo || {};
    $("ref-pf").textContent = pf.galicia_tna_pct != null ? `Galicia ${pf.galicia_tna_pct}%` : (pf.avg_tna_pct != null ? `Prom. ${pf.avg_tna_pct}%` : "—");
    $("ref-pf-sub").textContent = pf.best_tna_pct != null ? `Mejor banco: ${pf.best_tna_pct}% TNA` : "TNA 30 días";

    const bcra = ex.bcra || {};
    const uva = ex.uva || {};
    $("ref-bcra").textContent = bcra.reservas_usd_m != null ? `USD ${Math.round(bcra.reservas_usd_m).toLocaleString("es-AR")} M` : "—";
    const bParts = [];
    if (bcra.badlar_pct != null) bParts.push(`BADLAR ${Number(bcra.badlar_pct).toFixed(1)}%`);
    if (uva.valor != null) bParts.push(`UVA $${Number(uva.valor).toLocaleString("es-AR")}`);
    $("ref-bcra-sub").textContent = bParts.join(" · ") || "Sin datos BCRA";

    const dq = snap.data_quality;
    const dqEl = $("data-quality-badge");
    if (dqEl && dq) {
      const hasDiv = dq.fx_cross_check?.status === "divergence";
      dqEl.textContent = dq.badge_label || "Fuentes activas";
      dqEl.className = `badge ${hasDiv ? "badge-warn" : "badge-ok"}`;
      const fxNote = dq.fx_cross_check?.mep_diff_pct != null
        ? ` | Cruce MEP Data912 vs DolarApi: Δ ${dq.fx_cross_check.mep_diff_pct}%`
        : "";
      dqEl.setAttribute("data-tip", `${dq.summary_es || ""}${fxNote}`);
    }

    updateClocksAndTimers();
    evaluateAlerts();
    renderDashboard();
    updateIncomeTargetEquiv();
  }

  async function loadMarketPulse() {
    const list = $("pulse-news-list");
    if (!list) return;
    list.innerHTML = `<div class="muted" style="font-size:12px;">Cargando titulares financieros...</div>`;
    try {
      state.pulse.data = await apiFetch("/api/news/pulse?limit=12");
      state.newsLoadedAt = Date.now();
      renderMarketPulse();
    } catch {
      list.innerHTML = `<div class="muted" style="font-size:12px;">No se pudo cargar el pulso de noticias.</div>`;
    }
  }

  function renderMarketPulse() {
    const list = $("pulse-news-list");
    if (!list) return;
    const allItems = state.pulse.data?.items || [];
    const region = state.pulse.region;
    const items = region === "all" ? allItems : allItems.filter((it) => it.region === region);
    const shown = items.slice(0, 6);
    if (!shown.length) {
      list.innerHTML = `<div class="muted" style="font-size:12px;">Sin titulares disponibles para este filtro.</div>`;
      return;
    }
    list.innerHTML = shown.map((n, i) => `
      <div class="news-item">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap;">
          <span class="badge ${n.region === "Argentina" ? "badge-info" : "badge-ok"}">${esc(n.region || "Mercado")}</span>
          <span class="muted" style="font-size:11px;">${esc(n.publisher)} ${n.published_at ? "· " + esc(n.published_at) : ""}</span>
        </div>
        <div style="font-size:12.5px; font-weight:600;">${esc(n.title)}</div>
        ${n.summary ? `<div class="muted" style="font-size:11.5px; line-height:1.4;">${esc(n.summary)}</div>` : ""}
        <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:2px;">
          ${n.link ? `<a href="${esc(n.link)}" target="_blank" rel="noopener" class="btn btn-sm" style="text-decoration:none;">Ver nota</a>` : ""}
          <button type="button" class="btn btn-sm btn-primary btn-pulse-explain" data-pidx="${i}">Explicame esta noticia</button>
        </div>
        <div id="pulse-explain-${i}" class="hidden"></div>
      </div>
    `).join("");

    list.querySelectorAll(".btn-pulse-explain").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const idx = parseInt(btn.dataset.pidx, 10);
        const item = shown[idx];
        const slot = $(`pulse-explain-${idx}`);
        slot.classList.remove("hidden");
        slot.innerHTML = `<div class="explain-box muted">Analizando noticia...</div>`;
        try {
          const exp = await apiFetch("/api/explain-news", {
            method: "POST",
            body: JSON.stringify({
              ticker: "MERCADO",
              title: item.title,
              publisher: item.publisher,
              summary: item.summary || ""
            })
          });
          slot.innerHTML = `
            <div class="explain-box">
              <div><strong>Qué pasó:</strong> ${esc(exp.que_paso)}</div>
              <div><strong>Cómo puede impactar:</strong> ${esc(exp.como_impacta)}</div>
              <div><strong>Qué mirar hoy y por qué:</strong> ${esc(exp.que_mirar)}</div>
            </div>
          `;
        } catch (err) {
          slot.innerHTML = `<div class="explain-box danger">Error: ${esc(err.message)}</div>`;
        }
      });
    });
  }

  function recLabelEs(key) {
    return {
      strong_buy: "Compra fuerte",
      buy: "Compra",
      hold: "Mantener",
      underperform: "Bajo desempeño",
      sell: "Venta"
    }[String(key || "").toLowerCase()] || "";
  }

  function simulateFeaturedPreview(inst, amountUsd) {
    const fee = calcFee(amountUsd, inst.kind, state.sim.broker, state.sim.customFee);
    if (inst.kind === "fci") {
      const isArs = inst.currency !== "USD";
      const rate = inst.tea ?? inst.tna;
      if (rate == null) return { isArs, mode: "pct", pct: null, gain: null, horizonTag: "Variable" };
      const base = isArs ? amountUsd * getMep() : amountUsd;
      return { isArs, mode: "cash", gain: base * (Number(rate) / 100), horizonTag: "est. 1 año" };
    }
    if (inst.kind === "cedear" || inst.kind === "us_stock" || inst.kind === "arg_stock") {
      if (inst.analyst_upside_pct != null && Number(inst.analyst_count || 0) >= 3) {
        return {
          isArs: inst.currency === "ARS",
          mode: "pct",
          pct: Number(inst.analyst_upside_pct),
          suffix: "%",
          horizonTag: inst.currency === "ARS" ? "obj. 12m ARS" : "obj. 12m"
        };
      }
      if (inst.cagr_3y_pct != null) {
        return {
          isArs: false,
          mode: "pct",
          pct: Number(inst.cagr_3y_pct),
          suffix: "%/año",
          horizonTag: "real 3a"
        };
      }
      if (inst.return_3y_pct != null) {
        return {
          isArs: false,
          mode: "pct",
          pct: Number(inst.return_3y_pct),
          suffix: "%",
          horizonTag: "real 3a"
        };
      }
      return { isArs: false, mode: "none", horizonTag: "Variable" };
    }
    const px = Number(inst.price_live || 0);
    if (px <= 0 || !inst.cashflows?.length) return { isArs: false, mode: "cash", gain: 0, horizonTag: "a vto." };
    const blocks = fee.netAmount / px;
    const total = inst.cashflows.reduce((a, c) => a + Number(c.monto || 0) * blocks, 0);
    return {
      isArs: false,
      mode: "cash",
      gain: total - amountUsd,
      horizonTag: inst.maturity ? `a ${String(inst.maturity).slice(0, 4)}` : "a vto."
    };
  }

  async function refreshDiscover() {
    const cats = Array.from(state.sim.categories).join(",");
    const secs = Array.from(state.sim.sectors).join(",");
    const sort = state.sim.sort;
    $("disc-explanation").textContent = "Filtrando instrumentos en vivo...";
    try {
      const data = await apiFetch(
        `/api/discover?categories=${encodeURIComponent(cats)}&sectors=${encodeURIComponent(secs)}&sort=${encodeURIComponent(sort)}&limit=6`
      );
      state.discover = data;
      state.quotesLoadedAt = Date.now();
      $("disc-explanation").textContent = data.filter_explanation || "";
      renderFeaturedCards();
      renderComparison();
    } catch (err) {
      $("disc-explanation").textContent = `Error al filtrar: ${err.message}`;
    }
  }

  function renderFeaturedCards() {
    const list = state.discover?.instruments || state.snapshot?.instruments || [];
    if (!list.length) {
      $("featured-cards").innerHTML = `<div class="card muted" style="grid-column:1/-1; text-align:center;">Sin instrumentos para esa combinación. Probá quitar algún filtro.</div>`;
      return;
    }
    $("featured-cards").innerHTML = list.map((inst, idx) => {
      const active = inst.id === state.sim.selectedTicker;
      const prev = simulateFeaturedPreview(inst, state.sim.amountUsd);
      let gainHtml = `<span class="muted" style="font-weight:600;">Ver análisis</span>`;
      if (prev.mode === "cash" && prev.gain != null) {
        const prefix = prev.gain >= 0 ? "+" : "";
        const valStr = prev.isArs ? `${prefix}${fmtArs(prev.gain)}` : `${prefix}${fmtUsd(prev.gain)}`;
        gainHtml = `<span class="tabular ${prev.gain >= 0 ? "success" : "danger"}" style="font-weight:700;">${valStr}</span> <span class="muted" style="font-size:10.5px; font-weight:500;">${esc(prev.horizonTag || "")}</span>`;
      } else if (prev.mode === "pct" && prev.pct != null) {
        const prefix = prev.pct >= 0 ? "+" : "";
        gainHtml = `<span class="tabular ${prev.pct >= 0 ? "success" : "danger"}" style="font-weight:700;">${prefix}${prev.pct.toFixed(1)}${esc(prev.suffix || "%")}</span> <span class="muted" style="font-size:10.5px; font-weight:500;">${esc(prev.horizonTag || "")}</span>`;
      }
      let rateStr;
      if (inst.kind === "cedear" || inst.kind === "arg_stock" || inst.kind === "us_stock") {
        if (inst.analyst_upside_pct != null && Number(inst.analyst_count || 0) >= 3) {
          const rLbl = recLabelEs(inst.recommendation_key);
          const r3 = inst.return_3y_pct != null ? ` · 3a ${inst.return_3y_pct >= 0 ? "+" : ""}${Number(inst.return_3y_pct).toFixed(0)}%` : "";
          rateStr = `Consenso ${inst.analyst_count}${rLbl ? " (" + esc(rLbl) + ")" : ""}${r3}`;
        } else if (inst.return_3y_pct != null) {
          rateStr = `Hist. 3a: ${inst.return_3y_pct >= 0 ? "+" : ""}${Number(inst.return_3y_pct).toFixed(1)}% · ${esc(inst.sector || "RV")}`;
        } else {
          rateStr = `Renta Variable · ${esc(inst.sector || "")}`;
        }
      } else if (inst.kind === "fci") {
        const rVal = inst.tea ?? inst.tna;
        rateStr = rVal != null ? `TEA ${Number(rVal).toFixed(1)}% ${esc(inst.currency)}` : `Rend. variable ${esc(inst.currency)}`;
      } else {
        const matYr = inst.maturity ? ` · ${String(inst.maturity).slice(0, 4)}` : "";
        rateStr = `TIR ${Number(inst.tir || 0).toFixed(1)}% USD${matYr}`;
      }
      return `
        <button type="button" class="inst-card ${active ? "active" : ""}" data-select-inst="${esc(inst.id)}" data-tip="${esc(inst.tooltip_es)}">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <span style="font-size:11.5px; font-weight:700;" class="muted">${esc(inst.short)}</span>
            <span style="width:9px; height:9px; border-radius:50%; background:${COLORS[idx % COLORS.length]};"></span>
          </div>
          <div style="font-size:14.5px; font-weight:700; margin-top:4px;">${esc(inst.name)}</div>
          <div style="display:flex; justify-content:space-between; align-items:baseline; gap:6px; margin-top:10px; padding-top:8px; border-top:1px solid var(--border); font-size:12px;">
            <span class="muted">${rateStr}</span>
            <span>${gainHtml}</span>
          </div>
        </button>
      `;
    }).join("");

    document.querySelectorAll("[data-select-inst]").forEach((btn) => {
      btn.addEventListener("click", () => selectInstrument(btn.dataset.selectInst));
    });
  }

  /* ---------- Simulador + Actualidad ---------- */
  async function selectInstrument(ticker) {
    state.sim.selectedTicker = ticker.toUpperCase();
    renderFeaturedCards();
    $("det-title").textContent = `Cargando ${state.sim.selectedTicker}...`;
    $("det-events-badge").textContent = "Consultando...";
    try {
      const detail = await apiFetch(`/api/instrument?ticker=${encodeURIComponent(state.sim.selectedTicker)}`);
      state.sim.detail = detail;
      state.newsLoadedAt = Date.now();
      updateClocksAndTimers();
      renderInstrumentDetail();
    } catch (err) {
      $("det-title").textContent = `No se pudo cargar ${state.sim.selectedTicker}`;
      $("det-desc").textContent = err.message;
    }
  }

  function renderInstrumentDetail() {
    const d = state.sim.detail;
    if (!d) return;
    const mep = getMep();
    const ccl = getCcl();
    const amountUsd = state.sim.amountUsd;
    const fee = calcFee(amountUsd, d.kind, state.sim.broker, state.sim.customFee);

    $("det-title").textContent = `${d.name || d.ticker} (${d.ticker})`;
    $("det-badge").textContent = d.kind.toUpperCase();
    $("det-desc").textContent = d.tooltip_es || "";

    const stageEl = $("det-stage-badge");
    const verifyEl = $("det-verify-badge");
    if (verifyEl) {
      const v = d.verification;
      if (v && Array.isArray(v.sources)) {
        verifyEl.classList.remove("hidden");
        if (v.status === "verified") {
          verifyEl.className = "badge badge-ok";
          verifyEl.textContent = `✓ Verificado · ${v.sources.length} fuentes`;
        } else if (v.status === "fallback") {
          verifyEl.className = "badge badge-info";
          verifyEl.textContent = `Respaldo · ${v.sources.join(" + ")}`;
        } else if (v.status === "divergence") {
          verifyEl.className = "badge badge-warn";
          verifyEl.textContent = `⚠ Revisar cruce`;
        } else {
          verifyEl.className = "badge badge-info";
          verifyEl.textContent = `${v.sources.join(" + ")}`;
        }
        verifyEl.setAttribute("data-tip", v.note || "");
      } else {
        verifyEl.classList.add("hidden");
      }
    }
    const lcBar = $("det-lifecycle-bar");
    const recEl = $("det-recommendation");

    let rows = [];
    let isArs = false;
    let investDisp = amountUsd;
    let totalDisp = 0;
    let nomText = "";
    let horizonText = "";
    let rateText = "—";
    let nextText = "";

    const isEq = ["cedear", "us_stock", "arg_stock"].includes(d.kind);
    let totalLabel = "Total estimado a cobrar";
    let gainLabel = "Ganancia neta";
    let rateLabel = "Tasa / Indicador clave";
    let totalTip = "Suma total que recibirías al final del plazo (tu capital invertido más los intereses o la ganancia estimada).";
    let gainTip = "Lo que ganás limpio por encima de lo que pusiste, ya descontando comisiones e impuestos del broker.";
    let rateTip = "TIR es la tasa anual real si mantenés un bono/ON hasta el vencimiento. En acciones mostramos indicadores de tendencia y valuación.";
    let eqHasProjection = true;

    if (d.kind === "fci") {
      stageEl.classList.add("hidden");
      lcBar.classList.add("hidden");
      isArs = d.currency !== "USD";
      const base = isArs ? amountUsd * mep : amountUsd;
      investDisp = base;
      const hasKnownRate = d.tea != null || d.tna != null;
      const tea = Number(hasKnownRate ? (d.tea ?? d.tna) : (isArs ? 18.0 : 5.0));
      const mRate = Math.pow(1 + tea / 100, 1 / 12) - 1;
      let bal = base;
      const baseNow = new Date();
      for (let m = 1; m <= 12; m++) {
        const gain = bal * mRate;
        bal += gain;
        const dt = new Date(baseNow.getFullYear(), baseNow.getMonth() + m, 1);
        const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-01`;
        rows.push({ fecha: iso, label: fmtShortDate(iso), tipo: "Rendimiento mensual estimado", monto: gain, acumulado: bal });
      }
      totalDisp = bal;
      nomText = `VCP: ${isArs ? fmtArs(d.price_live) : fmtUsd(d.price_live)} · T+${d.plazo_liq_dias ?? 0}`;
      horizonText = hasKnownRate ? "Proyección 12 meses" : "Estimación de referencia (fondo variable)";
      rateText = hasKnownRate ? `TEA ${tea.toFixed(1)}%` : `~${tea.toFixed(1)}% ${isArs ? "ARS" : "USD"} (var.)`;
      nextText = "Rescate según plazo del fondo";
      $("det-price-tag").textContent = `VCP unitario: ${isArs ? fmtArs(d.price_live) : fmtUsd(d.price_live)}`;
      $("det-chart-title").textContent = "Rendimiento mensual estimado (12 meses)";
      $("det-chart-subtitle").textContent = "Proyección compuesta a tasa actual";
      $("det-chart").innerHTML = renderBarSvg(rows, { valueKey: "monto", isArs, color: "var(--c2)" });
      $("det-table-wrap").classList.remove("hidden");
    } else if (isEq) {
      stageEl.classList.add("hidden");
      lcBar.classList.add("hidden");
      isArs = d.kind === "arg_stock" && d.currency === "ARS";
      investDisp = isArs ? amountUsd * mep : amountUsd;
      const netInv = fee.netAmount * (isArs ? mep : 1);
      const tech = d.technicals || {};
      const fund = d.fundamentals || {};
      const stats3y = d.history_3y_stats || {};
      const ret3 = stats3y.return_3y_pct;
      const cagr3 = stats3y.cagr_3y_pct;
      const ddHi = stats3y.pct_from_high;
      const upside = fund.analyst_upside_pct;
      const anCnt = Number(fund.analyst_count || 0);
      const hasConsensus = fund.target_mean_price > 0 && anCnt >= 3 && upside != null;

      if (d.kind === "cedear" && d.cedear_ars) {
        const qty = Math.floor((fee.netAmount * ccl) / d.cedear_ars);
        nomText = `≈ ${qty.toLocaleString("es-AR")} CEDEARs · Com: ${fmtUsd(fee.feeAmount)}`;
        $("det-price-tag").textContent = `US ${fmtUsd(d.price_live)} · CEDEAR ${fmtArs(d.cedear_ars)} (Ratio ${d.ratio || "?"}:1)`;
      } else {
        nomText = `Neto invertido: ${isArs ? fmtArs(netInv) : fmtUsd(netInv)} · Com: ${isArs ? fmtArs(fee.feeAmount * mep) : fmtUsd(fee.feeAmount)}`;
        $("det-price-tag").textContent = `Precio: ${isArs ? fmtArs(d.price_live) : fmtUsd(d.price_live)}`;
      }

      if (hasConsensus) {
        totalLabel = isArs ? "Consenso analistas (12m ARS)" : "Consenso Wall Street (12m)";
        gainLabel = isArs ? "Potencial est. (12m ARS)" : "Potencial est. (12m)";
        totalTip = "Promedio de precio objetivo a 12 meses estimado por analistas profesionales (Yahoo Finance). Es orientativo y NO está garantizado.";
        gainTip = "Diferencia estimada a 12 meses si la acción alcanzara el objetivo promedio de analistas, neta de comisión inicial.";
        totalDisp = netInv * (1 + Number(upside) / 100);
        const recEs = recLabelEs(fund.recommendation_key);
        const targetDisp = isArs ? fmtArs(fund.target_mean_price) : `USD ${Number(fund.target_mean_price).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        horizonText = `Obj. ${targetDisp} (${upside >= 0 ? "+" : ""}${Number(upside).toFixed(1)}%) · ${anCnt} anal.${recEs ? " (" + recEs + ")" : ""}`;
      } else if (ret3 != null) {
        totalLabel = "Si invertías hace 3 años";
        gainLabel = "Resultado histórico (3a)";
        totalTip = "Simulación real de cuánto tendrías hoy si hubieras invertido este monto hace 3 años. El pasado NO garantiza resultados futuros.";
        gainTip = "Ganancia o pérdida real acumulada en los últimos 3 años neta de comisión inicial.";
        totalDisp = netInv * (1 + Number(ret3) / 100);
        horizonText = `Dato histórico real (${ret3 >= 0 ? "+" : ""}${Number(ret3).toFixed(1)}%${cagr3 != null ? " · " + Number(cagr3).toFixed(1) + "%/año" : ""}) · pasado ≠ futuro`;
      } else {
        eqHasProjection = false;
        totalLabel = "Escenario variable";
        gainLabel = "Rendimiento futuro";
        totalDisp = investDisp;
        horizonText = "Sin suficiente histórico en Yahoo Finance";
      }

      rateLabel = "Indicadores clave";
      rateTip = "RSI-14 (<30 sobreventa, >70 sobrecompra), Forward P/E (valuación s/ ganancias esperadas) y distancia desde el máximo de 3 años.";
      rateText = tech.rsi_14 != null ? `RSI 14: ${tech.rsi_14}` : (fund.forward_pe ? `Fwd P/E: ${Number(fund.forward_pe).toFixed(1)}x` : "Renta Variable");
      const nextParts = [];
      if (ddHi != null) nextParts.push(`Desde máx 3a: ${Number(ddHi).toFixed(1)}%`);
      if (d.context?.earnings_date) nextParts.push(`Balance: ${d.context.earnings_date}`);
      else if (tech.rsi_14 != null && fund.forward_pe) nextParts.push(`Fwd P/E: ${Number(fund.forward_pe).toFixed(1)}x`);
      nextText = nextParts.join(" · ") || (tech.trend_signals?.rsi_zone || "Sin pagos fijos");

      $("det-chart-title").textContent = `Evolución histórica de los últimos 3 años (${d.currency === "ARS" ? "ARS" : "USD"})`;
      $("det-chart-subtitle").textContent = stats3y.low_3y != null
        ? `Retorno 3a: ${ret3 >= 0 ? "+" : ""}${ret3}%${cagr3 != null ? " (" + cagr3 + "%/año)" : ""} · Mín: ${stats3y.low_3y} · Máx: ${stats3y.high_3y}`
        : "Sin pagos fijos (renta variable)";
      $("det-chart").innerHTML = renderLineSvg3Y(d.history_3y || [], d.currency);
      $("det-table-wrap").classList.add("hidden");
    } else {
      // Renta fija (bond / ON / lecap): vida completa + pagos restantes
      isArs = d.currency === "ARS";
      investDisp = isArs ? amountUsd * mep : amountUsd;
      const netInv = fee.netAmount * (isArs ? mep : 1);
      const px = Number(d.price_live || 0);
      const blocks = px > 0 ? netInv / px : 0;
      const vn = Math.round(blocks * 100);

      const lc = d.lifecycle || {};
      const nowLocal = new Date();
      const todayIso = `${nowLocal.getFullYear()}-${String(nowLocal.getMonth() + 1).padStart(2, "0")}-${String(nowLocal.getDate()).padStart(2, "0")}`;
      const pastSlots = (lc.estimated_past_payments || [])
        .filter((p) => String(p.fecha || "").slice(0, 10) < todayIso)
        .map((p) => ({
          fecha: p.fecha,
          label: fmtShortDate(p.fecha),
          tipo: "Pago anterior (estimado)",
          monto: Number(p.monto || 0) * blocks,
          acumulado: 0,
          past: true
        }));

      let acc = 0;
      rows = (d.cashflows || []).map((cf) => {
        const pay = Number(cf.monto || 0) * blocks;
        acc += pay;
        return { fecha: cf.fecha, label: fmtShortDate(cf.fecha), tipo: "Cupón / Amortización", monto: pay, acumulado: acc, past: false };
      });
      totalDisp = acc;
      nomText = `≈ ${vn.toLocaleString("es-AR")} VN · Com: ${isArs ? fmtArs(fee.feeAmount * mep) : fmtUsd(fee.feeAmount)}`;
      horizonText = d.maturity ? `Vence ${d.maturity} (${rows.length} pagos rest.)` : `${rows.length} pagos`;
      rateText = d.tir != null ? `TIR ${Number(d.tir).toFixed(2)}%` : "Renta Fija";
      nextText = rows.length ? `Próx: ${rows[0].label} (${isArs ? fmtArs(rows[0].monto) : fmtUsd(rows[0].monto)})` : `Paridad ${d.parity ?? "—"}%`;
      $("det-price-tag").textContent = `Precio: ${isArs ? fmtArs(px) : fmtUsd(px)} c/100 VN · Paridad ${d.parity ?? "—"}% · Dur ${d.duration ?? "—"}a`;

      if (lc.stage_label) {
        stageEl.textContent = lc.stage_label;
        stageEl.className = `badge ${lc.stage_label === "Tramo final" ? "badge-warn" : "badge-ok"}`;
        stageEl.classList.remove("hidden");
        lcBar.classList.remove("hidden");
        $("det-lifecycle-text").textContent = `Ya devuelto: ${lc.amortized_pct}% · Por cobrar: ${lc.remaining_capital_pct}% (${lc.remaining_payments} pagos)`;
        $("det-lifecycle-track").innerHTML = `
          ${lc.amortized_pct > 0 ? `<div style="width:${lc.amortized_pct}%; background:var(--muted); opacity:0.45;" data-tip="Capital ya amortizado antes de hoy: ${lc.amortized_pct}%"></div>` : ""}
          <div style="width:${lc.remaining_capital_pct}%; background:var(--accent);" data-tip="Capital restante por cobrar desde hoy: ${lc.remaining_capital_pct}%"></div>
        `;
      } else {
        stageEl.classList.add("hidden");
        lcBar.classList.add("hidden");
      }

      $("det-chart-title").textContent = "Vida completa del título (pagos previos estimados vs. lo que queda por cobrar)";
      $("det-chart-subtitle").textContent = pastSlots.length ? "Barras grises = etapa previa · Barras azules = cobros desde hoy" : "Todos los pagos pendientes desde hoy";
      $("det-chart").innerHTML = renderBarSvg([...pastSlots, ...rows], { valueKey: "monto", isArs, color: "var(--c1)", splitToday: true });
      $("det-table-wrap").classList.remove("hidden");
    }

    const fmt = isArs ? fmtArs : fmtUsd;
    const gain = totalDisp - investDisp;
    const gainPct = investDisp > 0 ? (gain / investDisp) * 100 : 0;

    $("det-total-label").textContent = totalLabel;
    $("det-gain-label").textContent = gainLabel;
    if ($("det-rate-label")) $("det-rate-label").textContent = rateLabel;
    $("det-kpi-total-box")?.setAttribute("data-tip", totalTip);
    $("det-kpi-gain-box")?.setAttribute("data-tip", gainTip);
    $("det-kpi-rate-box")?.setAttribute("data-tip", rateTip);

    $("det-invest").textContent = fmt(investDisp);
    $("det-nominals").textContent = nomText;

    if (isEq && !eqHasProjection) {
      $("det-total").textContent = "Variable";
      $("det-horizon").textContent = horizonText;
      $("det-gain").textContent = "Sin tasa fija";
      $("det-gain").className = "kpi-value tabular muted";
      $("det-fee-note").textContent = `Renta variable · ${fee.note}`;
    } else {
      $("det-total").textContent = fmt(totalDisp);
      $("det-horizon").textContent = horizonText;
      $("det-gain").textContent = (gain >= 0 ? "+" : "") + fmt(gain);
      $("det-gain").className = `kpi-value tabular ${gain >= 0 ? "success" : "danger"}`;
      if (isEq && d.fundamentals?.target_mean_price > 0 && Number(d.fundamentals?.analyst_count || 0) >= 3) {
        const ret3 = d.history_3y_stats?.return_3y_pct;
        const h3Txt = ret3 != null ? ` · Hist. 3a: ${ret3 >= 0 ? "+" : ""}${ret3}% (pasado)` : "";
        $("det-fee-note").textContent = `${gain >= 0 ? "+" : ""}${gainPct.toFixed(1)}% neto est.${h3Txt}`;
      } else {
        $("det-fee-note").textContent = `${gain >= 0 ? "+" : ""}${gainPct.toFixed(1)}% neto · ${fee.note}`;
      }
    }
    $("det-rate").textContent = rateText;
    $("det-next").textContent = nextText;
    $("det-pro").textContent = d.pro || "—";
    $("det-con").textContent = d.con || "—";

    const diag = d.diagnosis;
    const diagBox = $("det-diagnosis-box");
    if (diagBox && diag) {
      diagBox.classList.remove("hidden");
      const vBadge = $("diag-verdict-badge");
      const rBadge = $("diag-risk-badge");
      const toneMap = { ok: "badge-ok", warn: "badge-warn", danger: "badge-danger", info: "badge-info" };
      vBadge.textContent = diag.verdict_label || "Diagnóstico";
      vBadge.className = `badge ${toneMap[diag.verdict_tone] || "badge-info"}`;
      rBadge.textContent = `Riesgo ${diag.risk_text || "—"}`;
      rBadge.className = `badge ${Number(diag.risk_score_5 || 3) >= 4 ? "badge-warn" : "badge-info"}`;
      $("diag-summary").textContent = diag.plain_summary_es || "";
      $("diag-for-who").textContent = diag.for_who_es || "";
      $("diag-avoid-if").textContent = diag.avoid_if_es || "";
      $("diag-method").textContent = diag.methodology_note_es || "";
      $("diag-signals").innerHTML = (diag.signals || []).map((s) => {
        const cCls = s.tone === "ok" ? "success" : (s.tone === "warn" ? "warning" : (s.tone === "danger" ? "danger" : ""));
        return `<span class="diag-sig-pill"><span class="muted">${esc(s.label)}:</span> <strong class="tabular ${cCls}">${esc(s.value)}</strong></span>`;
      }).join("");
      const aiBox = $("det-ai-analysis");
      if (aiBox) {
        aiBox.classList.add("hidden");
        aiBox.innerHTML = "";
      }
    } else if (diagBox) {
      diagBox.classList.add("hidden");
    }

    if (d.recommendation_es) {
      recEl.innerHTML = `<strong>Lectura rápida:</strong> ${esc(d.recommendation_es)}`;
      recEl.classList.remove("hidden");
    } else {
      recEl.classList.add("hidden");
    }

    if (!isEq) {
      $("det-tbody").innerHTML = rows.map((r) => `
        <tr>
          <td>${esc(r.fecha)}</td>
          <td class="muted">${esc(r.tipo)}</td>
          <td class="right success" style="font-weight:700;">+${fmt(r.monto)}</td>
          <td class="right">${fmt(r.acumulado)}</td>
        </tr>
      `).join("") || `<tr><td colspan="4" class="muted" style="text-align:center;">Sin flujos futuros disponibles.</td></tr>`;
    }

    renderContextSection(d.ticker, d.context || {});
  }

  function renderContextSection(ticker, ctx) {
    const alerts = ctx.alerts || [];
    const events = ctx.upcoming_events || [];
    const news = ctx.news || [];
    $("det-events-badge").textContent = `${events.length} hitos · ${news.length} noticias`;

    $("det-alerts").innerHTML = alerts.map((a) => `
      <div class="badge badge-warn" style="padding:7px 10px; border-radius:9px; font-size:12px; justify-content:flex-start;">
        ⚠ ${esc(a)}
      </div>
    `).join("");

    $("det-events").innerHTML = events.length
      ? events.map((ev) => `
        <div class="news-item">
          <div style="display:flex; justify-content:space-between; gap:8px; font-size:12px;">
            <strong>${esc(ev.titulo)}</strong>
            <span class="badge badge-info">${esc(ev.fecha)}</span>
          </div>
          <div class="muted" style="font-size:12px;">${esc(ev.impacto_criollo)}</div>
        </div>
      `).join("")
      : `<div class="muted" style="font-size:12px;">Sin hitos macro/corporativos próximos detectados.</div>`;

    $("det-news").innerHTML = news.length
      ? news.map((n, i) => `
        <div class="news-item">
          <div style="font-size:12.5px; font-weight:600;">${esc(n.title)}</div>
          ${n.summary ? `<div class="muted" style="font-size:11.5px; line-height:1.4;">${esc(n.summary)}</div>` : ""}
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
            <span class="muted" style="font-size:11px;">${esc(n.publisher)} ${n.published_at ? "· " + esc(n.published_at) : ""}</span>
            <div style="display:flex; gap:6px;">
              ${n.link ? `<a href="${esc(n.link)}" target="_blank" rel="noopener" class="btn btn-sm" style="text-decoration:none;">Ver nota</a>` : ""}
              <button type="button" class="btn btn-sm btn-primary btn-explain" data-idx="${i}" data-ticker="${esc(ticker)}">Explicame esta noticia</button>
            </div>
          </div>
          <div id="explain-slot-${i}" class="hidden"></div>
        </div>
      `).join("")
      : `<div class="muted" style="font-size:12px;">No se encontraron noticias recientes para este ticker.</div>`;

    document.querySelectorAll(".btn-explain").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const idx = parseInt(btn.dataset.idx, 10);
        const item = news[idx];
        const slot = $(`explain-slot-${idx}`);
        slot.classList.remove("hidden");
        slot.innerHTML = `<div class="explain-box muted">Analizando noticia y métricas...</div>`;
        try {
          const exp = await apiFetch("/api/explain-news", {
            method: "POST",
            body: JSON.stringify({
              ticker: btn.dataset.ticker,
              title: item.title,
              publisher: item.publisher,
              summary: item.summary || ""
            })
          });
          slot.innerHTML = `
            <div class="explain-box">
              <div><strong>Qué pasó:</strong> ${esc(exp.que_paso)}</div>
              <div><strong>Cómo puede impactar:</strong> ${esc(exp.como_impacta)}</div>
              <div><strong>Qué mirar hoy y por qué:</strong> ${esc(exp.que_mirar)}</div>
            </div>
          `;
        } catch (err) {
          slot.innerHTML = `<div class="explain-box danger">Error: ${esc(err.message)}</div>`;
        }
      });
    });
  }

  /* ---------- Search autocomplete ---------- */
  function wireSearch(inputEl, resultsEl, onPick) {
    let timer = null;
    inputEl.addEventListener("input", () => {
      clearTimeout(timer);
      const q = inputEl.value.trim();
      if (q.length < 2) {
        resultsEl.classList.add("hidden");
        return;
      }
      timer = setTimeout(async () => {
        try {
          const data = await apiFetch(`/api/screen?q=${encodeURIComponent(q)}&limit=12`);
          const res = data.results || [];
          if (!res.length) {
            resultsEl.innerHTML = `<div class="search-item muted">Sin resultados para "${esc(q)}" (igual podés probar Enter como ticker US)</div>`;
          } else {
            resultsEl.innerHTML = res.map((r) => `
              <button type="button" class="search-item" data-pick="${esc(r.ticker)}">
                <span><strong>${esc(r.ticker)}</strong> · <span class="muted">${esc(r.name)}</span></span>
                <span class="badge badge-info">${esc(r.subtipo || r.kind)}</span>
              </button>
            `).join("");
          }
          resultsEl.classList.remove("hidden");
          resultsEl.querySelectorAll("[data-pick]").forEach((b) => {
            b.addEventListener("click", () => {
              resultsEl.classList.add("hidden");
              onPick(b.dataset.pick);
            });
          });
        } catch {
          resultsEl.classList.add("hidden");
        }
      }, 240);
    });
    document.addEventListener("click", (e) => {
      if (!e.target.closest(".search-box")) resultsEl.classList.add("hidden");
    });
  }

  /* ---------- Mi Cartera (localStorage) ---------- */
  function loadPortfolioLocal() {
    try {
      const raw = localStorage.getItem(LS_PORTFOLIO);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) state.portfolio = parsed;
      }
    } catch {
      state.portfolio = [];
    }
  }
  function savePortfolioLocal() {
    localStorage.setItem(LS_PORTFOLIO, JSON.stringify(state.portfolio));
  }

  function loadDemoPortfolio() {
    state.portfolio = [
      { ticker: "SPY", asset_type: "auto", quantity: 10 },
      { ticker: "AL30D", asset_type: "auto", quantity: 500 },
      { ticker: "YM42D", asset_type: "auto", quantity: 400 },
      { ticker: "USD", asset_type: "auto", quantity: 500 }
    ];
    savePortfolioLocal();
    refreshPortfolio();
  }

  async function refreshPortfolio() {
    if (!state.portfolio.length) {
      state.lastPortfolioEval = null;
      state.lastPortfolioCf = null;
      $("p-usd-mep").textContent = "USD 0,00";
      $("p-usd-ccl").textContent = "CCL: USD 0,00";
      $("p-ars").textContent = "$0";
      $("p-count").textContent = "0 posiciones";
      $("p-exit-fee").textContent = "USD 0,00";
      $("p-cf-total").textContent = "USD 0,00";
      $("p-cf-tir").textContent = "TIR ponderada: —";
      if ($("p-donut-chart")) $("p-donut-chart").innerHTML = "";
      $("p-alloc-bar").innerHTML = "";
      $("p-class-legend").innerHTML = "";
      $("p-tbody").innerHTML = `<tr><td colspan="8" class="muted" style="text-align:center;">Tu cartera está vacía. Agregá un activo arriba, tocá + Operación o cargá un ejemplo.</td></tr>`;
      $("p-cf-chart").innerHTML = `<div class="muted" style="padding:16px; text-align:center;">Agregá bonos u ONs para ver tu calendario combinado.</div>`;
      $("p-news-list").innerHTML = `<div class="muted" style="font-size:12px;">Agregá activos para ver sus noticias y eventos.</div>`;
      evaluateAlerts();
      renderDashboard();
      return;
    }

    const broker = $("port-broker").value;
    $("p-broker-label").textContent = BROKERS[broker]?.label || broker;
    try {
      const [ev, cf] = await Promise.all([
        apiFetch("/api/portfolio/evaluate", {
          method: "POST",
          body: JSON.stringify({ holdings: state.portfolio, broker })
        }),
        apiFetch("/api/portfolio/cashflows", {
          method: "POST",
          body: JSON.stringify({ holdings: state.portfolio, months: 24 })
        })
      ]);
      state.lastPortfolioEval = ev;
      state.lastPortfolioCf = cf;

      $("p-usd-mep").textContent = fmtUsd(ev.total_value_usd_mep);
      $("p-usd-ccl").textContent = `CCL: ${fmtUsd(ev.total_value_usd_ccl)}`;
      $("p-ars").textContent = fmtArs(ev.total_value_ars);
      $("p-count").textContent = `${(ev.holdings || []).length} posiciones activas`;
      $("p-exit-fee").textContent = fmtUsd(ev.estimated_exit_fee_usd || 0);
      $("p-cf-total").textContent = fmtUsd(cf.total_to_collect_usd || 0);
      $("p-cf-tir").textContent = `TIR ponderada RF: ${cf.weighted_tir_pct != null ? cf.weighted_tir_pct + "%" : "—"}`;
      $("p-warnings").textContent = (ev.warnings || []).length ? "Aviso: " + ev.warnings.join(" | ") : "";

      const classes = Object.entries(ev.weights_by_asset_class_pct || {});
      if ($("p-donut-chart")) {
        $("p-donut-chart").innerHTML = renderDonutSvg(ev.weights_by_asset_class_pct || {}, ev.total_value_usd_mep || 0);
      }
      $("p-alloc-bar").innerHTML = classes.map(([k, pct], idx) =>
        `<div style="width:${pct}%; background:${COLORS[idx % COLORS.length]}" data-tip="${esc(k)}: ${pct}%"></div>`
      ).join("");
      $("p-class-legend").innerHTML = classes.map(([k, pct], idx) =>
        `<span style="display:inline-flex; align-items:center; gap:5px;"><span style="width:8px; height:8px; border-radius:50%; background:${COLORS[idx % COLORS.length]};"></span>${esc(k)} <strong>${pct}%</strong></span>`
      ).join("");

      $("p-tbody").innerHTML = (ev.holdings || []).map((h) => {
        const pnlBadge = h.pnl_pct != null
          ? ` <span class="badge ${h.pnl_usd >= 0 ? "badge-ok" : "badge-danger"}">${h.pnl_pct >= 0 ? "+" : ""}${Number(h.pnl_pct).toFixed(1)}%</span>`
          : "";
        return `
        <tr>
          <td><strong data-tip="${esc(h.tooltip_es)}">${esc(h.ticker)}</strong>${pnlBadge}</td>
          <td><span class="badge badge-info">${esc(h.asset_type)}</span></td>
          <td class="right">${Number(h.quantity).toLocaleString("es-AR", { maximumFractionDigits: 4 })}</td>
          <td class="right">${h.unit_price_usd != null ? fmtUsd(h.unit_price_usd) : (h.unit_price_ars != null ? fmtArs(h.unit_price_ars) : "—")}</td>
          <td class="right"><strong>${fmtUsd(h.value_usd_mep)}</strong></td>
          <td class="right muted">${fmtArs(h.value_ars)}</td>
          <td class="right">${h.weight_pct}%</td>
          <td class="right"><button type="button" class="btn btn-sm btn-del-hold" data-del="${esc(h.ticker)}">Quitar</button></td>
        </tr>
      `;
      }).join("");

      document.querySelectorAll(".btn-del-hold").forEach((b) => {
        b.addEventListener("click", () => {
          const tk = b.dataset.del.toUpperCase();
          state.portfolio = state.portfolio.filter((x) => String(x.ticker).toUpperCase() !== tk);
          savePortfolioLocal();
          refreshPortfolio();
        });
      });

      $("p-cf-chart").innerHTML = renderBarSvg(
        (cf.monthly_summary || []).map((m) => ({ ...m, label: fmtShortDate(m.month) })),
        { valueKey: "total_usd", isArs: false, color: "var(--c1)" }
      );
      evaluateAlerts();
      renderDashboard();
    } catch (err) {
      $("p-warnings").textContent = `Error al valuar cartera: ${err.message}`;
      renderDashboard();
    }
  }

  async function refreshPortfolioNews() {
    const list = $("p-news-list");
    const tickers = state.portfolio
      .map((h) => String(h.ticker).toUpperCase())
      .filter((t) => !["ARS", "USD", "CASH_ARS", "CASH_USD"].includes(t))
      .slice(0, 4);
    if (!tickers.length) {
      list.innerHTML = `<div class="muted" style="font-size:12px;">Sin activos para consultar noticias.</div>`;
      return;
    }
    list.innerHTML = `<div class="muted" style="font-size:12px;">Cargando actualidad de tus activos...</div>`;
    const results = await Promise.allSettled(tickers.map((t) => apiFetch(`/api/context?ticker=${encodeURIComponent(t)}`)));
    state.newsLoadedAt = Date.now();
    const cards = [];
    results.forEach((r, idx) => {
      if (r.status !== "fulfilled") return;
      const ctx = r.value;
      const topNews = (ctx.news || [])[0];
      const topAlert = (ctx.alerts || [])[0];
      cards.push(`
        <div class="news-item">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <strong>${esc(tickers[idx])}</strong>
            ${ctx.earnings_date ? `<span class="badge badge-info">Balance: ${esc(ctx.earnings_date)}</span>` : ""}
          </div>
          ${topAlert ? `<div class="warning" style="font-size:11.5px;">⚠ ${esc(topAlert)}</div>` : ""}
          ${topNews ? `<div style="font-size:12px;">${esc(topNews.title)} <span class="muted">(${esc(topNews.publisher)})</span></div>` : `<div class="muted" style="font-size:12px;">Sin titulares recientes.</div>`}
        </div>
      `);
    });
    list.innerHTML = cards.join("") || `<div class="muted">Sin novedades.</div>`;
  }

  /* ---------- Comparador (mismo horizonte exacto, USD vs ARS separados) ---------- */
  function renderComparison() {
    const insts = state.discover?.instruments || state.snapshot?.instruments || [];
    const amountUsd = state.sim.amountUsd;
    const years = state.comparador.horizonYears;
    const mep = getMep();
    const amountArs = amountUsd * mep;
    $("comp-amount").textContent = fmtUsd(amountUsd);

    const usdRows = [];
    const arsRows = [];
    const scatterItems = [];

    insts.forEach((inst) => {
      const fee = calcFee(amountUsd, inst.kind, state.sim.broker, state.sim.customFee);
      if (inst.currency === "ARS" || (inst.kind === "fci" && inst.currency !== "USD")) {
        if (inst.kind === "arg_stock") {
          const histCagr = inst.cagr_3y_pct != null ? Math.max(-25, Math.min(80, Number(inst.cagr_3y_pct))) : 15.0;
          const eqArs = fee.netAmount * mep * Math.pow(1 + histCagr / 100, years);
          const gainPct = ((eqArs - amountArs) / amountArs) * 100;
          arsRows.push({
            inst,
            eqArs,
            gainPct,
            note: `Acción AR en ARS · ref. histórica ${histCagr >= 0 ? "+" : ""}${histCagr.toFixed(1)}%/año (no garantizado)`
          });
          return;
        }
        const annualPct = Number(inst.tea || inst.tna || 18.0);
        const eqArs = amountArs * Math.pow(1 + annualPct / 100, years);
        const gainPct = ((eqArs - amountArs) / amountArs) * 100;
        arsRows.push({
          inst,
          eqArs,
          gainPct,
          note: `En ARS al ${annualPct.toFixed(1)}% TEA nominal (${years} año(s)) · en USD depende de la suba del dólar`
        });
        return;
      }

      let annualPct = 0;
      let note = `Proyectado a ${years} año(s) en USD`;
      if (inst.kind === "fci") {
        annualPct = Number(inst.tea || inst.tna || 5.0);
        note = inst.tea || inst.tna
          ? `FCI en USD al ${annualPct.toFixed(1)}% TEA (${years} año(s))`
          : `FCI en USD · estimación de referencia ${annualPct.toFixed(1)}% anual`;
      } else if (inst.kind === "on" || inst.kind === "bond") {
        annualPct = Number(inst.tir || 8.0);
        if (inst.maturity) {
          const matDate = new Date(inst.maturity);
          const yrsToMat = (matDate - new Date()) / (365 * 86400 * 1000);
          if (yrsToMat < years) {
            note = `Fija · vence ${fmtShortDate(inst.maturity)} · reinvirtiendo a ${annualPct.toFixed(1)}% TIR`;
          } else {
            note = `Fija · TIR actual ${annualPct.toFixed(1)}% anual USD`;
          }
        } else {
          note = `Fija · TIR actual ${annualPct.toFixed(1)}% anual USD`;
        }
        scatterItems.push({ ...inst, _plotRate: annualPct });
      } else {
        if (inst.analyst_upside_pct != null && Number(inst.analyst_count || 0) >= 3) {
          annualPct = Math.max(-15, Math.min(28, Number(inst.analyst_upside_pct)));
          const cappedNote = Number(inst.analyst_upside_pct) > 28 ? ` (consenso 12m +${Number(inst.analyst_upside_pct).toFixed(0)}%, tope gráfico 28%/año)` : "";
          note = `Var. · Consenso ${inst.analyst_count} anal. 12m (${Number(inst.analyst_upside_pct) >= 0 ? "+" : ""}${Number(inst.analyst_upside_pct).toFixed(1)}%)${cappedNote}`;
        } else if (inst.cagr_3y_pct != null) {
          annualPct = Math.max(-15, Math.min(25, Number(inst.cagr_3y_pct)));
          note = `Var. · Hist. real 3a ${Number(inst.cagr_3y_pct) >= 0 ? "+" : ""}${Number(inst.cagr_3y_pct).toFixed(1)}%/año (no garantizado)`;
        } else {
          annualPct = 9.0;
          note = `Var. · Referencia histórica USD (no garantizado)`;
        }
        scatterItems.push({ ...inst, _plotRate: annualPct });
      }

      const eqUsd = fee.netAmount * Math.pow(1 + annualPct / 100, years);
      const gainPct = ((eqUsd - amountUsd) / amountUsd) * 100;
      usdRows.push({ inst, eqUsd, gainPct, note });
    });

    // Benchmarks en vivo del mismo horizonte (Tesoro EE. UU. 10Y en USD + Plazo Fijo en ARS)
    const extras = state.snapshot?.extras || {};
    const us10Yield = Number(extras.us_10y_treasury?.yield_pct);
    if (us10Yield > 0) {
      const eqUs10 = amountUsd * Math.pow(1 + us10Yield / 100, years);
      const us10Inst = {
        id: "US10Y",
        name: "Tesoro EE. UU. 10Y (Ref. USD)",
        kind: "bench",
        tir: us10Yield,
        risk_level: 1.0,
        tooltip_es: "Bono del Tesoro estadounidense a 10 años (FRED). Es la referencia global libre de riesgo para medir cuánto extra paga invertir en Argentina."
      };
      usdRows.push({
        inst: us10Inst,
        eqUsd: eqUs10,
        gainPct: ((eqUs10 - amountUsd) / amountUsd) * 100,
        note: `Referencia global sin riesgo USD al ${us10Yield.toFixed(2)}% anual (${years} año(s))`
      });
      scatterItems.push({ ...us10Inst, _plotRate: us10Yield });
    }

    const pfTna = Number(extras.plazo_fijo?.galicia_tna_pct || extras.plazo_fijo?.avg_tna_pct);
    if (pfTna > 0) {
      const eqPfArs = amountArs * Math.pow(1 + pfTna / 100, years);
      arsRows.push({
        inst: {
          id: "PF-ARS",
          name: `Plazo Fijo ${extras.plazo_fijo?.galicia_tna_pct ? "Galicia" : "Promedio"} (Ref. ARS)`,
          kind: "fci",
          tooltip_es: "Referencia de plazo fijo bancario en pesos informada al BCRA. En dólares reales depende de cuánto suba el tipo de cambio."
        },
        eqArs: eqPfArs,
        gainPct: ((eqPfArs - amountArs) / amountArs) * 100,
        note: `En ARS al ${pfTna.toFixed(1)}% TNA nominal (${years} año(s)) · en USD depende de la suba del dólar`
      });
    }

    usdRows.sort((a, b) => b.eqUsd - a.eqUsd);
    arsRows.sort((a, b) => b.eqArs - a.eqArs);

    const maxUsd = Math.max(...usdRows.map((r) => r.eqUsd), 1);
    const maxArs = Math.max(...arsRows.map((r) => r.eqArs), 1);

    let htmlBars = `<div class="muted" style="font-size:11.5px; font-weight:700; text-transform:uppercase; letter-spacing:0.04em;">En Dólares (USD) — comparables de igual a igual a ${years} año(s)</div>`;
    htmlBars += usdRows.map(({ inst, eqUsd, gainPct, note }, idx) => {
      const w = Math.max(8, Math.round((eqUsd / maxUsd) * 100));
      const color = COLORS[idx % COLORS.length];
      return `
        <div data-tip="${esc(inst.tooltip_es)}">
          <div style="display:flex; justify-content:space-between; font-size:12.5px; margin-bottom:2px; flex-wrap:wrap; gap:6px;">
            <span><strong style="color:${color};">●</strong> <strong>${esc(inst.name)}</strong> <span class="muted">(${esc(note)})</span></span>
            <span class="tabular"><strong>${fmtUsd(eqUsd)}</strong> <span class="${gainPct >= 0 ? "success" : "danger"}">(${gainPct >= 0 ? "+" : ""}${gainPct.toFixed(1)}%)</span></span>
          </div>
          <div class="alloc-bar" style="height:10px;"><div style="width:${w}%; background:${color};"></div></div>
        </div>
      `;
    }).join("");

    if (arsRows.length) {
      htmlBars += `<div class="muted" style="font-size:11.5px; font-weight:700; text-transform:uppercase; letter-spacing:0.04em; margin-top:10px; padding-top:10px; border-top:1px solid var(--border);">En Pesos (ARS) — tasa nominal en pesos (no comparable directo con USD)</div>`;
      htmlBars += arsRows.map(({ inst, eqArs, gainPct, note }, idx) => {
        const w = Math.max(8, Math.round((eqArs / maxArs) * 100));
        const color = COLORS[(usdRows.length + idx) % COLORS.length];
        return `
          <div data-tip="${esc(inst.tooltip_es)}">
            <div style="display:flex; justify-content:space-between; font-size:12.5px; margin-bottom:2px; flex-wrap:wrap; gap:6px;">
              <span><strong style="color:${color};">●</strong> <strong>${esc(inst.name)}</strong> <span class="muted">(${esc(note)})</span></span>
              <span class="tabular"><strong>${fmtArs(eqArs)} ARS</strong> <span class="muted">(${gainPct >= 0 ? "+" : ""}${gainPct.toFixed(1)}% ARS)</span></span>
            </div>
            <div class="alloc-bar" style="height:10px;"><div style="width:${w}%; background:${color}; opacity:0.75;"></div></div>
          </div>
        `;
      }).join("");
    }

    $("comp-bars").innerHTML = htmlBars;

    const W = 580, H = 220, padL = 46, padB = 34, padT = 20, padR = 24;
    const pW = W - padL - padR, pH = H - padT - padB;
    const usdInsts = scatterItems;
    const pts = usdInsts.map((inst, idx) => {
      const r = Number(inst.risk_level || 3);
      const t = Math.max(0, Math.min(Number(inst._plotRate ?? inst.tir ?? 9), 28));
      const x = padL + ((r - 1) / 4) * pW;
      const y = padT + pH - (t / 28) * pH;
      return `<g>
        <circle cx="${x}" cy="${y}" r="8" fill="${COLORS[idx % COLORS.length]}"></circle>
        <text x="${x}" y="${y - 12}" text-anchor="middle" fill="var(--text)" font-size="11.5" font-weight="600">${esc(inst.id)} (${t.toFixed(1)}%)</text>
      </g>`;
    }).join("");
    $("comp-scatter").innerHTML = `<svg viewBox="0 0 ${W} ${H}" style="width:100%; height:auto; display:block;">
      <line x1="${padL}" y1="${padT + pH}" x2="${W - padR}" y2="${padT + pH}" stroke="var(--border)" />
      <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + pH}" stroke="var(--border)" />
      <text x="${padL - 8}" y="${padT + 8}" text-anchor="end" fill="var(--muted)" font-size="11">28%</text>
      <text x="${padL - 8}" y="${padT + pH / 2 + 4}" text-anchor="end" fill="var(--muted)" font-size="11">14%</text>
      <text x="${padL - 8}" y="${padT + pH + 4}" text-anchor="end" fill="var(--muted)" font-size="11">0%</text>
      <text x="${padL + 36}" y="${H - 8}" text-anchor="middle" fill="var(--muted)" font-size="11">Menor riesgo</text>
      <text x="${W - padR - 40}" y="${H - 8}" text-anchor="middle" fill="var(--muted)" font-size="11">Mayor riesgo</text>
      ${pts}
    </svg>`;
  }

  /* ---------- Mi Plan (Objetivos y Retiro) ---------- */
  function saveGoalPlanLocal() {
    const gp = state.goalPlan;
    const toSave = {
      goalType: gp.goalType,
      currency: gp.currency,
      age: gp.age,
      targetYears: gp.targetYears,
      initialAmount: gp.initialAmount,
      monthlyContribution: gp.monthlyContribution,
      targetMonthlyIncome: gp.targetMonthlyIncome,
      targetCapital: gp.targetCapital,
      emergencyFund: gp.emergencyFund,
      incomeStability: gp.incomeStability,
      drawdownReaction: gp.drawdownReaction,
      experience: gp.experience,
      broker: gp.broker,
      profileOverride: gp.profileOverride
    };
    localStorage.setItem(LS_GOAL_PLAN, JSON.stringify(toSave));
  }

  function loadGoalPlanLocal() {
    try {
      const saved = JSON.parse(localStorage.getItem(LS_GOAL_PLAN) || "null");
      if (saved && typeof saved === "object") {
        Object.assign(state.goalPlan, saved);
      }
    } catch { /* ignore */ }
  }

  function captureGoalWizardInputs() {
    const gp = state.goalPlan;
    const ageVal = parseInt($("gp-age")?.value, 10);
    if (!Number.isNaN(ageVal) && ageVal > 0) gp.age = ageVal;
    const yrsVal = parseInt($("gp-years")?.value, 10);
    if (!Number.isNaN(yrsVal) && yrsVal > 0) gp.targetYears = yrsVal;
    const initVal = parseFloat($("gp-initial")?.value);
    if (!Number.isNaN(initVal) && initVal >= 0) gp.initialAmount = initVal;
    const mVal = parseFloat($("gp-monthly")?.value);
    if (!Number.isNaN(mVal) && mVal >= 0) gp.monthlyContribution = mVal;
    const incVal = parseFloat($("gp-target-income")?.value);
    if (!Number.isNaN(incVal) && incVal > 0) gp.targetMonthlyIncome = incVal;
    const capVal = parseFloat($("gp-target-capital")?.value);
    if (!Number.isNaN(capVal) && capVal > 0) gp.targetCapital = capVal;
    const brVal = $("gp-broker")?.value;
    if (brVal) gp.broker = brVal;
  }

  function syncGoalWizardUi() {
    const gp = state.goalPlan;
    $("gp-age").value = gp.age;
    $("gp-years").value = gp.targetYears;
    $("gp-target-age-hint").textContent = `Meta estimada a los ${Number(gp.age) + Number(gp.targetYears)} años`;
    $("gp-initial").value = gp.initialAmount;
    $("gp-monthly").value = gp.monthlyContribution;
    $("gp-target-income").value = gp.targetMonthlyIncome;
    $("gp-target-capital").value = gp.targetCapital;
    $("gp-broker").value = gp.broker || "iol_gold";

    $("gp-curr-usd").classList.toggle("active", gp.currency === "USD");
    $("gp-curr-ars").classList.toggle("active", gp.currency !== "USD");

    const needsIncome = gp.goalType === "retiro" || gp.goalType === "renta";
    $("gp-income-wrap").classList.toggle("hidden", !needsIncome);
    $("gp-capital-wrap").classList.toggle("hidden", needsIncome);

    document.querySelectorAll("[data-gp-goal]").forEach((b) => b.classList.toggle("active", b.dataset.gpGoal === gp.goalType));
    document.querySelectorAll("[data-gp-ef]").forEach((b) => b.classList.toggle("active", b.dataset.gpEf === gp.emergencyFund));
    document.querySelectorAll("[data-gp-inc]").forEach((b) => b.classList.toggle("active", b.dataset.gpInc === gp.incomeStability));
    document.querySelectorAll("[data-gp-dd]").forEach((b) => b.classList.toggle("active", b.dataset.gpDd === gp.drawdownReaction));
    document.querySelectorAll("[data-gp-exp]").forEach((b) => b.classList.toggle("active", b.dataset.gpExp === gp.experience));

    setGoalStep(gp.step || 1);
  }

  function setGoalStep(step) {
    const s = Math.max(1, Math.min(3, step));
    state.goalPlan.step = s;
    [1, 2, 3].forEach((n) => $(`gp-step-${n}`).classList.toggle("hidden", n !== s));
    document.querySelectorAll("[data-gp-step-btn]").forEach((b) => {
      b.classList.toggle("active", parseInt(b.dataset.gpStepBtn, 10) === s);
    });
    const labels = ["Objetivo y horizonte", "Tus números actuales", "Capacidad y tolerancia al riesgo"];
    $("gp-step-status").textContent = `Paso ${s} de 3 · ${labels[s - 1]}`;
    $("gp-prev").classList.toggle("hidden", s === 1);
    $("gp-next").classList.toggle("hidden", s === 3);
    $("gp-submit").classList.toggle("hidden", s !== 3);
  }

  function fmtShortUsd(v) {
    const num = Number(v || 0);
    if (num >= 1000000) return `$${(num / 1000000).toFixed(1).replace(".", ",")}M`;
    if (num >= 1000) return `$${Math.round(num / 1000).toLocaleString("es-AR")}k`;
    return `$${Math.round(num)}`;
  }

  function renderGoalProjectionSvg(series, targetUsd) {
    if (!series?.length) return "";
    const W = 540, H = 220, padL = 56, padR = 16, padT = 22, padB = 32;
    const pW = W - padL - padR, pH = H - padT - padB;
    const maxVal = Math.max(
      targetUsd || 0,
      ...series.map((p) => Number(p.optimistic_usd || p.base_usd || 0)),
      1
    );
    const n = series.length;
    const xAt = (i) => padL + (n > 1 ? (i / (n - 1)) * pW : pW / 2);
    const yAt = (v) => padT + pH - (Math.max(0, Number(v || 0)) / maxVal) * pH;

    const poly = (key) => series.map((p, i) => `${xAt(i).toFixed(1)},${yAt(p[key]).toFixed(1)}`).join(" ");
    const bandTop = series.map((p, i) => `${xAt(i).toFixed(1)},${yAt(p.optimistic_usd).toFixed(1)}`);
    const bandBot = [...series].reverse().map((p, i) => `${xAt(n - 1 - i).toFixed(1)},${yAt(p.pessimistic_usd).toFixed(1)}`);

    const targetY = targetUsd > 0 ? yAt(targetUsd) : null;
    const targetLabelY = targetY != null ? (targetY < padT + 14 ? targetY + 13 : targetY - 5) : padT + 10;
    const labelIdx = n > 6 ? [0, Math.floor((n - 1) / 3), Math.floor((2 * (n - 1)) / 3), n - 1] : series.map((_, i) => i);
    const xLabels = labelIdx.map((i, idx) => {
      const anchor = idx === 0 ? "start" : (idx === labelIdx.length - 1 ? "end" : "middle");
      return `<text x="${xAt(i)}" y="${H - 10}" text-anchor="${anchor}" fill="var(--muted)" font-size="10.5">Año ${series[i].year} (${series[i].age}a)</text>`;
    }).join("");

    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%; height:auto; display:block;">
      <polygon points="${[...bandTop, ...bandBot].join(" ")}" fill="var(--accent-soft)" />
      <line x1="${padL}" y1="${padT + pH}" x2="${W - padR}" y2="${padT + pH}" stroke="var(--border)" />
      ${targetY != null ? `<line x1="${padL}" y1="${targetY}" x2="${W - padR}" y2="${targetY}" stroke="var(--success)" stroke-width="1.5" stroke-dasharray="5 4" />
        <text x="${W - padR}" y="${targetLabelY}" text-anchor="end" fill="var(--success)" font-size="10.5" font-weight="600">Meta USD ${Math.round(targetUsd).toLocaleString("es-AR")}</text>` : ""}
      <polyline fill="none" stroke="var(--muted)" stroke-width="1.8" stroke-dasharray="4 3" points="${poly("contributed_usd")}" />
      <polyline fill="none" stroke="var(--accent)" stroke-width="2.8" points="${poly("base_usd")}" />
      <circle cx="${xAt(n - 1)}" cy="${yAt(series[n - 1].base_usd)}" r="4.5" fill="var(--accent)" />
      <text x="${padL - 6}" y="${padT + 10}" text-anchor="end" fill="var(--muted)" font-size="10">${fmtShortUsd(maxVal)}</text>
      <text x="${padL - 6}" y="${padT + pH / 2}" text-anchor="end" fill="var(--muted)" font-size="10">${fmtShortUsd(maxVal / 2)}</text>
      <text x="${padL - 6}" y="${padT + pH}" text-anchor="end" fill="var(--muted)" font-size="10">$0</text>
      ${xLabels}
    </svg>`;
  }

  const GP_CLASS_TIPS = {
    "Liquidez T+0": "Dinero disponible en el día (por ejemplo fondos Money Market en pesos). Sirve de colchón para urgencias sin tener que vender inversiones en un mal momento.",
    "Renta Fija USD": "Bonos y Obligaciones Negociables de empresas que pagan intereses en dólares en fechas conocidas. Aportan estabilidad y pagos previsibles.",
    "Renta Variable": "Acciones y ETFs de EE. UU. (vía CEDEARs) como el S&P 500 o Nasdaq. Suben y bajan más en el corto plazo, pero históricamente generan el mayor crecimiento a largo plazo."
  };

  const GP_TICKER_TIPS = {
    FIMA: "Fondo Común Money Market en pesos con rescate en el día (T+0). Rinde intereses diarios casi sin volatilidad; sirve como liquidez inmediata para emergencias.",
    YM42D: "Obligación Negociable de YPF en dólares. Es un bono privado que paga cupones semestrales en USD y devuelve el capital al vencimiento.",
    YM43O: "Obligación Negociable de YPF en dólares. Bono corporativo que paga intereses en USD y ayuda a generar flujo previsible.",
    IRCPD: "Obligación Negociable de IRSA en dólares. Bono corporativo que paga intereses en dólares y diversifica fuera del sector petrolero.",
    AO27D: "Bono soberano argentino en dólares (Ley Local) de plazo corto-medio con pagos periódicos en USD.",
    AL30D: "Bono soberano argentino en dólares (Ley Local) con pagos semestrales y alta liquidez diaria en bolsa; mayor potencial de rendimiento con mayor volatilidad.",
    GD30D: "Bono soberano argentino en dólares bajo Ley Nueva York con pagos semestrales en USD.",
    SPY: "CEDEAR del ETF que agrupa las 500 empresas más grandes de EE. UU. (Apple, Microsoft, Amazon, Nvidia). Sigue al dólar CCL.",
    QQQ: "CEDEAR del ETF Nasdaq-100, concentrado en las 100 mayores empresas tecnológicas y de crecimiento de EE. UU. Sigue al dólar CCL.",
    NVDA: "CEDEAR de Nvidia, líder global en chips e inteligencia artificial. Alta potencia de crecimiento con mayor volatilidad que un índice."
  };

  function renderGoalCashflowSvg(cfData) {
    const months = cfData?.months || [];
    if (!months.length) return "<div class='muted' style='font-size:12px;'>Sin cobros en dólares proyectados para los próximos 12 meses.</div>";
    const W = 540, H = 200, padL = 48, padR = 14, padT = 22, padB = 30;
    const pW = W - padL - padR, pH = H - padT - padB;
    const maxVal = Math.max(...months.map((m) => Number(m.total_cash_usd || 0)), Number(cfData.avg_monthly_cash_usd || 0), 10);
    const step = pW / months.length;
    const barW = Math.max(12, Math.min(26, step * 0.56));
    const yAt = (v) => padT + pH - (Math.max(0, Number(v || 0)) / maxVal) * pH;
    const avg = Number(cfData.avg_monthly_cash_usd || 0);
    const avgY = yAt(avg);

    const bars = months.map((m, i) => {
      const cx = padL + step * (i + 0.5);
      const bx = cx - barW / 2;
      const bonds = Number(m.bonds_usd || 0);
      const divs = Number(m.dividends_usd || 0);
      const tot = Number(m.total_cash_usd || 0);
      const bH = (bonds / maxVal) * pH;
      const dH = (divs / maxVal) * pH;
      const bY = padT + pH - bH;
      const dY = bY - dH;
      const evDesc = (m.events || []).map((ev) => `${ev.ticker}: USD ${Number(ev.amount_usd).toLocaleString("es-AR", { maximumFractionDigits: 0 })}`).join(" + ");
      const tipText = tot > 0
        ? `${m.label}: cobrarías ${fmtUsd(tot)} (${evDesc}). Conviene reinvertirlo para no frenar el interés compuesto.`
        : `${m.label}: sin vencimientos ni dividendos USD este mes.`;
      return `<g data-tip="${esc(tipText)}" style="cursor:pointer;">
        <rect x="${(cx - step / 2).toFixed(1)}" y="${padT}" width="${step.toFixed(1)}" height="${pH}" fill="transparent" />
        ${bonds > 0 ? `<rect x="${bx.toFixed(1)}" y="${bY.toFixed(1)}" width="${barW.toFixed(1)}" height="${bH.toFixed(1)}" rx="3" fill="var(--accent)" />` : ""}
        ${divs > 0 ? `<rect x="${bx.toFixed(1)}" y="${dY.toFixed(1)}" width="${barW.toFixed(1)}" height="${dH.toFixed(1)}" rx="2" fill="#7c3aed" />` : ""}
        ${tot >= 1 ? `<text x="${cx.toFixed(1)}" y="${Math.max(padT + 10, padT + pH - bH - dH - 4).toFixed(1)}" text-anchor="middle" fill="var(--text)" font-size="9.5" font-weight="600">$${Math.round(tot).toLocaleString("es-AR")}</text>` : ""}
        <text x="${cx.toFixed(1)}" y="${H - 10}" text-anchor="middle" fill="var(--muted)" font-size="10">${esc(m.short_label || m.label)}</text>
      </g>`;
    }).join("");

    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%; height:auto; display:block;">
      <line x1="${padL}" y1="${padT + pH}" x2="${W - padR}" y2="${padT + pH}" stroke="var(--border)" />
      ${avg > 0 ? `<line x1="${padL}" y1="${avgY.toFixed(1)}" x2="${W - padR}" y2="${avgY.toFixed(1)}" stroke="var(--success)" stroke-width="1.4" stroke-dasharray="4 3" />
        <text x="${W - padR}" y="${Math.max(padT + 10, avgY - 4).toFixed(1)}" text-anchor="end" fill="var(--success)" font-size="9.5" font-weight="600">Prom. ${fmtUsd(avg)}/mes</text>` : ""}
      <text x="${padL - 5}" y="${padT + 9}" text-anchor="end" fill="var(--muted)" font-size="9.5">${fmtShortUsd(maxVal)}</text>
      <text x="${padL - 5}" y="${padT + pH / 2}" text-anchor="end" fill="var(--muted)" font-size="9.5">${fmtShortUsd(maxVal / 2)}</text>
      <text x="${padL - 5}" y="${padT + pH}" text-anchor="end" fill="var(--muted)" font-size="9.5">$0</text>
      ${bars}
    </svg>`;
  }

  function renderGoalPlan(data) {
    state.goalPlan.result = data;
    $("gp-results").classList.remove("hidden");

    const profClass = data.selected_profile === "conservador"
      ? "badge-ok"
      : (data.selected_profile === "agresivo" ? "badge-warn" : "badge-info");
    $("gp-profile-badge").className = `badge ${profClass}`;
    $("gp-profile-badge").textContent = data.profile_label || data.selected_profile;
    $("gp-score-badge").innerHTML = `Puntaje riesgo: ${data.risk_score}/100 <span class="help-icon" style="width:13px;height:13px;font-size:9px;border-color:currentColor;color:inherit;">?</span>`;
    $("gp-verdict").textContent = data.verdict_es || "";

    document.querySelectorAll("[data-gp-prof]").forEach((b) => {
      b.classList.toggle("active", b.dataset.gpProf === data.selected_profile);
    });

    const adviceHtml = [
      ...(data.reasons_es || []).map((r) => `<div>• ${esc(r)}</div>`),
      ...(data.warnings_es || []).map((w) => `<div class="warning">⚠ ${esc(w)}</div>`)
    ].join("");
    $("gp-advice-box").innerHTML = adviceHtml || "<div>Plan generado con precios en vivo.</div>";

    const mUsd = Math.round(data.monthly_usd || 0);
    $("gp-whatif-slider").max = String(Math.max(3000, mUsd * 3));
    $("gp-whatif-slider").value = String(mUsd);
    $("gp-whatif-val").textContent = `USD ${mUsd.toLocaleString("es-AR")}/mes`;

    const pr = data.projected || {};
    const rates = data.rates_pct || {};
    $("gp-kpi-base").textContent = fmtUsd(pr.base_usd);
    $("gp-kpi-range").textContent = `Pesimista (${rates.pessimistic}%/año): ${fmtUsd(pr.pessimistic_usd)} · Optimista (${rates.optimistic}%/año): ${fmtUsd(pr.optimistic_usd)}`;
    $("gp-kpi-target").textContent = fmtUsd(data.target_capital_usd);
    $("gp-kpi-cov").textContent = `Cobertura estimada: ${pr.goal_coverage_pct}% en ${data.target_years} años`;
    $("gp-kpi-contrib").textContent = fmtUsd(pr.total_contributed_usd);
    $("gp-kpi-compound").textContent = `+${fmtUsd(pr.compound_gain_usd)} ganado por tu plata trabajando (interés compuesto)`;
    $("gp-kpi-income").textContent = `${fmtUsd(pr.estimated_monthly_income_4pct_usd)}/mes`;
    $("gp-kpi-income-sub").textContent = `Al 6% retiro: ${fmtUsd(pr.estimated_monthly_income_6pct_usd)}/mes`;

    $("gp-chart").innerHTML = renderGoalProjectionSvg(data.yearly_series || [], data.target_capital_usd);

    const cf = data.monthly_cashflow_12m || {};
    const reinv = data.reinvestment_impact || {};
    $("gp-cf-badge").textContent = cf.is_year1_preview
      ? "Simulado tras 1 año de aportes"
      : "Basado en tu inversión inicial";
    $("gp-reinvest-box").innerHTML = `<strong>¿Hay que reinvertir lo que paga? Sí, hasta llegar a tu meta.</strong><div>${esc(reinv.summary_es || "")}</div>`;
    $("gp-cf-year-usd").textContent = fmtUsd(cf.total_year_cash_usd || 0);
    $("gp-cf-year-sub").textContent = `Prom. ${fmtUsd(cf.avg_monthly_cash_usd || 0)}/mes (cupones + div.)`;
    $("gp-cf-fci-ars").textContent = `${fmtArs(cf.fci_monthly_ars || 0)} ARS/mes`;
    $("gp-cf-fci-sub").textContent = cf.fci_tea_ars
      ? `${Number(cf.fci_tea_ars).toFixed(1)}% TEA ARS · sube la cuotaparte`
      : "Capitalización diaria en pesos";
    $("gp-cf-reinvest-extra").textContent = `+${fmtUsd(reinv.extra_from_reinvesting_usd || 0)}`;
    $("gp-cf-reinvest-sub").textContent = `vs. ${fmtUsd(reinv.without_reinvestment_total_usd || 0)} sin reinvertir (${data.target_years}a)`;
    $("gp-cashflow-chart").innerHTML = renderGoalCashflowSvg(cf);
    const activeMonths = (cf.months || []).filter((m) => (m.events || []).length);
    $("gp-cashflow-detail").innerHTML = activeMonths.length
      ? `Azul: cupones/amort. de bonos y ONs · Violeta: dividendos est. CEDEARs. Tocá cada barra para ver el detalle.`
      : `Sin cobros en efectivo en el primer año.`;

    $("gp-fee-note").textContent = data.initial_usd > 0
      ? `Inversión inicial total ${fmtUsd(data.initial_usd)} · Comisión estimada ${fmtUsd(data.initial_total_fee_usd)} · Aporte mensual ${fmtUsd(data.monthly_usd)} (MEP ${fmtArs(data.mep_rate)})`
      : `Plan 100% desde cero con aporte mensual de ${fmtUsd(data.monthly_usd)}/mes (MEP ${fmtArs(data.mep_rate)})`;

    const clsEntries = Object.entries(data.class_weights_pct || {});
    $("gp-alloc-bar").innerHTML = clsEntries.map(([cls, pct], idx) =>
      `<div style="width:${pct}%; background:${COLORS[idx % COLORS.length]};" title="${esc(cls)}: ${pct}%"></div>`
    ).join("");
    $("gp-class-legend").innerHTML = clsEntries.map(([cls, pct], idx) => {
      const clsTip = GP_CLASS_TIPS[cls] || `${cls}: representa el ${pct}% de tu cartera recomendada.`;
      return `<span class="tip-pill" data-tip="${esc(clsTip)}"><strong style="color:${COLORS[idx % COLORS.length]};">●</strong> ${esc(cls)}: <strong>${pct}%</strong> <span class="help-icon" style="width:13px;height:13px;font-size:9px;">?</span></span>`;
    }).join("");

    $("gp-tbody").innerHTML = (data.allocations || []).map((a) => {
      const instMatch = (state.snapshot?.instruments || []).find((x) => x.id === a.ticker);
      const rowTip = GP_TICKER_TIPS[a.ticker]
        || instMatch?.tooltip_es
        || `${a.nombre} (${a.asset_class}): ${a.role_es}. Peso sugerido ${a.weight_pct}%.`;
      return `
      <tr data-tip="${esc(rowTip)}">
        <td><strong>${esc(a.ticker)}</strong> <span class="help-icon" style="vertical-align:middle;">?</span><div class="muted" style="font-size:11px;">${esc(a.nombre)}</div></td>
        <td><span class="badge badge-info">${esc(a.asset_class)}</span><div class="muted" style="font-size:11px; margin-top:2px;">${esc(a.role_es)}</div></td>
        <td class="right"><strong>${a.weight_pct}%</strong></td>
        <td class="right">${fmtUsd(a.initial_usd)}<div class="muted" style="font-size:11px;">${a.unit_label || fmtArs(a.initial_ars)}</div></td>
        <td class="right"><span style="color:var(--text);">+${fmtUsd(a.monthly_dca_usd)}/mes</span><div class="muted" style="font-size:11px;">De tu bolsillo · ${fmtArs(a.monthly_dca_ars)}</div></td>
        <td class="right"><strong class="success">${esc(a.payout_summary_es || "—")}</strong><div class="muted" style="font-size:11px;">${esc(a.payout_sub_es || "")}</div></td>
      </tr>
    `;
    }).join("");

    $("btn-import-goal-plan").disabled = !(data.holdings_for_import && data.holdings_for_import.length);
  }

  /* ---------- Quiero Ganar (Cartera por Objetivo de Ingreso) ---------- */
  function updateIncomeTargetEquiv() {
    const it = state.incomeTarget;
    const raw = parseFloat($("it-target")?.value);
    const val = raw > 0 ? raw : it.targetAmount;
    const mep = getMep();
    const el = $("it-target-equiv");
    if (!el) return;
    el.textContent = it.currency === "USD"
      ? `≈ ${fmtArs(val * mep)} ARS`
      : `≈ ${fmtUsd(val / mep)}`;
  }

  function syncIncomeTargetUi() {
    const it = state.incomeTarget;
    document.querySelectorAll("[data-it-mode]").forEach((b) => {
      b.classList.toggle("active", b.dataset.itMode === it.mode);
    });
    document.querySelectorAll("[data-it-curr]").forEach((b) => {
      b.classList.toggle("active", b.dataset.itCurr === it.currency);
    });
    document.querySelectorAll("[data-it-yrs]").forEach((b) => {
      b.classList.toggle("active", parseInt(b.dataset.itYrs, 10) === it.horizonYears);
    });
    document.querySelectorAll("[data-it-style]").forEach((b) => {
      b.classList.toggle("active", b.dataset.itStyle === it.riskStyle);
    });
    document.querySelectorAll("[data-it-use-avail]").forEach((b) => {
      b.classList.toggle("active", (b.dataset.itUseAvail === "1") === Boolean(it.useAvailableCapital));
    });
    $("it-horizon-wrap")?.classList.toggle("hidden", it.mode !== "total_gain");
    document.querySelectorAll(".it-preset").forEach((b) => {
      const usd = parseInt(b.dataset.usd, 10);
      const mult = it.mode === "total_gain" ? 4 : 1;
      const showUsd = usd * mult;
      b.dataset.effUsd = String(showUsd);
      b.textContent = it.mode === "monthly_income"
        ? `USD ${showUsd.toLocaleString("es-AR")}/mes`
        : `USD ${showUsd.toLocaleString("es-AR")}`;
    });
    updateIncomeTargetEquiv();
  }

  function renderIncomeTarget(data) {
    state.incomeTarget.result = data;
    $("it-results")?.classList.remove("hidden");

    const mep = Number(data.mep_rate || getMep());
    const availUsd = data.available_capital_usd;
    const feasEl = $("it-feasibility-banner");
    if (feasEl) {
      if (availUsd != null && availUsd > 0) {
        feasEl.classList.remove("hidden");
        const cov = Number(data.coverage_pct || 0);
        const achvStr = data.mode === "monthly_income"
          ? `${fmtUsd(data.achievable_monthly_usd)}/mes`
          : `${fmtUsd(data.achievable_horizon_gain_usd)} en ${data.horizon_years} año(s)`;
        $("it-feasibility-text").innerHTML = cov >= 100
          ? `<strong class="success">✓ Tu capital (${fmtUsd(availUsd)}) alcanza y cubre el ${cov.toFixed(0)}% de tu meta.</strong> Estimado con tu plata: <strong>${esc(achvStr)}</strong>.`
          : `<strong class="warning">Tu capital (${fmtUsd(availUsd)}) cubre el ${cov.toFixed(0)}% de lo necesario.</strong> Con tu plata generarías aprox. <strong>${esc(achvStr)}</strong> (faltan ${fmtUsd(data.gap_usd)} para el 100%).`;
      } else {
        feasEl.classList.add("hidden");
      }
    }

    $("it-kpi-goal").textContent = data.goal_label || "—";
    $("it-kpi-style").textContent = `${data.style_label || "Mixto"} · Riesgo ${data.risk_text || "—"}`;
    $("it-kpi-cap").textContent = fmtUsd(data.invest_capital_usd);
    $("it-kpi-cap-ars").textContent = `≈ ${fmtArs(data.invest_capital_ars)} · Com. est. ${fmtUsd(data.total_fee_usd)}`;
    $("it-kpi-rate").textContent = `${Number(data.blended_annual_pct || 0).toFixed(1)}% anual`;
    $("it-kpi-mix").textContent = `${data.fixed_income_weight_pct}% renta fija · ${data.variable_weight_pct}% variable`;

    if (data.mode === "monthly_income") {
      $("it-kpi-out").textContent = `≈ ${fmtUsd(data.est_monthly_total_usd)}/mes`;
      $("it-kpi-breakdown").textContent = data.variable_weight_pct > 0
        ? `Efectivo: ${fmtUsd(data.est_cash_monthly_usd)} · Crec.: ${fmtUsd(data.est_growth_monthly_usd)}`
        : `100% cupones/intereses USD`;
    } else {
      $("it-kpi-out").textContent = `+${fmtUsd(data.est_horizon_gain_usd)}`;
      $("it-kpi-breakdown").textContent = `En ${data.horizon_years} año(s) (prom. ${fmtUsd(data.est_monthly_total_usd)}/mes)`;
    }

    $("it-summary-box").innerHTML = `<strong>Lectura directa:</strong> ${esc(data.summary_es || "")}`;
    $("it-honesty-note").textContent = data.honesty_note_es || "";

    $("it-compare-strip").innerHTML = (data.style_comparison || []).map((c) => `
      <button type="button" class="style-pick-card ${c.active ? "active" : ""}" data-it-cmp-style="${esc(c.style)}">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
          <strong style="font-size:12.5px;">${esc(c.label)}</strong>
          <span class="badge ${c.style === "poco_riesgo" ? "badge-ok" : (c.style === "agresivo" ? "badge-warn" : "badge-info")}">${Number(c.blended_annual_pct).toFixed(1)}%</span>
        </div>
        <div class="tabular" style="font-size:15px; font-weight:800; margin-top:2px;">${fmtUsd(c.required_capital_usd)}</div>
        <div class="muted tabular" style="font-size:11px;">≈ ${fmtArs(c.required_capital_usd * mep)} ARS · Riesgo ${esc(c.risk_text)}</div>
      </button>
    `).join("");

    document.querySelectorAll("[data-it-cmp-style]").forEach((b) => {
      b.addEventListener("click", () => {
        state.incomeTarget.riskStyle = b.dataset.itCmpStyle;
        syncIncomeTargetUi();
        runIncomeTarget();
      });
    });

    const clsEntries = Object.entries(data.class_weights_pct || {});
    $("it-alloc-bar").innerHTML = clsEntries.map(([cls, pct], idx) =>
      `<div style="width:${pct}%; background:${COLORS[idx % COLORS.length]};" data-tip="${esc(cls)}: ${pct}%"></div>`
    ).join("");
    $("it-class-legend").innerHTML = clsEntries.map(([cls, pct], idx) =>
      `<span><strong style="color:${COLORS[idx % COLORS.length]};">●</strong> ${esc(cls)}: <strong>${pct}%</strong></span>`
    ).join("");

    $("it-tbody").innerHTML = (data.allocations || []).map((a) => `
      <tr class="dash-row-click" data-it-tk="${esc(a.ticker)}" data-tip="${esc(a.role_es)}">
        <td><strong>${esc(a.ticker)}</strong><div class="muted" style="font-size:11px;">${esc(a.nombre)}</div></td>
        <td><span class="badge badge-info">${esc(a.rate_kind_es)}</span><div class="muted" style="font-size:11px; margin-top:2px;">${esc(a.role_es)}</div></td>
        <td class="right"><strong>${a.weight_pct}%</strong></td>
        <td class="right">${fmtUsd(a.amount_usd)}<div class="muted" style="font-size:11px;">≈ ${fmtArs(a.amount_ars)}</div></td>
        <td class="right">${esc(a.unit_label || "—")}</td>
        <td class="right"><strong class="success">+${fmtUsd(a.est_monthly_usd)}/mes</strong><div class="muted" style="font-size:11px;">+${fmtUsd(a.est_horizon_gain_usd)} en ${data.horizon_years}a</div></td>
      </tr>
    `).join("");

    $("it-tbody")?.querySelectorAll("[data-it-tk]").forEach((row) => {
      row.addEventListener("click", () => {
        const tk = row.dataset.itTk === "IOLDOLD" ? "FIMA" : row.dataset.itTk;
        switchTab("simulador");
        selectInstrument(tk);
      });
    });

    const cf = data.monthly_cashflow_12m || {};
    const months = cf.months || [];
    $("it-cf-badge").textContent = `${cf.months_covered || 0} de 12 meses con cobro (${fmtUsd(cf.total_year_cash_usd || 0)}/año)`;
    const rowsChart = months.map((m) => ({
      fecha: m.month,
      label: fmtShortDate(m.month + "-01"),
      monto: Number(m.total_usd || 0)
    }));
    $("it-cf-chart").innerHTML = renderBarSvg(rowsChart, { valueKey: "monto", isArs: false, color: "var(--c1)" });
    $("btn-import-income-target").disabled = !(data.holdings_for_import && data.holdings_for_import.length);
  }

  async function runIncomeTarget() {
    const it = state.incomeTarget;
    const rawTgt = parseFloat($("it-target")?.value);
    if (rawTgt > 0) it.targetAmount = rawTgt;
    const rawAvail = parseFloat($("it-avail")?.value);
    it.availableCapital = !Number.isNaN(rawAvail) && rawAvail > 0 ? rawAvail : null;
    if (!it.availableCapital) it.useAvailableCapital = false;
    it.broker = $("it-broker")?.value || "iol_gold";

    $("it-results")?.classList.remove("hidden");
    if ($("it-summary-box")) $("it-summary-box").textContent = "Armando cartera con cotizaciones en vivo...";
    try {
      const data = await apiFetch("/api/portfolio/income-target", {
        method: "POST",
        body: JSON.stringify({
          mode: it.mode,
          target_amount: it.targetAmount,
          currency: it.currency,
          horizon_years: it.horizonYears,
          risk_style: it.riskStyle,
          available_capital: it.availableCapital,
          use_available_capital: it.useAvailableCapital,
          broker: it.broker
        })
      });
      renderIncomeTarget(data);
    } catch (err) {
      if ($("it-summary-box")) $("it-summary-box").textContent = `No se pudo calcular: ${err.message}`;
    }
  }

  async function runGoalPlan(keepWizardOpen = false) {
    const gp = state.goalPlan;
    gp.age = parseInt($("gp-age").value, 10) || 35;
    gp.targetYears = parseInt($("gp-years").value, 10) || 20;
    gp.initialAmount = parseFloat($("gp-initial").value) || 0;
    gp.monthlyContribution = parseFloat($("gp-monthly").value) || 0;
    gp.targetMonthlyIncome = parseFloat($("gp-target-income").value) || 1500;
    gp.targetCapital = parseFloat($("gp-target-capital").value) || 150000;
    gp.broker = $("gp-broker").value;
    saveGoalPlanLocal();

    $("gp-results").classList.remove("hidden");
    $("gp-verdict").textContent = "Calculando tu plan con cotizaciones en vivo...";

    try {
      const data = await apiFetch("/api/portfolio/goal-plan", {
        method: "POST",
        body: JSON.stringify({
          age: gp.age,
          target_years: gp.targetYears,
          goal_type: gp.goalType,
          currency: gp.currency,
          initial_amount: gp.initialAmount,
          monthly_contribution: gp.monthlyContribution,
          target_monthly_income: gp.targetMonthlyIncome,
          target_capital: gp.targetCapital,
          emergency_fund: gp.emergencyFund,
          income_stability: gp.incomeStability,
          drawdown_reaction: gp.drawdownReaction,
          experience: gp.experience,
          broker: gp.broker,
          profile_override: gp.profileOverride
        })
      });
      if (!keepWizardOpen) {
        $("gp-wizard-card").classList.add("hidden");
      }
      renderGoalPlan(data);
    } catch (err) {
      $("gp-verdict").textContent = `No se pudo generar el plan: ${err.message}`;
    }
  }

  /* ---------- Sesión / Acceso ---------- */
  function loadAuthLocal() {
    try {
      const parsed = JSON.parse(localStorage.getItem(LS_AUTH) || "null");
      if (parsed && parsed.token && parsed.user) {
        state.auth = parsed;
        return;
      }
    } catch { /* ignore */ }
    state.auth = null;
  }

  function saveAuthLocal(payload) {
    state.auth = { token: payload.token, user: payload.user };
    localStorage.setItem(LS_AUTH, JSON.stringify(state.auth));
  }

  function clearAuthLocal() {
    state.auth = null;
    localStorage.removeItem(LS_AUTH);
  }

  function updateUserBadge() {
    const btn = $("btn-user");
    const lbl = $("btn-user-label");
    if (!btn) return;
    if (!state.auth?.user) {
      btn.classList.add("hidden");
      return;
    }
    const u = state.auth.user;
    const name = u.display_name || u.username || "Cuenta";
    const words = name.trim().split(/\s+/).filter(Boolean);
    const initials = words.length >= 2
      ? (words[0][0] + words[1][0]).toUpperCase()
      : name.slice(0, 2).toUpperCase();
    if ($("btn-user-initials")) $("btn-user-initials").textContent = initials || "US";
    if (lbl) lbl.textContent = name;
    if ($("side-user-sub")) {
      const roleShort = u.role === "admin" ? "Admin" : (u.role === "user" ? "Registrado" : "Invitado");
      $("side-user-sub").textContent = `${name} · ${roleShort}`;
    }
    btn.title = `${name} (${u.role === "admin" ? "Admin" : (u.role === "user" ? "Registrado" : "Invitado")})`;
    btn.classList.remove("hidden");
  }

  function setAuthTab(tab) {
    document.querySelectorAll("[data-auth-tab]").forEach((b) => {
      b.classList.toggle("active", b.dataset.authTab === tab);
    });
    ["guest", "login", "register"].forEach((t) => {
      $(`auth-form-${t}`)?.classList.toggle("hidden", t !== tab);
    });
    $("auth-error")?.classList.add("hidden");
  }

  function openAuthGate(tab = "guest") {
    setAuthTab(tab);
    $("auth-gate-modal")?.classList.remove("hidden");
  }

  function closeAuthGate() {
    $("auth-gate-modal")?.classList.add("hidden");
    $("auth-error")?.classList.add("hidden");
  }

  function wireAuthForms() {
    document.querySelectorAll("[data-auth-tab]").forEach((b) => {
      b.addEventListener("click", () => setAuthTab(b.dataset.authTab));
    });

    const handleSuccess = (res) => {
      saveAuthLocal(res);
      updateUserBadge();
      closeAuthGate();
      loadSnapshotAndBoot();
    };

    const showErr = (msg) => {
      const el = $("auth-error");
      if (!el) return;
      el.textContent = msg;
      el.classList.remove("hidden");
    };

    $("auth-form-guest")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      $("auth-error")?.classList.add("hidden");
      const name = ($("auth-guest-name")?.value || "").trim();
      try {
        const res = await apiFetch("/api/auth/guest", {
          method: "POST",
          body: JSON.stringify({ name })
        });
        handleSuccess(res);
      } catch (err) {
        showErr(err.message);
      }
    });

    $("auth-form-login")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      $("auth-error")?.classList.add("hidden");
      const username = ($("auth-login-user")?.value || "").trim();
      const password = $("auth-login-pass")?.value || "";
      try {
        const res = await apiFetch("/api/auth/login", {
          method: "POST",
          body: JSON.stringify({ username, password })
        });
        $("auth-login-pass").value = "";
        handleSuccess(res);
      } catch (err) {
        showErr(err.message);
      }
    });

    $("auth-form-register")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      $("auth-error")?.classList.add("hidden");
      const username = ($("auth-reg-user")?.value || "").trim();
      const display_name = ($("auth-reg-name")?.value || "").trim();
      const password = $("auth-reg-pass")?.value || "";
      try {
        const res = await apiFetch("/api/auth/register", {
          method: "POST",
          body: JSON.stringify({ username, display_name, password })
        });
        $("auth-reg-pass").value = "";
        handleSuccess(res);
      } catch (err) {
        showErr(err.message);
      }
    });

    $("btn-user")?.addEventListener("click", () => {
      const u = state.auth?.user;
      if (!u) {
        openAuthGate("guest");
        return;
      }
      $("acc-name").textContent = u.display_name || u.username || "—";
      const roleLabels = {
        admin: "Administrador",
        user: "Usuario registrado",
        guest: "Invitado"
      };
      $("acc-role").textContent = roleLabels[u.role] || "Invitado";
      $("acc-role").className = `badge ${u.role === "admin" ? "badge-ok" : "badge-info"}`;
      $("acc-user").textContent = u.role === "guest" ? "" : `@${u.username}`;
      $("account-modal")?.classList.remove("hidden");
    });

    $("btn-close-account")?.addEventListener("click", () => $("account-modal")?.classList.add("hidden"));
    $("btn-switch-user")?.addEventListener("click", () => {
      clearAuthLocal();
      updateUserBadge();
      $("account-modal")?.classList.add("hidden");
      openAuthGate("guest");
    });
  }

  /* ---------- Navegación unificada, Resumen, + Operación & Alertas ---------- */
  function switchTab(tabName) {
    const valid = ["simulador", "ingresos", "cartera", "resumen", "comparador", "miplan", "alertas"];
    const target = valid.includes(tabName) ? tabName : "simulador";
    state.activeTab = target;
    document.querySelectorAll(".side-link[data-tab]").forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === target);
    });
    document.querySelectorAll(".bottom-nav-btn[data-tab]").forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === target);
    });
    valid.forEach((t) => $(`tab-${t}`)?.classList.toggle("hidden", t !== target));
    $("more-sheet")?.classList.add("hidden");
    if (target === "ingresos" && !state.incomeTarget.result) runIncomeTarget();
    if (target === "resumen") renderDashboard();
    if (target === "comparador") renderComparison();
    if (target === "cartera") refreshPortfolio();
    if (target === "alertas") renderAlertsTab();
  }

  function loadAlertsLocal() {
    try {
      const raw = JSON.parse(localStorage.getItem(LS_ALERTS) || "[]");
      if (Array.isArray(raw)) state.alerts = raw;
    } catch {
      state.alerts = [];
    }
  }

  function saveAlertsLocal() {
    localStorage.setItem(LS_ALERTS, JSON.stringify(state.alerts));
  }

  function getAlertCurrentValue(asset) {
    const a = String(asset || "").toUpperCase();
    const snap = state.snapshot;
    if (!snap) return null;
    if (a === "MEP") return Number(snap.fx?.live_data912?.mep_mark || 0) || null;
    if (a === "CCL") return Number(snap.fx?.live_data912?.ccl_mark || 0) || null;
    if (a === "CRIPTO") return Number(snap.extras?.dolar_cripto?.ask || 0) || null;
    if (a === "BLUE") return Number(snap.extras?.dolar_blue?.venta || 0) || null;
    const inst = (snap.instruments || []).find((x) => String(x.id).toUpperCase() === a);
    if (inst && inst.price_live) return Number(inst.price_live);
    const hold = (state.lastPortfolioEval?.holdings || []).find((h) => String(h.ticker).toUpperCase() === a);
    if (hold && hold.unit_price_usd) return Number(hold.unit_price_usd);
    return null;
  }

  function evaluateAlerts() {
    let triggeredCount = 0;
    const evaluated = (state.alerts || []).map((al) => {
      const cur = getAlertCurrentValue(al.asset);
      const tgt = Number(al.target || 0);
      const isHit = cur != null && tgt > 0 && (al.cond === "gte" ? cur >= tgt : cur <= tgt);
      if (isHit) triggeredCount += 1;
      return { ...al, current: cur, triggered: isHit };
    });

    const bell = $("bell-badge");
    const sideBadge = $("side-alert-badge");
    if (bell) {
      bell.textContent = String(triggeredCount);
      bell.classList.toggle("hidden", triggeredCount <= 0);
    }
    if (sideBadge) {
      sideBadge.textContent = String(triggeredCount);
      sideBadge.classList.toggle("hidden", triggeredCount <= 0);
    }
    return evaluated;
  }

  function renderAlertsTab() {
    const listEl = $("alerts-list");
    const calEl = $("alerts-calendar");
    if (!listEl) return;
    const items = evaluateAlerts();
    listEl.innerHTML = items.length ? items.map((al) => {
      const isFx = ["MEP", "CCL", "CRIPTO", "BLUE"].includes(al.asset);
      const curTxt = al.current != null ? (isFx ? fmtArs(al.current) : fmtUsd(al.current)) : "Sin cotización aún";
      const tgtTxt = isFx ? fmtArs(al.target) : fmtUsd(al.target);
      const condTxt = al.cond === "gte" ? "Sube a ≥" : "Baja a ≤";
      return `
        <div class="alert-row ${al.triggered ? "triggered" : ""}">
          <div>
            <div style="display:flex; align-items:center; gap:7px;">
              <strong>${esc(al.asset)}</strong>
              <span class="badge ${al.triggered ? "badge-ok" : "badge-info"}">${al.triggered ? "¡Objetivo alcanzado!" : "Vigilando"}</span>
            </div>
            <div class="muted" style="font-size:12px; margin-top:2px;">
              Aviso si ${condTxt} <strong class="tabular">${tgtTxt}</strong> · Actual: <strong class="tabular">${curTxt}</strong>
            </div>
          </div>
          <button type="button" class="btn btn-sm btn-del-alert" data-alert-id="${esc(al.id)}">Eliminar</button>
        </div>
      `;
    }).join("") : `<div class="muted" style="font-size:12.5px;">No creaste alertas todavía. Usá el formulario de arriba para vigilar MEP, CCL o bonos/acciones.</div>`;

    listEl.querySelectorAll(".btn-del-alert").forEach((b) => {
      b.addEventListener("click", () => {
        state.alerts = state.alerts.filter((x) => String(x.id) !== String(b.dataset.alertId));
        saveAlertsLocal();
        renderAlertsTab();
        renderDashboard();
      });
    });

    if (calEl) {
      const feed = [];
      const evs = state.lastPortfolioCf?.events || [];
      evs.slice(0, 6).forEach((ev) => {
        feed.push(`
          <div class="feed-item">
            <div><strong>${esc(ev.ticker)}</strong> <span class="muted">· ${esc(fmtShortDate(ev.date))} (${esc(ev.type || "Pago")})</span></div>
            <strong class="success tabular">${fmtUsd(ev.amount_usd)}</strong>
          </div>
        `);
      });
      const hols = (state.snapshot?.extras?.feriados_ar || []).slice(0, 4);
      hols.forEach((h) => {
        feed.push(`
          <div class="feed-item">
            <div><strong>Feriado BYMA</strong> <span class="muted">· ${esc(h.nombre)}</span></div>
            <span class="badge badge-info tabular">${esc(h.fecha)}</span>
          </div>
        `);
      });
      calEl.innerHTML = feed.join("") || `<div class="muted" style="font-size:12px;">Sin vencimientos ni feriados próximos cargados.</div>`;
    }
  }

  function renderDashboard() {
    if (!$("tab-resumen")) return;
    const ev = state.lastPortfolioEval;
    const cf = state.lastPortfolioCf;
    const snap = state.snapshot;
    const mep = getMep();
    const totalUsd = Number(ev?.total_value_usd_mep || 0);
    const totalArs = Number(ev?.total_value_ars || 0);
    const holdings = ev?.holdings || [];

    $("d-total-usd").textContent = fmtUsd(totalUsd);
    $("d-total-ars").textContent = `≈ ${fmtArs(totalArs)} ARS`;

    // P&L across holdings with cost basis
    let costSum = 0;
    let valWithCost = 0;
    holdings.forEach((h) => {
      if (h.cost_basis_usd != null && h.cost_basis_usd > 0) {
        costSum += Number(h.cost_basis_usd);
        valWithCost += Number(h.value_usd_mep || 0);
      }
    });
    const hasPnl = costSum > 0;
    const pnlUsd = hasPnl ? (valWithCost - costSum) : 0;
    const pnlPct = hasPnl ? ((pnlUsd / costSum) * 100) : 0;

    const pnlPill = $("d-total-pnl");
    if (hasPnl) {
      pnlPill.textContent = `${pnlPct >= 0 ? "+" : ""}${pnlPct.toFixed(1)}% (${pnlUsd >= 0 ? "+" : ""}${fmtUsd(pnlUsd)})`;
      pnlPill.className = `badge ${pnlUsd >= 0 ? "badge-ok" : "badge-danger"}`;
      pnlPill.classList.remove("hidden");
      $("d-pnl-val").textContent = `${pnlUsd >= 0 ? "+" : ""}${fmtUsd(pnlUsd)}`;
      $("d-pnl-val").className = `kpi-value tabular ${pnlUsd >= 0 ? "success" : "danger"}`;
      $("d-pnl-sub").textContent = `Rendimiento ${pnlPct >= 0 ? "+" : ""}${pnlPct.toFixed(2)}% s/ costo cargado`;
      $("d-pnl-spark").innerHTML = renderMiniSparkSvg(pnlUsd >= 0);
    } else {
      pnlPill.classList.add("hidden");
      const cf24 = Number(cf?.total_to_collect_usd || 0);
      $("d-pnl-val").textContent = cf24 > 0 ? `+${fmtUsd(cf24)}` : "—";
      $("d-pnl-val").className = "kpi-value tabular success";
      $("d-pnl-sub").textContent = cf24 > 0 ? "Cobros RF próximos 24m" : "Cargá precio en + Operación";
      $("d-pnl-spark").innerHTML = renderMiniSparkSvg(true);
    }

    // Liquidez disponible (cash + fci)
    let liqUsd = 0;
    holdings.forEach((h) => {
      if (["cash_usd", "cash_ars", "fci"].includes(h.asset_type)) {
        liqUsd += Number(h.value_usd_mep || 0);
      }
    });
    const liqPct = totalUsd > 0 ? (liqUsd / totalUsd) * 100 : 0;
    $("d-liq-usd").textContent = fmtUsd(liqUsd);
    $("d-liq-sub").textContent = `${liqPct.toFixed(1)}% de tu cartera`;

    // Próximo cobro RF
    const nextEv = (cf?.events || [])[0];
    if (nextEv) {
      $("d-next-cf").textContent = `${nextEv.ticker} · ${fmtUsd(nextEv.amount_usd)}`;
      $("d-next-cf-sub").textContent = `${fmtShortDate(nextEv.date)} (${nextEv.type || "Cupón"})`;
    } else {
      $("d-next-cf").textContent = totalUsd > 0 ? "Sin RF" : "—";
      $("d-next-cf-sub").textContent = totalUsd > 0 ? "Sin bonos/ONs en cartera" : "Cargá una posición para ver";
    }

    // Hero Left: Evolution Area Chart
    const hr = state.dashHorizon || "1y";
    if (hr === "plan" && state.goalPlan?.result?.yearly_series?.length >= 2) {
      const pts = state.goalPlan.result.yearly_series.map((p) => ({
        label: `Año ${p.year}`,
        value: Number(p.base_usd || 0)
      }));
      $("d-evo-sub").textContent = `Proyección de Mi Plan a ${state.goalPlan.result.target_years} años`;
      $("d-evo-chart").innerHTML = renderEmeraldAreaSvg(pts, { gradId: "dashPlanGrad" });
    } else if (totalUsd > 0) {
      const monthsN = hr === "6m" ? 6 : (hr === "2y" ? 24 : 12);
      const summary = cf?.monthly_summary || [];
      let running = totalUsd;
      const nowD = new Date();
      const pts = [{ label: "Hoy", value: running }];
      for (let i = 0; i < monthsN; i++) {
        const mItem = summary[i];
        if (mItem) {
          running += Number(mItem.total_usd || 0);
          pts.push({ label: fmtShortDate(mItem.month), value: running });
        } else {
          const dt = new Date(nowD.getFullYear(), nowD.getMonth() + i + 1, 1);
          const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-01`;
          pts.push({ label: fmtShortDate(iso), value: running });
        }
      }
      $("d-evo-sub").textContent = `Patrimonio + cobros acumulados de renta fija (${monthsN} meses)`;
      $("d-evo-chart").innerHTML = renderEmeraldAreaSvg(pts, { gradId: "dashEvoGrad" });
    } else if (state.goalPlan?.result?.yearly_series?.length >= 2) {
      const pts = state.goalPlan.result.yearly_series.map((p) => ({
        label: `Año ${p.year}`,
        value: Number(p.base_usd || 0)
      }));
      $("d-evo-sub").textContent = "Basado en tu simulación de Mi Plan";
      $("d-evo-chart").innerHTML = renderEmeraldAreaSvg(pts, { gradId: "dashFallbackGrad" });
    } else {
      $("d-evo-chart").innerHTML = `<div class="muted" style="padding:26px 12px; text-align:center; font-size:12.5px;">Todavía no hay tenencias cargadas. Tocá <strong>Cargar ejemplo</strong> o <strong>+ Operación</strong> para ver tu curva en tiempo real.</div>`;
    }

    // Hero Right: Donut Chart
    $("d-donut-sub").textContent = holdings.length ? `${holdings.length} posiciones` : "Sin posiciones";
    $("d-donut-chart").innerHTML = renderDonutSvg(ev?.weights_by_asset_class_pct || {}, totalUsd);

    // Bottom Left: Holdings Table
    $("d-assets-count").textContent = String(holdings.length);
    const tbody = $("d-assets-tbody");
    if (holdings.length) {
      tbody.innerHTML = holdings.map((h, idx) => {
        const color = COLORS[idx % COLORS.length];
        const px = h.unit_price_usd != null ? fmtUsd(h.unit_price_usd) : (h.unit_price_ars != null ? fmtArs(h.unit_price_ars) : "—");
        const pnlCell = h.pnl_pct != null
          ? `<span class="badge ${h.pnl_usd >= 0 ? "badge-ok" : "badge-danger"}">${h.pnl_pct >= 0 ? "+" : ""}${Number(h.pnl_pct).toFixed(1)}%</span>`
          : `<span class="muted">${h.weight_pct}%</span>`;
        const abbr = String(h.ticker || "?").slice(0, 3);
        return `
          <tr class="dash-row-click" data-dash-tk="${esc(h.ticker)}" data-tip="${esc(h.tooltip_es || h.ticker)}">
            <td>
              <div class="ticker-cell">
                <span class="ticker-avatar" style="background:${color};">${esc(abbr)}</span>
                <div>
                  <strong>${esc(h.ticker)}</strong>
                  <div class="muted" style="font-size:11px;">${esc(h.asset_type)}</div>
                </div>
              </div>
            </td>
            <td class="right">${Number(h.quantity).toLocaleString("es-AR", { maximumFractionDigits: 2 })}</td>
            <td class="right">${px}</td>
            <td class="right">${pnlCell}</td>
            <td class="right"><strong>${fmtUsd(h.value_usd_mep)}</strong></td>
          </tr>
        `;
      }).join("");
      tbody.querySelectorAll("[data-dash-tk]").forEach((row) => {
        row.addEventListener("click", () => {
          const tk = row.dataset.dashTk;
          if (!["USD", "ARS", "CASH_USD", "CASH_ARS"].includes(tk.toUpperCase())) {
            switchTab("simulador");
            selectInstrument(tk);
          } else {
            switchTab("cartera");
          }
        });
      });
    } else {
      tbody.innerHTML = `<tr><td colspan="5" class="muted" style="text-align:center; padding:18px;">Tu cartera está vacía. Usá <strong>Cargar ejemplo</strong> o <strong>+ Operación</strong>.</td></tr>`;
    }

    // Bottom Right: Upcoming cashflows + triggered alerts + live FX refs
    const feedItems = [];
    const alerts = evaluateAlerts();
    alerts.filter((a) => a.triggered).slice(0, 2).forEach((al) => {
      feedItems.push(`
        <div class="feed-item" style="border-color:var(--border-strong); background:var(--accent-soft);">
          <div>
            <strong>🔔 Alerta ${esc(al.asset)}</strong>
            <div class="muted" style="font-size:11px;">Alcanzó objetivo ${esc(al.target)}</div>
          </div>
          <span class="badge badge-ok">Activa</span>
        </div>
      `);
    });
    (cf?.events || []).slice(0, 3).forEach((evItem) => {
      feedItems.push(`
        <div class="feed-item">
          <div>
            <strong>${esc(evItem.ticker)}</strong>
            <div class="muted" style="font-size:11px;">${esc(fmtShortDate(evItem.date))} · ${esc(evItem.type || "Cupón")}</div>
          </div>
          <strong class="success tabular">${fmtUsd(evItem.amount_usd)}</strong>
        </div>
      `);
    });
    const fx = snap?.fx?.live_data912 || {};
    const ex = snap?.extras || {};
    feedItems.push(`
      <div class="feed-item">
        <div><strong>Dólar MEP / CCL</strong><div class="muted" style="font-size:11px;">Referencia en vivo</div></div>
        <strong class="tabular">${fx.mep_mark ? fmtArs(fx.mep_mark) : "—"} / ${fx.ccl_mark ? fmtArs(fx.ccl_mark) : "—"}</strong>
      </div>
    `);
    if (ex.dolar_cripto?.ask || ex.dolar_blue?.venta) {
      feedItems.push(`
        <div class="feed-item">
          <div><strong>Cripto USDT / Blue</strong><div class="muted" style="font-size:11px;">Mercado paralelo 24/7</div></div>
          <strong class="tabular">${ex.dolar_cripto?.ask ? fmtArs(ex.dolar_cripto.ask) : "—"} / ${ex.dolar_blue?.venta ? fmtArs(ex.dolar_blue.venta) : "—"}</strong>
        </div>
      `);
    }
    $("d-feed-list").innerHTML = feedItems.join("");
  }

  function wireOperationModal() {
    const openOp = () => {
      $("op-error")?.classList.add("hidden");
      $("op-modal")?.classList.remove("hidden");
      $("more-sheet")?.classList.add("hidden");
    };
    const closeOp = () => $("op-modal")?.classList.add("hidden");

    ["btn-open-op", "btn-dash-op", "btn-port-new-op", "m-qa-op", "btn-more-op"].forEach((id) => {
      $(id)?.addEventListener("click", openOp);
    });
    $("btn-close-op")?.addEventListener("click", closeOp);

    document.querySelectorAll("[data-op-side]").forEach((b) => {
      b.addEventListener("click", () => {
        state.opSide = b.dataset.opSide;
        document.querySelectorAll("[data-op-side]").forEach((x) => x.classList.toggle("active", x === b));
      });
    });

    wireSearch($("op-ticker"), $("op-search-results"), (tk) => {
      $("op-ticker").value = tk;
    });

    $("op-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      $("op-error")?.classList.add("hidden");
      const tk = ($("op-ticker")?.value || "").trim().toUpperCase();
      const qty = parseFloat($("op-qty")?.value);
      const costRaw = parseFloat($("op-cost")?.value);
      const costCurr = $("op-cost-curr")?.value || "USD";

      if (!tk || Number.isNaN(qty) || qty <= 0) {
        $("op-error").textContent = "Ingresá un ticker válido y cantidad mayor a 0.";
        $("op-error").classList.remove("hidden");
        return;
      }

      const idx = state.portfolio.findIndex((h) => String(h.ticker).toUpperCase() === tk);
      if (state.opSide === "buy") {
        const hasCost = !Number.isNaN(costRaw) && costRaw > 0;
        if (idx >= 0) {
          const prev = state.portfolio[idx];
          const oldQty = Number(prev.quantity || 0);
          const newQty = oldQty + qty;
          let newCost = prev.avg_cost;
          let newCurr = prev.cost_currency || costCurr;
          if (hasCost) {
            if (prev.avg_cost && (prev.cost_currency || "USD") === costCurr) {
              newCost = (oldQty * Number(prev.avg_cost) + qty * costRaw) / newQty;
            } else {
              newCost = costRaw;
              newCurr = costCurr;
            }
          }
          state.portfolio[idx] = {
            ticker: prev.ticker,
            asset_type: prev.asset_type || "auto",
            quantity: newQty,
            ...(newCost ? { avg_cost: Number(newCost.toFixed(4)), cost_currency: newCurr } : {})
          };
        } else {
          state.portfolio.push({
            ticker: tk,
            asset_type: "auto",
            quantity: qty,
            ...(hasCost ? { avg_cost: costRaw, cost_currency: costCurr } : {})
          });
        }
      } else {
        if (idx < 0) {
          $("op-error").textContent = `No tenés ${tk} en Mi Cartera para vender.`;
          $("op-error").classList.remove("hidden");
          return;
        }
        const rem = Number(state.portfolio[idx].quantity || 0) - qty;
        if (rem <= 0.00001) state.portfolio.splice(idx, 1);
        else state.portfolio[idx].quantity = rem;
      }

      savePortfolioLocal();
      $("op-ticker").value = "";
      $("op-qty").value = "";
      $("op-cost").value = "";
      closeOp();
      refreshPortfolio();
    });
  }

  /* ---------- Init & Events ---------- */
  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    const btn = $("btn-theme");
    const label = theme === "dark" ? "Tema claro" : "Tema oscuro";
    const iconSvg = theme === "dark"
      ? `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>`
      : `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;
    const iconEl = btn?.querySelector(".btn-icon");
    const labelEl = btn?.querySelector(".btn-label");
    if (iconEl && labelEl) {
      iconEl.innerHTML = iconSvg;
      labelEl.textContent = label;
    } else if (btn) {
      btn.textContent = label;
    }
    if (btn) btn.title = label;
    if ($("side-theme-label")) $("side-theme-label").textContent = label;
    localStorage.setItem(LS_THEME, theme);
  }

  function syncSimInputs() {
    const mep = getMep();
    if (state.sim.currency === "USD") {
      $("sim-amount").value = Math.round(state.sim.amountUsd);
      $("sim-slider").min = 100; $("sim-slider").max = 20000; $("sim-slider").step = 100;
      $("sim-slider").value = Math.min(20000, Math.max(100, Math.round(state.sim.amountUsd)));
      $("sim-equiv").textContent = `≈ ${fmtArs(state.sim.amountUsd * mep)} ARS (al MEP)`;
    } else {
      const ars = Math.round(state.sim.amountUsd * mep);
      $("sim-amount").value = ars;
      $("sim-slider").min = 100000; $("sim-slider").max = 30000000; $("sim-slider").step = 100000;
      $("sim-slider").value = Math.min(30000000, Math.max(100000, ars));
      $("sim-equiv").textContent = `≈ ${fmtUsd(state.sim.amountUsd)} (al MEP)`;
    }
  }

  async function loadSnapshotAndBoot() {
    $("live-dot").className = "dot";
    try {
      state.snapshot = await apiFetch("/api/snapshot");
      state.quotesLoadedAt = Date.now();
      renderMacroStrip();
      syncSimInputs();
      await refreshDiscover();
      renderComparison();
      await Promise.allSettled([
        selectInstrument(state.sim.selectedTicker),
        loadMarketPulse(),
        refreshPortfolio()
      ]);
    } catch (err) {
      $("live-dot").className = "dot offline";
      $("disc-explanation").textContent = `Sin conexión con el backend: ${err.message}`;
    }
  }

  async function init() {
    applyTheme(localStorage.getItem(LS_THEME) || "dark");
    updateClocksAndTimers();
    setInterval(updateClocksAndTimers, 1000);

    await loadFreshDefaultApiBase();
    let savedUrl = (localStorage.getItem(LS_API_URL) || "").trim().replace(/\/$/, "");
    if (
      savedUrl &&
      state.defaultApiBase &&
      savedUrl.includes("trycloudflare.com") &&
      state.defaultApiBase.includes("trycloudflare.com") &&
      savedUrl !== state.defaultApiBase
    ) {
      localStorage.removeItem(LS_API_URL);
      savedUrl = "";
    }
    state.apiBase = savedUrl || state.defaultApiBase;

    loadPortfolioLocal();
    loadGoalPlanLocal();
    loadAlertsLocal();
    syncGoalWizardUi();
    loadAuthLocal();
    wireAuthForms();
    wireOperationModal();
    updateUserBadge();

    // Sidebar + Mobile Bottom Nav + Quick Links
    document.querySelectorAll(".side-link[data-tab], .bottom-nav-btn[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });
    document.querySelectorAll("[data-more-tab]").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.moreTab));
    });
    $("btn-mobile-more")?.addEventListener("click", () => $("more-sheet")?.classList.remove("hidden"));
    $("btn-close-more")?.addEventListener("click", () => $("more-sheet")?.classList.add("hidden"));
    $("more-sheet")?.addEventListener("click", (e) => {
      if (e.target === $("more-sheet")) $("more-sheet").classList.add("hidden");
    });

    $("btn-alerts-bell")?.addEventListener("click", () => switchTab("alertas"));
    $("btn-dash-alerts")?.addEventListener("click", () => switchTab("alertas"));
    $("btn-dash-invest")?.addEventListener("click", () => switchTab("simulador"));
    $("m-qa-sim")?.addEventListener("click", () => switchTab("simulador"));
    $("m-qa-plan")?.addEventListener("click", () => switchTab("miplan"));
    $("btn-dash-demo")?.addEventListener("click", loadDemoPortfolio);

    document.querySelectorAll("#d-evo-range button").forEach((b) => {
      b.addEventListener("click", () => {
        state.dashHorizon = b.dataset.hr;
        document.querySelectorAll("#d-evo-range button").forEach((x) => x.classList.toggle("active", x === b));
        renderDashboard();
      });
    });

    wireSearch($("global-search"), $("global-search-results"), (tk) => {
      $("global-search").value = tk;
      switchTab("simulador");
      selectInstrument(tk);
    });
    $("global-search")?.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && $("global-search").value.trim()) {
        $("global-search-results")?.classList.add("hidden");
        const tk = $("global-search").value.trim();
        switchTab("simulador");
        selectInstrument(tk);
      }
    });

    $("alert-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const asset = $("alert-asset").value;
      const cond = $("alert-cond").value;
      const target = parseFloat($("alert-target").value);
      if (!asset || Number.isNaN(target) || target <= 0) return;
      state.alerts.unshift({
        id: String(Date.now()),
        asset,
        cond,
        target,
        created_at: new Date().toISOString()
      });
      saveAlertsLocal();
      $("alert-target").value = "";
      renderAlertsTab();
      renderDashboard();
    });

    const toggleTheme = () => {
      const cur = document.documentElement.getAttribute("data-theme") || "dark";
      applyTheme(cur === "dark" ? "light" : "dark");
    };
    const openSettings = () => {
      $("inp-api-url").value = state.apiBase;
      $("settings-modal").classList.remove("hidden");
      $("more-sheet")?.classList.add("hidden");
    };

    $("btn-refresh").addEventListener("click", loadSnapshotAndBoot);
    $("btn-theme")?.addEventListener("click", toggleTheme);
    $("btn-theme-side")?.addEventListener("click", toggleTheme);
    $("btn-more-theme")?.addEventListener("click", toggleTheme);
    $("btn-settings")?.addEventListener("click", openSettings);
    $("btn-settings-side")?.addEventListener("click", openSettings);
    $("btn-more-settings")?.addEventListener("click", openSettings);
    $("btn-more-account")?.addEventListener("click", () => {
      $("more-sheet")?.classList.add("hidden");
      $("btn-user")?.click();
    });
    $("btn-close-settings").addEventListener("click", () => $("settings-modal").classList.add("hidden"));
    $("btn-reset-api").addEventListener("click", () => {
      localStorage.removeItem(LS_API_URL);
      state.apiBase = state.defaultApiBase;
      $("settings-modal").classList.add("hidden");
      loadSnapshotAndBoot();
    });
    $("btn-save-api").addEventListener("click", () => {
      const v = $("inp-api-url").value.trim().replace(/\/$/, "");
      if (v) localStorage.setItem(LS_API_URL, v);
      else localStorage.removeItem(LS_API_URL);
      state.apiBase = v || state.defaultApiBase;
      $("settings-modal").classList.add("hidden");
      loadSnapshotAndBoot();
    });

    // Simulador filters (combinables)
    document.querySelectorAll(".disc-cat").forEach((b) => {
      b.addEventListener("click", () => {
        const c = b.dataset.cat;
        if (state.sim.categories.has(c)) state.sim.categories.delete(c);
        else state.sim.categories.add(c);
        b.classList.toggle("active", state.sim.categories.has(c));
        refreshDiscover();
      });
    });
    document.querySelectorAll(".disc-sec").forEach((b) => {
      b.addEventListener("click", () => {
        const s = b.dataset.sec;
        if (state.sim.sectors.has(s)) state.sim.sectors.delete(s);
        else state.sim.sectors.add(s);
        b.classList.toggle("active", state.sim.sectors.has(s));
        refreshDiscover();
      });
    });
    document.querySelectorAll(".pulse-filter").forEach((b) => {
      b.addEventListener("click", () => {
        state.pulse.region = b.dataset.region;
        document.querySelectorAll(".pulse-filter").forEach((x) => x.classList.toggle("active", x === b));
        renderMarketPulse();
      });
    });
    $("disc-sort").addEventListener("change", () => {
      state.sim.sort = $("disc-sort").value;
      refreshDiscover();
    });
    $("btn-disc-reset").addEventListener("click", () => {
      state.sim.categories.clear();
      state.sim.sectors.clear();
      state.sim.sort = "featured";
      $("disc-sort").value = "featured";
      document.querySelectorAll(".disc-cat, .disc-sec").forEach((b) => b.classList.remove("active"));
      refreshDiscover();
    });

    // Simulador monto & broker
    $("sim-curr-usd").addEventListener("click", () => {
      state.sim.currency = "USD";
      $("sim-curr-usd").classList.add("active");
      $("sim-curr-ars").classList.remove("active");
      syncSimInputs();
    });
    $("sim-curr-ars").addEventListener("click", () => {
      state.sim.currency = "ARS";
      $("sim-curr-ars").classList.add("active");
      $("sim-curr-usd").classList.remove("active");
      syncSimInputs();
    });
    $("sim-amount").addEventListener("input", () => {
      const val = parseFloat($("sim-amount").value);
      if (!val || val <= 0) return;
      state.sim.amountUsd = state.sim.currency === "USD" ? val : val / getMep();
      $("sim-slider").value = state.sim.currency === "USD" ? Math.min(20000, val) : Math.min(30000000, val);
      $("sim-equiv").textContent = state.sim.currency === "USD"
        ? `≈ ${fmtArs(state.sim.amountUsd * getMep())} ARS (al MEP)`
        : `≈ ${fmtUsd(state.sim.amountUsd)} (al MEP)`;
      renderFeaturedCards();
      renderInstrumentDetail();
      renderComparison();
    });
    $("sim-slider").addEventListener("input", () => {
      const val = parseFloat($("sim-slider").value);
      state.sim.amountUsd = state.sim.currency === "USD" ? val : val / getMep();
      $("sim-amount").value = Math.round(val);
      $("sim-equiv").textContent = state.sim.currency === "USD"
        ? `≈ ${fmtArs(state.sim.amountUsd * getMep())} ARS (al MEP)`
        : `≈ ${fmtUsd(state.sim.amountUsd)} (al MEP)`;
      renderFeaturedCards();
      renderInstrumentDetail();
      renderComparison();
    });
    document.querySelectorAll(".sim-preset").forEach((b) => {
      b.addEventListener("click", () => {
        state.sim.amountUsd = parseFloat(b.dataset.usd);
        syncSimInputs();
        renderFeaturedCards();
        renderInstrumentDetail();
        renderComparison();
      });
    });
    $("sim-broker").addEventListener("change", () => {
      state.sim.broker = $("sim-broker").value;
      renderFeaturedCards();
      renderInstrumentDetail();
    });
    $("sim-custom-fee").addEventListener("input", () => {
      const v = parseFloat($("sim-custom-fee").value);
      state.sim.customFee = isNaN(v) || v < 0 ? null : v;
      renderFeaturedCards();
      renderInstrumentDetail();
    });

    wireSearch($("sim-search"), $("sim-search-results"), (tk) => {
      $("sim-search").value = tk;
      selectInstrument(tk);
    });
    $("sim-search").addEventListener("keydown", (e) => {
      if (e.key === "Enter" && $("sim-search").value.trim()) {
        $("sim-search-results").classList.add("hidden");
        selectInstrument($("sim-search").value.trim());
      }
    });

    // Deep AI / analytical diagnosis button
    $("btn-deep-analyze")?.addEventListener("click", async () => {
      const tk = state.sim.detail?.ticker || state.sim.selectedTicker;
      const box = $("det-ai-analysis");
      if (!tk || !box) return;
      box.classList.remove("hidden");
      box.innerHTML = `<div class="ai-report muted">Generando análisis claro para ${esc(tk)}...</div>`;
      try {
        const res = await apiFetch("/api/analyze-asset", {
          method: "POST",
          body: JSON.stringify({
            ticker: tk,
            amount_usd: state.sim.amountUsd,
            user_profile: state.goalPlan.result?.selected_profile || ""
          })
        });
        const modeTag = res.mode && res.mode !== "deterministic_free" ? "Análisis con IA en vivo" : "Análisis inteligente de mercado";
        box.innerHTML = `
          <div class="ai-report">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
              <strong>${esc(res.headline_es || tk)}</strong>
              <span class="badge badge-info">${esc(modeTag)}</span>
            </div>
            <div>${esc(res.explanation_es || "")}</div>
            <div class="muted"><strong>Balance riesgo / beneficio:</strong> ${esc(res.pros_cons_es || "")}</div>
            <div><strong>Cómo pensarlo en la práctica:</strong> ${esc(res.beginner_action_es || "")}</div>
            <div class="muted" style="font-size:11px;">${esc(res.caution_es || "")}</div>
          </div>
        `;
      } catch (err) {
        box.innerHTML = `<div class="ai-report danger">No se pudo generar el análisis: ${esc(err.message)}</div>`;
      }
    });

    // Comparador horizon
    document.querySelectorAll("#comp-horizon-group button").forEach((b) => {
      b.addEventListener("click", () => {
        state.comparador.horizonYears = parseInt(b.dataset.years, 10);
        document.querySelectorAll("#comp-horizon-group button").forEach((x) => x.classList.toggle("active", x === b));
        renderComparison();
      });
    });

    // Portfolio
    wireSearch($("port-search"), $("port-search-results"), (tk) => { $("port-search").value = tk; });
    $("btn-add-holding").addEventListener("click", () => {
      const tk = $("port-search").value.trim();
      const qty = parseFloat($("port-qty").value);
      if (!tk || isNaN(qty) || qty <= 0) return;
      const idx = state.portfolio.findIndex((h) => String(h.ticker).toUpperCase() === tk.toUpperCase());
      const entry = { ticker: tk, asset_type: "auto", quantity: qty };
      if (idx >= 0) state.portfolio[idx] = entry;
      else state.portfolio.push(entry);
      savePortfolioLocal();
      $("port-search").value = "";
      $("port-qty").value = "";
      refreshPortfolio();
    });
    $("port-broker").addEventListener("change", refreshPortfolio);
    $("btn-refresh-port-news").addEventListener("click", refreshPortfolioNews);
    $("btn-load-demo").addEventListener("click", loadDemoPortfolio);
    $("btn-clear-port").addEventListener("click", () => {
      state.portfolio = [];
      savePortfolioLocal();
      refreshPortfolio();
    });
    $("btn-export-port").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify({ holdings: state.portfolio }, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "mi_cartera.json";
      a.click();
    });
    $("inp-import-port").addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        const items = Array.isArray(parsed) ? parsed : (parsed.holdings || []);
        state.portfolio = items.map((x) => ({
          ticker: x.ticker,
          asset_type: x.asset_type || "auto",
          quantity: Number(x.quantity || 0),
          ...(x.avg_cost ? { avg_cost: Number(x.avg_cost), cost_currency: x.cost_currency || "USD" } : {})
        })).filter((x) => x.ticker && x.quantity > 0);
        savePortfolioLocal();
        await refreshPortfolio();
      } catch (err) {
        alert("JSON inválido: " + err.message);
      } finally {
        e.target.value = "";
      }
    });

    // Mi Plan (Objetivos y Retiro)
    const updateAgeHint = () => {
      captureGoalWizardInputs();
      const a = state.goalPlan.age || 35;
      const y = state.goalPlan.targetYears || 20;
      $("gp-target-age-hint").textContent = `Meta estimada a los ${a + y} años`;
    };
    $("gp-age").addEventListener("input", updateAgeHint);
    $("gp-years").addEventListener("input", updateAgeHint);
    ["gp-initial", "gp-monthly", "gp-target-income", "gp-target-capital"].forEach((id) => {
      $(id)?.addEventListener("input", captureGoalWizardInputs);
    });
    $("gp-broker").addEventListener("change", captureGoalWizardInputs);

    document.querySelectorAll("[data-gp-step-btn]").forEach((b) => {
      b.addEventListener("click", () => {
        captureGoalWizardInputs();
        setGoalStep(parseInt(b.dataset.gpStepBtn, 10));
      });
    });
    $("gp-prev").addEventListener("click", () => {
      captureGoalWizardInputs();
      setGoalStep(state.goalPlan.step - 1);
    });
    $("gp-next").addEventListener("click", () => {
      captureGoalWizardInputs();
      setGoalStep(state.goalPlan.step + 1);
    });
    $("gp-submit").addEventListener("click", () => {
      captureGoalWizardInputs();
      state.goalPlan.profileOverride = null;
      runGoalPlan(false);
    });
    $("gp-edit-wizard").addEventListener("click", () => {
      $("gp-wizard-card").classList.remove("hidden");
      setGoalStep(1);
    });

    document.querySelectorAll("[data-gp-goal]").forEach((b) => {
      b.addEventListener("click", () => {
        captureGoalWizardInputs();
        state.goalPlan.goalType = b.dataset.gpGoal;
        syncGoalWizardUi();
      });
    });
    $("gp-curr-usd").addEventListener("click", () => {
      captureGoalWizardInputs();
      state.goalPlan.currency = "USD";
      syncGoalWizardUi();
    });
    $("gp-curr-ars").addEventListener("click", () => {
      captureGoalWizardInputs();
      state.goalPlan.currency = "ARS";
      syncGoalWizardUi();
    });

    const bindGpChip = (attr, field) => {
      document.querySelectorAll(`[data-${attr}]`).forEach((b) => {
        b.addEventListener("click", () => {
          const camel = attr.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
          state.goalPlan[field] = b.dataset[camel];
          document.querySelectorAll(`[data-${attr}]`).forEach((x) => x.classList.toggle("active", x === b));
        });
      });
    };
    bindGpChip("gp-ef", "emergencyFund");
    bindGpChip("gp-inc", "incomeStability");
    bindGpChip("gp-dd", "drawdownReaction");
    bindGpChip("gp-exp", "experience");

    document.querySelectorAll("[data-gp-prof]").forEach((b) => {
      b.addEventListener("click", () => {
        state.goalPlan.profileOverride = b.dataset.gpProf;
        runGoalPlan(true);
      });
    });

    let gpWhatIfTimer = null;
    $("gp-whatif-slider").addEventListener("input", () => {
      const valUsd = parseFloat($("gp-whatif-slider").value) || 0;
      $("gp-whatif-val").textContent = `USD ${Math.round(valUsd).toLocaleString("es-AR")}/mes`;
      const mep = getMep();
      const inputAmt = state.goalPlan.currency === "ARS" ? Math.round(valUsd * mep) : valUsd;
      $("gp-monthly").value = inputAmt;
      state.goalPlan.monthlyContribution = inputAmt;
      clearTimeout(gpWhatIfTimer);
      gpWhatIfTimer = setTimeout(() => runGoalPlan(true), 220);
    });

    $("btn-import-goal-plan").addEventListener("click", () => {
      const holdings = state.goalPlan.result?.holdings_for_import || [];
      if (!holdings.length) return;
      state.portfolio = holdings;
      savePortfolioLocal();
      switchTab("cartera");
    });

    // Quiero Ganar (Income Target)
    syncIncomeTargetUi();
    $("btn-go-miplan")?.addEventListener("click", () => switchTab("miplan"));
    document.querySelectorAll("[data-it-mode]").forEach((b) => {
      b.addEventListener("click", () => {
        state.incomeTarget.mode = b.dataset.itMode;
        syncIncomeTargetUi();
        runIncomeTarget();
      });
    });
    document.querySelectorAll("[data-it-curr]").forEach((b) => {
      b.addEventListener("click", () => {
        const nextC = b.dataset.itCurr;
        if (nextC === state.incomeTarget.currency) return;
        const mep = getMep();
        const curT = parseFloat($("it-target")?.value) || state.incomeTarget.targetAmount;
        const nextT = nextC === "ARS" ? Math.round(curT * mep) : Math.max(50, Math.round(curT / mep));
        state.incomeTarget.currency = nextC;
        state.incomeTarget.targetAmount = nextT;
        if ($("it-target")) $("it-target").value = String(nextT);
        const curAv = parseFloat($("it-avail")?.value);
        if (!Number.isNaN(curAv) && curAv > 0) {
          const nextAv = nextC === "ARS" ? Math.round(curAv * mep) : Math.max(100, Math.round(curAv / mep));
          $("it-avail").value = String(nextAv);
        }
        syncIncomeTargetUi();
        runIncomeTarget();
      });
    });
    document.querySelectorAll("[data-it-yrs]").forEach((b) => {
      b.addEventListener("click", () => {
        state.incomeTarget.horizonYears = parseInt(b.dataset.itYrs, 10) || 1;
        syncIncomeTargetUi();
        runIncomeTarget();
      });
    });
    document.querySelectorAll(".it-preset").forEach((b) => {
      b.addEventListener("click", () => {
        const effUsd = parseInt(b.dataset.effUsd || b.dataset.usd, 10) || 500;
        const mep = getMep();
        const val = state.incomeTarget.currency === "ARS" ? Math.round(effUsd * mep) : effUsd;
        state.incomeTarget.targetAmount = val;
        if ($("it-target")) $("it-target").value = String(val);
        updateIncomeTargetEquiv();
        runIncomeTarget();
      });
    });
    document.querySelectorAll("[data-it-style]").forEach((b) => {
      b.addEventListener("click", () => {
        state.incomeTarget.riskStyle = b.dataset.itStyle;
        syncIncomeTargetUi();
        runIncomeTarget();
      });
    });
    document.querySelectorAll("[data-it-use-avail]").forEach((b) => {
      b.addEventListener("click", () => {
        state.incomeTarget.useAvailableCapital = b.dataset.itUseAvail === "1";
        syncIncomeTargetUi();
        runIncomeTarget();
      });
    });
    $("it-target")?.addEventListener("input", updateIncomeTargetEquiv);
    $("it-broker")?.addEventListener("change", runIncomeTarget);
    $("btn-it-calc")?.addEventListener("click", runIncomeTarget);
    $("btn-import-income-target")?.addEventListener("click", () => {
      const holdings = state.incomeTarget.result?.holdings_for_import || [];
      if (!holdings.length) return;
      state.portfolio = holdings;
      savePortfolioLocal();
      switchTab("cartera");
    });

    if (state.auth?.token) {
      await loadSnapshotAndBoot();
      apiFetch("/api/auth/me")
        .then((res) => {
          if (res && res.authenticated === false) {
            clearAuthLocal();
            updateUserBadge();
            openAuthGate("guest");
          } else if (res && res.user) {
            saveAuthLocal({ token: state.auth.token, user: res.user });
            updateUserBadge();
          }
        })
        .catch(() => { /* ignore transient network issues */ });
    } else {
      openAuthGate("guest");
    }
  }

  init();
})();
