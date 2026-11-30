/* SWIFT project page — interactions and animated figures (vanilla JS, no build step). Result figures are the paper's own. */
(() => {
  "use strict";

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const easeOut = (x) => 1 - Math.pow(1 - x, 3);

  /* ------------------------------------------------------------ helpers */
  const L = -0.5, U = 1.5, MU = 1, K = 1;
  const clamp = (x, a, b) => Math.min(Math.max(x, a), b);
  const D = (x) => K * Math.exp(MU * clamp(x, L, U));
  const W_MIN = D(L), W_MAX = D(U);

  // single-hue sequential ramp (ice → deep teal/navy) for importance weights
  const RAMP = [[224, 247, 246], [95, 212, 207], [14, 116, 144], [11, 59, 96]];
  const STOPS = [0, 0.4, 0.75, 1];
  function heat(w) {
    const s = clamp((Math.log(w) - Math.log(W_MIN)) / (Math.log(W_MAX) - Math.log(W_MIN)), 0, 1);
    let i = 0; while (i < STOPS.length - 2 && s > STOPS[i + 1]) i++;
    const f = (s - STOPS[i]) / (STOPS[i + 1] - STOPS[i]);
    const c = RAMP[i].map((v, j) => Math.round(v + (RAMP[i + 1][j] - v) * f));
    return { bg: `rgb(${c.join(",")})`, fg: s > 0.6 ? "#fff" : "#0f1e33", border: s > 0.6 ? "transparent" : `rgba(14,116,144,${0.18 + s * 0.3})`, s };
  }
  const fmt = (v, d = 2) => Number(v).toFixed(d);
  const tokHTML = (t) => t.replace(/^Ġ/, '<span class="sp">Ġ</span>');
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const onView = (el, cb, opts = { threshold: 0.3 }) => {
    if (!el) return;
    if (!("IntersectionObserver" in window)) return cb(true);
    new IntersectionObserver((es) => es.forEach((e) => cb(e.isIntersecting)), opts).observe(el);
  };

  /* ---------------------------------------------------- shared example */
  // y = "Taylor Swift is a singer not an AI algorithm" — illustrative log-probs (same as the video)
  const WORDS = ["Taylor", "Swift", "is", "a", "singer", "not", "an", "AI", "algorithm"];
  const TEACHER = [["Taylor", 0, -2.1], ["ĠSwift", 1, -0.3], ["Ġis", 2, -0.6], ["Ġa", 3, -0.7], ["Ġsinger", 4, -1.2],
    ["Ġnot", 5, -2.4], ["Ġan", 6, -1.0], ["ĠAI", 7, -1.6], ["Ġalgo", 8, -2.0], ["rithm", 8, -0.1]];
  const STUDENT = [["Tay", 0, -3.0], ["lor", 0, -0.5], ["ĠSwift", 1, -1.3], ["Ġis", 2, -0.5], ["Ġa", 3, -0.8], ["Ġsinger", 4, -2.6],
    ["Ġnot", 5, -1.9], ["Ġan", 6, -1.1], ["ĠAI", 7, -3.2], ["Ġalgorithm", 8, -3.0]];
  const studentWeights = STUDENT.map(([, c, b]) => { const ts = TEACHER.filter((t) => t[1] === c); return ts.reduce((s, t) => s + D(t[2] - b), 0) / ts.length; });
  const WORD_TOKENS = ["Taylor", "ĠSwift", "Ġis", "Ġa", "Ġsinger", "Ġnot", "Ġan", "ĠAI", "Ġalgorithm"];
  const WORD_A = [-2.1, -0.3, -0.6, -0.7, -1.2, -2.4, -1.0, -1.6, -1.5];
  const WORD_B = [-3.0, -1.3, -0.5, -0.8, -2.6, -1.9, -1.1, -3.2, -3.0];
  const WORD_W = WORD_A.map((a, i) => D(a - WORD_B[i]));
  const REJ_TOKENS = ["Taylor", "ĠSwift", "Ġis", "Ġan", "ĠAmerican", "Ġsinger", "Ġand", "Ġsongwriter"];
  const REJ_W = [1.2, 1.0, 0.8, 1.6, 2.4, 0.9, 0.7, 2.1];

  /* ------------------------------------------------ background: token field */
  // A quiet, slowly shifting grid of "tokens": most dots stay faint, a few grow a little
  // heavier (like SWIFT's importance weights), plus two thin ocean contour lines.
  // Deliberately low-contrast and masked behind the reading column so it never competes with content.
  (function tokenField() {
    const cv = document.getElementById("bg-art");
    if (!cv || !cv.getContext) return;
    const ctx = cv.getContext("2d");
    const SP = 30;                        // grid spacing (px)
    let W = 0, H = 0, dpr = 1, last = 0, raf = 0, t0 = performance.now();
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      W = window.innerWidth; H = window.innerHeight;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    // visibility mask: softer behind the centred reading column, full strength in the margins
    const mask = (x) => {
      if (W < 760) return 0.55;                           // phones: text spans the width, keep it soft
      const half = Math.min(560, W / 2 - 20), d = Math.abs(x - W / 2);
      return 0.5 + 0.5 * smooth(half * 0.55, half * 1.05, d);
    };
    const field = (x, y, t) =>
      0.5 + 0.27 * Math.sin(x * 0.0105 + t * 0.42) * Math.cos(y * 0.0085 - t * 0.34)
          + 0.23 * Math.sin((x + y) * 0.0058 + t * 0.25);
    const col = (x, a) => {                                // teal → blue across the page
      const f = clamp(x / W, 0, 1);
      return `rgba(${Math.round(14 + 23 * f)},${Math.round(165 - 66 * f)},${Math.round(164 + 71 * f)},${a.toFixed(3)})`;
    };
    function draw(now) {
      const t = (now - t0) / 1000, sy = window.scrollY * 0.12;
      ctx.clearRect(0, 0, W, H);
      const py = sy % SP, heavy = [];
      // 1) token dots: most stay faint, a few get "weight"
      for (let y = -SP + (SP - py); y < H + SP; y += SP) {
        const row = Math.round((y + sy) / SP);
        const off = row % 2 ? SP / 2 : 0;                  // staggered, like lines of text
        for (let x = off; x < W + SP; x += SP) {
          const v = clamp(field(x, y + sy, t), 0, 1);
          const w = Math.pow(v, 2.6);
          const m = mask(x);
          const a = (0.13 + 0.42 * w) * m;
          ctx.fillStyle = col(x, a);
          ctx.beginPath(); ctx.arc(x, y, 1.0 + 2.4 * w, 0, Math.PI * 2); ctx.fill();
          if (w > 0.5) heavy.push([x, y, w, m]);
        }
      }
      // 2) constellation: faint links between nearby heavy tokens (like attention between important tokens)
      ctx.lineWidth = 1;
      for (let i = 0; i < heavy.length; i++) {
        const [x1, y1, w1, m1] = heavy[i];
        for (let j = i + 1; j < heavy.length; j++) {
          const [x2, y2, w2, m2] = heavy[j];
          const dx = x2 - x1, dy = y2 - y1, d2 = dx * dx + dy * dy;
          if (d2 > 4600 || d2 < 1) continue;               // only close neighbours (< ~68 px)
          const a = 0.22 * Math.min(w1, w2) * Math.min(m1, m2) * (1 - Math.sqrt(d2) / 68);
          if (a < 0.015) continue;
          ctx.strokeStyle = col((x1 + x2) / 2, a);
          ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        }
      }
      // 3) flowing ocean contour lines
      const grad = ctx.createLinearGradient(0, 0, W, 0);
      const edge = "rgba(8,145,178,0.20)", mid = W < 760 ? "rgba(8,145,178,0.08)" : "rgba(8,145,178,0.07)";
      grad.addColorStop(0, edge); grad.addColorStop(0.3, mid); grad.addColorStop(0.7, mid); grad.addColorStop(1, edge);
      ctx.strokeStyle = grad; ctx.lineWidth = 1.3;
      for (let k = 0; k < 3; k++) {
        const base = H * [0.24, 0.56, 0.86][k] - (window.scrollY * 0.05) % H;
        for (let j = 0; j < 4; j++) {                      // each line is a soft bundle of 4
          ctx.beginPath();
          for (let x = 0; x <= W; x += 8) {
            const y = base + j * 10 + 30 * Math.sin(x * 0.0040 + t * 0.2 + k * 2.1 + j * 0.3) + 13 * Math.sin(x * 0.011 - t * 0.14 + k);
            x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
          }
          ctx.globalAlpha = 1 - j * 0.22; ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
    }
    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      if (now - last < 33) return;                         // ~30 fps is plenty for slow motion
      last = now; draw(now);
    };
    resize();
    window.addEventListener("resize", () => { resize(); draw(performance.now()); });
    if (reduceMotion) {
      draw(t0 + 12000);                                    // one still frame
      window.addEventListener("scroll", () => draw(t0 + 12000), { passive: true });
      return;
    }
    raf = requestAnimationFrame(loop);
    document.addEventListener("visibilitychange", () => {
      cancelAnimationFrame(raf);
      if (!document.hidden) raf = requestAnimationFrame(loop);
    });
  })();

  /* --------------------------------------------------------------- nav */
  const nav = $("#nav");
  const onScroll = () => nav.classList.toggle("scrolled", window.scrollY > 8);
  window.addEventListener("scroll", onScroll, { passive: true }); onScroll();
  const links = $$(".nav-links a");
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (e.isIntersecting) links.forEach((a) => a.classList.toggle("active", a.getAttribute("href") === "#" + e.target.id));
    }), { rootMargin: "-45% 0px -50% 0px" });
    links.map((a) => $(a.getAttribute("href"))).filter(Boolean).forEach((s) => io.observe(s));
  }
  // reveal on scroll (+ figure-specific hooks)
  const revealHooks = new Map();
  if ("IntersectionObserver" in window && !reduceMotion) {
    const rv = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add("in"); rv.unobserve(e.target);
      const h = revealHooks.get(e.target); if (h) h();
    }), { rootMargin: "0px 0px -10% 0px" });
    $$(".reveal").forEach((el) => rv.observe(el));
  } else {
    $$(".reveal").forEach((el) => el.classList.add("in"));
    setTimeout(() => revealHooks.forEach((h) => h()), 0);
  }

  /* ------------------------------------------------- hero token strip */
  const strip = $("#strip");
  const stripCols = WORD_TOKENS.map((t) => {
    const col = document.createElement("div");
    col.className = "tcol";
    col.innerHTML = `<div class="bar-slot"><div class="wbar"><em></em></div></div><div class="chip">${tokHTML(t)}</div>`;
    strip.appendChild(col);
    return col;
  });
  const segBtns = $$(".seg button");
  const note = $("#strip-note");
  let mode = null;
  function setMode(m) {
    mode = m;
    segBtns.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === m)));
    stripCols.forEach((col, i) => {
      const bar = $(".wbar", col), chip = $(".chip", col), em = $("em", bar);
      bar.style.transitionDelay = chip.style.transitionDelay = reduceMotion ? "0s" : `${i * 55}ms`;
      if (m === "spin") {
        bar.style.height = `${(1 / W_MAX) * 70 + 8}px`; bar.style.background = "#cbd5e1"; em.textContent = "1.00";
        chip.style.background = "#fff"; chip.style.color = "#0f1e33"; chip.style.borderColor = "#d3dde8";
      } else {
        const w = WORD_W[i], h = heat(w);
        bar.style.height = `${(w / W_MAX) * 70 + 8}px`; bar.style.background = h.s < 0.05 ? "#c6ecea" : h.bg; em.textContent = fmt(w);
        chip.style.background = h.bg; chip.style.color = h.fg; chip.style.borderColor = h.border;
      }
    });
    note.textContent = m === "spin" ? "SPIN: every token gets the same push." : "SWIFT: the teacher decides how much each token counts.";
  }
  let auto = !reduceMotion, autoTimer = null;
  const stopAuto = () => { auto = false; clearInterval(autoTimer); };
  segBtns.forEach((b) => b.addEventListener("click", () => { stopAuto(); setMode(b.dataset.mode); }));
  if (auto) {
    setMode("spin");
    setTimeout(() => auto && setMode("swift"), 1300);
    autoTimer = setInterval(() => auto && setMode(mode === "swift" ? "spin" : "swift"), 4200);
    $("#strip-card").addEventListener("mouseenter", () => { stopAuto(); if (mode !== "swift") setMode("swift"); });
  } else setMode("swift");

  /* ------------------------------------------- overview figure */
  function chips(el, toks, weights, sweep) {
    el.innerHTML = toks.map((t, i) => `<span data-i="${i}">${tokHTML(esc(t))}</span>`).join("");
    if (!weights) return;
    const paint = () => $$("span[data-i]", el).forEach((s, i) => {
      const h = heat(weights[i]);
      s.style.transitionDelay = sweep && !reduceMotion ? `${0.9 + i * 0.12}s` : "0s";
      s.style.background = h.bg; s.style.color = h.fg; s.style.borderColor = h.border; s.title = `ω = ${fmt(weights[i])}`;
    });
    if (sweep) revealHooks.set($("#fig-overview"), paint); else paint();
  }
  $$("[data-heat]").forEach((el) => {
    const k = el.dataset.heat;
    if (k === "chosen") chips(el, WORD_TOKENS, null);
    if (k === "rejected") chips(el, REJ_TOKENS, null);
    if (k === "chosen-w") chips(el, WORD_TOKENS, WORD_W, true);
  });
  $$("[data-push]").forEach((el) => {
    const ws = el.dataset.push === "up" ? WORD_W : REJ_W;
    el.innerHTML = ws.map((w, k) => `<i style="--h:${Math.round(10 + (w / W_MAX) * 44)}px;--k:${k}" title="ω = ${fmt(w)}"></i>`).join("");
  });

  /* --------------------------------------------- iteration loop */
  const loopNodes = $$(".loop-node"), loopK = $("#loop-k");
  if (loopNodes.length) {
    let step = 0, iter = 0, timer = null;
    const tick = () => {
      loopNodes.forEach((n, i) => n.classList.toggle("on", i === step));
      loopK.textContent = iter;
      step = (step + 1) % 4; if (step === 0) iter = (iter + 1) % 4;
    };
    if (reduceMotion) loopNodes[1].classList.add("on");
    else onView($("#loop"), (vis) => { clearInterval(timer); if (vis) { tick(); timer = setInterval(tick, 950); } });
  }

  /* -------------------------------------- tokenizer alignment explorer */
  const grid = $("#ex-grid"), calc = $("#ex-calc"), explorer = $("#explorer"), hint = $("#ex-hint");
  if (grid) {
    const nC = WORDS.length, rowTpl = `repeat(${nC}, max-content)`;
    const rows = [["lp", "Teacher log-prob", "t"], ["t", "Teacher token"], ["link", ""], ["c", "Shared component"], ["link", ""], ["s", "Student token"], ["lp", "Student log-prob", "s"], ["w", "Weight ω"]];
    const ref = { t: [], s: [], c: [], lpt: [], lps: [], w: [] };
    rows.forEach(([kind, label, who]) => {
      const lbl = document.createElement("div");
      lbl.className = `ex-rowlbl ${kind}`; lbl.textContent = label; grid.appendChild(lbl);
      const row = document.createElement("div");
      row.className = kind === "link" ? "ex-row ex-links" : "ex-row";
      row.style.gridTemplateColumns = rowTpl;
      if (kind === "link") { row.innerHTML = '<svg aria-hidden="true"></svg>'; grid.appendChild(row); return; }
      for (let c = 0; c < nC; c++) {
        const cell = document.createElement("div"); cell.className = "ex-cell";
        if (kind === "c") { cell.innerHTML = `<span class="tk c">${WORDS[c]}</span>`; ref.c[c] = $(".tk", cell); }
        else if (kind === "t" || (kind === "lp" && who === "t")) {
          TEACHER.forEach(([tok, ci, a], ti) => {
            if (ci !== c) return;
            const sp = document.createElement("span");
            if (kind === "t") { sp.className = "tk t"; sp.innerHTML = tokHTML(tok); ref.t[ti] = sp; }
            else { sp.className = "lpv"; sp.innerHTML = `a<sup>${ti + 1}</sup>=${fmt(a, 1)}`; ref.lpt[ti] = sp; }
            cell.appendChild(sp);
          });
        } else {
          STUDENT.forEach(([tok, ci, b], si) => {
            if (ci !== c) return;
            const sp = document.createElement("span");
            if (kind === "s") {
              sp.className = "tk s"; sp.innerHTML = tokHTML(tok); sp.tabIndex = 0; sp.dataset.s = si;
              sp.setAttribute("role", "button"); sp.setAttribute("aria-label", `student token ${tok.replace("Ġ", "space ")}`); ref.s[si] = sp;
            } else if (kind === "lp") { sp.className = "lpv"; sp.innerHTML = `b<sup>${si + 1}</sup>=${fmt(b, 1)}`; ref.lps[si] = sp; }
            else { const h = heat(studentWeights[si]); sp.className = "wv"; sp.textContent = fmt(studentWeights[si]); sp.style.background = h.bg; sp.style.color = h.fg; ref.w[si] = sp; }
            cell.appendChild(sp);
          });
        }
        row.appendChild(cell);
      }
      grid.appendChild(row);
    });
    const syncCols = () => {
      const rs = $$(".ex-row:not(.ex-links)", grid);
      rs.forEach((r) => (r.style.gridTemplateColumns = rowTpl));
      const widths = Array(nC).fill(0);
      rs.forEach((r) => Array.from(r.children).forEach((cell, i) => { widths[i] = Math.max(widths[i], cell.scrollWidth); }));
      const tpl = widths.map((w) => `${Math.ceil(w)}px`).join(" ");
      $$(".ex-row", grid).forEach((r) => (r.style.gridTemplateColumns = tpl));
    };
    const linkRows = $$(".ex-links", grid);
    const drawLinks = () => {
      const draw = (svg, pairs, color, id) => {
        const box = svg.getBoundingClientRect();
        svg.setAttribute("viewBox", `0 0 ${box.width} ${box.height}`);
        svg.innerHTML = `<defs><marker id="${id}" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L8 4L0 8z" fill="${color}"/></marker></defs>` +
          pairs.map(([from, to, down]) => {
            const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
            const x1 = a.left + a.width / 2 - box.left, x2 = b.left + b.width / 2 - box.left;
            const y1 = down ? 2 : box.height - 2, y2 = down ? box.height - 3 : 3;
            return `<path pathLength="1" d="M${x1} ${y1} C ${x1} ${(y1 + y2) / 2}, ${x2} ${(y1 + y2) / 2}, ${x2} ${y2}" fill="none" stroke="${color}" stroke-width="1.6" stroke-opacity=".75" marker-end="url(#${id})"/>`;
          }).join("");
      };
      draw($("svg", linkRows[0]), TEACHER.map((t, ti) => [ref.t[ti], ref.c[t[1]], true]), "#e5484d", "ah-t");
      draw($("svg", linkRows[1]), STUDENT.map((s, si) => [ref.s[si], ref.c[s[1]], false]), "#2f6fe4", "ah-s");
    };
    const layout = () => { syncCols(); drawLinks(); };
    (document.fonts ? document.fonts.ready : Promise.resolve()).then(layout);
    window.addEventListener("resize", () => requestAnimationFrame(drawLinks));

    const caseOf = (si) => {
      const c = STUDENT[si][1], nT = TEACHER.filter((t) => t[1] === c).length, nS = STUDENT.filter((s) => s[1] === c).length;
      if (nT === 1 && nS === 1) return "1 teacher token ↔ 1 student token";
      if (nT === 1) return `1 teacher token → ${nS} student tokens`;
      return `${nT} teacher tokens → 1 student token (average)`;
    };
    function showCalc(si) {
      const [tok, c, b] = STUDENT[si];
      const ts = TEACHER.map((t, ti) => ({ t, ti })).filter(({ t }) => t[1] === c);
      const terms = ts.map(({ ti }) => `D(a<sup>${ti + 1}</sup> − b<sup>${si + 1}</sup>)`);
      const vals = ts.map(({ t }) => fmt(D(t[2] - b)));
      const expr = ts.length === 1 ? `${terms[0]} = D(${fmt(ts[0].t[2] - b, 1)})` : `½ [ ${terms.join(" + ")} ] = ½ [ ${vals.join(" + ")} ]`;
      calc.innerHTML = `<span class="k">${caseOf(si)}</span><span class="v"><span class="tk s" style="cursor:default">${tokHTML(tok)}</span> → <b class="t-shared">${WORDS[c]}</b> &nbsp; ω = ${expr} = <b>${fmt(studentWeights[si])}</b></span>`;
      calc.classList.remove("flash"); void calc.offsetWidth; calc.classList.add("flash");
    }
    function focus(si) {
      explorer.classList.add("focus");
      $$(".on", grid).forEach((e) => e.classList.remove("on"));
      const c = STUDENT[si][1];
      [ref.s[si], ref.lps[si], ref.w[si], ref.c[c]].forEach((e) => e.classList.add("on"));
      TEACHER.forEach((t, ti) => { if (t[1] === c) { ref.t[ti].classList.add("on"); ref.lpt[ti].classList.add("on"); } });
      $$(".ex-links path", grid).forEach((p) => p.setAttribute("stroke-opacity", ".12"));
      showCalc(si);
    }
    function unfocus() {
      explorer.classList.remove("focus");
      $$(".on", grid).forEach((e) => e.classList.remove("on"));
      $$(".ex-links path", grid).forEach((p) => p.setAttribute("stroke-opacity", ".75"));
      calc.innerHTML = `<span class="k">Three cases</span><span class="v">split (<b>Taylor</b> → Tay + lor), one-to-one (<b>Swift</b>), merged (<b>algo + rithm</b> → algorithm)</span>`;
    }
    // auto-play walkthrough, like the video; stops for good once the visitor takes over
    const SEQ = [0, 1, 2, 9, -1];
    let k = 0, playing = false, user = false, timer = null;
    const step = () => { const si = SEQ[k % SEQ.length]; si < 0 ? unfocus() : focus(si); k++; };
    const play = () => { if (user || playing || reduceMotion) return; playing = true; step(); timer = setInterval(step, 2100); };
    const pause = () => { playing = false; clearInterval(timer); };
    const takeOver = () => { if (user) return; user = true; pause(); hint.classList.add("ex-hint-paused"); hint.innerHTML = '<span class="live"></span>Hover or tap a <b class="t-student">student token</b>'; };
    ref.s.forEach((el, si) => {
      const go = () => { takeOver(); focus(si); };
      el.addEventListener("mouseenter", go); el.addEventListener("focus", go); el.addEventListener("click", go);
    });
    grid.addEventListener("mouseleave", () => user && unfocus());
    unfocus();
    if (reduceMotion) { explorer.classList.add("drawn"); hint.classList.add("ex-hint-paused"); hint.innerHTML = '<span class="live"></span>Hover or tap a <b class="t-student">student token</b>'; }
    onView(explorer, (vis) => {
      if (vis) { setTimeout(() => explorer.classList.add("drawn"), 200); setTimeout(play, 1400); }
      else pause();
    }, { threshold: 0.35 });
  }

  /* --------------------------------------------------- top-k token lists */
  const TOPK = {
    swift: ["Serve", "tering", "antibiotic", "intermittent", "evaluates", "destroys", "Wealth", "FDA", "angelo", "onne", "visited", "paralyzed", "aken", "toughest", "Pricing", "CLA", ".dequeue", "avenous", "plings", "specifies"],
    tis: ["FACE", "[@", "LANG", ".dest", "ReturnValue", "baseUrl", "êPrint", "keycode", "-has", "HG", "repaint", "Denver", "FINAL", "simil", "ï½s", "{/*", "owler", ".des", "Teens", "ÃĞ"],
  };
  $$("[data-toks]").forEach((el) => { el.innerHTML = TOPK[el.dataset.toks].map((t, k) => `<span style="--k:${k}">${esc(t)}</span>`).join(""); });

  /* ------------------------------------------------------- count-up stats */
  $$("[data-count]").forEach((el) => {
    const to = +el.dataset.count, dec = +el.dataset.dec || 0, pre = el.dataset.prefix || "", suf = el.dataset.suffix || "";
    const set = (v) => (el.textContent = pre + v.toFixed(dec) + suf);
    if (reduceMotion) return set(to);
    set(0);
    let done = false;
    onView(el, (vis) => {
      if (!vis || done) return; done = true;
      const t0 = performance.now(), dur = 1400;
      const f = (t) => { const p = Math.min(1, (t - t0) / dur); set(to * easeOut(p)); if (p < 1) requestAnimationFrame(f); };
      requestAnimationFrame(f);
    }, { threshold: 0.6 });
  });

  /* ------------------------------------------- paper tables: rows reveal in sequence */
  document.querySelectorAll(".rows tbody tr").forEach((tr) => tr.style.setProperty("--r", tr.sectionRowIndex));

  /* ------------------------------------------------------------ bibtex */
  const copyBtn = $("#copy-bib");
  if (copyBtn) copyBtn.addEventListener("click", async () => {
    const text = $("#bib-text").innerText;
    try { await navigator.clipboard.writeText(text); copyBtn.textContent = "Copied ✓"; }
    catch { const r = document.createRange(); r.selectNodeContents($("#bib-text")); const s = getSelection(); s.removeAllRanges(); s.addRange(r); copyBtn.textContent = "Press ⌘/Ctrl+C"; }
    setTimeout(() => (copyBtn.textContent = "Copy"), 1800);
  });

  /* ------------------------------------------------------------- video */
  const vid = $("#demo-video"), sound = $("#sound-btn");
  if (vid && !reduceMotion) onView(vid, (vis) => (vis ? vid.play().catch(() => {}) : vid.pause()), { threshold: 0.45 });
  if (vid && sound) {
    const sync = () => { sound.setAttribute("aria-pressed", String(!vid.muted)); $("span", sound).textContent = vid.muted ? "Sound on" : "Sound off"; };
    sound.addEventListener("click", () => {
      vid.muted = !vid.muted;
      if (!vid.muted) { if (vid.currentTime > 2 && vid.dataset.restarted !== "1") { vid.currentTime = 0; vid.dataset.restarted = "1"; } vid.play().catch(() => {}); }
      sync();
    });
    vid.addEventListener("volumechange", sync);
    sync();
  }

  /* ------------------------------------------------------------- KaTeX */
  const renderMath = () => {
    if (window.renderMathInElement) {
      window.renderMathInElement(document.body, { delimiters: [{ left: "$$", right: "$$", display: true }, { left: "$", right: "$", display: false }], throwOnError: false });
      setTimeout(() => window.dispatchEvent(new Event("resize")), 60);
    } else setTimeout(renderMath, 80);
  };
  renderMath();
})();
