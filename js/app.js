// 同济版《高等数学（上册）》第 1–7 章深度思维研习站 — Main SPA Controller
// Zero external dependencies, 100% file:// safe, hash routing.
// Isolated namespace: window.CALC_DATA / CALC_MATH / CALC_MD / CALC_STORE / CALC_LAB / CALC_SIDECAR
(function () {
  "use strict";

  const DATA = window.CALC_DATA;
  const MATH = window.CALC_MATH;
  const MD = window.CALC_MD;
  const STORE = window.CALC_STORE;
  const LAB = window.CALC_LAB;
  const VIEW = document.getElementById("view");
  const TOAST = document.getElementById("toast");

  const DIM_LABEL = {
    concept: "概念与判别",
    compute: "计算与变形",
    model: "建模与微分方程",
    proof: "中值与逻辑证明",
  };
  const DIM_SHORT = {
    concept: "概念 20%",
    compute: "计算 35%",
    model: "建模/ODE 25%",
    proof: "证明 20%",
  };

  let activeCleanups = [];
  function registerCleanup(fn) { activeCleanups.push(fn); }
  function runCleanups() {
    while (activeCleanups.length) {
      const fn = activeCleanups.pop();
      try { fn(); } catch (e) {}
    }
  }

  let toastTimer = null;
  function showToast(msg) {
    if (!TOAST) return;
    TOAST.textContent = msg;
    TOAST.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { TOAST.classList.remove("show"); }, 2200);
  }

  function applyTheme(theme) {
    const root = document.documentElement;
    if (theme === "light" || theme === "dark") root.setAttribute("data-theme", theme);
    else root.removeAttribute("data-theme");
  }

  function setActiveNav(routeKey) {
    document.querySelectorAll(".main-nav a").forEach(function (a) {
      a.classList.toggle("active", a.getAttribute("data-route") === routeKey);
    });
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(
        function () { showToast("已复制到剪贴板"); },
        function () { fallbackCopy(text); }
      );
    }
    fallbackCopy(text);
    return Promise.resolve();
  }

  function fallbackCopy(text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); showToast("已复制到剪贴板"); }
    catch (e) { showToast("复制失败，请手动选中复制"); }
    document.body.removeChild(ta);
  }

  function fmtTime(sec) {
    const neg = sec < 0;
    const s = Math.abs(Math.floor(sec));
    return (neg ? "-" : "") + String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
  }

  function esc(s) { return MD.escape(s); }
  function mm(s) { return MATH.renderMixed(s); }
  function mTex(tex, disp) { return MATH.render(tex, Boolean(disp)); }
  function md(s) { return MD.render(s); }

  function getChapter(id) { return DATA.chapters.find(function (c) { return c.id === id; }) || null; }
  function getProblem(id) { return DATA.problems.find(function (p) { return p.id === id; }) || null; }
  function getDeck(id) { return DATA.flashcardDecks.find(function (d) { return d.id === id; }) || null; }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function countDueCards() {
    return DATA.flashcards.filter(function (c) { return STORE.isDue("fc:" + c.id); }).length;
  }

  function countMasteredCards() {
    return DATA.flashcards.filter(function (c) { return STORE.isMastered("fc:" + c.id); }).length;
  }

  function countWrongProblems() {
    const qs = STORE.getState().questions;
    return DATA.problems.filter(function (p) { return qs[p.id] && qs[p.id].wrong; }).length;
  }

  function countStarredFormulas() {
    const fs = STORE.getState().formulaStars;
    return DATA.formulas.filter(function (f) { return Boolean(fs[f.id]); }).length;
  }

  function computeDimProgress() {
    const st = STORE.getState();
    const out = {};
    ["concept", "compute", "model", "proof"].forEach(function (dim) {
      const arr = DATA.problems.filter(function (p) { return p.dim === dim; });
      const done = arr.filter(function (p) { return st.questions[p.id] && st.questions[p.id].attempts > 0; }).length;
      out[dim] = { done: done, total: arr.length, pct: arr.length ? Math.round((done / arr.length) * 100) : 0 };
    });
    return out;
  }

  function chapterProgress(chId) {
    const st = STORE.getState();
    const fArr = DATA.formulas.filter(function (f) { return f.chapter === chId; });
    const pArr = DATA.problems.filter(function (p) { return p.chapter === chId; });
    const fDone = fArr.filter(function (f) { return Boolean(st.formulaMastered[f.id]); }).length;
    const pDone = pArr.filter(function (p) { return st.questions[p.id] && st.questions[p.id].attempts > 0; }).length;
    const tot = fArr.length + pArr.length;
    return {
      fCount: fArr.length,
      pCount: pArr.length,
      pct: tot ? Math.round(((fDone + pDone) / tot) * 100) : 0,
    };
  }

  function bindFlashcardKeys(isFlipped, onFlip, onRate) {
    function handler(e) {
      const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.code === "Space") {
        e.preventDefault();
        if (!isFlipped()) onFlip();
        return;
      }
      if (isFlipped() && ["1", "2", "3", "4"].indexOf(e.key) !== -1) {
        onRate(e.key);
      }
    }
    window.addEventListener("keydown", handler);
    registerCleanup(function () { window.removeEventListener("keydown", handler); });
  }

  // Reusable Formula Card renderer
  function renderFormulaCardHtml(f, maskedGlobal) {
    const st = STORE.getState();
    const isStar = Boolean(st.formulaStars[f.id]);
    const isMast = Boolean(st.formulaMastered[f.id]);
    const ch = getChapter(f.chapter);
    return (
      '<article class="formula-card' + (isStar ? " starred" : "") + '" data-fid="' + f.id + '">' +
      '  <div class="row-between">' +
      '    <div class="row"><span class="badge accent">' + (ch ? "Ch " + ch.num : f.chapter) + '</span><span class="badge">' + esc(f.group) + "</span>" + (f.highFreq ? '<span class="badge gold">高频</span>' : "") + "</div>" +
      '    <div class="row">' +
      '      <button type="button" class="star-btn' + (isMast ? " on" : "") + '" data-fmast="' + f.id + '" title="标记已吃透">' + (isMast ? "✓ 已掌握" : "○ 未标记") + "</button>" +
      '      <button type="button" class="star-btn' + (isStar ? " on" : "") + '" data-fstar="' + f.id + '" title="收藏薄弱公式">' + (isStar ? "★ 已收藏" : "☆ 收藏") + "</button>" +
      '      <button type="button" class="btn sm" data-fcopy="' + f.id + '" title="复制 LaTeX">复制</button>' +
      "    </div>" +
      "  </div>" +
      '  <div style="font-weight:700;font-size:14px;">' + esc(f.name) + "</div>" +
      '  <div class="formula-box' + (maskedGlobal ? " masked" : "") + '" data-fbox="' + f.id + '">' +
      mTex(f.latex, true) +
      (maskedGlobal ? '<div class="mask-overlay" data-freveal="' + f.id + '">👁 点击揭晓默写自测</div>' : "") +
      "  </div>" +
      '  <div class="small"><strong>适用前提：</strong>' + mm(f.conditions) + "</div>" +
      '  <div class="small"><strong>应用场景：</strong>' + mm(f.application) + "</div>" +
      '  <div class="pitfall-box small"><strong>易错陷阱：</strong>' + mm(f.pitfall) + "</div>" +
      "</article>"
    );
  }

  function bindFormulaCardActions(root) {
    root.querySelectorAll("[data-fstar]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const fid = btn.getAttribute("data-fstar");
        const on = STORE.toggleFormulaStar(fid);
        btn.classList.toggle("on", on);
        btn.textContent = on ? "★ 已收藏" : "☆ 收藏";
        const card = btn.closest(".formula-card");
        if (card) card.classList.toggle("starred", on);
        showToast(on ? "已加入薄弱公式收藏" : "已取消收藏");
      });
    });
    root.querySelectorAll("[data-fmast]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const fid = btn.getAttribute("data-fmast");
        const on = STORE.toggleFormulaMastered(fid);
        btn.classList.toggle("on", on);
        btn.textContent = on ? "✓ 已掌握" : "○ 未标记";
        showToast(on ? "已标记为吃透" : "已取消掌握标记");
      });
    });
    root.querySelectorAll("[data-fcopy]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const f = DATA.formulas.find(function (x) { return x.id === btn.getAttribute("data-fcopy"); });
        if (f) copyText("$$" + f.latex + "$$");
      });
    });
    root.querySelectorAll("[data-freveal]").forEach(function (ov) {
      ov.addEventListener("click", function () {
        const box = ov.closest(".formula-box");
        if (box) box.classList.remove("masked");
        ov.remove();
      });
    });
  }

  // Reusable Scratchpad Canvas Binder
  function initScratchpad(canvas, btnUndo, btnClear) {
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(260, Math.round(rect.width || 320));
    const h = 220;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.height = h + "px";
    ctx.scale(dpr, dpr);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 2.2;

    const strokes = [];
    let current = null;

    function getStrokeColor() {
      const dark = document.documentElement.getAttribute("data-theme") === "dark" ||
        (document.documentElement.getAttribute("data-theme") !== "light" &&
          window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
      return dark ? "#e9d5ff" : "#3b0764";
    }

    function redraw() {
      ctx.clearRect(0, 0, w, h);
      strokes.forEach(function (st) {
        if (!st.pts.length) return;
        ctx.strokeStyle = st.color;
        ctx.beginPath();
        ctx.moveTo(st.pts[0][0], st.pts[0][1]);
        for (let i = 1; i < st.pts.length; i++) ctx.lineTo(st.pts[i][0], st.pts[i][1]);
        ctx.stroke();
      });
    }

    function posOf(e) {
      const r = canvas.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    }

    canvas.addEventListener("pointerdown", function (e) {
      canvas.setPointerCapture(e.pointerId);
      const pt = posOf(e);
      current = { color: getStrokeColor(), pts: [pt] };
      strokes.push(current);
      ctx.strokeStyle = current.color;
      ctx.beginPath();
      ctx.arc(pt[0], pt[1], 1.1, 0, Math.PI * 2);
      ctx.fillStyle = current.color;
      ctx.fill();
    });
    canvas.addEventListener("pointermove", function (e) {
      if (!current) return;
      const pt = posOf(e);
      const prev = current.pts[current.pts.length - 1];
      current.pts.push(pt);
      ctx.strokeStyle = current.color;
      ctx.beginPath();
      ctx.moveTo(prev[0], prev[1]);
      ctx.lineTo(pt[0], pt[1]);
      ctx.stroke();
    });
    function endStroke() { current = null; }
    canvas.addEventListener("pointerup", endStroke);
    canvas.addEventListener("pointercancel", endStroke);

    if (btnUndo) btnUndo.addEventListener("click", function () { strokes.pop(); redraw(); });
    if (btnClear) btnClear.addEventListener("click", function () { strokes.length = 0; redraw(); });
  }

  // Launch action from Level
  function launchLevel(lv) {
    const t = lv.target || {};
    if (lv.readType === "blitz") { location.hash = "#/blitz"; return; }
    if (lv.readType === "mock") { location.hash = "#/mock"; return; }
    if (lv.readType === "lab" && t.labMode) { labModeState = t.labMode; location.hash = "#/lab"; return; }
    if (lv.readType === "formulas") {
      fState.chapter = t.chapter || "all";
      fState.group = t.group || "all";
      location.hash = "#/formulas";
      return;
    }
    if (t.qids && t.qids.length) { location.hash = "#/q/" + t.qids[0]; return; }
    if (t.deckId) { cState.deck = t.deckId; location.hash = "#/cards"; return; }
    location.hash = "#/formulas";
  }

  // ==========================================================
  // VIEW 1: HOME DASHBOARD (#/)
  // ==========================================================
  function renderHome() {
    setActiveNav("home");
    const st = STORE.getState();
    const lvDone = DATA.levels.filter(function (l) { return Boolean(st.levelsDone[l.id]); }).length;
    const dueCnt = countDueCards();
    const mastCnt = countMasteredCards();
    const wrongCnt = countWrongProblems();
    const starCnt = countStarredFormulas();
    const lastMock = st.mockHistory[0] ? st.mockHistory[0].weightedPct.toFixed(0) + "%" : "—";
    const dims = computeDimProgress();

    let html = "";
    html += '<section class="card hero-card stack">';
    html += '  <div class="row-between">';
    html += '    <div><div class="badge gold">同济版《高等数学·上册》第 1–7 章（已学完微分方程）</div>';
    html += '    <h1 style="margin:6px 0 4px;font-size:18px;line-height:1.3;">从“死背公式”升级到“看穿本质与破题直觉”</h1>';
    html += '    <div class="small muted">' + DATA.formulas.length + " 条完整公式 · 5 大动态几何实验室 · " + DATA.flashcards.length + " 张 SRS 闪卡 · " + DATA.problems.length + " 道经典母题 · 3 套全真模拟卷</div></div>";
    html += "  </div>";
    html += '  <div class="row">';
    html += '    <a class="btn primary" href="#/formulas">📐 公式全集自测</a>';
    html += '    <a class="btn gold" href="#/lab">🔬 几何直觉实验室</a>';
    html += '    <a class="btn" href="#/mock">📝 模拟考场</a>';
    html += '    <a class="btn" href="#/blitz">⚡ 8 秒盲测</a>';
    html += "  </div>";
    html += "</section>";

    // 7-Chapter Quick Grid
    html += '<section class="card stack">';
    html += '  <div class="card-title"><span>七章知识导学与薄弱定位</span><a class="small" href="#/guide">知识因果全景 →</a></div>';
    html += '  <div class="ch-grid">';
    DATA.chapters.forEach(function (ch) {
      const cp = chapterProgress(ch.id);
      html += '<a class="ch-card" href="#/chapter/' + ch.id + '">';
      html += '  <div class="row-between"><span class="ch-num">CH ' + ch.num + '</span><span class="small muted">' + cp.pct + "%</span></div>";
      html += '  <div class="ch-name">' + esc(ch.short) + "</div>";
      html += '  <div class="small muted">' + cp.fCount + " 公式 · " + cp.pCount + " 母题</div>";
      html += '  <div class="progress-track"><div class="progress-fill" style="width:' + cp.pct + '%"></div></div>';
      html += "</a>";
    });
    html += "  </div>";
    html += "</section>";

    // Stats strip
    html += '<section class="grid-4">';
    html += '  <div class="stat-card"><span class="small muted">连续学习</span><span class="stat-num">' + STORE.getStreak() + ' <small class="small muted">天</small></span></div>';
    html += '  <div class="stat-card"><span class="small muted">关卡进度</span><span class="stat-num">' + lvDone + "/" + DATA.levels.length + "</span></div>";
    html += '  <div class="stat-card"><span class="small muted">待刷闪卡 / 已熟</span><span class="stat-num">' + dueCnt + ' <small class="small muted">/ ' + mastCnt + "</small></span></div>";
    html += '  <div class="stat-card"><span class="small muted">收藏 / 错题 / 模考</span><span class="stat-num">' + starCnt + '·' + wrongCnt + ' <small class="small muted">' + lastMock + "</small></span></div>";
    html += "</section>";

    // 4-Dimension Progress
    html += '<section class="card stack">';
    html += '  <div class="card-title"><span>四大数学能力维度进度</span><div class="row"><a class="btn sm" href="#/sprint/5">5m 冲刺</a><a class="btn sm" href="#/sprint/10">10m 冲刺</a><a class="btn sm primary" href="#/sprint/15">15m 冲刺</a></div></div>';
    html += '  <div class="grid-2">';
    ["concept", "compute", "model", "proof"].forEach(function (dim) {
      const d = dims[dim];
      html += '<div><div class="row-between small"><strong>' + DIM_SHORT[dim] + ' · ' + DIM_LABEL[dim] + '</strong><span class="muted">' + d.done + "/" + d.total + " 题</span></div>";
      html += '<div class="progress-track"><div class="progress-fill ' + dim + '" style="width:' + d.pct + '%"></div></div></div>';
    });
    html += "  </div>";
    html += "</section>";

    // 21 Micro-Levels
    html += '<section class="card stack">';
    html += '  <div class="card-title"><span>21 个渐进通关微关卡（Ch 1 → Ch 7 → 模考）</span><span class="small muted">已完成 ' + lvDone + "/" + DATA.levels.length + "</span></div>";
    let curStage = "";
    DATA.levels.forEach(function (lv) {
      if (lv.stage !== curStage) {
        curStage = lv.stage;
        html += '<div class="stage-heading">' + esc(curStage) + "</div>";
      }
      const checked = Boolean(st.levelsDone[lv.id]);
      html += '<div class="level-item' + (checked ? " done" : "") + '">';
      html += '  <input type="checkbox" data-lvcb="' + lv.id + '"' + (checked ? " checked" : "") + ' aria-label="关 ' + lv.num + ' 完成"/>';
      html += '  <div class="level-body"><div class="row"><span class="badge accent">关 ' + lv.num + '</span><span class="badge">' + lv.minutes + 'm</span></div>';
      html += '  <a href="#/level/' + lv.id + '" style="color:var(--text);font-weight:600;">' + esc(lv.title) + "</a></div>";
      html += '  <div class="level-actions"><a class="btn sm" href="#/level/' + lv.id + '">看导学</a><button class="btn sm primary" data-lvgo="' + lv.id + '">去练</button></div>';
      html += "</div>";
    });
    html += "</section>";

    VIEW.innerHTML = html;
    VIEW.querySelectorAll("[data-lvcb]").forEach(function (cb) {
      cb.addEventListener("change", function () {
        const lid = cb.getAttribute("data-lvcb");
        STORE.toggleLevel(lid, cb.checked);
        cb.closest(".level-item").classList.toggle("done", cb.checked);
        showToast(cb.checked ? "关卡已标记完成！" : "已取消完成标记");
      });
    });
    VIEW.querySelectorAll("[data-lvgo]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const lv = DATA.levels.find(function (x) { return x.id === btn.getAttribute("data-lvgo"); });
        if (lv) launchLevel(lv);
      });
    });
  }

  // ==========================================================
  // VIEW 2: CHAPTER DEEP GUIDE (#/chapter/:id)
  // ==========================================================
  function renderChapter(chId) {
    setActiveNav("home");
    const ch = getChapter(chId);
    if (!ch) {
      VIEW.innerHTML = '<div class="card empty-state">未找到该章节。<br><br><a class="btn primary" href="#/">返回首页</a></div>';
      return;
    }
    const chFormulas = DATA.formulas.filter(function (f) { return f.chapter === chId; });
    const chProblems = DATA.problems.filter(function (p) { return p.chapter === chId; });
    const mask = Boolean(STORE.getState().uiPrefs.maskFormulas);

    let html = '<section class="card hero-card stack">';
    html += '  <div class="row-between"><a class="btn sm" href="#/">← 首页</a><span class="badge gold">' + esc(ch.weight) + "</span></div>";
    html += '  <h1 style="margin:2px 0;font-size:18px;">' + esc(ch.title) + "</h1>";
    html += '  <div class="signal-box"><strong>本质洞察：</strong>' + mm(ch.essence) + "</div>";
    html += '  <div class="row">';
    html += '    <button class="btn primary" id="chGoLab">🔬 打开本章几何实验</button>';
    html += '    <button class="btn" id="chGoCards">🗂 刷本章闪卡</button>';
    html += '    <label class="toggle-label"><input type="checkbox" id="chMask"' + (mask ? " checked" : "") + "> 🙈 遮住公式自测</label>";
    html += "  </div>";
    html += "</section>";

    html += '<section class="card stack"><div class="card-title"><span>本章知识骨架</span></div><ul style="margin:0;padding-left:18px;">';
    ch.skeleton.forEach(function (s) { html += '<li class="small" style="margin:4px 0;">' + mm(s) + "</li>"; });
    html += "</ul></section>";

    html += '<section class="card stack"><div class="card-title"><span>本章最高频陷阱警示</span></div>';
    ch.traps.forEach(function (tr) { html += '<div class="pitfall-box small">' + mm(tr) + "</div>"; });
    html += "</section>";

    html += '<section class="card stack"><div class="card-title"><span>本章经典母题 (' + chProblems.length + ' 题)</span></div><div class="stack">';
    chProblems.forEach(function (p) {
      const qRec = STORE.getState().questions[p.id];
      html += '<a class="q-list-item" href="#/q/' + p.id + '"><div class="row-between"><span class="row"><span class="badge ' + p.dim + '">' + DIM_LABEL[p.dim] + '</span><span class="badge">' + esc(p.difficulty) + '</span></span>' + (qRec ? '<span class="badge ' + (qRec.wrong ? "bad" : "ok") + '">' + (qRec.wrong ? "错题" : qRec.bestScore + "%") + "</span>" : "") + '</div><div class="q-title">' + esc(p.title) + "</div></a>";
    });
    html += "</div></section>";

    html += '<section class="card stack"><div class="card-title"><span>本章核心公式全集 (' + chFormulas.length + " 条)</span></div>";
    chFormulas.forEach(function (f) { html += renderFormulaCardHtml(f, mask); });
    html += "</section>";

    VIEW.innerHTML = html;
    bindFormulaCardActions(VIEW);
    document.getElementById("chGoLab").addEventListener("click", function () { labModeState = ch.labMode; location.hash = "#/lab"; });
    document.getElementById("chGoCards").addEventListener("click", function () { cState.chapter = ch.id; cState.deck = "all"; location.hash = "#/cards"; });
    document.getElementById("chMask").addEventListener("change", function (e) { STORE.setPref("maskFormulas", e.target.checked); renderChapter(chId); });
  }

  // ==========================================================
  // VIEW 3: FORMULA COMPENDIUM (#/formulas)
  // ==========================================================
  let fState = { chapter: "all", group: "all", starOnly: false, hfOnly: false, q: "" };

  function renderFormulas() {
    setActiveNav("formulas");
    const st = STORE.getState();
    const mask = Boolean(st.uiPrefs.maskFormulas);

    const groupsForCh = Array.from(new Set(
      DATA.formulas
        .filter(function (f) { return fState.chapter === "all" || f.chapter === fState.chapter; })
        .map(function (f) { return f.group; })
    ));
    if (fState.group !== "all" && groupsForCh.indexOf(fState.group) === -1) fState.group = "all";

    const list = DATA.formulas.filter(function (f) {
      if (fState.chapter !== "all" && f.chapter !== fState.chapter) return false;
      if (fState.group !== "all" && f.group !== fState.group) return false;
      if (fState.starOnly && !st.formulaStars[f.id]) return false;
      if (fState.hfOnly && !f.highFreq) return false;
      if (fState.q) {
        const kw = fState.q.toLowerCase();
        const hay = (f.name + " " + f.group + " " + f.latex + " " + f.application + " " + f.pitfall + " " + f.conditions).toLowerCase();
        if (hay.indexOf(kw) === -1) return false;
      }
      return true;
    });

    let html = '<section class="card stack">';
    html += '  <div class="card-title"><span>同济上册 · 公式全集与应用图谱</span><span class="badge accent">' + list.length + " / " + DATA.formulas.length + " 条</span></div>";
    html += '  <div class="filter-bar">';
    html += '    <select id="fCh"><option value="all">全部章节 (Ch 1–7)</option>';
    DATA.chapters.forEach(function (c) {
      html += '<option value="' + c.id + '"' + (fState.chapter === c.id ? " selected" : "") + ">Ch " + c.num + " · " + esc(c.short) + "</option>";
    });
    html += "    </select>";
    html += '    <select id="fGrp"><option value="all">全部分组</option>';
    groupsForCh.forEach(function (g) {
      html += '<option value="' + esc(g) + '"' + (fState.group === g ? " selected" : "") + ">" + esc(g) + "</option>";
    });
    html += "    </select>";
    html += '    <input type="search" id="fSearch" placeholder="搜公式名 / LaTeX / 场景…" value="' + esc(fState.q) + '" />';
    html += "  </div>";
    html += '  <div class="row">';
    html += '    <label class="toggle-label"><input type="checkbox" id="fMask"' + (mask ? " checked" : "") + "> <strong>🙈 遮住公式默写自测</strong></label>";
    html += '    <label class="toggle-label"><input type="checkbox" id="fStar"' + (fState.starOnly ? " checked" : "") + "> ⭐ 仅看收藏薄弱</label>";
    html += '    <label class="toggle-label"><input type="checkbox" id="fHf"' + (fState.hfOnly ? " checked" : "") + "> 🔥 仅看高频必考</label>";
    html += "  </div>";
    html += "</section>";

    if (!list.length) {
      html += '<div class="card empty-state">没有匹配的公式，请调整筛选条件。</div>';
    } else {
      list.forEach(function (f) { html += renderFormulaCardHtml(f, mask); });
    }

    VIEW.innerHTML = html;
    bindFormulaCardActions(VIEW);
    document.getElementById("fCh").addEventListener("change", function (e) { fState.chapter = e.target.value; fState.group = "all"; renderFormulas(); });
    document.getElementById("fGrp").addEventListener("change", function (e) { fState.group = e.target.value; renderFormulas(); });
    document.getElementById("fStar").addEventListener("change", function (e) { fState.starOnly = e.target.checked; renderFormulas(); });
    document.getElementById("fHf").addEventListener("change", function (e) { fState.hfOnly = e.target.checked; renderFormulas(); });
    document.getElementById("fMask").addEventListener("change", function (e) { STORE.setPref("maskFormulas", e.target.checked); renderFormulas(); });
    const sInp = document.getElementById("fSearch");
    sInp.addEventListener("input", function (e) {
      fState.q = e.target.value;
      const pos = e.target.selectionStart;
      renderFormulas();
      const nf = document.getElementById("fSearch");
      if (nf) { nf.focus(); try { nf.setSelectionRange(pos, pos); } catch (err) {} }
    });
  }

  // ==========================================================
  // VIEW 4: PROBLEM-SOLVING DECISION TREES (#/methods)
  // ==========================================================
  function renderMethods() {
    setActiveNav("methods");
    let html = '<section class="card hero-card stack"><div class="card-title"><span>看到什么 → 想到什么：8 大破题决策树</span><span class="badge gold">深层条件反射</span></div><div class="small muted">考场卡壳往往不是不会算，而是第一步选错了方向。每棵树均直连对应经典母题，建议边看边点开演练。</div></section>';

    DATA.methods.trees.forEach(function (tr) {
      const ch = getChapter(tr.chapter);
      html += '<section class="card stack">';
      html += '  <div class="card-title"><span>' + esc(tr.title) + '</span><span class="badge accent">' + (ch ? "Ch " + ch.num : "") + "</span></div>";
      html += '  <div class="signal-box small"><strong>触发信号：</strong>' + mm(tr.trigger) + "</div>";
      html += '  <ol style="margin:0;padding-left:20px;display:flex;flex-direction:column;gap:5px;">';
      tr.steps.forEach(function (s) { html += '<li class="small">' + mm(s) + "</li>"; });
      html += "  </ol>";
      html += '  <div class="row">';
      tr.qids.forEach(function (qid) {
        const p = getProblem(qid);
        if (p) html += '<a class="btn sm" href="#/q/' + qid + '">练：' + esc(p.title.slice(0, 12)) + "…</a>";
      });
      html += "  </div>";
      html += "</section>";
    });

    html += '<section class="card stack"><div class="card-title"><span>🆘 考场卡壳 8 大自救急救包</span></div><div class="grid-2">';
    DATA.methods.rescue.forEach(function (r) {
      html += '<div class="pitfall-box small"><strong>' + esc(r.title) + '</strong><div style="margin-top:3px;">' + mm(r.tip) + "</div></div>";
    });
    html += "</div></section>";

    VIEW.innerHTML = html;
  }

  // ==========================================================
  // VIEW 5: INTERACTIVE SVG CALCULUS LAB (#/lab)
  // ==========================================================
  let labModeState = "taylor";

  function renderLab() {
    setActiveNav("lab");
    const keys = Object.keys(LAB.LABS);
    if (!LAB.LABS[labModeState]) labModeState = "taylor";

    let html = '<section class="card stack">';
    html += '  <div class="card-title"><span>动态几何与深度直觉实验室</span><span class="badge gold">纯离线矢量实时计算</span></div>';
    html += '  <div class="lab-tabs">';
    keys.forEach(function (k) {
      const info = LAB.LABS[k];
      html += '<button type="button" class="lab-tab' + (k === labModeState ? " active" : "") + '" data-labtab="' + k + '">' + esc(info.title) + ' <small>(' + info.ch + ")</small></button>";
    });
    html += "  </div>";
    html += '  <div id="labMount" class="stack"></div>';
    html += "</section>";

    VIEW.innerHTML = html;
    LAB.mount(labModeState, document.getElementById("labMount"));
    VIEW.querySelectorAll("[data-labtab]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        labModeState = btn.getAttribute("data-labtab");
        renderLab();
      });
    });
  }

  // ==========================================================
  // VIEW 6: SRS FLASHCARDS (#/cards)
  // ==========================================================
  let cState = { chapter: "all", deck: "all", dueOnly: false, idx: 0, flipped: false };

  function renderCards() {
    setActiveNav("cards");
    const st = STORE.getState();
    const dir = st.uiPrefs.cardDir || "prompt2ans";
    const timed = Boolean(st.uiPrefs.timerChallenge);

    const pool = DATA.flashcards.filter(function (c) {
      if (cState.chapter !== "all" && c.chapter !== cState.chapter) return false;
      if (cState.deck !== "all" && c.deckId !== cState.deck) return false;
      if (cState.dueOnly && !STORE.isDue("fc:" + c.id)) return false;
      return true;
    });

    if (cState.idx >= pool.length) cState.idx = 0;
    const card = pool[cState.idx] || null;

    let html = '<section class="card stack">';
    html += '  <div class="card-title"><span>Leitner 5 盒间隔重复闪卡</span><span class="badge accent">' + (pool.length ? (cState.idx + 1) + "/" + pool.length : "0/0") + "</span></div>";
    html += '  <div class="filter-bar">';
    html += '    <select id="cCh"><option value="all">全部章节</option>';
    DATA.chapters.forEach(function (ch) {
      html += '<option value="' + ch.id + '"' + (cState.chapter === ch.id ? " selected" : "") + ">Ch " + ch.num + " · " + esc(ch.short) + "</option>";
    });
    html += "    </select>";
    html += '    <select id="cDeck"><option value="all">全部卡包 (' + DATA.flashcards.length + ")</option>";
    DATA.flashcardDecks.forEach(function (d) {
      html += '<option value="' + d.id + '"' + (cState.deck === d.id ? " selected" : "") + ">" + esc(d.name) + "</option>";
    });
    html += "    </select>";
    html += "  </div>";
    html += '  <div class="row-between">';
    html += '    <div class="row">';
    html += '      <label class="toggle-label"><input type="checkbox" id="cDue"' + (cState.dueOnly ? " checked" : "") + "> 仅看到期</label>";
    html += '      <label class="toggle-label"><input type="checkbox" id="cDir"' + (dir === "ans2prompt" ? " checked" : "") + "> 反向：公式→题眼</label>";
    html += '      <label class="toggle-label"><input type="checkbox" id="cTimer"' + (timed ? " checked" : "") + "> 8 秒限时</label>";
    html += "    </div>";
    html += timed && card ? '<span id="cCountdown" class="countdown-ring">8s</span>' : "";
    html += "  </div>";
    html += "</section>";

    if (!card) {
      html += '<section class="card empty-state">🎉 当前筛选范围的到期闪卡已全部刷完！<br><br><button class="btn primary" id="cShowAll">切换查看全部卡片</button></section>';
      VIEW.innerHTML = html;
      const b = document.getElementById("cShowAll");
      if (b) b.addEventListener("click", function () { cState.dueOnly = false; renderCards(); });
    } else {
      const srs = st.srs["fc:" + card.id] || { box: 1, reviews: 0 };
      const dk = getDeck(card.deckId);
      const frontTxt = dir === "ans2prompt" ? card.back : card.front;
      const backTxt = dir === "ans2prompt" ? card.front : card.back;

      html += '<section id="cFlip" class="card flashcard' + (cState.flipped ? " flipped" : "") + '">';
      html += '  <div class="row"><span class="badge accent">' + esc(dk ? dk.name : card.deckId) + '</span><span class="badge gold">Box ' + srs.box + '</span><span class="badge">Ch ' + card.chapter.replace("ch", "") + "</span></div>";
      html += '  <div class="fc-prompt">' + mm(frontTxt) + "</div>";
      if (cState.flipped) {
        html += '  <div class="fc-answer">' + mm(backTxt) + "</div>";
        if (card.note) html += '  <div class="fc-note">💡 ' + mm(card.note) + "</div>";
      } else {
        html += '  <div class="small muted">点击卡片或按空格键 Space 翻面自查</div>';
      }
      html += "</section>";

      if (cState.flipped) {
        html += '<div class="srs-bar">';
        html += '  <button class="btn bad" data-rate="again">1 重来</button>';
        html += '  <button class="btn warn" data-rate="hard">2 困难</button>';
        html += '  <button class="btn ok" data-rate="good">3 记得</button>';
        html += '  <button class="btn primary" data-rate="easy">4 简单</button>';
        html += "</div>";
      } else {
        html += '<button class="btn primary block" id="cRevealBtn">显示答案 (Space)</button>';
      }

      VIEW.innerHTML = html;

      function doFlip() {
        cState.flipped = true;
        renderCards();
      }
      function doRate(rating) {
        STORE.rateSrs("fc:" + card.id, rating);
        cState.flipped = false;
        if (!cState.dueOnly) cState.idx = (cState.idx + 1) % pool.length;
        renderCards();
      }

      document.getElementById("cFlip").addEventListener("click", function () { if (!cState.flipped) doFlip(); });
      const rv = document.getElementById("cRevealBtn");
      if (rv) rv.addEventListener("click", doFlip);
      VIEW.querySelectorAll("[data-rate]").forEach(function (btn) {
        btn.addEventListener("click", function () { doRate(btn.getAttribute("data-rate")); });
      });
      bindFlashcardKeys(
        function () { return cState.flipped; },
        doFlip,
        function (k) { doRate({ "1": "again", "2": "hard", "3": "good", "4": "easy" }[k]); }
      );

      if (timed && !cState.flipped) {
        let left = 8;
        const cdEl = document.getElementById("cCountdown");
        const iv = setInterval(function () {
          left--;
          if (cdEl) {
            cdEl.textContent = Math.max(0, left) + "s";
            cdEl.classList.toggle("warn", left <= 4 && left > 2);
            cdEl.classList.toggle("urgent", left <= 2);
          }
          if (left <= 0) { clearInterval(iv); doFlip(); }
        }, 1000);
        registerCleanup(function () { clearInterval(iv); });
      }
    }

    document.getElementById("cCh").addEventListener("change", function (e) { cState.chapter = e.target.value; cState.idx = 0; cState.flipped = false; renderCards(); });
    document.getElementById("cDeck").addEventListener("change", function (e) { cState.deck = e.target.value; cState.idx = 0; cState.flipped = false; renderCards(); });
    document.getElementById("cDue").addEventListener("change", function (e) { cState.dueOnly = e.target.checked; cState.idx = 0; cState.flipped = false; renderCards(); });
    document.getElementById("cDir").addEventListener("change", function (e) { STORE.setPref("cardDir", e.target.checked ? "ans2prompt" : "prompt2ans"); cState.flipped = false; renderCards(); });
    document.getElementById("cTimer").addEventListener("change", function (e) { STORE.setPref("timerChallenge", e.target.checked); renderCards(); });
  }

  // ==========================================================
  // VIEW 7: 8-SECOND FORMULA BLITZ (#/blitz)
  // ==========================================================
  let bState = null;

  function startBlitz(customCards) {
    const cards = customCards ? shuffle(customCards) : shuffle(DATA.flashcards).slice(0, 15);
    bState = { cards: cards, idx: 0, flipped: false, right: 0, missed: [], done: false };
    renderBlitz();
  }

  function renderBlitz() {
    setActiveNav("blitz");
    if (!bState) {
      let html = '<section class="card hero-card stack">';
      html += '  <div class="card-title"><span>⚡ 15 题 8 秒公式与陷阱极速盲测</span><span class="badge gold">达标线 ≥ 13/15</span></div>';
      html += '  <p class="small muted">从全册 90 张闪卡中随机抽取 15 题（也可单选一章专项猛刷），每题 8 秒倒计时自动翻面，检验你的条件反射速度！</p>';
      html += '  <div class="row">';
      html += '    <button class="btn primary" id="bzStartAll">开始全册 15 题盲测</button>';
      html += '    <select id="bzCh"><option value="ch1">专项 Ch 1 极限</option><option value="ch2">专项 Ch 2 导数</option><option value="ch3">专项 Ch 3 中值/泰勒</option><option value="ch4">专项 Ch 4 不定积分</option><option value="ch5">专项 Ch 5 定积分</option><option value="ch6">专项 Ch 6 应用</option><option value="ch7" selected>专项 Ch 7 微分方程</option></select>';
      html += '    <button class="btn gold" id="bzStartCh">开始单章盲测</button>';
      html += "  </div>";
      html += "</section>";
      VIEW.innerHTML = html;
      document.getElementById("bzStartAll").addEventListener("click", function () { startBlitz(null); });
      document.getElementById("bzStartCh").addEventListener("click", function () {
        const ch = document.getElementById("bzCh").value;
        const pool = DATA.flashcards.filter(function (c) { return c.chapter === ch; });
        startBlitz(pool.slice(0, 15));
      });
      return;
    }

    if (bState.done) {
      const total = bState.cards.length;
      const pass = bState.right >= Math.ceil(total * 0.85);
      let html = '<section class="card stack">';
      html += '  <div class="score-banner"><div><div class="small muted">盲测结果</div><strong style="font-size:22px;">' + bState.right + " / " + total + '</strong></div><span class="badge ' + (pass ? "ok" : "warn") + '">' + (pass ? "🎉 通关！反应速度达标" : "再冲一轮强化薄弱项") + "</span></div>";
      html += '  <div class="row">';
      if (pass && total >= 15) html += '<button class="btn ok" id="bzMarkLv">✓ 标记关 20 已完成</button>';
      if (bState.missed.length) html += '<button class="btn warn" id="bzRetryMissed">🔁 仅重测错题 (' + bState.missed.length + ")</button>";
      html += '    <button class="btn primary" id="bzRestart">再来一轮全册盲测</button>';
      html += "  </div>";
      if (bState.missed.length) {
        html += '<div class="stack"><div class="stage-heading">本轮记混卡片</div>';
        bState.missed.forEach(function (c) {
          html += '<div class="formula-card"><div class="small"><strong>问：</strong>' + mm(c.front) + '</div><div class="small" style="color:var(--accent);"><strong>答：</strong>' + mm(c.back) + "</div></div>";
        });
        html += "</div>";
      }
      html += "</section>";
      VIEW.innerHTML = html;
      const ml = document.getElementById("bzMarkLv");
      if (ml) ml.addEventListener("click", function () { STORE.toggleLevel("l20", true); ml.disabled = true; ml.textContent = "已标记关 20 ✓"; showToast("关 20 已完成！"); });
      const rm = document.getElementById("bzRetryMissed");
      if (rm) rm.addEventListener("click", function () { startBlitz(bState.missed); });
      document.getElementById("bzRestart").addEventListener("click", function () { startBlitz(null); });
      return;
    }

    const card = bState.cards[bState.idx];
    let html = '<section class="card stack">';
    html += '  <div class="row-between"><span class="badge accent">第 ' + (bState.idx + 1) + " / " + bState.cards.length + '</span><span id="bzClock" class="countdown-ring">8s</span></div>';
    html += '  <div class="card flashcard' + (bState.flipped ? " flipped" : "") + '" id="bzCard">';
    html += '    <div class="fc-prompt">' + mm(card.front) + "</div>";
    if (bState.flipped) {
      html += '  <div class="fc-answer">' + mm(card.back) + "</div>";
      if (card.note) html += '<div class="fc-note">💡 ' + mm(card.note) + "</div>";
    } else {
      html += '  <div class="small muted">想到答案后立刻点击翻面自判！</div>';
    }
    html += "  </div>";
    if (bState.flipped) {
      html += '<div class="grid-2"><button class="btn bad" id="bzNo">✗ 记混 / 慢了</button><button class="btn ok" id="bzYes">✓ 稳对！</button></div>';
    } else {
      html += '<button class="btn primary block" id="bzFlip">揭晓答案</button>';
    }
    html += "</section>";

    VIEW.innerHTML = html;
    function flip() { bState.flipped = true; renderBlitz(); }
    function judge(ok) {
      if (ok) { bState.right++; STORE.rateSrs("fc:" + card.id, "good"); }
      else { bState.missed.push(card); STORE.rateSrs("fc:" + card.id, "again"); }
      bState.idx++;
      bState.flipped = false;
      if (bState.idx >= bState.cards.length) bState.done = true;
      renderBlitz();
    }
    document.getElementById("bzCard").addEventListener("click", function () { if (!bState.flipped) flip(); });
    const fb = document.getElementById("bzFlip"); if (fb) fb.addEventListener("click", flip);
    const yn = document.getElementById("bzYes"); if (yn) yn.addEventListener("click", function () { judge(true); });
    const nn = document.getElementById("bzNo"); if (nn) nn.addEventListener("click", function () { judge(false); });

    if (!bState.flipped) {
      let left = 8;
      const cl = document.getElementById("bzClock");
      const iv = setInterval(function () {
        left--;
        if (cl) {
          cl.textContent = Math.max(0, left) + "s";
          cl.classList.toggle("warn", left <= 4 && left > 2);
          cl.classList.toggle("urgent", left <= 2);
        }
        if (left <= 0) { clearInterval(iv); flip(); }
      }, 1000);
      registerCleanup(function () { clearInterval(iv); });
    }
  }

  // ==========================================================
  // VIEW 8: PROBLEM BANK (#/bank) & DEEP SOLVER (#/q/:id)
  // ==========================================================
  let bkState = { chapter: "all", dim: "all", filter: "all", q: "", expand: false };

  function renderBank() {
    setActiveNav("bank");
    const qs = STORE.getState().questions;
    const list = DATA.problems.filter(function (p) {
      if (bkState.chapter !== "all" && p.chapter !== bkState.chapter) return false;
      if (bkState.dim !== "all" && p.dim !== bkState.dim) return false;
      if (bkState.filter === "hf" && !p.highFreq) return false;
      if (bkState.filter === "wrong" && !(qs[p.id] && qs[p.id].wrong)) return false;
      if (bkState.q) {
        const kw = bkState.q.toLowerCase();
        if ((p.title + " " + p.category + " " + p.stem + " " + p.signal).toLowerCase().indexOf(kw) === -1) return false;
      }
      return true;
    });

    let html = '<section class="card stack">';
    html += '  <div class="card-title"><span>经典母题深度精练库</span><span class="badge accent">' + list.length + " / " + DATA.problems.length + " 题</span></div>";
    html += '  <div class="filter-bar">';
    html += '    <select id="bkCh"><option value="all">全部章节</option>';
    DATA.chapters.forEach(function (c) { html += '<option value="' + c.id + '"' + (bkState.chapter === c.id ? " selected" : "") + ">Ch " + c.num + " · " + esc(c.short) + "</option>"; });
    html += "    </select>";
    html += '    <select id="bkDim"><option value="all">全部维度</option>';
    ["concept", "compute", "model", "proof"].forEach(function (d) { html += '<option value="' + d + '"' + (bkState.dim === d ? " selected" : "") + ">" + DIM_LABEL[d] + "</option>"; });
    html += "    </select>";
    html += '    <select id="bkFlt"><option value="all"' + (bkState.filter === "all" ? " selected" : "") + '>全部题</option><option value="hf"' + (bkState.filter === "hf" ? " selected" : "") + '>🔥 高频必考</option><option value="wrong"' + (bkState.filter === "wrong" ? " selected" : "") + ">❗ 错题本</option></select>";
    html += '    <input type="search" id="bkQ" placeholder="搜题型 / 关键字…" value="' + esc(bkState.q) + '" />';
    html += "  </div>";
    html += '  <label class="toggle-label"><input type="checkbox" id="bkExpand"' + (bkState.expand ? " checked" : "") + "> 📖 直接展开全部规范题解（考前速览）</label>";
    html += "</section>";

    if (!list.length) {
      html += '<div class="card empty-state">当前筛选暂无题目。</div>';
    } else {
      html += '<div class="stack">';
      list.forEach(function (p) {
        const rec = qs[p.id];
        html += '<div class="q-list-item">';
        html += '  <div class="row-between"><span class="row"><span class="badge accent">' + p.id.toUpperCase() + '</span><span class="badge ' + p.dim + '">' + DIM_LABEL[p.dim] + '</span><span class="badge">' + esc(p.difficulty) + '</span>' + (p.highFreq ? '<span class="badge gold">高频</span>' : "") + "</span>";
        html += rec ? '<span class="badge ' + (rec.wrong ? "bad" : "ok") + '">' + (rec.wrong ? "错题 · " : "已练 · ") + rec.bestScore + "%</span>" : '<span class="small muted">未练</span>';
        html += "  </div>";
        html += '  <a class="q-title" href="#/q/' + p.id + '" style="color:var(--text);">' + esc(p.title) + "</a>";
        html += '  <div class="small muted">' + mm(p.stem.slice(0, 110)) + (p.stem.length > 110 ? "…" : "") + "</div>";
        if (bkState.expand) {
          html += '<div class="sol-box small">' + md(p.solution) + "</div>";
        } else {
          html += '<div class="row"><a class="btn sm primary" href="#/q/' + p.id + '">进入深度精练 →</a></div>';
        }
        html += "</div>";
      });
      html += "</div>";
    }

    VIEW.innerHTML = html;
    document.getElementById("bkCh").addEventListener("change", function (e) { bkState.chapter = e.target.value; renderBank(); });
    document.getElementById("bkDim").addEventListener("change", function (e) { bkState.dim = e.target.value; renderBank(); });
    document.getElementById("bkFlt").addEventListener("change", function (e) { bkState.filter = e.target.value; renderBank(); });
    document.getElementById("bkExpand").addEventListener("change", function (e) { bkState.expand = e.target.checked; renderBank(); });
    const qi = document.getElementById("bkQ");
    qi.addEventListener("input", function (e) {
      bkState.q = e.target.value;
      const pos = e.target.selectionStart;
      renderBank();
      const nq = document.getElementById("bkQ");
      if (nq) { nq.focus(); try { nq.setSelectionRange(pos, pos); } catch (err) {} }
    });
  }

  function renderQuestion(qid) {
    setActiveNav("bank");
    const p = getProblem(qid);
    if (!p) {
      VIEW.innerHTML = '<div class="card empty-state">未找到该题。<br><br><a class="btn primary" href="#/bank">返回母题库</a></div>';
      return;
    }
    const idx = DATA.problems.indexOf(p);
    const prevP = idx > 0 ? DATA.problems[idx - 1] : null;
    const nextP = idx < DATA.problems.length - 1 ? DATA.problems[idx + 1] : null;
    const rec = STORE.getState().questions[p.id];
    const ch = getChapter(p.chapter);

    let html = '<section class="card stack">';
    html += '  <div class="row-between">';
    html += '    <a class="btn sm" href="#/bank">← 母题库</a>';
    html += '    <div class="row"><span id="qClock" class="countdown-ring">' + fmtTime(p.minutes * 60) + '</span><button class="btn sm" id="qTimerToggle">开始计时</button></div>';
    html += "  </div>";
    html += '  <div class="row"><span class="badge accent">' + p.id.toUpperCase() + '</span><span class="badge">' + (ch ? "Ch " + ch.num + " · " + esc(ch.short) : "") + '</span><span class="badge ' + p.dim + '">' + DIM_LABEL[p.dim] + '</span><span class="badge">' + esc(p.difficulty) + '</span><span class="badge">' + p.minutes + " min</span>" + (rec && rec.wrong ? '<span class="badge bad">错题本中</span>' : "") + "</div>";
    html += '  <h1 style="margin:2px 0;font-size:17px;">' + esc(p.title) + "</h1>";
    html += '  <div style="font-size:14.5px;line-height:1.65;">' + md(p.stem) + "</div>";
    html += "</section>";

    // Progressive 3-Step Hints (No premature spoiler!)
    html += '<section class="card stack">';
    html += '  <div class="card-title"><span>🧠 深度思考与 3 步渐进提示（先自己想，卡住再点一步）</span><span class="row"><button class="btn sm primary" id="qNextHint">💡 展开第 1 步提示</button></span></div>';
    html += '  <div class="signal-box small"><strong>题眼信号：</strong>' + mm(p.signal) + "</div>";
    html += '  <div id="qHintsArea" class="stack"></div>';
    html += "</section>";

    // Built-in Scratchpad Canvas
    html += '<section class="card stack">';
    html += '  <details id="qPadDetails"><summary>✏️ 展开演算草稿纸（支持鼠标 / 触屏手写）</summary>';
    html += '    <div class="scratchpad-wrap" style="margin-top:8px;">';
    html += '      <canvas id="qPad" class="scratchpad-canvas" aria-label="草稿纸画板"></canvas>';
    html += '      <div class="row"><button class="btn sm" type="button" id="qPadUndo">撤销一笔</button><button class="btn sm" type="button" id="qPadClear">清空画板</button></div>';
    html += "    </div>";
    html += "  </details>";
    html += "</section>";

    // Checkpoints
    html += '<section class="card stack">';
    html += '  <div class="card-title"><span>得分采分点自查（勾选做到的关键步）</span><span id="qCpPct" class="badge accent">0 / ' + p.checkpoints.length + "</span></div>";
    html += '  <div class="stack">';
    p.checkpoints.forEach(function (cp, i) {
      html += '<label class="cp-item"><input type="checkbox" data-qcp="' + i + '"/><span>' + mm(cp) + "</span></label>";
    });
    html += "  </div>";
    html += '  <div class="grid-3">';
    html += '    <button class="btn bad" data-qrate="miss">需重练 (入错题)</button>';
    html += '    <button class="btn warn" data-qrate="ok">基本会</button>';
    html += '    <button class="btn ok" data-qrate="solid">稳拿满分 ✓</button>';
    html += "  </div>";
    html += "</section>";

    // Full Solution & Pitfall & Probes
    html += '<section class="card stack">';
    html += '  <details><summary>📖 展开完整规范解答</summary><div class="sol-box" style="margin-top:8px;">' + md(p.solution) + "</div></details>";
    html += '  <div class="pitfall-box small"><strong>⚠ 易错陷阱：</strong>' + mm(p.pitfall) + "</div>";
    html += '  <div class="card-title" style="margin-top:4px;"><span>🔄 举一反三 · 变式追问</span></div>';
    p.probes.forEach(function (pr, i) {
      html += '<div class="probe-item"><div><strong>追问 ' + (i + 1) + "：</strong>" + mm(pr.ask) + '</div><details style="margin-top:4px;"><summary class="small">查看解析提示</summary><div class="small muted" style="margin-top:4px;">' + mm(pr.ans) + "</div></details></div>";
    });
    html += "</section>";

    html += '<section class="card"><div class="row-between">';
    html += prevP ? '<a class="btn sm" href="#/q/' + prevP.id + '">← 上一题：' + esc(prevP.title.slice(0, 10)) + "…</a>" : "<span></span>";
    html += nextP ? '<a class="btn sm primary" href="#/q/' + nextP.id + '">下一题：' + esc(nextP.title.slice(0, 10)) + "… →</a>" : '<a class="btn sm ok" href="#/mock">去模拟考检验 →</a>';
    html += "</div></section>";

    VIEW.innerHTML = html;

    // Timer
    let rem = p.minutes * 60;
    let tmr = null;
    const clEl = document.getElementById("qClock");
    const tBtn = document.getElementById("qTimerToggle");
    tBtn.addEventListener("click", function () {
      if (tmr) { clearInterval(tmr); tmr = null; tBtn.textContent = "继续计时"; return; }
      tBtn.textContent = "暂停";
      tmr = setInterval(function () {
        rem--;
        if (clEl) {
          clEl.textContent = fmtTime(rem);
          clEl.classList.toggle("warn", rem <= 60 && rem > 0);
          clEl.classList.toggle("urgent", rem <= 0);
        }
      }, 1000);
    });
    registerCleanup(function () { if (tmr) clearInterval(tmr); });

    // Progressive hints
    let hintStep = 0;
    const hArea = document.getElementById("qHintsArea");
    const hBtn = document.getElementById("qNextHint");
    hBtn.addEventListener("click", function () {
      if (hintStep >= p.hints.length) return;
      const div = document.createElement("div");
      div.className = "step-hint-card";
      div.innerHTML = mm(p.hints[hintStep]);
      hArea.appendChild(div);
      hintStep++;
      if (hintStep >= p.hints.length) {
        hBtn.disabled = true;
        hBtn.textContent = "已展开全部 " + p.hints.length + " 步提示";
      } else {
        hBtn.textContent = "💡 展开第 " + (hintStep + 1) + " 步提示";
      }
    });

    // Scratchpad init when opened
    let padInited = false;
    document.getElementById("qPadDetails").addEventListener("toggle", function (e) {
      if (e.target.open && !padInited) {
        padInited = true;
        initScratchpad(document.getElementById("qPad"), document.getElementById("qPadUndo"), document.getElementById("qPadClear"));
      }
    });

    // Checkpoints & Rating
    let touched = false;
    function getCpPct() {
      const cbs = VIEW.querySelectorAll("[data-qcp]");
      let hit = 0;
      cbs.forEach(function (c) {
        c.closest(".cp-item").classList.toggle("hit", c.checked);
        if (c.checked) hit++;
      });
      document.getElementById("qCpPct").textContent = hit + " / " + cbs.length;
      return cbs.length ? Math.round((hit / cbs.length) * 100) : 0;
    }
    VIEW.querySelectorAll("[data-qcp]").forEach(function (c) {
      c.addEventListener("change", function () { touched = true; getCpPct(); });
    });
    VIEW.querySelectorAll("[data-qrate]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const rating = btn.getAttribute("data-qrate");
        const r = STORE.recordQuestion(p.id, getCpPct(), rating, touched);
        showToast("已记录本题：" + r.lastScore + "%" + (r.wrong ? "（已加入错题本）" : "（已掌握）"));
      });
    });
  }

  // ==========================================================
  // VIEW 9: MOCK EXAM (#/mock) — Closed-Book Self-Check Lifecycle
  // ==========================================================
  let mockState = null;

  function startMockSession(sheetId, mode) {
    let items = [];
    let sheetName = "";
    if (sheetId === "RAND") {
      const picks = shuffle(DATA.problems).slice(0, 8);
      items = picks.map(function (p) { return { qid: p.id, dim: p.dim, text: p.title }; });
      sheetName = "随机综合组卷 (8 题)";
    } else if (sheetId === "WRONG") {
      const qs = STORE.getState().questions;
      const wp = DATA.problems.filter(function (p) { return qs[p.id] && qs[p.id].wrong; });
      const picks = (wp.length ? wp : shuffle(DATA.problems).slice(0, 6)).slice(0, 8);
      items = picks.map(function (p) { return { qid: p.id, dim: p.dim, text: p.title }; });
      sheetName = wp.length ? "错题专项重考 (" + picks.length + " 题)" : "暂无错题 · 随机抽检";
    } else {
      const sh = DATA.mockSheets.find(function (s) { return s.id === sheetId; });
      if (!sh) return;
      items = sh.items.concat(sh.bonus ? [sh.bonus] : []);
      sheetName = sh.name;
    }
    mockState = {
      recordId: "m_" + Date.now() + "_" + Math.floor(Math.random() * 1000),
      sheetId: sheetId,
      sheetName: sheetName,
      mode: mode || "self",
      phase: "run", // run | selfcheck | result
      idx: 0,
      items: items,
      checkedMap: {}, // { qid: { 0: true, ... } }
      elapsed: {}, // { qid: sec }
      paused: false,
      saved: false,
      notes: "",
    };
    renderMock();
  }

  function calcMockResult(ms) {
    const dimStats = {};
    ["concept", "compute", "model", "proof"].forEach(function (d) { dimStats[d] = { hit: 0, tot: 0 }; });
    const missed = [];
    ms.items.forEach(function (it) {
      const p = getProblem(it.qid);
      if (!p) return;
      const cm = ms.checkedMap[p.id] || {};
      let hit = 0;
      p.checkpoints.forEach(function (_, i) { if (cm[i]) hit++; });
      const tot = p.checkpoints.length;
      if (dimStats[p.dim]) { dimStats[p.dim].hit += hit; dimStats[p.dim].tot += tot; }
      if (tot > 0 && (hit / tot) < 0.7) missed.push(p.id);
    });
    let wSum = 0, wDen = 0;
    const dimPcts = {};
    DATA.rubric.dimensions.forEach(function (d) {
      const s = dimStats[d.id];
      if (s && s.tot > 0) {
        const pct = Math.round((s.hit / s.tot) * 100);
        dimPcts[d.id] = pct;
        wSum += pct * d.weight;
        wDen += d.weight;
      } else {
        dimPcts[d.id] = null;
      }
    });
    const weightedPct = wDen > 0 ? wSum / wDen : 0;
    const tier = DATA.rubric.tiers.find(function (t) { return weightedPct >= t.min; }) || DATA.rubric.tiers[DATA.rubric.tiers.length - 1];
    return { dimPcts: dimPcts, weightedPct: weightedPct, tier: tier, missed: missed };
  }

  function renderMock() {
    setActiveNav("mock");
    if (!mockState) {
      const hist = STORE.getState().mockHistory || [];
      let html = '<section class="card hero-card stack">';
      html += '  <div class="card-title"><span>期末全真模拟考场（Sheet A / B / C）</span><span class="badge gold">四维加权诊断</span></div>';
      html += '  <div class="row">';
      html += '    <label class="toggle-label"><input type="radio" name="mockRole" value="self" checked/> 闭卷自测（考后强制采分点核对）</label>';
      html += '    <label class="toggle-label"><input type="radio" name="mockRole" value="review"/> 开卷精研（边做边看提示）</label>';
      html += "  </div>";
      html += '  <div class="stack">';
      DATA.mockSheets.forEach(function (sh) {
        html += '<div class="formula-card"><div class="row-between"><strong>' + esc(sh.name) + '</strong><button class="btn sm primary" data-sheet="' + sh.id + '">启动此卷</button></div><div class="small muted">' + esc(sh.desc) + "</div></div>";
      });
      html += "  </div>";
      html += '  <div class="grid-2"><button class="btn gold" id="mRand">🎲 随机综合组卷 (8题)</button><button class="btn warn" id="mWrong">❗ 错题专项重考</button></div>';
      html += "</section>";

      if (hist.length) {
        html += '<section class="card stack"><div class="card-title"><span>历史模考记录 (' + hist.length + ")</span></div>";
        hist.forEach(function (h) {
          html += '<details class="hist-item"><summary><span>' + esc(h.sheetName) + ' <span class="badge accent">' + Number(h.weightedPct || 0).toFixed(1) + '%</span></span><span class="small muted">' + new Date(h.ts).toLocaleDateString() + "</span></summary>";
          html += '<div class="small muted" style="margin-top:6px;">薄弱题：' + ((h.missed && h.missed.length) ? h.missed.join(", ").toUpperCase() : "无") + '</div><div class="row" style="margin-top:6px;"><button class="btn sm bad" data-hdel="' + h.id + '">删除记录</button></div></details>';
        });
        html += "</section>";
      }
      VIEW.innerHTML = html;
      function chosenMode() {
        const r = VIEW.querySelector('input[name="mockRole"]:checked');
        return r ? r.value : "self";
      }
      VIEW.querySelectorAll("[data-sheet]").forEach(function (b) { b.addEventListener("click", function () { startMockSession(b.getAttribute("data-sheet"), chosenMode()); }); });
      document.getElementById("mRand").addEventListener("click", function () { startMockSession("RAND", chosenMode()); });
      document.getElementById("mWrong").addEventListener("click", function () { startMockSession("WRONG", chosenMode()); });
      VIEW.querySelectorAll("[data-hdel]").forEach(function (b) {
        b.addEventListener("click", function () {
          if (confirm("删除这条模考记录？")) { STORE.deleteMockRecord(b.getAttribute("data-hdel")); renderMock(); }
        });
      });
      return;
    }

    const ms = mockState;
    if (ms.phase === "run") {
      const it = ms.items[ms.idx];
      const p = getProblem(it.qid);
      const sec = ms.elapsed[p.id] || 0;
      let html = '<section class="card stack">';
      html += '  <div class="row-between"><span class="badge accent">' + esc(ms.sheetName) + ' · 第 ' + (ms.idx + 1) + "/" + ms.items.length + ' 题</span><span id="mClock" class="countdown-ring">' + fmtTime(sec) + "</span></div>";
      html += '  <div class="row"><span class="badge ' + p.dim + '">' + DIM_LABEL[p.dim] + '</span><span class="badge">' + esc(p.difficulty) + '</span><button class="btn sm" id="mPause">' + (ms.paused ? "继续计时" : "暂停") + "</button></div>";
      html += '  <h2 style="margin:2px 0;font-size:16px;">' + esc(p.title) + "</h2>";
      html += '  <div>' + md(p.stem) + "</div>";
      if (ms.mode === "review") {
        html += '<div class="signal-box small"><strong>题眼：</strong>' + mm(p.signal) + "</div>";
        html += '<details><summary>展开规范解答</summary><div class="sol-box" style="margin-top:6px;">' + md(p.solution) + "</div></details>";
      }
      html += '  <details id="mPadDetails"><summary>✏️ 打开本题草稿纸</summary><div class="scratchpad-wrap" style="margin-top:6px;"><canvas id="mPad" class="scratchpad-canvas"></canvas><div class="row"><button class="btn sm" type="button" id="mPadUndo">撤销</button><button class="btn sm" type="button" id="mPadClear">清空</button></div></div></details>';
      html += '  <div class="row-between">';
      html += ms.idx > 0 ? '<button class="btn" id="mPrev">← 上一题</button>' : '<button class="btn" id="mAbort">退出考试</button>';
      html += ms.idx < ms.items.length - 1 ? '<button class="btn primary" id="mNext">下一题 →</button>' : '<button class="btn ok" id="mFinish">交卷并核对采分点 →</button>';
      html += "  </div>";
      if (ms.idx < ms.items.length - 1) html += '<button class="btn sm warn" id="mFinishEarly">提前交卷进入采分点核对</button>';
      html += "</section>";
      VIEW.innerHTML = html;

      const iv = setInterval(function () {
        if (ms.paused) return;
        ms.elapsed[p.id] = (ms.elapsed[p.id] || 0) + 1;
        const c = document.getElementById("mClock");
        if (c) c.textContent = fmtTime(ms.elapsed[p.id]);
      }, 1000);
      registerCleanup(function () { clearInterval(iv); });

      let mPadInited = false;
      document.getElementById("mPadDetails").addEventListener("toggle", function (e) {
        if (e.target.open && !mPadInited) {
          mPadInited = true;
          initScratchpad(document.getElementById("mPad"), document.getElementById("mPadUndo"), document.getElementById("mPadClear"));
        }
      });
      document.getElementById("mPause").addEventListener("click", function () { ms.paused = !ms.paused; document.getElementById("mPause").textContent = ms.paused ? "继续计时" : "暂停"; });
      const mp = document.getElementById("mPrev"); if (mp) mp.addEventListener("click", function () { ms.idx--; renderMock(); });
      const mn = document.getElementById("mNext"); if (mn) mn.addEventListener("click", function () { ms.idx++; renderMock(); });
      const ma = document.getElementById("mAbort"); if (ma) ma.addEventListener("click", function () { mockState = null; renderMock(); });
      const goCheck = function () { ms.phase = "selfcheck"; renderMock(); };
      const mf = document.getElementById("mFinish"); if (mf) mf.addEventListener("click", goCheck);
      const mfe = document.getElementById("mFinishEarly"); if (mfe) mfe.addEventListener("click", goCheck);
      return;
    }

    if (ms.phase === "selfcheck") {
      let html = '<section class="card hero-card stack">';
      html += '  <div class="card-title"><span>逐题采分点核对（真实诊断，绝不虚标分数）</span></div>';
      html += '  <div class="small muted">请对照每题规范步骤，诚实勾选自己做到的采分点，系统将据此计算 4 大能力维度加权分！</div>';
      html += "</section>";
      ms.items.forEach(function (it, qIdx) {
        const p = getProblem(it.qid);
        const cm = ms.checkedMap[p.id] || {};
        html += '<section class="card stack">';
        html += '  <div class="row-between"><strong>' + (qIdx + 1) + ". " + esc(p.title) + '</strong><span class="badge ' + p.dim + '">' + DIM_LABEL[p.dim] + "</span></div>";
        html += '  <details><summary class="small">查看本题规范解答对照</summary><div class="sol-box small" style="margin-top:6px;">' + md(p.solution) + "</div></details>";
        p.checkpoints.forEach(function (cp, ci) {
          const chk = Boolean(cm[ci]);
          html += '<label class="cp-item' + (chk ? " hit" : "") + '"><input type="checkbox" data-scq="' + p.id + '" data-sci="' + ci + '"' + (chk ? " checked" : "") + "/><span>" + mm(cp) + "</span></label>";
        });
        html += "</section>";
      });
      html += '<button class="btn primary block" id="scDone">生成四维加权诊断报告 →</button>';
      VIEW.innerHTML = html;
      VIEW.querySelectorAll("[data-scq]").forEach(function (cb) {
        cb.addEventListener("change", function () {
          const qid = cb.getAttribute("data-scq");
          const ci = cb.getAttribute("data-sci");
          ms.checkedMap[qid] = ms.checkedMap[qid] || {};
          ms.checkedMap[qid][ci] = cb.checked;
          cb.closest(".cp-item").classList.toggle("hit", cb.checked);
        });
      });
      document.getElementById("scDone").addEventListener("click", function () { ms.phase = "result"; renderMock(); });
      return;
    }

    // Result Phase
    const res = calcMockResult(ms);
    let html = '<section class="card stack">';
    html += '  <div class="score-banner"><div><div class="small muted">' + esc(ms.sheetName) + '</div><strong style="font-size:26px;">' + res.weightedPct.toFixed(1) + '%</strong></div><span class="badge ' + res.tier.cls + '">' + esc(res.tier.label) + "</span></div>";
    html += '  <div class="hint-box small">' + esc(res.tier.advice) + "</div>";
    html += '  <div class="grid-2">';
    DATA.rubric.dimensions.forEach(function (d) {
      const pct = res.dimPcts[d.id];
      html += '<div><div class="row-between small"><strong>' + esc(d.name) + ' (' + Math.round(d.weight * 100) + '%)</strong><span>' + (pct === null ? "未考察" : pct + "%") + '</span></div><div class="progress-track"><div class="progress-fill ' + d.id + '" style="width:' + (pct || 0) + '%"></div></div></div>';
    });
    html += "  </div>";
    html += '  <div class="row">';
    html += '    <button class="btn primary" id="mSave">' + (ms.saved ? "已保存 ✓（点击更新）" : "保存本次成绩") + "</button>";
    if (res.missed.length) html += '<button class="btn warn" id="mAddWrong">将薄弱题 (' + res.missed.length + ") 批量入错题本</button>";
    html += '    <button class="btn" id="mCopy">复制诊断报告</button>';
    html += '    <button class="btn" id="mNew">返回考场</button>';
    html += "  </div>";
    html += "</section>";
    VIEW.innerHTML = html;

    document.getElementById("mSave").addEventListener("click", function () {
      STORE.addMockRecord({
        id: ms.recordId,
        sheetId: ms.sheetId,
        sheetName: ms.sheetName,
        mode: ms.mode,
        ts: Date.now(),
        scores: res.dimPcts,
        weightedPct: Number(res.weightedPct.toFixed(1)),
        notes: ms.notes,
        missed: res.missed,
      });
      ms.saved = true;
      document.getElementById("mSave").textContent = "已保存 ✓（不会重复）";
      showToast("模考记录已保存（防重复）");
    });
    const aw = document.getElementById("mAddWrong");
    if (aw) aw.addEventListener("click", function () {
      const added = STORE.markWrongBatch(res.missed);
      aw.disabled = true;
      aw.textContent = "已加入（新增 " + added + " 题）";
      showToast("已将薄弱题批量加入错题本");
    });
    document.getElementById("mCopy").addEventListener("click", function () {
      copyText(ms.sheetName + "\n综合得分：" + res.weightedPct.toFixed(1) + "% (" + res.tier.label + ")\n薄弱题：" + (res.missed.join(", ").toUpperCase() || "无"));
    });
    document.getElementById("mNew").addEventListener("click", function () { mockState = null; renderMock(); });
  }

  // ==========================================================
  // VIEW 10: LEVEL DETAIL (#/level/:id) & SPRINT (#/sprint/:min)
  // ==========================================================
  function renderLevelDetail(lid) {
    setActiveNav("home");
    const lv = DATA.levels.find(function (x) { return x.id === lid; });
    if (!lv) { VIEW.innerHTML = '<div class="card empty-state">未找到关卡。<br><a class="btn primary" href="#/">回首页</a></div>'; return; }
    const idx = DATA.levels.indexOf(lv);
    const prev = idx > 0 ? DATA.levels[idx - 1] : null;
    const next = idx < DATA.levels.length - 1 ? DATA.levels[idx + 1] : null;
    const checked = Boolean(STORE.getState().levelsDone[lv.id]);
    const t = lv.target || {};

    let html = '<section class="card hero-card stack">';
    html += '  <div class="row-between"><a class="btn sm" href="#/">← 首页</a><label class="toggle-label"><input type="checkbox" id="lvCb"' + (checked ? " checked" : "") + '> <strong>标记关 ' + lv.num + " 完成</strong></label></div>";
    html += '  <div class="row"><span class="badge accent">关 ' + lv.num + " / " + DATA.levels.length + '</span><span class="badge">' + lv.minutes + ' min</span><span class="small muted">' + esc(lv.stage) + "</span></div>";
    html += '  <h1 style="margin:2px 0;font-size:17px;">' + esc(lv.title) + "</h1>";
    html += '  <button class="btn primary block" id="lvGo">⚡ 去练（跳转对应模块）</button>';
    html += "</section>";

    if (t.chapter) {
      const ch = getChapter(t.chapter);
      if (ch) {
        html += '<section class="card stack"><div class="card-title"><span>' + esc(ch.title) + ' 核心洞察</span><a class="btn sm" href="#/chapter/' + ch.id + '">完整章节页</a></div><div class="signal-box small">' + mm(ch.essence) + "</div></section>";
      }
      const fList = DATA.formulas.filter(function (f) { return f.chapter === t.chapter && (!t.group || f.group === t.group); }).slice(0, 6);
      if (fList.length) {
        html += '<section class="card stack"><div class="card-title"><span>本关必啃核心公式</span></div>';
        fList.forEach(function (f) { html += renderFormulaCardHtml(f, false); });
        html += "</section>";
      }
    }
    if (t.qids && t.qids.length) {
      html += '<section class="card stack"><div class="card-title"><span>本关配套经典母题</span></div>';
      t.qids.forEach(function (qid) {
        const p = getProblem(qid);
        if (p) html += '<a class="q-list-item" href="#/q/' + p.id + '"><div class="q-title">' + p.id.toUpperCase() + " · " + esc(p.title) + '</div><div class="small muted">' + mm(p.signal) + "</div></a>";
      });
      html += "</section>";
    }

    html += '<section class="card"><div class="row-between">';
    html += prev ? '<a class="btn sm" href="#/level/' + prev.id + '">← 关 ' + prev.num + "</a>" : "<span></span>";
    html += next ? '<a class="btn sm primary" href="#/level/' + next.id + '">关 ' + next.num + " →</a>" : '<a class="btn sm ok" href="#/guide">冲刺指南 →</a>';
    html += "</div></section>";

    VIEW.innerHTML = html;
    bindFormulaCardActions(VIEW);
    document.getElementById("lvCb").addEventListener("change", function (e) { STORE.toggleLevel(lv.id, e.target.checked); showToast(e.target.checked ? "已标记完成" : "已取消标记"); });
    document.getElementById("lvGo").addEventListener("click", function () { launchLevel(lv); });
  }

  function renderSprint(mins) {
    setActiveNav("home");
    const m = Number(mins) || 10;
    const due = DATA.flashcards.filter(function (c) { return STORE.isDue("fc:" + c.id); }).slice(0, m === 5 ? 5 : 8);
    const qs = STORE.getState().questions;
    const pickQ = DATA.problems.filter(function (p) { return qs[p.id] && qs[p.id].wrong; }).slice(0, 1);
    const recQ = pickQ.length ? pickQ[0] : shuffle(DATA.problems.filter(function (p) { return p.highFreq; }))[0];
    let html = '<section class="card hero-card stack"><div class="row-between"><a class="btn sm" href="#/">← 首页</a><span class="badge gold">' + m + ' 分钟碎片冲刺套餐</span></div>';
    html += '<p class="small muted">适合课间、食堂排队、睡前快速维持手感：</p>';
    html += '<div class="formula-card"><strong>1. 先刷 ' + due.length + ' 张到期闪卡（约 3 分钟）</strong><div class="row" style="margin-top:6px;"><a class="btn sm primary" href="#/cards">去刷到期卡</a><a class="btn sm gold" href="#/blitz">直接 8 秒盲测</a></div></div>';
    if (recQ) html += '<div class="formula-card"><strong>2. 精练 1 道高频/错题母题（约 ' + Math.max(4, m - 3) + ' 分钟）</strong><div class="small muted">' + recQ.id.toUpperCase() + " · " + esc(recQ.title) + '</div><a class="btn sm primary" style="margin-top:6px;width:fit-content;" href="#/q/' + recQ.id + '">立即做题 →</a></div>';
    html += "</section>";
    VIEW.innerHTML = html;
  }

  // ==========================================================
  // VIEW 11: GUIDE (#/guide) & SETTINGS (#/settings)
  // ==========================================================
  function renderGuide() {
    setActiveNav("guide");
    VIEW.innerHTML = '<section class="card md-content">' + md(DATA.guideMd) + "</section>";
  }

  function renderSettings() {
    setActiveNav("");
    const st = STORE.getState();
    const isSc = Boolean(window.CALC_SIDECAR);
    let html = '<section class="card stack"><div class="card-title"><span>外观主题</span></div>';
    html += '  <div class="row-between"><span>显示模式</span><select id="setTheme"><option value="auto"' + (st.theme === "auto" ? " selected" : "") + '>跟随系统</option><option value="light"' + (st.theme === "light" ? " selected" : "") + '>浅色（学术紫金）</option><option value="dark"' + (st.theme === "dark" ? " selected" : "") + ">深色（夜读护眼）</option></select></div>";
    html += "</section>";

    html += '<section class="card stack"><div class="card-title"><span>📱 多端同步中心（CALC1. 独立命名空间）</span></div>';
    html += '<div class="small muted">' + (isSc ? "当前运行在 <strong>" + (window.CALC_SIDECAR.mode === "lan" ? "局域网手机实时同步（端口 8790）" : "Antigravity 侧边栏插件（calculus-tongji-up）") + "</strong> 模式：进度已自动保存至共享 <code>user_data/state.json</code>。" : "当前为离线网页 / PWA 模式：进度保存在浏览器 <code>localStorage</code>（键前缀 <code>calcUp.v1.</code>）。通过 <code>CALC1.</code> 短同步码可无损迁移至手机/电脑/插件。") + "</div>";
    html += '<div class="row"><button class="btn primary" id="setGenCode">生成并复制 CALC1. 同步码</button>' + (isSc ? '<button class="btn" id="setPullNow">🔄 立即拉取服务端进度</button>' : "") + "</div>";
    html += '<textarea id="setBox" placeholder="粘贴 CALC1.xxx 短同步码或完整 JSON 到这里…"></textarea>';
    html += '<button class="btn ok" id="setImp">应用同步码 / JSON 恢复进度</button>';
    html += "</section>";

    html += '<section class="card stack"><div class="card-title"><span>JSON 完整备份与说明书</span></div>';
    html += '<div class="row"><button class="btn" id="setExpFile">导出 JSON</button><label class="btn" style="cursor:pointer;">导入 JSON<input type="file" id="setImpFile" accept=".json" style="display:none;"/></label><button class="btn bad" id="setReset">重置全部高数进度</button></div>';
    html += '<details><summary>📖 展开内置《使用说明书》</summary><div class="md-content" style="margin-top:8px;">' + md(DATA.manualMd) + "</div></details>";
    html += '<div class="small muted">' + esc(DATA.meta.textbook) + " · v" + esc(DATA.meta.version) + " · 端口 8768 / 8790 · 缓存 calc-up-v1.0</div>";
    html += "</section>";

    VIEW.innerHTML = html;
    document.getElementById("setTheme").addEventListener("change", function (e) { STORE.setTheme(e.target.value); applyTheme(e.target.value); showToast("已切换主题"); });
    document.getElementById("setGenCode").addEventListener("click", function () { const code = STORE.exportSyncCode(); document.getElementById("setBox").value = code; copyText(code); showToast("已生成 CALC1. 同步码（" + code.length + " 字符）"); });
    const pn = document.getElementById("setPullNow");
    if (pn) pn.addEventListener("click", function () { STORE.syncFromServer().then(function (ch) { if (ch) { applyTheme(STORE.getState().theme); renderSettings(); showToast("已拉取最新进度"); } else showToast("已是最新进度"); }); });
    document.getElementById("setImp").addEventListener("click", function () {
      const txt = document.getElementById("setBox").value.trim();
      if (!txt) { showToast("请先粘贴同步码或 JSON"); return; }
      try { STORE.importSyncCode(txt); applyTheme(STORE.getState().theme); showToast("进度合并成功！"); renderSettings(); }
      catch (err) { showToast("导入失败：" + err.message); }
    });
    document.getElementById("setExpFile").addEventListener("click", function () {
      const blob = new Blob([STORE.exportJson()], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = "calculus_up_progress_" + new Date().toISOString().slice(0, 10) + ".json";
      document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url);
      showToast("已导出 JSON");
    });
    document.getElementById("setImpFile").addEventListener("change", function (e) {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      const r = new FileReader();
      r.onload = function () { try { STORE.importJson(String(r.result)); applyTheme(STORE.getState().theme); renderSettings(); showToast("导入成功"); } catch (err) { showToast("失败：" + err.message); } };
      r.readAsText(f, "utf-8");
    });
    document.getElementById("setReset").addEventListener("click", function () {
      if (confirm("确定清空所有高数(上)学习进度吗？不影响 DIL 与 IAP 口试进度。")) {
        STORE.resetAll(); applyTheme("auto"); showToast("已重置"); location.hash = "#/";
      }
    });
  }

  // ==========================================================
  // ROUTER & BOOT
  // ==========================================================
  function showBootError(err) {
    if (!VIEW) return;
    VIEW.innerHTML = '<div class="card stack"><strong>页面脚本运行出错</strong><p class="small muted"><code>' + esc((err && err.message) || String(err)) + "</code></p></div>";
  }

  window.addEventListener("error", function (e) {
    if (document.getElementById("bootFallback")) showBootError((e && e.message) || "Script error");
  });

  function route() {
    try {
      runCleanups();
      const raw = (location.hash || "#/").replace(/^#/, "");
      const parts = raw.split("/").filter(Boolean);
      const head = parts[0] || "";
      if (!head) return renderHome();
      if (head === "chapter" && parts[1]) return renderChapter(parts[1]);
      if (head === "formulas") return renderFormulas();
      if (head === "methods") return renderMethods();
      if (head === "lab") return renderLab();
      if (head === "cards") return renderCards();
      if (head === "blitz") return renderBlitz();
      if (head === "bank") return renderBank();
      if (head === "q" && parts[1]) return renderQuestion(parts[1]);
      if (head === "mock") return renderMock();
      if (head === "level" && parts[1]) return renderLevelDetail(parts[1]);
      if (head === "sprint") return renderSprint(parts[1]);
      if (head === "guide") return renderGuide();
      if (head === "settings") return renderSettings();
      return renderHome();
    } catch (err) {
      showBootError(err);
    }
  }

  document.getElementById("themeToggle").addEventListener("click", function () {
    const cur = STORE.getState().theme;
    const isDark = cur === "dark" || (cur === "auto" && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
    const next = isDark ? "light" : "dark";
    STORE.setTheme(next);
    applyTheme(next);
    showToast(next === "dark" ? "已切换深色模式" : "已切换浅色模式");
  });

  applyTheme(STORE.getState().theme);
  window.addEventListener("hashchange", route);
  route();
  STORE.syncFromServer().then(function (ch) { if (ch) { applyTheme(STORE.getState().theme); route(); } });
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible" && window.CALC_SIDECAR) {
      STORE.syncFromServer().then(function (ch) { if (ch) { applyTheme(STORE.getState().theme); route(); showToast("已同步最新进度"); } });
    }
  });
  if ("serviceWorker" in navigator && location.protocol === "https:" && !window.CALC_SIDECAR) {
    navigator.serviceWorker.register("./sw.js").catch(function () {});
  }
})();
