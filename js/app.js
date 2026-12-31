// 同济版《高等数学（上册）》第 1–7 章深度思维研习站 v2.0 — Main SPA Controller
// Zero external dependencies, 100% file:// safe, hash routing.
// Isolated namespace: window.CALC_DATA / CALC_MATH / CALC_MD / CALC_STORE / CALC_PAD / CALC_WORKSHOP / CALC_LAB / CALC_SIDECAR
(function () {
  "use strict";

  const DATA = window.CALC_DATA;
  const MATH = window.CALC_MATH;
  const MD = window.CALC_MD;
  const STORE = window.CALC_STORE;
  const PAD = window.CALC_PAD;
  const EXPORTER = window.CALC_EXPORT;
  const WORKSHOP = window.CALC_WORKSHOP;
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

  let lastNonPrintHash = "#/";
  let activeCleanups = [];
  function registerCleanup(fn) { activeCleanups.push(fn); }
  function runCleanups() {
    while (activeCleanups.length) {
      const fn = activeCleanups.pop();
      try { fn(); } catch (e) {}
    }
    document.body.classList.remove("print-exam-mode", "print-overlay-mode");
    if (PAD && typeof PAD.closeFullscreen === "function") PAD.closeFullscreen();
    if (EXPORTER && typeof EXPORTER.closeModal === "function") EXPORTER.closeModal();
    if (EXPORTER && typeof EXPORTER.closePrintOverlay === "function") EXPORTER.closePrintOverlay();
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

  const SEARCH_ALIASES = {
    taylor: "泰勒",
    maclaurin: "麦克劳林",
    rolle: "罗尔",
    lagrange: "拉格朗日",
    cauchy: "柯西",
    lhospital: "洛必达",
    leibniz: "莱布尼茨",
    wallis: "华里士",
    bernoulli: "伯努利",
    ode: "微分方程",
    euler: "欧拉",
  };

  function matchesQuery(hayRaw, qRaw) {
    if (!qRaw || !qRaw.trim()) return true;
    const hay = String(hayRaw || "").toLowerCase();
    const tokens = qRaw.trim().toLowerCase().split(/\s+/);
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (!tok) continue;
      if (hay.indexOf(tok) !== -1) continue;
      const alias = SEARCH_ALIASES[tok];
      if (alias && hay.indexOf(alias) !== -1) continue;
      return false;
    }
    return true;
  }

  function isEditingInput() {
    const el = document.activeElement;
    if (!el) return false;
    const tag = el.tagName;
    return tag === "INPUT" || tag === "TEXTAREA";
  }

  function getChapter(id) { return DATA.chapters.find(function (c) { return c.id === id; }) || null; }
  function getProblem(id) { return DATA.problems.find(function (p) { return p.id === id; }) || null; }

  function stemLookup(padKey) {
    const m = String(padKey || "").match(/^q:(q\d+)$/);
    if (m) {
      const p = getProblem(m[1]);
      return p ? ("<strong>" + p.id.toUpperCase() + " · " + esc(p.title) + "</strong><div>" + md(p.stem) + "</div>") : "";
    }
    const mb = String(padKey || "").match(/^bz:(bz\d+)$/);
    if (mb) {
      const bz = DATA.workshop.blitzQuestions.find(function (x) { return x.id === mb[1]; });
      return bz ? mm(bz.prompt) : "";
    }
    return "";
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function countPracticedProblems() {
    const qs = STORE.getState().questions;
    return DATA.problems.filter(function (p) { return qs[p.id] && qs[p.id].attempts > 0; }).length;
  }

  function countWrongProblems() {
    const qs = STORE.getState().questions;
    return DATA.problems.filter(function (p) { return qs[p.id] && qs[p.id].wrong; }).length;
  }

  function countStarredFormulas() {
    const fs = STORE.getState().formulaStars;
    return DATA.formulas.filter(function (f) { return Boolean(fs[f.id]); }).length;
  }

  function countWorkshopDone() {
    const wd = STORE.getState().workshopDone || {};
    const all = DATA.workshop.firstMoves.concat(DATA.workshop.clinicCases);
    return {
      done: all.filter(function (x) { return Boolean(wd[x.id]); }).length,
      total: all.length,
    };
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

  // Reusable Formula Card renderer
  function renderFormulaCardHtml(f, maskedGlobal) {
    const st = STORE.getState();
    const isStar = Boolean(st.formulaStars[f.id]);
    const isMast = Boolean(st.formulaMastered[f.id]);
    const ch = getChapter(f.chapter);
    return (
      '<article class="formula-card' + (isStar ? " starred" : "") + '" data-fid="' + f.id + '">' +
      '  <div class="row-between">' +
      '    <div class="row"><span class="badge accent">' + (ch ? "Ch " + ch.num : f.chapter) + '</span><span class="badge">' + esc(f.group) + "</span>" + (f.highFreq ? '<span class="badge gold">重要高频</span>' : "") + "</div>" +
      '    <div class="row">' +
      '      <button type="button" class="star-btn' + (isMast ? " on" : "") + '" data-fmast="' + f.id + '">' + (isMast ? "✓ 已掌握" : "○ 未标记") + "</button>" +
      '      <button type="button" class="star-btn' + (isStar ? " on" : "") + '" data-fstar="' + f.id + '">' + (isStar ? "★ 已收藏" : "☆ 收藏") + "</button>" +
      '      <button type="button" class="btn sm" data-fcopy="' + f.id + '">复制</button>' +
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

  function launchLevel(lv) {
    const t = lv.target || {};
    if (lv.readType === "blitz") { location.hash = "#/blitz"; return; }
    if (lv.readType === "mock") { location.hash = "#/mock"; return; }
    if (lv.readType === "lab" && t.labMode) { labModeState = t.labMode; location.hash = "#/lab"; return; }
    if (t.workshopTab) { WORKSHOP.setTab(t.workshopTab); location.hash = "#/workshop"; return; }
    if (lv.readType === "formulas") {
      fState.chapter = t.chapter || "all";
      fState.group = t.group || "all";
      location.hash = "#/formulas";
      return;
    }
    if (t.qids && t.qids.length) { location.hash = "#/q/" + t.qids[0]; return; }
    location.hash = "#/workshop";
  }

  // ==========================================================
  // VIEW 1: HOME DASHBOARD (#/)
  // ==========================================================
  function renderHome() {
    setActiveNav("home");
    const st = STORE.getState();
    const lvDone = DATA.levels.filter(function (l) { return Boolean(st.levelsDone[l.id]); }).length;
    const pracCnt = countPracticedProblems();
    const ws = countWorkshopDone();
    const wrongCnt = countWrongProblems();
    const starCnt = countStarredFormulas();
    const lastMock = st.mockHistory[0] ? st.mockHistory[0].weightedPct.toFixed(0) + "%" : "—";
    const dims = computeDimProgress();

    let html = "";
    html += '<section class="card hero-card stack">';
    html += '  <div class="row-between">';
    html += '    <div><div class="badge gold">v2.4 · 同济《高等数学·上册》第 1–7 章（含微分方程）</div>';
    html += '    <h1 style="margin:6px 0 4px;font-size:18px;line-height:1.3;">从“被动看卡”升级为“手绘演算 + 跨章综合套卷”</h1>';
    html += '    <div class="small muted">' + DATA.problems.length + " 道经典母题 · 每题双模题解（简单速解 / Gemini 详细精讲）· 10 套套卷 · 全题目大草稿板 · " + DATA.formulas.length + " 公式</div></div>";
    html += "  </div>";
    html += '  <div class="row">';
    html += '    <a class="btn primary" id="homePrintPrimary" href="#/print/P1">🖨️ 两页标准打印卷（5套·100分）</a>';
    html += '    <a class="btn gold" href="#/bank">📚 ' + DATA.problems.length + ' 道母题精练</a>';
    html += '    <a class="btn" href="#/formulas">📐 公式全集</a>';
    html += '    <a class="btn" href="#/workshop">⚡ 推演工坊</a>';
    html += '    <a class="btn" href="#/lab">🔬 几何实验室</a>';
    html += "  </div>";
    html += "</section>";

    const stdExamsHome = DATA.standardExams || [];
    if (stdExamsHome.length) {
      html += '<section class="card stack" style="border:2px solid var(--accent);">';
      html += '  <div class="card-title"><span>🏛️ 两页标准期末打印卷（最高优先级 · 100分 · 24题 · 仿印刷 2 页 A4）</span><a class="btn sm primary" href="#/print/ALL">📦 全部5套(120题)</a></div>';
      html += '  <div class="small muted">手机/电脑均在应用内直接预览与打印，顶部固定「← 返回」键一键退回，绝不卡死在空白打印页。</div>';
      html += '  <div class="row">';
      stdExamsHome.forEach(function (ex) {
        html += '<a class="btn sm gold" href="#/print/' + ex.id + '">🖨️ ' + esc(ex.code) + "</a>";
      });
      html += '    <a class="btn sm" href="#/print/P1/ans">✅ 第1套答案</a>';
      html += "  </div>";
      html += "</section>";
    }

    const essenceSheets = DATA.mockSheets.filter(function (s) { return s.group === "essence"; });
    if (essenceSheets.length) {
      html += '<section class="card stack">';
      html += '  <div class="card-title"><span>🔥 5 套精华与重点综合套卷（50 道不重样跨章母题精选）</span><a class="small" href="#/mock">全部套卷 →</a></div>';
      html += '  <div class="grid-2">';
      essenceSheets.forEach(function (sh) {
        const cnt = sh.items.length + (sh.bonus ? 1 : 0);
        html += '<div class="formula-card suite-card essence">';
        html += '  <div class="row-between"><span class="badge gold">' + esc(sh.tag || "精华套卷") + '</span><span class="badge">' + cnt + " 题 · " + (sh.minutes || 100) + " min</span></div>";
        html += '  <div style="font-weight:700;font-size:13.5px;line-height:1.35;">' + esc(sh.name) + "</div>";
        html += '  <div class="small muted">' + mm(sh.highlights || sh.desc) + "</div>";
        html += '  <div class="row" style="margin-top:2px;">';
        html += '    <button type="button" class="btn sm gold" data-home-paper="' + sh.id + '">📄 整卷精刷</button>';
        html += '    <button type="button" class="btn sm primary" data-home-run="' + sh.id + '">⏱ 计时模考</button>';
        html += "  </div>";
        html += "</div>";
      });
      html += "  </div>";
      html += "</section>";
    }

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

    html += '<section class="grid-4">';
    html += '  <div class="stat-card"><span class="small muted">连续学习</span><span class="stat-num">' + STORE.getStreak() + ' <small class="small muted">天</small></span></div>';
    html += '  <div class="stat-card"><span class="small muted">母题进度</span><span class="stat-num">' + pracCnt + "/" + DATA.problems.length + "</span></div>";
    html += '  <div class="stat-card"><span class="small muted">工坊通关</span><span class="stat-num">' + ws.done + "/" + ws.total + "</span></div>";
    html += '  <div class="stat-card"><span class="small muted">收藏 / 错题 / 模考</span><span class="stat-num">' + starCnt + "·" + wrongCnt + ' <small class="small muted">' + lastMock + "</small></span></div>";
    html += "</section>";

    html += '<section class="card stack">';
    html += '  <div class="card-title"><span>四大数学能力维度进度</span><div class="row"><a class="btn sm" href="#/sprint/5">5m 冲刺</a><a class="btn sm" href="#/sprint/10">10m 冲刺</a><a class="btn sm primary" href="#/sprint/15">15m 冲刺</a></div></div>';
    html += '  <div class="grid-2">';
    ["concept", "compute", "model", "proof"].forEach(function (dim) {
      const d = dims[dim];
      html += '<div><div class="row-between small"><strong>' + DIM_SHORT[dim] + " · " + DIM_LABEL[dim] + '</strong><span class="muted">' + d.done + "/" + d.total + " 题</span></div>";
      html += '<div class="progress-track"><div class="progress-fill ' + dim + '" style="width:' + d.pct + '%"></div></div></div>';
    });
    html += "  </div>";
    html += "</section>";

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
    VIEW.querySelectorAll("[data-home-paper]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        startMockSession(btn.getAttribute("data-home-paper"), "self", "paper", true);
        location.hash = "#/mock";
      });
    });
    VIEW.querySelectorAll("[data-home-run]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        startMockSession(btn.getAttribute("data-home-run"), "self", "run", true);
        location.hash = "#/mock";
      });
    });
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
    html += '    <a class="btn gold" href="#/workshop">⚡ 推演工坊排雷</a>';
    html += '    <label class="toggle-label"><input type="checkbox" id="chMask"' + (mask ? " checked" : "") + "> 🙈 遮住公式自测</label>";
    html += "  </div>";
    html += "</section>";

    html += '<section class="card stack"><div class="card-title"><span>本章知识骨架</span></div><ul style="margin:0;padding-left:18px;">';
    ch.skeleton.forEach(function (s) { html += '<li class="small" style="margin:4px 0;">' + mm(s) + "</li>"; });
    html += "</ul></section>";

    html += '<section class="card stack"><div class="card-title"><span>本章最高频陷阱警示</span></div>';
    ch.traps.forEach(function (tr) { html += '<div class="pitfall-box small">' + mm(tr) + "</div>"; });
    html += "</section>";

    html += '<section class="card stack"><div class="card-title"><span>本章经典母题 (' + chProblems.length + ' 题 · 每题均含手绘草稿板)</span></div><div class="stack">';
    chProblems.forEach(function (p) {
      const qRec = STORE.getState().questions[p.id];
      html += '<div class="q-list-item">';
      html += '  <div class="row-between"><span class="row"><span class="badge accent">' + p.id.toUpperCase() + '</span><span class="badge ' + p.dim + '">' + DIM_LABEL[p.dim] + '</span><span class="badge">' + esc(p.difficulty) + "</span></span>" + (qRec ? '<span class="badge ' + (qRec.wrong ? "bad" : "ok") + '">' + (qRec.wrong ? "错题" : qRec.bestScore + "%") + "</span>" : "") + "</div>";
      html += '  <a class="q-title" href="#/q/' + p.id + '" style="color:var(--text);">' + esc(p.title) + "</a>";
      html += '  <div class="small muted">' + mm(p.stem.slice(0, 100)) + (p.stem.length > 100 ? "…" : "") + "</div>";
      html += MD.dualSolHtml("ch:" + p.id, p.simpleSolution || p.solution, p.detailedSolution || p.solution, { initialMode: "none", compact: true });
      html += PAD.inlineHtml("q:" + p.id, { open: false });
      html += "</div>";
    });
    html += "</div></section>";

    html += '<section class="card stack"><div class="card-title"><span>本章核心公式全集 (' + chFormulas.length + " 条)</span></div>";
    chFormulas.forEach(function (f) { html += renderFormulaCardHtml(f, mask); });
    html += "</section>";

    VIEW.innerHTML = html;
    bindFormulaCardActions(VIEW);
    MD.bindDualSol(VIEW);
    PAD.bind(VIEW, stemLookup);
    document.getElementById("chGoLab").addEventListener("click", function () { labModeState = ch.labMode; location.hash = "#/lab"; });
    document.getElementById("chMask").addEventListener("change", function (e) { STORE.setPref("maskFormulas", e.target.checked); renderChapter(chId); });
  }

  // ==========================================================
  // VIEW 3: FORMULA COMPENDIUM (#/formulas) — Persistent IME-Safe Search
  // ==========================================================
  let fState = { chapter: "all", group: "all", starOnly: false, hfOnly: false, q: "" };
  const FORMULA_CHIPS = ["二次根式", "等价", "泰勒", "麦克劳林", "莱布尼茨", "分部", "变上限", "华里士", "旋转体", "特解"];

  function renderFormulas() {
    setActiveNav("formulas");
    const mask = Boolean(STORE.getState().uiPrefs.maskFormulas);

    let html = '<section class="card stack">';
    html += '  <div class="card-title"><span>同济上册 · 公式全集与应用图谱</span><span class="badge accent" id="fCountBadge"></span></div>';
    html += '  <div class="filter-bar">';
    html += '    <select id="fCh"><option value="all">全部章节 (Ch 1–7)</option>';
    DATA.chapters.forEach(function (c) {
      html += '<option value="' + c.id + '"' + (fState.chapter === c.id ? " selected" : "") + ">Ch " + c.num + " · " + esc(c.short) + "</option>";
    });
    html += "    </select>";
    html += '    <select id="fGrp"></select>';
    html += "  </div>";
    html += '  <div class="search-box">';
    html += '    <span class="search-ico" aria-hidden="true">🔍</span>';
    html += '    <input type="text" id="fSearch" class="search-input" inputmode="search" enterkeyhint="search" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="输入中文/拼音词/LaTeX 搜索（如：泰勒 / 等价 / arctan / wallis / 特解）…" value="' + esc(fState.q) + '" />';
    html += '    <button type="button" id="fSearchClear" class="search-clear"' + (fState.q ? "" : " hidden") + ">✕ 清空</button>";
    html += "  </div>";
    html += '  <div class="chip-row">';
    FORMULA_CHIPS.forEach(function (kw) {
      html += '<button type="button" class="q-chip' + (fState.q.trim() === kw ? " active" : "") + '" data-fchip="' + esc(kw) + '">' + esc(kw) + "</button>";
    });
    html += "  </div>";
    html += '  <div class="row">';
    html += '    <label class="toggle-label"><input type="checkbox" id="fMask"' + (mask ? " checked" : "") + "> <strong>🙈 遮住公式默写自测</strong></label>";
    html += '    <label class="toggle-label"><input type="checkbox" id="fStar"' + (fState.starOnly ? " checked" : "") + "> ⭐ 仅看收藏薄弱</label>";
    html += '    <label class="toggle-label"><input type="checkbox" id="fHf"' + (fState.hfOnly ? " checked" : "") + "> 🔥 仅看重要高频公式</label>";
    html += "  </div>";
    html += "</section>";
    html += '<div id="fResults" class="stack"></div>';

    VIEW.innerHTML = html;

    const grpSel = document.getElementById("fGrp");
    const sInp = document.getElementById("fSearch");
    const sClear = document.getElementById("fSearchClear");
    const badgeEl = document.getElementById("fCountBadge");
    const resEl = document.getElementById("fResults");

    function syncFormulaGroups() {
      const groupsForCh = Array.from(new Set(
        DATA.formulas
          .filter(function (f) { return fState.chapter === "all" || f.chapter === fState.chapter; })
          .map(function (f) { return f.group; })
      ));
      if (fState.group !== "all" && groupsForCh.indexOf(fState.group) === -1) fState.group = "all";
      let oh = '<option value="all">全部分组</option>';
      groupsForCh.forEach(function (g) {
        oh += '<option value="' + esc(g) + '"' + (fState.group === g ? " selected" : "") + ">" + esc(g) + "</option>";
      });
      grpSel.innerHTML = oh;
    }

    function updateFormulaResults() {
      const st = STORE.getState();
      const maskNow = Boolean(st.uiPrefs.maskFormulas);
      const list = DATA.formulas.filter(function (f) {
        if (fState.chapter !== "all" && f.chapter !== fState.chapter) return false;
        if (fState.group !== "all" && f.group !== fState.group) return false;
        if (fState.starOnly && !st.formulaStars[f.id]) return false;
        if (fState.hfOnly && !f.highFreq) return false;
        const hay = f.id + " " + f.name + " " + f.group + " " + f.latex + " " + f.application + " " + f.pitfall + " " + f.conditions;
        return matchesQuery(hay, fState.q);
      });
      badgeEl.textContent = list.length + " / " + DATA.formulas.length + " 条";
      sClear.hidden = !fState.q;
      VIEW.querySelectorAll("[data-fchip]").forEach(function (chip) {
        chip.classList.toggle("active", fState.q.trim() === chip.getAttribute("data-fchip"));
      });
      if (!list.length) {
        resEl.innerHTML = '<div class="card empty-state">没有匹配的公式，请换个关键词或点「清空」。</div>';
      } else {
        let out = "";
        list.forEach(function (f) { out += renderFormulaCardHtml(f, maskNow); });
        resEl.innerHTML = out;
        bindFormulaCardActions(resEl);
      }
    }

    syncFormulaGroups();
    updateFormulaResults();

    document.getElementById("fCh").addEventListener("change", function (e) {
      fState.chapter = e.target.value;
      fState.group = "all";
      syncFormulaGroups();
      updateFormulaResults();
    });
    grpSel.addEventListener("change", function (e) { fState.group = e.target.value; updateFormulaResults(); });
    document.getElementById("fStar").addEventListener("change", function (e) { fState.starOnly = e.target.checked; updateFormulaResults(); });
    document.getElementById("fHf").addEventListener("change", function (e) { fState.hfOnly = e.target.checked; updateFormulaResults(); });
    document.getElementById("fMask").addEventListener("change", function (e) { STORE.setPref("maskFormulas", e.target.checked); updateFormulaResults(); });

    let fComposing = false;
    sInp.addEventListener("compositionstart", function () { fComposing = true; });
    sInp.addEventListener("compositionend", function () {
      fComposing = false;
      fState.q = sInp.value;
      updateFormulaResults();
    });
    sInp.addEventListener("input", function (e) {
      fState.q = sInp.value;
      if (!fComposing && !e.isComposing) updateFormulaResults();
    });
    sInp.addEventListener("keydown", function (e) {
      e.stopPropagation();
      if (e.key === "Escape" && sInp.value) {
        e.preventDefault();
        sInp.value = "";
        fState.q = "";
        updateFormulaResults();
      }
    });
    sClear.addEventListener("click", function () {
      sInp.value = "";
      fState.q = "";
      updateFormulaResults();
      sInp.focus();
    });
    VIEW.querySelectorAll("[data-fchip]").forEach(function (chip) {
      chip.addEventListener("click", function () {
        const kw = chip.getAttribute("data-fchip");
        const next = fState.q.trim() === kw ? "" : kw;
        fState.q = next;
        sInp.value = next;
        updateFormulaResults();
      });
    });
  }

  // ==========================================================
  // VIEW 4: PROBLEM-SOLVING DECISION TREES (#/methods)
  // ==========================================================
  function renderMethods() {
    setActiveNav("methods");
    let html = '<section class="card hero-card stack"><div class="card-title"><span>看到什么 → 想到什么：8 大破题决策树</span><span class="badge gold">深层条件反射</span></div><div class="small muted">考场卡壳往往不是不会算，而是第一步选错了方向。每棵树均直连对应经典母题与推演工坊。</div></section>';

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
  // VIEW 5: 推演工坊 (#/workshop) — Replaces Flashcards!
  // ==========================================================
  function renderWorkshop() {
    setActiveNav("workshop");
    WORKSHOP.render(VIEW, DATA, STORE);
  }

  // ==========================================================
  // VIEW 6: INTERACTIVE SVG CALCULUS LAB (#/lab)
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
  // VIEW 7: OBJECTIVE 4-CHOICE BLITZ (#/blitz)
  // ==========================================================
  let bState = null;

  function startBlitz(customItems) {
    const items = customItems ? shuffle(customItems) : shuffle(DATA.workshop.blitzQuestions).slice(0, 15);
    bState = { items: items, idx: 0, picked: null, right: 0, missed: [], done: false };
    renderBlitz();
  }

  function renderBlitz() {
    setActiveNav("blitz");
    const allBz = DATA.workshop.blitzQuestions;
    if (!bState) {
      let html = '<section class="card hero-card stack">';
      html += '  <div class="card-title"><span>⚡ 客观四选一快斩盲测（' + allBz.length + ' 题库）</span><span class="badge gold">12s 自动判分 · 达标 ≥ 13/15</span></div>';
      html += '  <p class="small muted">告别被动翻卡！直接从 4 个干扰项中秒选正解，每题即时自动判分并附带易错解析与草稿板。</p>';
      html += '  <div class="row">';
      html += '    <button class="btn primary" id="bzStartAll">开始全册 15 题快斩</button>';
      html += '    <select id="bzCh"><option value="ch1">专项 Ch 1 极限</option><option value="ch2">专项 Ch 2 导数</option><option value="ch3">专项 Ch 3 中值/泰勒</option><option value="ch4">专项 Ch 4 不定积分</option><option value="ch5">专项 Ch 5 定积分</option><option value="ch6">专项 Ch 6 应用</option><option value="ch7" selected>专项 Ch 7 微分方程</option></select>';
      html += '    <button class="btn gold" id="bzStartCh">开始本章快斩</button>';
      html += "  </div>";
      html += "</section>";
      VIEW.innerHTML = html;
      document.getElementById("bzStartAll").addEventListener("click", function () { startBlitz(null); });
      document.getElementById("bzStartCh").addEventListener("click", function () {
        const ch = document.getElementById("bzCh").value;
        startBlitz(allBz.filter(function (c) { return c.chapter === ch; }));
      });
      return;
    }

    if (bState.done) {
      const total = bState.items.length;
      const pass = bState.right >= Math.ceil(total * 0.85);
      let html = '<section class="card stack">';
      html += '  <div class="score-banner"><div><div class="small muted">快斩盲测成绩</div><strong style="font-size:24px;">' + bState.right + " / " + total + '</strong></div><span class="badge ' + (pass ? "ok" : "warn") + '">' + (pass ? "🎉 通关！反应速度达标" : "再冲一轮消灭盲点") + "</span></div>";
      html += '  <div class="row">';
      if (pass && total >= 15) html += '<button class="btn ok" id="bzMarkLv">✓ 标记关 20 已完成</button>';
      if (bState.missed.length) html += '<button class="btn warn" id="bzRetryMissed">🔁 仅重测错题 (' + bState.missed.length + ")</button>";
      html += '    <button class="btn primary" id="bzRestart">再来一轮全册快斩</button>';
      html += "  </div>";
      if (bState.missed.length) {
        html += '<div class="stack"><div class="stage-heading">本轮错题解析（简单 / 详细双模）</div>';
        bState.missed.forEach(function (c) {
          html += '<div class="formula-card"><div class="small"><strong>问：</strong>' + mm(c.prompt) + '</div><div class="small" style="color:var(--ok);"><strong>正解：</strong>' + mm(c.options[c.answer]) + "</div>" + MD.dualSolHtml("bzm:" + c.id, c.simpleSolution || c.note, c.detailedSolution || c.note, { initialMode: "simple", compact: true, allowCollapse: false }) + "</div>";
        });
        html += "</div>";
      }
      html += "</section>";
      VIEW.innerHTML = html;
      MD.bindDualSol(VIEW);
      const ml = document.getElementById("bzMarkLv");
      if (ml) ml.addEventListener("click", function () { STORE.toggleLevel("l20", true); ml.disabled = true; ml.textContent = "已标记关 20 ✓"; showToast("关 20 已完成！"); });
      const rm = document.getElementById("bzRetryMissed");
      if (rm) rm.addEventListener("click", function () { startBlitz(bState.missed); });
      document.getElementById("bzRestart").addEventListener("click", function () { startBlitz(null); });
      return;
    }

    const q = bState.items[bState.idx];
    const letters = ["A", "B", "C", "D"];
    let html = '<section class="card stack">';
    html += '  <div class="row-between"><span class="badge accent">第 ' + (bState.idx + 1) + " / " + bState.items.length + ' · Ch ' + q.chapter.replace("ch", "") + '</span><span id="bzClock" class="countdown-ring">12s</span></div>';
    html += '  <div style="font-size:16px;font-weight:700;line-height:1.5;">' + mm(q.prompt) + "</div>";
    html += '  <div class="stack">';
    q.options.forEach(function (opt, i) {
      let cls = "ws-opt";
      if (bState.picked !== null) {
        if (i === q.answer) cls += " correct";
        else if (i === bState.picked) cls += " wrong";
      }
      html += '<button type="button" class="' + cls + '" data-bzopt="' + i + '"' + (bState.picked !== null ? " disabled" : "") + '><span class="ws-letter">' + letters[i] + '</span><span class="ws-opt-txt">' + mm(opt) + "</span></button>";
    });
    html += "  </div>";
    if (bState.picked !== null) {
      const ok = bState.picked === q.answer;
      html += '<div class="' + (ok ? "hint-box" : "pitfall-box") + ' small"><strong>' + (ok ? "✅ 秒对！" : bState.picked === -1 ? "⏱ 超时！" : "✗ 选错了！") + "</strong> 正确答案：" + mm(q.options[q.answer]) + "</div>";
      html += MD.dualSolHtml("bz:" + q.id, q.simpleSolution || q.note, q.detailedSolution || q.note, { initialMode: "simple", compact: true, allowCollapse: false });
      html += '<button class="btn primary block" id="bzNext">' + (bState.idx + 1 >= bState.items.length ? "查看成绩单 →" : "下一题 →") + "</button>";
    }
    html += PAD.inlineHtml("bz:" + q.id, { open: false });
    html += "</section>";

    VIEW.innerHTML = html;
    MD.bindDualSol(VIEW);
    PAD.bind(VIEW, stemLookup);

    VIEW.querySelectorAll("[data-bzopt]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (bState.picked !== null) return;
        const pick = Number(btn.getAttribute("data-bzopt"));
        bState.picked = pick;
        if (pick === q.answer) bState.right++;
        else bState.missed.push(q);
        renderBlitz();
      });
    });
    const nx = document.getElementById("bzNext");
    if (nx) nx.addEventListener("click", function () {
      bState.idx++;
      bState.picked = null;
      if (bState.idx >= bState.items.length) bState.done = true;
      renderBlitz();
    });

    if (bState.picked === null) {
      let left = 12;
      const cl = document.getElementById("bzClock");
      const iv = setInterval(function () {
        left--;
        if (cl) {
          cl.textContent = Math.max(0, left) + "s";
          cl.classList.toggle("warn", left <= 5 && left > 2);
          cl.classList.toggle("urgent", left <= 2);
        }
        if (left <= 0) {
          clearInterval(iv);
          bState.picked = -1;
          bState.missed.push(q);
          renderBlitz();
        }
      }, 1000);
      registerCleanup(function () { clearInterval(iv); });
    }
  }

  // ==========================================================
  // VIEW 8: PROBLEM BANK (#/bank — 108 problems!) — Persistent IME-Safe Search
  // ==========================================================
  let bkState = { chapter: "all", dim: "all", filter: "all", q: "", expand: "none" };
  const BANK_CHIPS = ["泰勒", "中值", "分部", "变限", "旋转", "常系数", "积分方程"];

  function renderBank() {
    setActiveNav("bank");

    let html = '<section class="card stack">';
    html += '  <div class="card-title"><span>经典母题深度精练库（每题均配大草稿板 &amp; 简单/详细双解）</span><span class="badge accent" id="bkCountBadge"></span></div>';
    html += '  <div class="filter-bar">';
    html += '    <select id="bkCh"><option value="all">全部章节 (Ch 1–7)</option>';
    DATA.chapters.forEach(function (c) { html += '<option value="' + c.id + '"' + (bkState.chapter === c.id ? " selected" : "") + ">Ch " + c.num + " · " + esc(c.short) + "</option>"; });
    html += "    </select>";
    html += '    <select id="bkDim"><option value="all">全部维度</option>';
    ["concept", "compute", "model", "proof"].forEach(function (d) { html += '<option value="' + d + '"' + (bkState.dim === d ? " selected" : "") + ">" + DIM_LABEL[d] + "</option>"; });
    html += "    </select>";
    html += '    <select id="bkFlt"><option value="all"' + (bkState.filter === "all" ? " selected" : "") + '>全部题</option><option value="todo"' + (bkState.filter === "todo" ? " selected" : "") + '>○ 仅看未练</option><option value="hf"' + (bkState.filter === "hf" ? " selected" : "") + '>🔥 高频必考</option><option value="wrong"' + (bkState.filter === "wrong" ? " selected" : "") + ">❗ 错题本</option></select>";
    html += "  </div>";
    html += '  <div class="search-box">';
    html += '    <span class="search-ico" aria-hidden="true">🔍</span>';
    html += '    <input type="text" id="bkQ" class="search-input" inputmode="search" enterkeyhint="search" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="输入题号 / 题型 / 中文关键词（如：罗尔 / 变限 / q108 / ode）…" value="' + esc(bkState.q) + '" />';
    html += '    <button type="button" id="bkQClear" class="search-clear"' + (bkState.q ? "" : " hidden") + ">✕ 清空</button>";
    html += "  </div>";
    html += '  <div class="chip-row">';
    BANK_CHIPS.forEach(function (kw) {
      html += '<button type="button" class="q-chip' + (bkState.q.trim() === kw ? " active" : "") + '" data-bkchip="' + esc(kw) + '">' + esc(kw) + "</button>";
    });
    html += "  </div>";
    html += '  <div class="dsol-bulk-bar">';
    html += '    <span class="small muted">批量题解：</span>';
    html += '    <button type="button" class="btn sm' + (bkState.expand === "none" ? " active-mode" : "") + '" data-bkexp="none">默认收起</button>';
    html += '    <button type="button" class="btn sm' + (bkState.expand === "simple" ? " active-mode" : "") + '" data-bkexp="simple">⚡ 全部展开简单解</button>';
    html += '    <button type="button" class="btn sm' + (bkState.expand === "detailed" ? " active-mode" : "") + '" data-bkexp="detailed">✨ 全部展开详细解</button>';
    html += "  </div>";
    html += "</section>";
    html += '<div id="bkResults" class="stack"></div>';

    VIEW.innerHTML = html;

    const qi = document.getElementById("bkQ");
    const qClear = document.getElementById("bkQClear");
    const badgeEl = document.getElementById("bkCountBadge");
    const resEl = document.getElementById("bkResults");

    function updateBankResults() {
      const qs = STORE.getState().questions;
      const list = DATA.problems.filter(function (p) {
        if (bkState.chapter !== "all" && p.chapter !== bkState.chapter) return false;
        if (bkState.dim !== "all" && p.dim !== bkState.dim) return false;
        if (bkState.filter === "hf" && !p.highFreq) return false;
        if (bkState.filter === "wrong" && !(qs[p.id] && qs[p.id].wrong)) return false;
        if (bkState.filter === "todo" && (qs[p.id] && qs[p.id].attempts > 0)) return false;
        const hay = p.id + " " + p.title + " " + p.category + " " + p.stem + " " + p.signal;
        return matchesQuery(hay, bkState.q);
      });

      badgeEl.textContent = list.length + " / " + DATA.problems.length + " 题";
      qClear.hidden = !bkState.q;
      VIEW.querySelectorAll("[data-bkchip]").forEach(function (chip) {
        chip.classList.toggle("active", bkState.q.trim() === chip.getAttribute("data-bkchip"));
      });

      if (!list.length) {
        resEl.innerHTML = '<div class="card empty-state">当前筛选暂无题目，请换个关键词或点「清空」。</div>';
      } else {
        let out = "";
        list.forEach(function (p) {
          const rec = qs[p.id];
          out += '<div class="q-list-item">';
          out += '  <div class="row-between"><span class="row"><span class="badge accent">' + p.id.toUpperCase() + '</span><span class="badge ' + p.dim + '">' + DIM_LABEL[p.dim] + '</span><span class="badge">' + esc(p.difficulty) + "</span>" + (p.highFreq ? '<span class="badge gold">高频</span>' : "") + "</span>";
          out += rec ? '<span class="badge ' + (rec.wrong ? "bad" : "ok") + '">' + (rec.wrong ? "错题 · " : "已练 · ") + rec.bestScore + "%</span>" : '<span class="small muted">未练</span>';
          out += "  </div>";
          out += '  <a class="q-title" href="#/q/' + p.id + '" style="color:var(--text);">' + esc(p.title) + "</a>";
          out += '  <div class="small muted">' + mm(p.stem.slice(0, 120)) + (p.stem.length > 120 ? "…" : "") + "</div>";
          out += '  <div class="row"><a class="btn sm primary" href="#/q/' + p.id + '">进入深度精练 →</a></div>';
          out += MD.dualSolHtml("bk:" + p.id, p.simpleSolution || p.solution, p.detailedSolution || p.solution, { initialMode: bkState.expand, compact: true });
          out += PAD.inlineHtml("q:" + p.id, { open: false });
          out += "</div>";
        });
        resEl.innerHTML = out;
        MD.bindDualSol(resEl);
        PAD.bind(resEl, stemLookup);
      }
    }

    updateBankResults();

    document.getElementById("bkCh").addEventListener("change", function (e) { bkState.chapter = e.target.value; updateBankResults(); });
    document.getElementById("bkDim").addEventListener("change", function (e) { bkState.dim = e.target.value; updateBankResults(); });
    document.getElementById("bkFlt").addEventListener("change", function (e) { bkState.filter = e.target.value; updateBankResults(); });
    VIEW.querySelectorAll("[data-bkexp]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        bkState.expand = btn.getAttribute("data-bkexp");
        VIEW.querySelectorAll("[data-bkexp]").forEach(function (b) {
          b.classList.toggle("active-mode", b.getAttribute("data-bkexp") === bkState.expand);
        });
        updateBankResults();
      });
    });

    let bkComposing = false;
    qi.addEventListener("compositionstart", function () { bkComposing = true; });
    qi.addEventListener("compositionend", function () {
      bkComposing = false;
      bkState.q = qi.value;
      updateBankResults();
    });
    qi.addEventListener("input", function (e) {
      bkState.q = qi.value;
      if (!bkComposing && !e.isComposing) updateBankResults();
    });
    qi.addEventListener("keydown", function (e) {
      e.stopPropagation();
      if (e.key === "Escape" && qi.value) {
        e.preventDefault();
        qi.value = "";
        bkState.q = "";
        updateBankResults();
      }
    });
    qClear.addEventListener("click", function () {
      qi.value = "";
      bkState.q = "";
      updateBankResults();
      qi.focus();
    });
    VIEW.querySelectorAll("[data-bkchip]").forEach(function (chip) {
      chip.addEventListener("click", function () {
        const kw = chip.getAttribute("data-bkchip");
        const next = bkState.q.trim() === kw ? "" : kw;
        bkState.q = next;
        qi.value = next;
        updateBankResults();
      });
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
    html += '    <a class="btn sm" href="#/bank">← 母题库 (' + DATA.problems.length + " 题)</a>";
    html += '    <div class="row"><span id="qClock" class="countdown-ring">' + fmtTime(p.minutes * 60) + '</span><button class="btn sm" id="qTimerToggle">开始计时</button></div>';
    html += "  </div>";
    html += '  <div class="row"><span class="badge accent">' + p.id.toUpperCase() + '</span><span class="badge">' + (ch ? "Ch " + ch.num + " · " + esc(ch.short) : "") + '</span><span class="badge ' + p.dim + '">' + DIM_LABEL[p.dim] + '</span><span class="badge">' + esc(p.difficulty) + '</span><span class="badge">' + p.minutes + " min</span>" + (rec && rec.wrong ? '<span class="badge bad">错题本中</span>' : "") + "</div>";
    html += '  <h1 style="margin:2px 0;font-size:17px;">' + esc(p.title) + "</h1>";
    html += '  <div style="font-size:14.5px;line-height:1.65;">' + md(p.stem) + "</div>";
    html += "</section>";

    // Spacious Scratchpad OPEN BY DEFAULT on every single problem!
    html += '<section class="card">' + PAD.inlineHtml("q:" + p.id, { open: true, title: "超大演算草稿板（可无限加长 / 全屏带题干演算）" }) + "</section>";

    // Progressive 3-Step Hints
    html += '<section class="card stack">';
    html += '  <div class="card-title"><span>🧠 深度思考与 3 步渐进提示（卡住再点一步）</span><span class="row"><button class="btn sm primary" id="qNextHint">💡 展开第 1 步提示</button></span></div>';
    html += '  <div class="signal-box small"><strong>题眼信号：</strong>' + mm(p.signal) + "</div>";
    html += '  <div id="qHintsArea" class="stack"></div>';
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

    html += '<section class="card stack">';
    html += MD.dualSolHtml("q:" + p.id, p.simpleSolution || p.solution, p.detailedSolution || p.solution, { initialMode: "none", label: "📖 Gemini 双模题解（按需一键切换）" });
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
    MD.bindDualSol(VIEW);
    PAD.bind(VIEW, stemLookup);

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
  // VIEW 9: MOCK EXAM (#/mock — 10 Suites: S1-S5 Essence + Sheet A-E)
  // ==========================================================
  let mockState = null;

  function buildStratifiedEssenceItems() {
    function pickFrom(filterFn, count, usedSet) {
      const pool = shuffle(DATA.problems.filter(function (p) { return !usedSet.has(p.id) && filterFn(p); }));
      const chosen = [];
      for (let i = 0; i < pool.length && chosen.length < count; i++) {
        usedSet.add(pool[i].id);
        chosen.push(pool[i]);
      }
      return chosen;
    }
    const used = new Set();
    const picks = [].concat(
      pickFrom(function (p) { return p.chapter === "ch1" && (p.highFreq || p.difficulty === "★★★"); }, 2, used),
      pickFrom(function (p) { return (p.chapter === "ch2" || p.chapter === "ch3") && p.dim === "proof"; }, 1, used),
      pickFrom(function (p) { return (p.chapter === "ch2" || p.chapter === "ch3") && (p.highFreq || p.difficulty === "★★★"); }, 1, used),
      pickFrom(function (p) { return (p.chapter === "ch4" || p.chapter === "ch5") && (p.highFreq || p.difficulty === "★★★"); }, 2, used),
      pickFrom(function (p) { return p.chapter === "ch6" && p.dim === "model"; }, 1, used),
      pickFrom(function (p) { return p.chapter === "ch7" && (p.highFreq || p.difficulty === "★★★"); }, 2, used)
    );
    if (picks.length < 9) {
      picks.push.apply(picks, pickFrom(function (p) { return Boolean(p.highFreq); }, 9 - picks.length, used));
    }
    return picks.map(function (p) { return { qid: p.id, dim: p.dim, text: p.title }; });
  }

  function startMockSession(sheetId, mode, viewPhase, skipRender) {
    let items = [];
    let sheetName = "";
    let hasBonus = false;
    if (sheetId === "SMART_ESSENCE") {
      items = buildStratifiedEssenceItems();
      sheetName = "智能精华综合卷 (9 题 · 七章黄金配比)";
    } else if (sheetId === "RAND") {
      items = shuffle(DATA.problems).slice(0, 8).map(function (p) { return { qid: p.id, dim: p.dim, text: p.title }; });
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
      hasBonus = Boolean(sh.bonus);
      sheetName = sh.name;
    }
    mockState = {
      recordId: "m_" + Date.now() + "_" + Math.floor(Math.random() * 1000),
      sheetId: sheetId,
      sheetName: sheetName,
      hasBonus: hasBonus,
      mode: mode || "self",
      phase: viewPhase === "paper" ? "paper" : "run",
      idx: 0,
      items: items,
      checkedMap: {},
      elapsed: {},
      paperSec: 0,
      paused: false,
      saved: false,
      notes: "",
    };
    if (!skipRender) renderMock();
  }

  function renderSuiteCardHtml(sh, isEssence) {
    const allItems = sh.items.concat(sh.bonus ? [sh.bonus] : []);
    let h = '<div class="formula-card' + (isEssence ? " suite-card essence" : "") + '">';
    h += '  <div class="row-between">';
    h += '    <div class="row"><span class="badge ' + (isEssence ? "gold" : "accent") + '">' + esc(sh.tag || (isEssence ? "精华套卷" : "专项卷")) + '</span><span class="badge">' + allItems.length + " 题 · " + (sh.minutes || 90) + " min</span></div>";
    h += '    <div class="row">';
    h += '      <button type="button" class="btn sm ' + (isEssence ? "gold" : "") + '" data-sheet-paper="' + sh.id + '">📄 整卷同屏精刷</button>';
    h += '      <button type="button" class="btn sm primary" data-sheet="' + sh.id + '">⏱ 逐题计时模考</button>';
    h += '      <button type="button" class="btn sm" data-sheet-export="' + sh.id + '">📤 导出图/文档</button>';
    h += "    </div>";
    h += "  </div>";
    h += '  <div style="font-weight:700;font-size:14px;">' + esc(sh.name) + "</div>";
    h += '  <div class="small muted">' + mm(sh.desc) + "</div>";
    if (sh.highlights) h += '  <div class="signal-box small">' + mm(sh.highlights) + "</div>";
    h += '  <details><summary class="small">📋 预览本卷全部 ' + allItems.length + " 道题目构成</summary><div class=\"suite-preview-list\">";
    allItems.forEach(function (it, i) {
      const p = getProblem(it.qid);
      const ch = p ? getChapter(p.chapter) : null;
      const isBonus = Boolean(sh.bonus && i === allItems.length - 1);
      h += '<div class="suite-preview-row">';
      h += '  <span class="row"><span class="badge">' + (isBonus ? "加试" : (i + 1)) + '</span><a href="#/q/' + it.qid + '" style="font-weight:600;color:var(--text);">' + it.qid.toUpperCase() + " · " + mm(it.text) + "</a></span>";
      h += '  <span class="row">' + (ch ? '<span class="badge accent">Ch ' + ch.num + "</span>" : "") + (p ? '<span class="badge">' + esc(p.difficulty) + "</span>" : "") + "</span>";
      h += "</div>";
    });
    h += "  </div></details>";
    h += "</div>";
    return h;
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
      const essenceSheets = DATA.mockSheets.filter(function (s) { return s.group === "essence"; });
      const stdSheets = DATA.mockSheets.filter(function (s) { return s.group !== "essence"; });

      let html = '<section class="card hero-card stack">';
      html += '  <div class="card-title"><span>期末精华套卷与全真模考（共 ' + DATA.mockSheets.length + ' 套）</span><span class="badge gold">整卷精刷 / 逐题计时双模式</span></div>';
      html += '  <div class="row">';
      html += '    <label class="toggle-label"><input type="radio" name="mockRole" value="self" checked/> 闭卷自测（考后强制采分点核对）</label>';
      html += '    <label class="toggle-label"><input type="radio" name="mockRole" value="review"/> 开卷精研（逐题模式同步显示题眼与题解）</label>';
      html += "  </div>";
      html += '  <div class="grid-3">';
      html += '    <button class="btn gold" id="mSmartEssence">🌟 智能抽精华综合卷 (9题)</button>';
      html += '    <button class="btn" id="mRand">🎲 全库随机组卷 (8题)</button>';
      html += '    <button class="btn warn" id="mWrong">❗ 错题专项重考</button>';
      html += "  </div>";
      html += '  <button type="button" class="btn sm" id="mExportBundle">专题卡片版合并导出（次选：PNG / PDF / Word / MD）</button>';
      html += "</section>";

      const stdExams = DATA.standardExams || [];
      if (stdExams.length) {
        html += '<section class="card stack" style="border:1.5px solid var(--text);">';
        html += '  <div class="card-title"><span>🏛️ 高校标准期末印刷试卷（100 分 · 24 题 · 仿印刷 2 页 A4，共 ' + stdExams.length + ' 套）</span><button type="button" class="btn sm primary" id="mStdExportAll">📦 导出 5 套全集 (120题 · PDF/Word/照片)</button></div>';
        html += '  <div class="small muted">1:1 大学期末考试版式：卷头评分表 + 一、单选(8×3=24分) + 二、填空(6×3=18分) + 三、计算(8×6=48分) + 四、证明(2×5=10分)，含独立参考答案。</div>';
        html += '  <div class="grid-2">';
        stdExams.forEach(function (ex) {
          html += '<div class="formula-card" style="background:var(--surface-2);">';
          html += '  <div class="row-between"><strong>' + esc(ex.code) + " · " + esc(ex.shortTitle) + '</strong><span class="badge">100分 · 24题 · 2页</span></div>';
          html += '  <div class="row">';
          html += '    <button type="button" class="btn sm primary" data-std-print="' + ex.id + '">🖨️ 打印 2 页试卷</button>';
          html += '    <button type="button" class="btn sm gold" data-std-export="' + ex.id + '">🖼️ 导出照片/文档</button>';
          html += '    <button type="button" class="btn sm" data-std-ans="' + ex.id + '">✅ 参考答案</button>';
          html += "  </div>";
          html += "</div>";
        });
        html += "  </div>";
        html += "</section>";
      }

      html += '<section class="card stack">';
      html += '  <div class="card-title"><span>🔥 精华与重点综合套卷（' + essenceSheets.length + ' 套 · 50 道不重样跨章母题精选）</span><span class="badge gold">期末必刷</span></div>';
      html += '  <div class="stack">';
      essenceSheets.forEach(function (sh) { html += renderSuiteCardHtml(sh, true); });
      html += "  </div>";
      html += "</section>";

      html += '<section class="card stack">';
      html += '  <div class="card-title"><span>📘 分阶与专项模拟卷（' + stdSheets.length + ' 套 · Sheet A–E）</span></div>';
      html += '  <div class="stack">';
      stdSheets.forEach(function (sh) { html += renderSuiteCardHtml(sh, false); });
      html += "  </div>";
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
      const msea = document.getElementById("mStdExportAll");
      if (msea) msea.addEventListener("click", function () { location.hash = "#/print/ALL"; });
      VIEW.querySelectorAll("[data-std-export]").forEach(function (b) {
        b.addEventListener("click", function () { if (EXPORTER) EXPORTER.openStandardModal(DATA, b.getAttribute("data-std-export")); });
      });
      VIEW.querySelectorAll("[data-std-print]").forEach(function (b) {
        b.addEventListener("click", function () { location.hash = "#/print/" + b.getAttribute("data-std-print"); });
      });
      VIEW.querySelectorAll("[data-std-ans]").forEach(function (b) {
        b.addEventListener("click", function () { location.hash = "#/print/" + b.getAttribute("data-std-ans") + "/ans"; });
      });
      VIEW.querySelectorAll("[data-sheet]").forEach(function (b) { b.addEventListener("click", function () { startMockSession(b.getAttribute("data-sheet"), chosenMode(), "run"); }); });
      VIEW.querySelectorAll("[data-sheet-paper]").forEach(function (b) { b.addEventListener("click", function () { startMockSession(b.getAttribute("data-sheet-paper"), chosenMode(), "paper"); }); });
      VIEW.querySelectorAll("[data-sheet-export]").forEach(function (b) { b.addEventListener("click", function () { if (EXPORTER) EXPORTER.openModal(DATA, b.getAttribute("data-sheet-export")); }); });
      const mbx = document.getElementById("mExportBundle");
      if (mbx && EXPORTER) mbx.addEventListener("click", function () { EXPORTER.openModal(DATA, "ESSENCE_ALL"); });
      document.getElementById("mSmartEssence").addEventListener("click", function () { startMockSession("SMART_ESSENCE", chosenMode(), "paper"); });
      document.getElementById("mRand").addEventListener("click", function () { startMockSession("RAND", chosenMode(), "run"); });
      document.getElementById("mWrong").addEventListener("click", function () { startMockSession("WRONG", chosenMode(), "run"); });
      VIEW.querySelectorAll("[data-hdel]").forEach(function (b) {
        b.addEventListener("click", function () {
          if (confirm("删除这条模考记录？")) { STORE.deleteMockRecord(b.getAttribute("data-hdel")); renderMock(); }
        });
      });
      return;
    }

    const ms = mockState;
    if (ms.phase === "paper") {
      const bulkMode = ms.paperSolMode || "none";
      let html = '<section class="card hero-card stack">';
      html += '  <div class="row-between"><span class="badge gold">整卷同屏精刷 · 共 ' + ms.items.length + ' 题</span><span id="mPaperClock" class="countdown-ring">' + fmtTime(ms.paperSec || 0) + "</span></div>";
      html += '  <h2 style="margin:2px 0;font-size:16px;">' + esc(ms.sheetName) + "</h2>";
      html += '  <div class="row">';
      html += '    <button class="btn sm" id="mPaperPause">' + (ms.paused ? "继续计时" : "暂停") + "</button>";
      html += '    <button class="btn sm" id="mToRun">⏱ 切换逐题模考</button>';
      html += '    <button class="btn sm" id="mExportCurrent">📤 导出本卷</button>';
      html += '    <button class="btn sm" id="mPaperAbort">退出套卷</button>';
      html += '    <button class="btn sm ok" id="mPaperFinish">✓ 完成整卷 → 核对采分点打分</button>';
      html += "  </div>";
      html += '  <div class="dsol-bulk-bar">';
      html += '    <span class="small muted">全卷题解：</span>';
      html += '    <button type="button" class="btn sm' + (bulkMode === "none" ? " active-mode" : "") + '" data-mpbulk="none">全部收起</button>';
      html += '    <button type="button" class="btn sm' + (bulkMode === "simple" ? " active-mode" : "") + '" data-mpbulk="simple">⚡ 全卷简单解</button>';
      html += '    <button type="button" class="btn sm' + (bulkMode === "detailed" ? " active-mode" : "") + '" data-mpbulk="detailed">✨ 全卷详细解</button>';
      html += "  </div>";
      html += "</section>";

      ms.items.forEach(function (it, i) {
        const p = getProblem(it.qid);
        if (!p) return;
        const ch = getChapter(p.chapter);
        const isBonus = Boolean(ms.hasBonus && i === ms.items.length - 1);
        html += '<section class="card stack">';
        html += '  <div class="row-between"><span class="row"><span class="badge ' + (isBonus ? "gold" : "accent") + '">' + (isBonus ? "压轴加试" : "第 " + (i + 1) + " 题") + "</span>" + (ch ? '<span class="badge">Ch ' + ch.num + "</span>" : "") + '<span class="badge ' + p.dim + '">' + DIM_LABEL[p.dim] + '</span><span class="badge">' + esc(p.difficulty) + '</span></span><a class="btn sm" href="#/q/' + p.id + '">单题深练页 →</a></div>';
        html += '  <h3 style="margin:0;font-size:15px;">' + esc(p.title) + "</h3>";
        html += '  <div style="font-size:14.2px;line-height:1.6;">' + md(p.stem) + "</div>";
        html += PAD.inlineHtml("q:" + p.id, { open: false });
        html += '  <details><summary class="small">💡 题眼与三步提示</summary><div class="stack" style="margin-top:6px;"><div class="signal-box small"><strong>题眼：</strong>' + mm(p.signal) + "</div>";
        p.hints.forEach(function (ht) { html += '<div class="step-hint-card small">' + mm(ht) + "</div>"; });
        html += "  </div></details>";
        html += MD.dualSolHtml("mp:" + p.id, p.simpleSolution || p.solution, p.detailedSolution || p.solution, { initialMode: bulkMode, compact: true, label: "双模题解" });
        html += '  <div class="pitfall-box small"><strong>⚠ 易错陷阱：</strong>' + mm(p.pitfall) + "</div>";
        html += "</section>";
      });
      html += '<section class="card"><button class="btn ok block" id="mPaperFinishBottom">✓ 交卷并进入逐题采分点核对 →</button></section>';

      VIEW.innerHTML = html;
      MD.bindDualSol(VIEW);
      PAD.bind(VIEW, stemLookup);
      VIEW.querySelectorAll("[data-mpbulk]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          const mode = btn.getAttribute("data-mpbulk");
          ms.paperSolMode = mode;
          VIEW.querySelectorAll("[data-mpbulk]").forEach(function (b) {
            b.classList.toggle("active-mode", b.getAttribute("data-mpbulk") === mode);
          });
          VIEW.querySelectorAll(".dsol-wrap").forEach(function (wrap) {
            wrap.setAttribute("data-dsol-mode", mode);
            wrap.querySelectorAll(".dsol-tab").forEach(function (tb) {
              tb.classList.toggle("active", tb.getAttribute("data-dsol-btn") === mode);
            });
            const sp = wrap.querySelector(".dsol-panel.dsol-simple");
            const dp = wrap.querySelector(".dsol-panel.dsol-detailed");
            const cb = wrap.querySelector('.dsol-close[data-dsol-btn="none"]');
            if (sp) sp.hidden = mode !== "simple";
            if (dp) dp.hidden = mode !== "detailed";
            if (cb) cb.hidden = mode === "none";
          });
        });
      });

      const iv = setInterval(function () {
        if (ms.paused) return;
        ms.paperSec = (ms.paperSec || 0) + 1;
        const c = document.getElementById("mPaperClock");
        if (c) c.textContent = fmtTime(ms.paperSec);
      }, 1000);
      registerCleanup(function () { clearInterval(iv); });

      document.getElementById("mPaperPause").addEventListener("click", function () { ms.paused = !ms.paused; document.getElementById("mPaperPause").textContent = ms.paused ? "继续计时" : "暂停"; });
      document.getElementById("mToRun").addEventListener("click", function () { ms.phase = "run"; renderMock(); });
      const mecp = document.getElementById("mExportCurrent");
      if (mecp && EXPORTER) mecp.addEventListener("click", function () { EXPORTER.openModal(DATA, { customTitle: ms.sheetName, customItems: ms.items }); });
      document.getElementById("mPaperAbort").addEventListener("click", function () { mockState = null; renderMock(); });
      const goCheckP = function () { ms.phase = "selfcheck"; renderMock(); };
      document.getElementById("mPaperFinish").addEventListener("click", goCheckP);
      document.getElementById("mPaperFinishBottom").addEventListener("click", goCheckP);
      return;
    }

    if (ms.phase === "run") {
      const it = ms.items[ms.idx];
      const p = getProblem(it.qid);
      const sec = ms.elapsed[p.id] || 0;
      let html = '<section class="card stack">';
      html += '  <div class="row-between"><span class="badge accent">' + esc(ms.sheetName) + " · 第 " + (ms.idx + 1) + "/" + ms.items.length + ' 题</span><span id="mClock" class="countdown-ring">' + fmtTime(sec) + "</span></div>";
      html += '  <div class="mock-qnav">';
      ms.items.forEach(function (navIt, ni) {
        const hasStroke = PAD.getStrokeCount("q:" + navIt.qid) > 0;
        html += '<button type="button" class="mock-qpill' + (ni === ms.idx ? " active" : "") + (hasStroke ? " drawn" : "") + '" data-mjump="' + ni + '">' + (ni + 1) + (hasStroke ? "✎" : "") + "</button>";
      });
      html += "  </div>";
      html += '  <div class="row"><span class="badge ' + p.dim + '">' + DIM_LABEL[p.dim] + '</span><span class="badge">' + esc(p.difficulty) + '</span><button class="btn sm" id="mPause">' + (ms.paused ? "继续计时" : "暂停") + '</button><button class="btn sm" id="mToPaper">📄 切为整卷同屏</button><button class="btn sm" id="mExportCurrent">📤 导出本卷</button></div>';
      html += '  <h2 style="margin:2px 0;font-size:16px;">' + esc(p.title) + "</h2>";
      html += "  <div>" + md(p.stem) + "</div>";
      if (ms.mode === "review") {
        html += '<div class="signal-box small"><strong>题眼：</strong>' + mm(p.signal) + "</div>";
        html += MD.dualSolHtml("mr:" + p.id, p.simpleSolution || p.solution, p.detailedSolution || p.solution, { initialMode: "simple", compact: true, label: "双模题解" });
      }
      html += '  <div class="row-between">';
      html += ms.idx > 0 ? '<button class="btn" id="mPrev">← 上一题</button>' : '<button class="btn" id="mAbort">退出考试</button>';
      html += ms.idx < ms.items.length - 1 ? '<button class="btn primary" id="mNext">下一题 →</button>' : '<button class="btn ok" id="mFinish">交卷并核对采分点 →</button>';
      html += "  </div>";
      if (ms.idx < ms.items.length - 1) html += '<button class="btn sm warn" id="mFinishEarly">提前交卷进入采分点核对</button>';
      html += "</section>";
      // Spacious Scratchpad OPEN BY DEFAULT during Mock Exam!
      html += '<section class="card">' + PAD.inlineHtml("q:" + p.id, { open: true, title: "本题考场大草稿纸（切题自动保留笔迹）" }) + "</section>";

      VIEW.innerHTML = html;
      MD.bindDualSol(VIEW);
      PAD.bind(VIEW, stemLookup);

      const iv = setInterval(function () {
        if (ms.paused) return;
        ms.elapsed[p.id] = (ms.elapsed[p.id] || 0) + 1;
        const c = document.getElementById("mClock");
        if (c) c.textContent = fmtTime(ms.elapsed[p.id]);
      }, 1000);
      registerCleanup(function () { clearInterval(iv); });

      VIEW.querySelectorAll("[data-mjump]").forEach(function (jb) {
        jb.addEventListener("click", function () { ms.idx = Number(jb.getAttribute("data-mjump")); renderMock(); });
      });
      document.getElementById("mPause").addEventListener("click", function () { ms.paused = !ms.paused; document.getElementById("mPause").textContent = ms.paused ? "继续计时" : "暂停"; });
      document.getElementById("mToPaper").addEventListener("click", function () { ms.phase = "paper"; renderMock(); });
      const mecr = document.getElementById("mExportCurrent");
      if (mecr && EXPORTER) mecr.addEventListener("click", function () { EXPORTER.openModal(DATA, { customTitle: ms.sheetName, customItems: ms.items }); });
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
        html += MD.dualSolHtml("msc:" + p.id, p.simpleSolution || p.solution, p.detailedSolution || p.solution, { initialMode: "none", compact: true, label: "参考解答对照" });
        p.checkpoints.forEach(function (cp, ci) {
          const chk = Boolean(cm[ci]);
          html += '<label class="cp-item' + (chk ? " hit" : "") + '"><input type="checkbox" data-scq="' + p.id + '" data-sci="' + ci + '"' + (chk ? " checked" : "") + "/><span>" + mm(cp) + "</span></label>";
        });
        html += "</section>";
      });
      html += '<button class="btn primary block" id="scDone">生成四维加权诊断报告 →</button>';
      VIEW.innerHTML = html;
      MD.bindDualSol(VIEW);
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

    const res = calcMockResult(ms);
    let html = '<section class="card stack">';
    html += '  <div class="score-banner"><div><div class="small muted">' + esc(ms.sheetName) + '</div><strong style="font-size:26px;">' + res.weightedPct.toFixed(1) + '%</strong></div><span class="badge ' + res.tier.cls + '">' + esc(res.tier.label) + "</span></div>";
    html += '  <div class="hint-box small">' + esc(res.tier.advice) + "</div>";
    html += '  <div class="grid-2">';
    DATA.rubric.dimensions.forEach(function (d) {
      const pct = res.dimPcts[d.id];
      html += '<div><div class="row-between small"><strong>' + esc(d.name) + " (" + Math.round(d.weight * 100) + '%)</strong><span>' + (pct === null ? "未考察" : pct + "%") + '</span></div><div class="progress-track"><div class="progress-fill ' + d.id + '" style="width:' + (pct || 0) + '%"></div></div></div>';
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
    html += '  <div class="row-between"><a class="btn sm" href="#/">← 首页</a><label class="toggle-label"><input type="checkbox" id="lvCb"' + (checked ? " checked" : "") + "> <strong>标记关 " + lv.num + " 完成</strong></label></div>";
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
      html += '<section class="card stack"><div class="card-title"><span>本关配套经典母题（每题配手绘草稿板）</span></div>';
      t.qids.forEach(function (qid) {
        const p = getProblem(qid);
        if (p) {
          html += '<div class="q-list-item"><a class="q-title" href="#/q/' + p.id + '" style="color:var(--text);">' + p.id.toUpperCase() + " · " + esc(p.title) + '</a><div class="small muted">' + mm(p.signal) + "</div>" + MD.dualSolHtml("lv:" + p.id, p.simpleSolution || p.solution, p.detailedSolution || p.solution, { initialMode: "none", compact: true }) + PAD.inlineHtml("q:" + p.id, { open: false }) + "</div>";
        }
      });
      html += "</section>";
    }

    html += '<section class="card"><div class="row-between">';
    html += prev ? '<a class="btn sm" href="#/level/' + prev.id + '">← 关 ' + prev.num + "</a>" : "<span></span>";
    html += next ? '<a class="btn sm primary" href="#/level/' + next.id + '">关 ' + next.num + " →</a>" : '<a class="btn sm ok" href="#/guide">冲刺指南 →</a>';
    html += "</div></section>";

    VIEW.innerHTML = html;
    bindFormulaCardActions(VIEW);
    MD.bindDualSol(VIEW);
    PAD.bind(VIEW, stemLookup);
    document.getElementById("lvCb").addEventListener("change", function (e) { STORE.toggleLevel(lv.id, e.target.checked); showToast(e.target.checked ? "已标记完成" : "已取消标记"); });
    document.getElementById("lvGo").addEventListener("click", function () { launchLevel(lv); });
  }

  function renderSprint(mins) {
    setActiveNav("home");
    const m = Number(mins) || 10;
    const qs = STORE.getState().questions;
    const pickQ = DATA.problems.filter(function (p) { return qs[p.id] && qs[p.id].wrong; }).slice(0, 1);
    const recQ = pickQ.length ? pickQ[0] : shuffle(DATA.problems.filter(function (p) { return p.highFreq; }))[0];
    let html = '<section class="card hero-card stack"><div class="row-between"><a class="btn sm" href="#/">← 首页</a><span class="badge gold">' + m + " 分钟碎片冲刺套餐</span></div>";
    html += '<p class="small muted">主动思考比机械翻闪卡高效 3 倍，适合碎片时间快速维持手感：</p>';
    html += '<div class="formula-card"><strong>1. 先刷 3 道第一步破题选型 / 排雷诊所（约 3 分钟）</strong><div class="row" style="margin-top:6px;"><a class="btn sm primary" href="#/workshop">⚡ 打开推演工坊</a><a class="btn sm gold" href="#/blitz">客观四选一快斩</a></div></div>';
    if (recQ) html += '<div class="formula-card"><strong>2. 手算 1 道高频/错题母题（约 ' + Math.max(4, m - 3) + ' 分钟）</strong><div class="small muted">' + recQ.id.toUpperCase() + " · " + esc(recQ.title) + '</div><a class="btn sm primary" style="margin-top:6px;width:fit-content;" href="#/q/' + recQ.id + '">打开超大草稿板做题 →</a></div>';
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
    html += '<div class="small muted">' + esc(DATA.meta.textbook) + " · v" + esc(DATA.meta.version) + " · 端口 8768 / 8790 · 缓存 calc-up-v2.8</div>";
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
      if (confirm("确定清空所有高数(上)学习进度吗？不影响其他课程进度。")) {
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

  // ==========================================================
  // VIEW 12: IN-APP 2-PAGE STANDARD PRINT VIEW (#/print/:spec[/ans])
  // ==========================================================
  let printAnsStyle = "both"; // both | simple | detailed

  function renderPrintView(specRaw, isAnswer) {
    setActiveNav("print");
    document.body.classList.add("print-exam-mode");
    const exams = DATA.standardExams || [];
    const upper = String(specRaw || "P1").toUpperCase();
    const isAll = upper === "ALL";
    const matched = isAll ? null : (exams.find(function (e) { return e.id === upper; }) || exams[0]);
    const spec = isAll ? "ALL" : (matched ? matched.id : "P1");
    const paperIds = isAll ? exams.map(function (e) { return e.id; }) : [spec];
    const label = isAll ? "全部 5 套（120 题）" : (matched ? matched.code + " · " + matched.shortTitle : spec);

    let html = '<section class="print-toolbar">';
    html += '  <div class="print-toolbar-row">';
    html += '    <button type="button" class="btn primary sm" id="printBackBtn">← 返回</button>';
    html += '    <select id="printPaperSel" aria-label="选择套卷" style="flex:1 1 130px;min-width:120px;">';
    exams.forEach(function (ex) {
      html += '<option value="' + ex.id + '"' + (!isAll && spec === ex.id ? " selected" : "") + ">" + esc(ex.code) + " · " + esc(ex.shortTitle) + "</option>";
    });
    html += '      <option value="ALL"' + (isAll ? " selected" : "") + ">全部 5 套合集 (120 题)</option>";
    html += "    </select>";
    html += '    <button type="button" class="btn sm' + (!isAnswer ? " gold" : "") + '" id="printModeExam">试题卷</button>';
    html += '    <button type="button" class="btn sm' + (isAnswer ? " gold" : "") + '" id="printModeAns">参考答案</button>';
    html += "  </div>";
    if (isAnswer) {
      html += '  <div class="print-toolbar-row" id="printAnsStyleBar">';
      html += '    <span class="small muted">答案详略：</span>';
      html += '    <button type="button" class="btn sm' + (printAnsStyle === "simple" ? " gold" : "") + '" data-ansstyle="simple">⚡ 简明答案</button>';
      html += '    <button type="button" class="btn sm' + (printAnsStyle === "detailed" ? " gold" : "") + '" data-ansstyle="detailed">✨ 详细精讲</button>';
      html += '    <button type="button" class="btn sm' + (printAnsStyle === "both" ? " gold" : "") + '" data-ansstyle="both">📑 简+详双版</button>';
      html += "  </div>";
    }
    html += '  <div class="print-toolbar-row">';
    html += '    <button type="button" class="btn primary sm" id="printDoPrint">🖨️ 打印 / 存 PDF</button>';
    html += '    <button type="button" class="btn gold sm" id="printGenPng">🖼️ 生成 2 页照片 (PNG)</button>';
    html += '    <button type="button" class="btn sm" id="printDlDoc">📘 Word (.doc)</button>';
    html += '    <button type="button" class="btn sm" id="printDlHtml">🌐 独立 HTML</button>';
    html += '    <span class="small muted" id="printStatus">' + esc(label) + (isAnswer ? " · 答案" : " · 2页A4") + "</span>";
    html += "  </div>";
    html += "</section>";
    html += '<div id="printPngBox" class="print-inline-png"></div>';
    html += '<div id="printSheetStage" class="print-sheet-stage">' + (EXPORTER ? EXPORTER.renderStandardExamFragment(DATA, paperIds, isAnswer, { ansStyle: printAnsStyle }) : "") + "</div>";

    VIEW.innerHTML = html;

    const stageEl = document.getElementById("printSheetStage");
    if (isAnswer) {
      VIEW.querySelectorAll("[data-ansstyle]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          printAnsStyle = btn.getAttribute("data-ansstyle");
          VIEW.querySelectorAll("[data-ansstyle]").forEach(function (b) {
            b.classList.toggle("gold", b.getAttribute("data-ansstyle") === printAnsStyle);
          });
          if (EXPORTER && stageEl) {
            stageEl.innerHTML = EXPORTER.renderStandardExamFragment(DATA, paperIds, true, { ansStyle: printAnsStyle });
          }
        });
      });
    }

    document.getElementById("printBackBtn").addEventListener("click", function () {
      location.hash = lastNonPrintHash && lastNonPrintHash !== location.hash ? lastNonPrintHash : "#/mock";
    });
    document.getElementById("printPaperSel").addEventListener("change", function (e) {
      location.hash = "#/print/" + e.target.value + (isAnswer ? "/ans" : "");
    });
    document.getElementById("printModeExam").addEventListener("click", function () {
      location.hash = "#/print/" + spec;
    });
    document.getElementById("printModeAns").addEventListener("click", function () {
      location.hash = "#/print/" + spec + "/ans";
    });
    document.getElementById("printDoPrint").addEventListener("click", function () {
      try { window.print(); } catch (e) { showToast("当前环境不支持直接打印，请使用导出 PNG / HTML"); }
    });
    document.getElementById("printGenPng").addEventListener("click", function () {
      if (!EXPORTER) return;
      const st = document.getElementById("printStatus");
      const box = document.getElementById("printPngBox");
      st.textContent = "正在生成仿印刷照片…";
      setTimeout(function () {
        const imgs = [];
        paperIds.forEach(function (id) {
          EXPORTER.renderStandardExamPngPages(DATA, id).forEach(function (im) { imgs.push(im); });
        });
        st.textContent = "✅ 已生成 " + imgs.length + " 张照片（手机长按图片保存相册）";
        let ph = '<div class="card stack"><div class="row-between"><strong class="small">🖼️ 仿印刷高清试卷照片（共 ' + imgs.length + ' 张）</strong><button type="button" class="btn sm" id="printPngClose">收起照片</button></div>';
        imgs.forEach(function (im, i) {
          ph += '<div class="export-png-card"><div class="row-between small"><strong>' + esc(im.filename) + '</strong><span>' + im.width + "×" + im.height + 'px</span><button type="button" class="btn sm primary" data-pinpng="' + i + '">下载</button></div><img src="' + im.dataUrl + '" alt="' + esc(im.filename) + '"/></div>';
        });
        ph += "</div>";
        box.innerHTML = ph;
        document.getElementById("printPngClose").addEventListener("click", function () { box.innerHTML = ""; });
        box.querySelectorAll("[data-pinpng]").forEach(function (b) {
          b.addEventListener("click", function () {
            const im = imgs[Number(b.getAttribute("data-pinpng"))];
            if (!im) return;
            const a = document.createElement("a"); a.href = im.dataUrl; a.download = im.filename;
            document.body.appendChild(a); a.click(); document.body.removeChild(a);
          });
        });
      }, 20);
    });
    document.getElementById("printDlDoc").addEventListener("click", function () {
      if (!EXPORTER) return;
      const content = EXPORTER.buildStandardExamWordHtml(DATA, paperIds, isAnswer, { ansStyle: printAnsStyle });
      const blob = new Blob([content], { type: "application/msword;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = "高数上_标准期末试卷_" + spec + (isAnswer ? "_参考答案" : "") + ".doc";
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      showToast("已导出 Word 文档");
    });
    document.getElementById("printDlHtml").addEventListener("click", function () {
      if (!EXPORTER) return;
      const content = isAnswer ? EXPORTER.buildStandardAnswerHtml(DATA, paperIds, { ansStyle: printAnsStyle }) : EXPORTER.buildStandardExamHtml(DATA, paperIds);
      const blob = new Blob([content], { type: "text/html;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = "高数上_标准期末试卷_" + spec + (isAnswer ? "_参考答案" : "") + ".html";
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      showToast("已下载独立 HTML 排版卷");
    });
  }

  function route() {
    try {
      runCleanups();
      const raw = (location.hash || "#/").replace(/^#/, "");
      const parts = raw.split("/").filter(Boolean);
      const head = parts[0] || "";
      if (head !== "print") lastNonPrintHash = location.hash || "#/";
      if (!head) return renderHome();
      if (head === "print") return renderPrintView(parts[1] || "P1", parts[2] === "ans");
      if (head === "chapter" && parts[1]) return renderChapter(parts[1]);
      if (head === "formulas") return renderFormulas();
      if (head === "methods") return renderMethods();
      if (head === "workshop" || head === "cards") return renderWorkshop();
      if (head === "lab") return renderLab();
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
  STORE.syncFromServer().then(function (ch) { if (ch) { applyTheme(STORE.getState().theme); if (!isEditingInput()) route(); } });
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible" && window.CALC_SIDECAR) {
      STORE.syncFromServer().then(function (ch) { if (ch) { applyTheme(STORE.getState().theme); if (!isEditingInput()) route(); showToast("已同步最新进度"); } });
    }
  });
  if ("serviceWorker" in navigator && location.protocol === "https:" && !window.CALC_SIDECAR) {
    navigator.serviceWorker.register("./sw.js").catch(function () {});
  }
})();
