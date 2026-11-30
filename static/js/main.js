/* SWIFT project page — interactions, figures and charts (vanilla JS, no build step). */
(() => {
  "use strict";

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  /* ------------------------------------------------------------ helpers */
  const L = -0.5, U = 1.5, MU = 1, K = 1;
  const clamp = (x, a, b) => Math.min(Math.max(x, a), b);
  const D = (x) => K * Math.exp(MU * clamp(x, L, U));
  const W_MIN = D(L), W_MAX = D(U);

  // single-hue sequential ramp (light → deep orange) for importance weights
  const RAMP = [[255, 241, 231], [253, 186, 140], [242, 107, 58], [194, 65, 12]];
  const STOPS = [0, 0.4, 0.75, 1];
  function heat(w) {
    const s = clamp((Math.log(w) - Math.log(W_MIN)) / (Math.log(W_MAX) - Math.log(W_MIN)), 0, 1);
    let i = 0; while (i < STOPS.length - 2 && s > STOPS[i + 1]) i++;
    const f = (s - STOPS[i]) / (STOPS[i + 1] - STOPS[i]);
    const c = RAMP[i].map((v, j) => Math.round(v + (RAMP[i + 1][j] - v) * f));
    return { bg: `rgb(${c.join(",")})`, fg: s > 0.62 ? "#fff" : "#1f1a17", border: s > 0.62 ? "transparent" : `rgba(194,65,12,${0.15 + s * 0.3})`, s };
  }
  const fmt = (v, d = 2) => Number(v).toFixed(d);
  const tokHTML = (t) => t.replace(/^Ġ/, '<span class="sp">Ġ</span>');
  const esc = (s) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));

  /* ---------------------------------------------------- shared example */
  // y = "Taylor Swift is a singer not an AI algorithm" — illustrative log-probs (as in the video)
  const WORDS = ["Taylor", "Swift", "is", "a", "singer", "not", "an", "AI", "algorithm"];
  const TEACHER = [ // token, component index, log-prob a
    ["Taylor", 0, -2.1], ["ĠSwift", 1, -0.3], ["Ġis", 2, -0.6], ["Ġa", 3, -0.7], ["Ġsinger", 4, -1.2],
    ["Ġnot", 5, -2.4], ["Ġan", 6, -1.0], ["ĠAI", 7, -1.6], ["Ġalgo", 8, -2.0], ["rithm", 8, -0.1]];
  const STUDENT = [ // token, component index, log-prob b
    ["Tay", 0, -3.0], ["lor", 0, -0.5], ["ĠSwift", 1, -1.3], ["Ġis", 2, -0.5], ["Ġa", 3, -0.8], ["Ġsinger", 4, -2.6],
    ["Ġnot", 5, -1.9], ["Ġan", 6, -1.1], ["ĠAI", 7, -3.2], ["Ġalgorithm", 8, -3.0]];
  const studentWeights = STUDENT.map(([, c, b]) => {
    const ts = TEACHER.filter((t) => t[1] === c);
    return ts.reduce((acc, t) => acc + D(t[2] - b), 0) / ts.length;
  });
  // same-tokenizer (word-level) weights used by the hero strip & overview figure
  const WORD_TOKENS = ["Taylor", "ĠSwift", "Ġis", "Ġa", "Ġsinger", "Ġnot", "Ġan", "ĠAI", "Ġalgorithm"];
  const WORD_A = [-2.1, -0.3, -0.6, -0.7, -1.2, -2.4, -1.0, -1.6, -1.5];
  const WORD_B = [-3.0, -1.3, -0.5, -0.8, -2.6, -1.9, -1.1, -3.2, -3.0];
  const WORD_W = WORD_A.map((a, i) => D(a - WORD_B[i]));

  /* --------------------------------------------------------------- nav */
  const nav = $("#nav");
  const onScroll = () => nav.classList.toggle("scrolled", window.scrollY > 8);
  window.addEventListener("scroll", onScroll, { passive: true }); onScroll();
  const links = $$(".nav-links a");
  const sections = links.map((a) => $(a.getAttribute("href"))).filter(Boolean);
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) links.forEach((a) => a.classList.toggle("active", a.getAttribute("href") === "#" + e.target.id));
      });
    }, { rootMargin: "-45% 0px -50% 0px" });
    sections.forEach((s) => io.observe(s));

    const rv = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); rv.unobserve(e.target); } });
    }, { rootMargin: "0px 0px -8% 0px" });
    $$(".reveal").forEach((el) => rv.observe(el));
  } else {
    $$(".reveal").forEach((el) => el.classList.add("in"));
  }

  /* ------------------------------------------------- hero token strip */
  const strip = $("#strip");
  const stripCols = WORD_TOKENS.map((t, i) => {
    const col = document.createElement("div");
    col.className = "tcol";
    col.innerHTML = `<div class="bar-slot"><div class="wbar"><em></em></div></div><div class="chip">${tokHTML(t)}</div>`;
    strip.appendChild(col);
    return col;
  });
  const segBtns = $$(".seg button");
  const note = $("#strip-note");
  let mode = "swift";
  function setMode(m) {
    mode = m;
    segBtns.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === m)));
    stripCols.forEach((col, i) => {
      const bar = $(".wbar", col), chip = $(".chip", col), em = $("em", bar);
      if (m === "spin") {
        bar.style.height = `${(1 / W_MAX) * 70 + 8}px`;
        bar.style.background = "#d7cfc7";
        em.textContent = "1.00";
        chip.style.background = "#fff"; chip.style.color = "#1f1a17"; chip.style.borderColor = "#e4d6c9";
      } else {
        const w = WORD_W[i], h = heat(w);
        bar.style.height = `${(w / W_MAX) * 70 + 8}px`;
        bar.style.background = h.bg === "rgb(255,241,231)" ? "#fde1cf" : h.bg;
        em.textContent = fmt(w);
        chip.style.background = h.bg; chip.style.color = h.fg; chip.style.borderColor = h.border;
      }
    });
    note.textContent = m === "spin"
      ? "SPIN: every token gets the same learning signal, whether or not it matters."
      : "SWIFT: a stronger teacher decides how much each token should count during self-play.";
  }
  let auto = !reduceMotion, autoTimer = null;
  segBtns.forEach((b) => b.addEventListener("click", () => { auto = false; clearInterval(autoTimer); setMode(b.dataset.mode); }));
  setMode("spin");
  // start uniform, then reveal SWIFT; keep cycling until the visitor interacts
  if (auto) {
    setTimeout(() => setMode("swift"), 900);
    autoTimer = setInterval(() => { if (auto) setMode(mode === "swift" ? "spin" : "swift"); }, 4200);
    $("#strip-card").addEventListener("mouseenter", () => { auto = false; clearInterval(autoTimer); if (mode !== "swift") setMode("swift"); });
  } else setMode("swift");

  /* ------------------------------------------- overview figure chips */
  const REJ_TOKENS = ["Taylor", "ĠSwift", "Ġis", "Ġan", "ĠAmerican", "Ġsinger", "Ġand", "Ġsongwriter"];
  function chips(el, toks, weights) {
    el.innerHTML = toks.map((t, i) => {
      if (!weights) return `<span style="background:#fff">${tokHTML(esc(t))}</span>`;
      const h = heat(weights[i]);
      return `<span style="background:${h.bg};color:${h.fg};border-color:${h.border}" title="ω = ${fmt(weights[i])}">${tokHTML(esc(t))}</span>`;
    }).join("");
  }
  $$("[data-heat]").forEach((el) => {
    const k = el.dataset.heat;
    if (k === "chosen") chips(el, WORD_TOKENS, null);
    if (k === "rejected") chips(el, REJ_TOKENS, null);
    if (k === "chosen-w") chips(el, WORD_TOKENS, WORD_W);
  });

  /* -------------------------------------- tokenizer alignment explorer */
  const grid = $("#ex-grid"), calc = $("#ex-calc"), explorer = $("#explorer");
  if (grid) {
    const nC = WORDS.length;
    const rowTpl = `repeat(${nC}, max-content)`;
    const rows = [
      ["lp t", "Teacher log-prob"], ["t", "Teacher token"], ["link", ""], ["c", "Shared component"],
      ["link", ""], ["s", "Student token"], ["lp s", "Student log-prob"], ["w", "Token weight ω"]];
    const cellRefs = { t: [], s: [], c: [], lpt: [], lps: [], w: [] };
    rows.forEach(([kind, label]) => {
      const lbl = document.createElement("div");
      lbl.className = "ex-rowlbl " + kind.split(" ").map((k) => (k === "lp" ? "lp" : k)).join(" ");
      if (kind.startsWith("lp")) lbl.className = "ex-rowlbl lp";
      lbl.textContent = label;
      grid.appendChild(lbl);
      const row = document.createElement("div");
      row.className = kind === "link" ? "ex-row ex-links" : "ex-row";
      row.style.gridTemplateColumns = rowTpl;
      if (kind !== "link") {
        for (let c = 0; c < nC; c++) {
          const cell = document.createElement("div");
          cell.className = "ex-cell";
          if (kind === "c") {
            cell.innerHTML = `<span class="tk c" data-c="${c}">${WORDS[c]}</span>`;
            cellRefs.c[c] = $(".tk", cell);
          } else if (kind === "t" || kind === "lp t") {
            TEACHER.forEach(([tok, ci, a], ti) => {
              if (ci !== c) return;
              const span = document.createElement("span");
              if (kind === "t") { span.className = "tk t"; span.innerHTML = tokHTML(tok); cellRefs.t[ti] = span; }
              else { span.className = "lpv"; span.innerHTML = `a<sup>${ti + 1}</sup>=${fmt(a, 1)}`; cellRefs.lpt[ti] = span; }
              cell.appendChild(span);
            });
          } else {
            STUDENT.forEach(([tok, ci, b], si) => {
              if (ci !== c) return;
              const span = document.createElement("span");
              if (kind === "s") {
                span.className = "tk s"; span.innerHTML = tokHTML(tok); span.tabIndex = 0; span.dataset.s = si;
                span.setAttribute("role", "button"); span.setAttribute("aria-label", `student token ${tok.replace("Ġ", "space ")}`);
                cellRefs.s[si] = span;
              } else if (kind === "lp s") { span.className = "lpv"; span.innerHTML = `b<sup>${si + 1}</sup>=${fmt(b, 1)}`; cellRefs.lps[si] = span; }
              else {
                const h = heat(studentWeights[si]);
                span.className = "wv"; span.textContent = fmt(studentWeights[si]);
                span.style.background = h.bg; span.style.color = h.fg; cellRefs.w[si] = span;
              }
              cell.appendChild(span);
            });
          }
          row.appendChild(cell);
        }
      } else {
        row.innerHTML = '<svg aria-hidden="true"></svg>';
      }
      grid.appendChild(row);
    });
    // match each student/teacher-cell width so tokens in the same component stay centred
    const syncCols = () => {
      const rowsEls = $$(".ex-row:not(.ex-links)", grid);
      rowsEls.forEach((r) => (r.style.gridTemplateColumns = rowTpl));
      const widths = Array(nC).fill(0);
      rowsEls.forEach((r) => Array.from(r.children).forEach((cell, i) => { widths[i] = Math.max(widths[i], cell.scrollWidth); }));
      const tpl = widths.map((w) => `${Math.ceil(w)}px`).join(" ");
      $$(".ex-row", grid).forEach((r) => (r.style.gridTemplateColumns = tpl));
    };
    const linkRows = $$(".ex-links", grid);
    const drawLinks = () => {
      const draw = (svg, pairs, color) => {
        const box = svg.getBoundingClientRect();
        svg.setAttribute("viewBox", `0 0 ${box.width} ${box.height}`);
        svg.innerHTML = `<defs><marker id="ah-${color.slice(1)}" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L8 4L0 8z" fill="${color}"/></marker></defs>` +
          pairs.map(([from, to, fromBottom]) => {
            const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
            const x1 = a.left + a.width / 2 - box.left, x2 = b.left + b.width / 2 - box.left;
            const y1 = fromBottom ? 2 : box.height - 2, y2 = fromBottom ? box.height - 3 : 3;
            return `<path class="lk" data-from="${from.dataset.s ?? ""}" d="M${x1} ${y1} C ${x1} ${(y1 + y2) / 2}, ${x2} ${(y1 + y2) / 2}, ${x2} ${y2}" fill="none" stroke="${color}" stroke-width="1.6" stroke-opacity=".75" marker-end="url(#ah-${color.slice(1)})"/>`;
          }).join("");
      };
      draw($("svg", linkRows[0]), TEACHER.map((t, ti) => [cellRefs.t[ti], cellRefs.c[t[1]], true]), "#e5484d");
      draw($("svg", linkRows[1]), STUDENT.map((s, si) => [cellRefs.s[si], cellRefs.c[s[1]], false]), "#2f6fe4");
    };
    const layout = () => { syncCols(); drawLinks(); };
    (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(layout);
    window.addEventListener("resize", () => requestAnimationFrame(drawLinks));

    const sub = (t) => tokHTML(t);
    const caseOf = (si) => {
      const c = STUDENT[si][1];
      const nT = TEACHER.filter((t) => t[1] === c).length, nS = STUDENT.filter((s) => s[1] === c).length;
      if (nT === 1 && nS === 1) return "one teacher token ↔ one student token";
      if (nT === 1) return `one teacher token is split into ${nS} student tokens, so each reuses it`;
      return `${nT} teacher tokens map to one student token, so their weights are averaged`;
    };
    function showCalc(si) {
      const [tok, c, b] = STUDENT[si];
      const ts = TEACHER.map((t, ti) => ({ t, ti })).filter(({ t }) => t[1] === c);
      const terms = ts.map(({ t, ti }) => `D(a<sup>${ti + 1}</sup> − b<sup>${si + 1}</sup>)`);
      const nums = ts.map(({ t }) => `D(${fmt(t[2] - b, 1)})`);
      const vals = ts.map(({ t }) => fmt(D(t[2] - b)));
      const lhs = `ω<sup>${si + 1}</sup><sub>s</sub>`;
      const expr = ts.length === 1 ? `${terms[0]} = ${nums[0]}` : `½ [ ${terms.join(" + ")} ] = ½ [ ${vals.join(" + ")} ]`;
      calc.innerHTML = `
        <span class="k">Student token</span><span class="v"><span class="tk s" style="cursor:default">${sub(tok)}</span> &nbsp;in component <b style="color:var(--shared)">${WORDS[c]}</b> · <span class="muted">${caseOf(si)}</span></span>
        <span class="k">Weight</span><span class="v">${lhs} = ${expr} = <b>${fmt(studentWeights[si])}</b></span>`;
    }
    function focus(si) {
      explorer.classList.add("focus");
      $$(".on", grid).forEach((e) => e.classList.remove("on"));
      const c = STUDENT[si][1];
      [cellRefs.s[si], cellRefs.lps[si], cellRefs.w[si], cellRefs.c[c]].forEach((e) => e.classList.add("on"));
      TEACHER.forEach((t, ti) => { if (t[1] === c) { cellRefs.t[ti].classList.add("on"); cellRefs.lpt[ti].classList.add("on"); } });
      $$("path.lk", grid).forEach((p) => p.setAttribute("stroke-opacity", ".12"));
      showCalc(si);
    }
    function unfocus() {
      explorer.classList.remove("focus");
      $$(".on", grid).forEach((e) => e.classList.remove("on"));
      $$("path.lk", grid).forEach((p) => p.setAttribute("stroke-opacity", ".75"));
      calc.innerHTML = `<span class="k">Example</span><span class="v">Teacher splits <b>algorithm</b> into <span class="tk t">Ġalgo</span> <span class="tk t">rithm</span>; the student keeps <span class="tk s" style="cursor:default">Ġalgorithm</span>. Both land in the same component, so ω<sup>10</sup><sub>s</sub> = ½ [ D(a<sup>9</sup> − b<sup>10</sup>) + D(a<sup>10</sup> − b<sup>10</sup>) ] = ½ [ ${fmt(D(-2.0 + 3.0))} + ${fmt(D(-0.1 + 3.0))} ] = <b>${fmt(studentWeights[9])}</b>.</span>`;
    }
    cellRefs.s.forEach((el, si) => {
      el.addEventListener("mouseenter", () => focus(si));
      el.addEventListener("focus", () => focus(si));
      el.addEventListener("click", () => focus(si));
    });
    grid.addEventListener("mouseleave", unfocus);
    cellRefs.s.forEach((el) => el.addEventListener("blur", unfocus));
    unfocus();
  }

  /* --------------------------------------------------- top-k token lists */
  const TOPK = {
    swift: ["Serve", "tering", "antibiotic", "intermittent", "evaluates", "destroys", "Wealth", "FDA", "angelo", "onne", "visited", "paralyzed", "aken", "toughest", "Pricing", "CLA", ".dequeue", "avenous", "plings", "specifies"],
    tis: ["FACE", "[@", "LANG", ".dest", "ReturnValue", "baseUrl", "êPrint", "keycode", "-has", "HG", "repaint", "Denver", "FINAL", "simil", "ï½s", "{/*", "owler", ".des", "Teens", "ÃĞ"],
  };
  $$("[data-toks]").forEach((el) => { el.innerHTML = TOPK[el.dataset.toks].map((t) => `<span>${esc(t)}</span>`).join(""); });

  /* ----------------------------------------------------------- tooltip */
  const tip = $("#tip");
  function showTip(evt, html) {
    tip.innerHTML = html; tip.classList.add("show");
    const pad = 14, r = tip.getBoundingClientRect();
    let x = evt.clientX + pad, y = evt.clientY + pad;
    if (x + r.width > window.innerWidth - 8) x = evt.clientX - r.width - pad;
    if (y + r.height > window.innerHeight - 8) y = evt.clientY - r.height - pad;
    tip.style.left = x + "px"; tip.style.top = y + "px";
  }
  const hideTip = () => tip.classList.remove("show");
  function bindTips(root) {
    $$("[data-tip]", root).forEach((el) => {
      el.addEventListener("mousemove", (e) => showTip(e, el.dataset.tip));
      el.addEventListener("mouseleave", hideTip);
    });
  }

  /* ------------------------------------------------------------ charts */
  const C = { ink: "#1f1a17", ink2: "#4f4640", ink3: "#857b73", grid: "#efe6dd", axis: "#d9ccbf", swift: "#f26b3a", gray: "#b3aaa1", gray2: "#cdc4bb", violet: "#7b4fe0", tie: "#e4dcd4" };
  const svgEl = (w, h, inner) => `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img">${inner}</svg>`;
  const txt = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-size="${o.size || 12.5}" fill="${o.fill || C.ink2}" text-anchor="${o.anchor || "start"}" font-weight="${o.weight || 400}" dominant-baseline="${o.base || "middle"}"${o.style ? ` style="${o.style}"` : ""}>${s}</text>`;
  const ticksFor = (lo, hi, step) => { const t = []; for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) t.push(+v.toFixed(4)); return t; };

  // horizontal dot plot (truncated axis is fine for dots, not for bars)
  function dotPlot(el, rows, o) {
    const W = Math.max(300, el.clientWidth), rowH = 30, top = 8, bottom = 28;
    const labelW = Math.min(118, W * 0.3), right = 46;
    const H = top + rows.length * rowH + bottom;
    const x = (v) => labelW + ((v - o.lo) / (o.hi - o.lo)) * (W - labelW - right);
    let g = "";
    ticksFor(o.lo, o.hi, o.step).forEach((t) => {
      g += `<line x1="${x(t)}" x2="${x(t)}" y1="${top - 2}" y2="${H - bottom}" stroke="${C.grid}"/>`;
      g += txt(x(t), H - bottom + 14, t, { anchor: "middle", fill: C.ink3, size: 11.5 });
    });
    if (o.ref) {
      g += `<line x1="${x(o.ref.v)}" x2="${x(o.ref.v)}" y1="${top - 4}" y2="${H - bottom}" stroke="${C.ink3}" stroke-dasharray="4 4" stroke-width="1.2"/>`;
      if (o.ref.label) g += txt(x(o.ref.v) - 4, H - bottom + 14, "", {});
    }
    rows.forEach((r, i) => {
      const cy = top + i * rowH + rowH / 2, ours = r.ours;
      g += `<line x1="${labelW}" x2="${W - right}" y1="${cy}" y2="${cy}" stroke="${C.grid}" stroke-dasharray="1 4"/>`;
      g += txt(labelW - 12, cy, r.name, { anchor: "end", weight: ours ? 700 : 500, fill: ours ? C.ink : C.ink2, size: 13 });
      if (o.ref) g += `<line x1="${x(o.ref.v)}" x2="${x(r.v)}" y1="${cy}" y2="${cy}" stroke="${ours ? C.swift : C.gray2}" stroke-width="2" stroke-linecap="round" opacity=".55"/>`;
      g += `<circle cx="${x(r.v)}" cy="${cy}" r="${ours ? 7.5 : 6}" fill="${ours ? C.swift : C.gray}" stroke="#fff" stroke-width="2"/>`;
      g += txt(x(r.v) + 12, cy, fmt(r.v), { weight: ours ? 700 : 500, fill: ours ? C.ink : C.ink2, size: 12.5 });
      g += `<rect x="0" y="${cy - rowH / 2}" width="${W}" height="${rowH}" fill="transparent" data-tip="${esc(r.tip)}"/>`;
    });
    el.innerHTML = svgEl(W, H, g); bindTips(el);
  }

  function mtBench(el) {
    const data = [["vs SFT", 44.4, 41.2, 14.4], ["vs DPO", 41.9, 39.4, 18.8], ["vs SPIN", 44.4, 38.1, 17.5]];
    const W = Math.max(300, el.clientWidth), labelW = 70, rowH = 46, barH = 30, top = 6, bottom = 24;
    const H = top + data.length * rowH + bottom;
    const x = (v) => labelW + (v / 100) * (W - labelW - 4);
    let g = "";
    [0, 25, 50, 75, 100].forEach((t) => { g += txt(x(t), H - bottom + 12, t + "%", { anchor: t === 0 ? "start" : t === 100 ? "end" : "middle", fill: C.ink3, size: 11.5 }); });
    data.forEach(([name, w, t, l], i) => {
      const y = top + i * rowH + (rowH - barH) / 2, cy = y + barH / 2;
      const total = w + t + l, sc = 100 / total; // normalise rounding (e.g. 100.1)
      const segs = [[w * sc, C.swift, "SWIFT wins", w, C.ink], [t * sc, C.tie, "Tie", t, C.ink], [l * sc, C.violet, "Baseline wins", l, "#fff"]];
      g += txt(labelW - 10, cy, name, { anchor: "end", weight: 600, fill: C.ink2, size: 13 });
      let acc = 0;
      segs.forEach(([v, col, lab, raw, fg], k) => {
        const x0 = x(acc) + (k ? 1 : 0), x1 = x(acc + v) - (k < 2 ? 1 : 0);
        const rx = 4;
        g += `<rect x="${x0}" y="${y}" width="${Math.max(0, x1 - x0)}" height="${barH}" rx="${rx}" fill="${col}" data-tip="<b>SWIFT ${name}</b><br>${lab}: ${raw}%"/>`;
        if (x1 - x0 > 40) g += txt((x0 + x1) / 2, cy, raw + "%", { anchor: "middle", fill: fg, weight: 600, size: 12.5, style: "pointer-events:none" });
        acc += v;
      });
    });
    el.innerHTML = svgEl(W, H, g); bindTips(el);
  }

  function ablation(el) {
    const series = [
      { name: "SWIFT", v: [46.94, 47.12, 47.02, 47.46], col: C.swift, w: 3, dash: "", ours: true },
      { name: "contrastive", v: [44.75, 45.03, 45.11, 45.27], col: "#8a8078", w: 2, dash: "" },
      { name: "uniform", v: [42.74, 43.05, 43.11, 43.23], col: "#a89f97", w: 2, dash: "6 4" },
      { name: "random", v: [40.37, 39.71, 38.85, 34.95], col: "#b9b0a6", w: 2, dash: "2 4" },
      { name: "reversed", v: [33.21, 31.05, 27.88, 25.43], col: "#c9c0b7", w: 2, dash: "8 3 2 3" },
    ];
    const W = Math.max(300, el.clientWidth), left = 34, right = W < 420 ? 104 : 118, top = 12, bottom = 26, H = 236;
    const lo = 24, hi = 49;
    const x = (i) => left + (i / 3) * (W - left - right);
    const y = (v) => top + (1 - (v - lo) / (hi - lo)) * (H - top - bottom);
    let g = "";
    ticksFor(25, 45, 5).forEach((t) => { g += `<line x1="${left}" x2="${W - right}" y1="${y(t)}" y2="${y(t)}" stroke="${C.grid}"/>` + txt(left - 6, y(t), t, { anchor: "end", fill: C.ink3, size: 11.5 }); });
    [0, 1, 2, 3].forEach((i) => { g += txt(x(i), H - bottom + 14, "iter " + i, { anchor: "middle", fill: C.ink3, size: 11.5 }); });
    series.slice().reverse().forEach((s) => {
      g += `<path d="${s.v.map((v, i) => (i ? "L" : "M") + x(i) + " " + y(v)).join(" ")}" fill="none" stroke="${s.col}" stroke-width="${s.w}" stroke-dasharray="${s.dash}" stroke-linecap="round" stroke-linejoin="round"/>`;
      if (s.ours) s.v.forEach((v, i) => { g += `<circle cx="${x(i)}" cy="${y(v)}" r="4.5" fill="${s.col}" stroke="#fff" stroke-width="2"/>`; });
    });
    // direct labels at the line ends (nudged apart if needed)
    const ends = series.map((s) => ({ s, yy: y(s.v[3]) })).sort((a, b) => a.yy - b.yy);
    for (let i = 1; i < ends.length; i++) if (ends[i].yy - ends[i - 1].yy < 15) ends[i].yy = ends[i - 1].yy + 15;
    ends.forEach(({ s, yy }) => { g += txt(W - right + 8, yy, `${s.name} ${fmt(s.v[3])}`, { fill: s.ours ? C.ink : C.ink2, weight: s.ours ? 700 : 500, size: 12 }); });
    // hover columns
    [0, 1, 2, 3].forEach((i) => {
      const html = `<b>Iteration ${i}</b><br>` + series.map((s) => `${s.name}: ${fmt(s.v[i])}`).join("<br>");
      const cw = (W - left - right) / 3;
      g += `<rect x="${x(i) - cw / 2}" y="${top}" width="${cw}" height="${H - top - bottom}" fill="transparent" data-tip="${esc(html)}" class="hcol"/>`;
    });
    el.innerHTML = svgEl(W, H, g); bindTips(el);
    $$(".hcol", el).forEach((r) => {
      r.addEventListener("mouseenter", () => r.setAttribute("fill", "rgba(242,107,58,.06)"));
      r.addEventListener("mouseleave", () => r.setAttribute("fill", "transparent"));
    });
  }

  function cost(el) {
    const avg = (a) => a.reduce((s, v) => s + v, 0) / a.length;
    const rows = [
      ["SWIFT", avg([0.52, 0.51, 0.52, 0.49]), avg([3.08, 3.05, 3.10, 3.05]), avg([6.03, 6.13, 6.01, 6.10]), true],
      ["TIS-DPO (D)", avg([0.52, 0.52, 0.50, 0.51]), avg([15.33, 15.24, 15.15, 15.28]), avg([6.16, 6.10, 6.08, 6.06]), false],
    ];
    const W = Math.max(300, el.clientWidth), labelW = 92, right = 58, rowH = 52, barH = 28, top = 18, bottom = 24;
    const H = top + rows.length * rowH + bottom, hi = 24;
    const x = (v) => labelW + (v / hi) * (W - labelW - right);
    let g = "";
    [0, 5, 10, 15, 20].forEach((t) => { g += `<line x1="${x(t)}" x2="${x(t)}" y1="${top}" y2="${H - bottom}" stroke="${C.grid}"/>` + txt(x(t), H - bottom + 13, t + " h", { anchor: "middle", fill: C.ink3, size: 11.5 }); });
    rows.forEach(([name, gen, wt, tr, ours], i) => {
      const y = top + i * rowH + (rowH - barH) / 2, cy = y + barH / 2;
      g += txt(labelW - 10, cy, name, { anchor: "end", weight: ours ? 700 : 600, fill: ours ? C.ink : C.ink2, size: 13 });
      let acc = 0;
      [[gen, C.gray2, "Generation", C.ink], [wt, C.swift, "Token weights", C.ink], [tr, C.violet, "Training", "#fff"]].forEach(([v, col, lab, fg], k) => {
        const x0 = x(acc) + (k ? 1 : 0), x1 = x(acc + v) - 1;
        g += `<rect x="${x0}" y="${y}" width="${Math.max(1, x1 - x0)}" height="${barH}" rx="4" fill="${col}" data-tip="<b>${name}</b><br>${lab}: ${fmt(v)} h / iteration"/>`;
        if (x1 - x0 > 46) g += txt((x0 + x1) / 2, cy, fmt(v) + " h", { anchor: "middle", fill: fg, weight: 600, size: 12, style: "pointer-events:none" });
        else if (k === 1) g += txt((x0 + x1) / 2, y - 9, fmt(v) + " h", { anchor: "middle", fill: C.ink, weight: 700, size: 12, style: "pointer-events:none" });
        acc += v;
      });
      g += txt(x(acc) + 8, cy, fmt(acc, 1) + " h", { weight: 700, fill: C.ink, size: 12.5 });
    });
    el.innerHTML = svgEl(W, H, g); bindTips(el);
  }

  const ALIGN = [
    ["SWIFT*", 47.46, true], ["TIS-DPO†", 45.80], ["IPO†", 45.66], ["SPIN*", 43.20], ["DPO†", 43.17], ["TDPO†", 43.15], ["SFT*", 42.76]];
  const renderers = {
    avg: (el) => dotPlot(el, ALIGN.map(([n, v, ours]) => ({ name: n, v, ours, tip: `<b>${n}</b><br>Avg ${fmt(v)} (${v - 42.76 >= 0 ? "+" : ""}${fmt(v - 42.76)} vs SFT)` })), { lo: 42, hi: 48.5, step: 1, ref: { v: 42.76 } }),
    mtbench: mtBench,
    ablation,
    cost,
  };
  const charts = $$("[data-figure]");
  const renderAll = () => charts.forEach((el) => renderers[el.dataset.figure] && renderers[el.dataset.figure](el));
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(renderAll);
  let rt; window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(renderAll, 120); });

  /* ------------------------------------------------------------ bibtex */
  const copyBtn = $("#copy-bib");
  if (copyBtn) copyBtn.addEventListener("click", async () => {
    const text = $("#bib-text").innerText;
    try { await navigator.clipboard.writeText(text); copyBtn.textContent = "Copied ✓"; }
    catch { const r = document.createRange(); r.selectNodeContents($("#bib-text")); const s = getSelection(); s.removeAllRanges(); s.addRange(r); copyBtn.textContent = "Press ⌘/Ctrl+C"; }
    setTimeout(() => (copyBtn.textContent = "Copy"), 1800);
  });

  /* ------------------------------------------------------------- video */
  const vid = $("#demo-video");
  if (vid && !reduceMotion && "IntersectionObserver" in window) {
    // play when visible (muted), pause when scrolled away
    new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) vid.play().catch(() => {}); else vid.pause(); }), { threshold: 0.45 }).observe(vid);
  }

  /* ------------------------------------------------------------- KaTeX */
  const renderMath = () => {
    if (window.renderMathInElement) {
      window.renderMathInElement(document.body, {
        delimiters: [{ left: "$$", right: "$$", display: true }, { left: "$", right: "$", display: false }],
        throwOnError: false,
      });
      // explorer layout depends on surrounding fonts only, but re-sync once math has settled
      setTimeout(() => window.dispatchEvent(new Event("resize")), 60);
    } else setTimeout(renderMath, 80);
  };
  renderMath();

  // expose for the README/figure renderer
  window.__SWIFT_READY__ = Promise.all([document.fonts ? document.fonts.ready : Promise.resolve()]);
})();
