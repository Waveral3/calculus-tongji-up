// 推演工坊 (Active Thinking Workshop) — replacing passive flashcards
// Namespace: window.CALC_WORKSHOP
// 3 high-utility modules:
//   1. firstMove: 35 "第一步最优破题选型" drills + open large scratchpad
//   2. clinic:    21 "错解找茬排雷诊所" cases + open large scratchpad
//   3. solver:    Interactive 2nd-Order Constant-Coeff ODE y* Solver & Taylor Cancellation Synthesizer
(function (global) {
  "use strict";

  let wsState = {
    tab: "firstMove", // firstMove | clinic | solver
    fmChapter: "all",
    fmTodoOnly: false,
    fmIdx: 0,
    fmPicked: null,
    cfChapter: "all",
    cfIdx: 0,
    cfPicked: null,
  };

  // ODE solver persistent parameters
  let odeParams = {
    p: -2,
    q: 1,
    kind: "exp", // exp | trig
    lam: 1,
    deg: 1,
    omega: 1,
  };

  // Taylor synthesizer state (linear combo coefficients)
  const TAYLOR_BASIS = [
    { id: "sin", label: "sin x", coeffs: [0, 1, 0, -1 / 6, 0, 1 / 120] },
    { id: "tan", label: "tan x", coeffs: [0, 1, 0, 1 / 3, 0, 2 / 15] },
    { id: "arcsin", label: "arcsin x", coeffs: [0, 1, 0, 1 / 6, 0, 3 / 40] },
    { id: "arctan", label: "arctan x", coeffs: [0, 1, 0, -1 / 3, 0, 1 / 5] },
    { id: "exp1", label: "e^x − 1", coeffs: [0, 1, 1 / 2, 1 / 6, 1 / 24, 1 / 120] },
    { id: "ln", label: "ln(1+x)", coeffs: [0, 1, -1 / 2, 1 / 3, -1 / 4, 1 / 5] },
    { id: "cos1", label: "cos x − 1", coeffs: [0, 0, -1 / 2, 0, 1 / 24, 0] },
    { id: "x", label: "x", coeffs: [0, 1, 0, 0, 0, 0] },
  ];
  let taylorCombo = { tan: 1, sin: -1 }; // default classic tan x - sin x!

  function esc(s) { return global.CALC_MD.escape(s); }
  function mm(s) { return global.CALC_MATH.renderMixed(s); }
  function mTex(tex, disp) { return global.CALC_MATH.render(tex, Boolean(disp)); }

  function setTab(t) {
    if (["firstMove", "clinic", "solver"].indexOf(t) !== -1) {
      wsState.tab = t;
    }
  }

  function gcd(a, b) {
    a = Math.abs(Math.round(a)); b = Math.abs(Math.round(b));
    while (b) { const t = a % b; a = b; b = t; }
    return a || 1;
  }

  function fmtFrac(x) {
    if (Math.abs(x) < 1e-9) return "0";
    const sign = x < 0 ? "-" : "";
    const ax = Math.abs(x);
    const dens = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 24, 30, 40, 60, 120, 360];
    for (let i = 0; i < dens.length; i++) {
      const d = dens[i];
      const n = Math.round(ax * d);
      if (Math.abs(ax - n / d) < 1e-6) {
        const g = gcd(n, d);
        const rn = n / g, rd = d / g;
        return rd === 1 ? sign + rn : sign + "\\frac{" + rn + "}{" + rd + "}";
      }
    }
    return sign + ax.toFixed(4);
  }

  function computeOdeAnalysis(op) {
    const p = Number(op.p) || 0;
    const q = Number(op.q) || 0;
    const lam = Number(op.lam) || 0;
    const deg = Math.max(0, Math.min(3, Math.round(Number(op.deg) || 0)));
    const w = Math.max(0.5, Number(op.omega) || 1);
    const disc = p * p - 4 * q;

    let rootsDesc = "";
    let yhTex = "";
    let r1 = null, r2 = null, alpha = null, beta = null;

    if (disc > 1e-6) {
      r1 = (-p + Math.sqrt(disc)) / 2;
      r2 = (-p - Math.sqrt(disc)) / 2;
      rootsDesc = "两不等实根 r₁=" + r1.toFixed(2).replace(/\.00$/, "") + ", r₂=" + r2.toFixed(2).replace(/\.00$/, "");
      yhTex = "y_h = C_1 e^{" + r1.toFixed(2).replace(/\.00$/, "") + "x} + C_2 e^{" + r2.toFixed(2).replace(/\.00$/, "") + "x}";
    } else if (Math.abs(disc) <= 1e-6) {
      r1 = -p / 2; r2 = r1;
      rootsDesc = "二重实根 r₁=r₂=" + r1.toFixed(2).replace(/\.00$/, "");
      yhTex = "y_h = (C_1 + C_2 x)e^{" + r1.toFixed(2).replace(/\.00$/, "") + "x}";
    } else {
      alpha = -p / 2;
      beta = Math.sqrt(-disc) / 2;
      rootsDesc = "共轭复根 r=" + alpha.toFixed(2).replace(/\.00$/, "") + " ± " + beta.toFixed(2).replace(/\.00$/, "") + "i";
      const expPart = Math.abs(alpha) < 1e-6 ? "" : "e^{" + alpha.toFixed(2).replace(/\.00$/, "") + "x}";
      const bStr = beta.toFixed(2).replace(/\.00$/, "");
      yhTex = "y_h = " + expPart + "(C_1\\cos " + bStr + "x + C_2\\sin " + bStr + "x)";
    }

    const pTerms = ["a", "b", "c", "d"];
    function polyTex(d, prefixArr) {
      const ps = prefixArr || pTerms;
      const parts = [];
      for (let i = d; i >= 0; i--) {
        const c = ps[d - i];
        parts.push(i === 0 ? c : (i === 1 ? c + "x" : c + "x^" + i));
      }
      return d === 0 ? ps[0] : "(" + parts.join("+") + ")";
    }

    let k = 0;
    let reason = "";
    let fTex = "";
    let ypTex = "";
    const lamStr = Math.abs(lam) < 1e-6 ? "" : (Math.abs(lam - 1) < 1e-6 ? "e^x" : "e^{" + lam + "x}");

    if (op.kind === "exp") {
      fTex = (deg === 0 ? "1" : "P_" + deg + "(x)") + lamStr;
      if (disc >= -1e-6) {
        const hit1 = Math.abs(r1 - lam) < 1e-5;
        const hit2 = Math.abs(r2 - lam) < 1e-5;
        k = (hit1 ? 1 : 0) + (hit2 ? 1 : 0);
      } else {
        k = 0;
      }
      reason = k === 0
        ? "λ = " + lam + " 不是特征方程的根，故重根阶数 **k = 0**。"
        : k === 1
          ? "λ = " + lam + " 恰好是特征方程的**单根**，故必须补乘 x（**k = 1**）！"
          : "🔥 λ = " + lam + " 恰好是特征方程的**二重根**，故必须补乘 x²（**k = 2**）！";
      const xk = k === 0 ? "" : (k === 1 ? "x" : "x^2");
      ypTex = "y^* = " + xk + polyTex(deg) + lamStr;
    } else {
      const wStr = Math.abs(w - 1) < 1e-6 ? "x" : w + "x";
      fTex = lamStr + (deg === 0 ? "\\sin " + wStr : "P_" + deg + "(x)\\cos " + wStr);
      if (disc < -1e-6 && Math.abs(alpha - lam) < 1e-5 && Math.abs(beta - w) < 1e-5) {
        k = 1;
        reason = "🔥 复特征值 λ + iω = " + lam + " + " + w + "i 与特征根**完全重合**（发生共振），必须补乘 x（**k = 1**），且**同时设满 cos 与 sin**！";
      } else {
        k = 0;
        reason = "λ + iω = " + lam + " + " + w + "i 不是特征根，故 **k = 0**，但仍需**同时设满 cos 与 sin** 两项！";
      }
      const xk = k === 0 ? "" : "x";
      const R = deg === 0 ? "A" : polyTex(deg, ["A_0", "A_1", "A_2", "A_3"]);
      const S = deg === 0 ? "B" : polyTex(deg, ["B_0", "B_1", "B_2", "B_3"]);
      ypTex = "y^* = " + xk + lamStr + "\\left[" + R + "\\cos " + wStr + " + " + S + "\\sin " + wStr + "\\right]";
    }

    const eqP = p === 0 ? "" : (p > 0 ? " + " + (p === 1 ? "" : p) + "y'" : " - " + (p === -1 ? "" : Math.abs(p)) + "y'");
    const eqQ = q === 0 ? "" : (q > 0 ? " + " + (q === 1 ? "" : q) + "y" : " - " + (q === -1 ? "" : Math.abs(q)) + "y");
    return {
      eqTex: "y''" + eqP + eqQ + " = " + (fTex || "0"),
      charTex: "r^2" + (p === 0 ? "" : (p > 0 ? "+" + p + "r" : p + "r")) + (q >= 0 ? "+" + q : q) + " = 0",
      disc,
      rootsDesc,
      yhTex,
      k,
      reason,
      ypTex,
    };
  }

  function renderFirstMove(host, DATA, STORE) {
    const items = DATA.workshop.firstMoves.filter(function (it) {
      if (wsState.fmChapter !== "all" && it.chapter !== wsState.fmChapter) return false;
      if (wsState.fmTodoOnly && STORE.getState().workshopDone[it.id]) return false;
      return true;
    });
    if (wsState.fmIdx >= items.length) wsState.fmIdx = 0;
    const item = items[wsState.fmIdx] || null;
    const doneAll = DATA.workshop.firstMoves.filter(function (x) { return STORE.getState().workshopDone[x.id]; }).length;

    let h = '<div class="card stack">';
    h += '  <div class="row-between"><strong>🧭 第一步最优破题选型</strong><span class="badge accent">已通关 ' + doneAll + " / " + DATA.workshop.firstMoves.length + "</span></div>";
    h += '  <div class="filter-bar">';
    h += '    <select id="wsFmCh"><option value="all">全部章节 (Ch 1–7)</option>';
    DATA.chapters.forEach(function (c) { h += '<option value="' + c.id + '"' + (wsState.fmChapter === c.id ? " selected" : "") + ">Ch " + c.num + " · " + esc(c.short) + "</option>"; });
    h += "    </select>";
    h += '    <label class="toggle-label"><input type="checkbox" id="wsFmTodo"' + (wsState.fmTodoOnly ? " checked" : "") + "> 仅看未通关</label>";
    h += "  </div>";
    h += "</div>";

    if (!item) {
      h += '<div class="card empty-state">🎉 本章破题选型已全部通关！<br><br><button class="btn primary" id="wsFmResetFlt">查看全部题</button></div>';
      host.innerHTML = h;
      host.querySelector("#wsFmCh").addEventListener("change", function (e) { wsState.fmChapter = e.target.value; wsState.fmIdx = 0; wsState.fmPicked = null; renderFirstMove(host, DATA, STORE); });
      host.querySelector("#wsFmTodo").addEventListener("change", function (e) { wsState.fmTodoOnly = e.target.checked; wsState.fmIdx = 0; wsState.fmPicked = null; renderFirstMove(host, DATA, STORE); });
      const rf = host.querySelector("#wsFmResetFlt"); if (rf) rf.addEventListener("click", function () { wsState.fmTodoOnly = false; renderFirstMove(host, DATA, STORE); });
      return;
    }

    const picked = wsState.fmPicked;
    const isDone = Boolean(STORE.getState().workshopDone[item.id]);
    const letters = ["A", "B", "C", "D"];

    h += '<div class="card stack">';
    h += '  <div class="row-between"><span class="row"><span class="badge accent">' + (wsState.fmIdx + 1) + "/" + items.length + '</span><span class="badge">Ch ' + item.chapter.replace("ch", "") + "</span>" + (isDone ? '<span class="badge ok">已通关 ✓</span>' : "") + '</span><span class="row"><button class="btn sm" id="wsFmPrev">← 上一题</button><button class="btn sm primary" id="wsFmNext">下一题 →</button></span></div>';
    h += '  <div style="font-size:15px;font-weight:700;line-height:1.55;">' + mm(item.prompt) + "</div>";
    h += '  <div class="stack">';
    item.options.forEach(function (opt, i) {
      let cls = "ws-opt";
      if (picked !== null) {
        if (i === item.answer) cls += " correct";
        else if (i === picked) cls += " wrong";
      }
      h += '<button type="button" class="' + cls + '" data-fmopt="' + i + '"><span class="ws-letter">' + letters[i] + '</span><span class="ws-opt-txt">' + mm(opt) + "</span></button>";
      if (picked !== null && (i === picked || i === item.answer)) {
        h += '<div class="small ' + (i === item.answer ? "hint-box" : "pitfall-box") + '">' + (i === item.answer ? "✅ " : "⚠ ") + mm(item.diagnoses[i]) + "</div>";
      }
    });
    h += "  </div>";
    const relQ = DATA.problems.find(function (p) { return p.id === item.relQid; });
    h += '  <div class="row"><a class="btn sm gold" href="#/q/' + item.relQid + '">精练对应母题 ' + item.relQid.toUpperCase() + " →</a></div>";
    if (picked !== null && relQ) {
      h += global.CALC_MD.dualSolHtml("ws:fm:" + item.id, relQ.simpleSolution || relQ.solution, relQ.detailedSolution || relQ.solution, { initialMode: "none", compact: true, label: "对应母题双模题解" });
    }
    h += "</div>";

    h += '<div class="card">' + global.CALC_PAD.inlineHtml("fm:" + item.id, { open: true, title: "随题大草稿板（验证第一步变形）" }) + "</div>";

    host.innerHTML = h;
    global.CALC_PAD.bind(host, function () { return mm(item.prompt); });
    global.CALC_MD.bindDualSol(host);

    host.querySelector("#wsFmCh").addEventListener("change", function (e) { wsState.fmChapter = e.target.value; wsState.fmIdx = 0; wsState.fmPicked = null; renderFirstMove(host, DATA, STORE); });
    host.querySelector("#wsFmTodo").addEventListener("change", function (e) { wsState.fmTodoOnly = e.target.checked; wsState.fmIdx = 0; wsState.fmPicked = null; renderFirstMove(host, DATA, STORE); });
    host.querySelector("#wsFmPrev").addEventListener("click", function () { wsState.fmIdx = (wsState.fmIdx - 1 + items.length) % items.length; wsState.fmPicked = null; renderFirstMove(host, DATA, STORE); });
    host.querySelector("#wsFmNext").addEventListener("click", function () { wsState.fmIdx = (wsState.fmIdx + 1) % items.length; wsState.fmPicked = null; renderFirstMove(host, DATA, STORE); });
    host.querySelectorAll("[data-fmopt]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const idx = Number(btn.getAttribute("data-fmopt"));
        wsState.fmPicked = idx;
        if (idx === item.answer) STORE.markWorkshopDone(item.id);
        renderFirstMove(host, DATA, STORE);
      });
    });
  }

  function renderClinic(host, DATA, STORE) {
    const items = DATA.workshop.clinicCases.filter(function (it) {
      return wsState.cfChapter === "all" || it.chapter === wsState.cfChapter;
    });
    if (wsState.cfIdx >= items.length) wsState.cfIdx = 0;
    const item = items[wsState.cfIdx];
    const doneAll = DATA.workshop.clinicCases.filter(function (x) { return STORE.getState().workshopDone[x.id]; }).length;
    const picked = wsState.cfPicked;

    let h = '<div class="card stack">';
    h += '  <div class="row-between"><strong>🩺 错解找茬排雷诊所</strong><span class="badge accent">已排雷 ' + doneAll + " / " + DATA.workshop.clinicCases.length + "</span></div>";
    h += '  <div class="filter-bar"><select id="wsCfCh"><option value="all">全部章节 (每章 3 例高频错解)</option>';
    DATA.chapters.forEach(function (c) { h += '<option value="' + c.id + '"' + (wsState.cfChapter === c.id ? " selected" : "") + ">Ch " + c.num + " · " + esc(c.short) + "</option>"; });
    h += "  </select></div>";
    h += "</div>";

    if (item) {
      const isDone = Boolean(STORE.getState().workshopDone[item.id]);
      h += '<div class="card stack">';
      h += '  <div class="row-between"><span class="row"><span class="badge accent">' + (wsState.cfIdx + 1) + "/" + items.length + '</span><span class="badge">Ch ' + item.chapter.replace("ch", "") + "</span>" + (isDone ? '<span class="badge ok">已排雷 ✓</span>' : "") + '</span><span class="row"><button class="btn sm" id="wsCfPrev">← 上一例</button><button class="btn sm primary" id="wsCfNext">下一例 →</button></span></div>';
      h += '  <div style="font-weight:700;font-size:15px;">病例：' + esc(item.title) + "</div>";
      h += '  <div class="signal-box small"><strong>题目：</strong>' + mm(item.stem) + "</div>";
      h += '  <div class="small muted">👇 请点击这份“伪正确解答”中<strong>最先开始出错的那一步</strong>：</div>';
      h += '  <div class="stack">';
      item.lines.forEach(function (ln, i) {
        let cls = "clinic-line";
        if (picked !== null) {
          if (i === item.bugLine) cls += " bug";
          else if (i === picked && picked !== item.bugLine) cls += " picked-wrong";
        }
        h += '<button type="button" class="' + cls + '" data-cfline="' + i + '"><span class="badge">第 ' + (i + 1) + ' 步</span><span>' + mm(ln) + "</span></button>";
      });
      h += "  </div>";
      if (picked !== null) {
        const hit = picked === item.bugLine;
        h += '<div class="' + (hit ? "hint-box" : "pitfall-box") + ' small"><strong>' + (hit ? "🎯 精准排雷！错就在第 " + (item.bugLine + 1) + " 步：" : "差一点！真正出错的是第 " + (item.bugLine + 1) + " 步：") + "</strong>" + mm(item.flawReason) + "</div>";
        const relQ = DATA.problems.find(function (p) { return p.id === item.relQid; });
        h += '<div class="sol-box small"><strong>✅ 正确解法修正：</strong>' + mm(item.correctFix) + "</div>";
        h += '  <div class="row"><a class="btn sm gold" href="#/q/' + item.relQid + '">前往对应母题 ' + item.relQid.toUpperCase() + " 深度巩固 →</a></div>";
        if (relQ) {
          h += global.CALC_MD.dualSolHtml("ws:cf:" + item.id, relQ.simpleSolution || relQ.solution, relQ.detailedSolution || relQ.solution, { initialMode: "none", compact: true, label: "对应母题双模题解" });
        }
      }
      h += "</div>";

      h += '<div class="card">' + global.CALC_PAD.inlineHtml("cf:" + item.id, { open: true, title: "重推修正草稿板" }) + "</div>";
    }

    host.innerHTML = h;
    if (item) global.CALC_PAD.bind(host, function () { return mm(item.stem); });
    global.CALC_MD.bindDualSol(host);
    host.querySelector("#wsCfCh").addEventListener("change", function (e) { wsState.cfChapter = e.target.value; wsState.cfIdx = 0; wsState.cfPicked = null; renderClinic(host, DATA, STORE); });
    const pv = host.querySelector("#wsCfPrev"); if (pv) pv.addEventListener("click", function () { wsState.cfIdx = (wsState.cfIdx - 1 + items.length) % items.length; wsState.cfPicked = null; renderClinic(host, DATA, STORE); });
    const nx = host.querySelector("#wsCfNext"); if (nx) nx.addEventListener("click", function () { wsState.cfIdx = (wsState.cfIdx + 1) % items.length; wsState.cfPicked = null; renderClinic(host, DATA, STORE); });
    host.querySelectorAll("[data-cfline]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const idx = Number(btn.getAttribute("data-cfline"));
        wsState.cfPicked = idx;
        if (idx === item.bugLine) STORE.markWorkshopDone(item.id);
        renderClinic(host, DATA, STORE);
      });
    });
  }

  function buildOdeAnalysisHtml(res) {
    return (
      '<div class="sol-box">' +
      '  <div>' + mTex(res.eqTex, true) + "</div>" +
      '  <div class="small"><strong>特征方程：</strong>' + mTex(res.charTex, false) + " · Δ = " + res.disc.toFixed(2).replace(/\.00$/, "") + "（" + esc(res.rootsDesc) + "）</div>" +
      '  <div class="small" style="margin-top:4px;"><strong>齐次通解：</strong>' + mTex(res.yhTex, false) + "</div>" +
      '  <div class="small" style="margin-top:4px;"><strong>重根阶数判定：</strong>' + mm(res.reason) + "</div>" +
      '  <div style="margin-top:6px;"><strong>标准特解设法：</strong>' + mTex(res.ypTex, true) + "</div>" +
      "</div>"
    );
  }

  function buildTaylorAnalysisHtml(combo) {
    const sumC = [0, 0, 0, 0, 0, 0];
    const termsTex = [];
    TAYLOR_BASIS.forEach(function (b) {
      const k = Number(combo[b.id]) || 0;
      if (k === 0) return;
      const sign = termsTex.length === 0 ? (k < 0 ? "-" : "") : (k < 0 ? " - " : " + ");
      const mag = Math.abs(k) === 1 ? "" : String(Math.abs(k));
      termsTex.push(sign + mag + (b.label.indexOf("−") !== -1 ? "(" + b.label + ")" : b.label));
      for (let i = 0; i <= 5; i++) sumC[i] += k * b.coeffs[i];
    });
    let principal = "0（前 5 阶全抵消！）";
    for (let i = 0; i <= 5; i++) {
      if (Math.abs(sumC[i]) > 1e-8) {
        principal = fmtFrac(sumC[i]) + (i === 0 ? "" : (i === 1 ? "x" : "x^" + i)) + " + o(x^" + i + ")";
        break;
      }
    }
    let out = '<div class="signal-box"><strong>当前组合：</strong>' + mTex(termsTex.join("") || "0", false) + "</div>";
    out += '<div class="table-wrap"><table><thead><tr><th>阶数</th><th>x</th><th>x²</th><th>x³</th><th>x⁴</th><th>x⁵</th></tr></thead><tbody><tr><td><strong>合并系数</strong></td>';
    for (let i = 1; i <= 5; i++) {
      const zero = Math.abs(sumC[i]) < 1e-8;
      out += '<td style="' + (zero ? "color:var(--muted);" : "font-weight:700;color:var(--gold);") + '">' + (zero ? "0 (抵消)" : mTex(fmtFrac(sumC[i]), false)) + "</td>";
    }
    out += "</tr></tbody></table></div>";
    out += '<div class="sol-box"><strong>精确主部无穷小：</strong>' + mTex(principal, true) + "</div>";
    return out;
  }

  function renderSolver(host) {
    let h = '<div class="card stack">';
    h += '  <div class="card-title"><span>🧮 二阶常系数非齐次微分方程特解推演器</span><span class="badge gold">实时算 k ∈ {0,1,2}</span></div>';
    h += '  <div class="row">';
    h += '    <button class="btn sm" data-odepre="k2">预设：二重根 k=2</button>';
    h += '    <button class="btn sm" data-odepre="res">预设：三角共振 k=1</button>';
    h += '    <button class="btn sm" data-odepre="r0">预设：缺常数 r=0 (k=1)</button>';
    h += '    <button class="btn sm" data-odepre="damp">预设：欠阻尼复根</button>';
    h += "  </div>";
    h += '  <div class="lab-controls">';
    h += '    <label class="lab-ctrl"><span>p（y\' 系数）</span><input type="number" step="1" id="odP" value="' + odeParams.p + '"/></label>';
    h += '    <label class="lab-ctrl"><span>q（y 系数）</span><input type="number" step="1" id="odQ" value="' + odeParams.q + '"/></label>';
    h += '    <label class="lab-ctrl"><span>自由项类型</span><select id="odKind"><option value="exp"' + (odeParams.kind === "exp" ? " selected" : "") + '>多项式 × 指数 e^{λx}</option><option value="trig"' + (odeParams.kind === "trig" ? " selected" : "") + ">指数 × 三角 (sin/cos ωx)</option></select></label>";
    h += '    <label class="lab-ctrl"><span>λ（指数系数）</span><input type="number" step="1" id="odLam" value="' + odeParams.lam + '"/></label>';
    h += '    <label class="lab-ctrl"><span>多项式最高次数 m</span><select id="odDeg"><option value="0"' + (odeParams.deg === 0 ? " selected" : "") + '>0 次（常数）</option><option value="1"' + (odeParams.deg === 1 ? " selected" : "") + '>1 次</option><option value="2"' + (odeParams.deg === 2 ? " selected" : "") + '>2 次</option><option value="3"' + (odeParams.deg === 3 ? " selected" : "") + ">3 次</option></select></label>";
    h += '    <label class="lab-ctrl" id="odOmWrap"' + (odeParams.kind === "trig" ? "" : ' style="display:none;"') + '><span>角频率 ω</span><input type="number" step="0.5" min="0.5" id="odOm" value="' + odeParams.omega + '"/></label>';
    h += "  </div>";
    h += '  <div id="odeAnalysisMount"></div>';
    h += "</div>";

    h += '<div class="card stack">';
    h += '  <div class="card-title"><span>🧪 泰勒展开阶数抵消合成器（x¹ ~ x⁵）</span><span class="badge accent">一眼看穿主部无穷小</span></div>';
    h += '  <div class="row">';
    h += '    <button class="btn sm" data-tpre="tansin">tan x − sin x</button>';
    h += '    <button class="btn sm" data-tpre="xsin">x − sin x</button>';
    h += '    <button class="btn sm" data-tpre="xarc">x − arctan x</button>';
    h += '    <button class="btn sm" data-tpre="exln">(e^x−1) − ln(1+x)</button>';
    h += '    <button class="btn sm" data-tpre="clear">清空</button>';
    h += "  </div>";
    h += '  <div class="grid-4">';
    TAYLOR_BASIS.forEach(function (b) {
      const val = Number(taylorCombo[b.id]) || 0;
      h += '<label class="lab-ctrl"><span>' + esc(b.label) + '</span><input type="number" step="1" data-tcoef="' + b.id + '" value="' + val + '"/></label>';
    });
    h += "  </div>";
    h += '  <div id="taylorAnalysisMount" class="stack"></div>';
    h += "</div>";

    h += '<div class="card">' + global.CALC_PAD.inlineHtml("ws:solver", { open: true, title: "推演器配套自由演算草稿板" }) + "</div>";

    host.innerHTML = h;

    const odeMount = host.querySelector("#odeAnalysisMount");
    const taylorMount = host.querySelector("#taylorAnalysisMount");
    const omWrap = host.querySelector("#odOmWrap");

    function updateOde() {
      const res = computeOdeAnalysis(odeParams);
      odeMount.innerHTML = buildOdeAnalysisHtml(res);
      omWrap.style.display = odeParams.kind === "trig" ? "" : "none";
    }
    function updateTaylor() {
      taylorMount.innerHTML = buildTaylorAnalysisHtml(taylorCombo);
    }
    function syncInputsFromState() {
      host.querySelector("#odP").value = odeParams.p;
      host.querySelector("#odQ").value = odeParams.q;
      host.querySelector("#odKind").value = odeParams.kind;
      host.querySelector("#odLam").value = odeParams.lam;
      host.querySelector("#odDeg").value = odeParams.deg;
      host.querySelector("#odOm").value = odeParams.omega;
      host.querySelectorAll("[data-tcoef]").forEach(function (inp) {
        inp.value = Number(taylorCombo[inp.getAttribute("data-tcoef")]) || 0;
      });
    }

    updateOde();
    updateTaylor();
    global.CALC_PAD.bind(host, function () {
      const r = computeOdeAnalysis(odeParams);
      return mTex(r.eqTex, false) + " &nbsp;→&nbsp; " + mTex(r.ypTex, false);
    });

    const bindNum = function (sel, key) {
      const el = host.querySelector(sel);
      if (!el) return;
      const onVal = function (e) {
        const raw = e.target.value;
        if (raw === "" || raw === "-" || raw === "." || raw === "-.") return;
        const n = Number(raw);
        if (Number.isFinite(n)) {
          odeParams[key] = n;
          updateOde();
        }
      };
      el.addEventListener("input", onVal);
      el.addEventListener("change", function (e) {
        const n = Number(e.target.value);
        odeParams[key] = Number.isFinite(n) ? n : 0;
        updateOde();
      });
    };
    bindNum("#odP", "p"); bindNum("#odQ", "q"); bindNum("#odLam", "lam"); bindNum("#odDeg", "deg"); bindNum("#odOm", "omega");
    host.querySelector("#odKind").addEventListener("change", function (e) {
      odeParams.kind = e.target.value;
      updateOde();
    });

    host.querySelectorAll("[data-odepre]").forEach(function (b) {
      b.addEventListener("click", function () {
        const k = b.getAttribute("data-odepre");
        if (k === "k2") odeParams = { p: -2, q: 1, kind: "exp", lam: 1, deg: 1, omega: 1 };
        else if (k === "res") odeParams = { p: 0, q: 1, kind: "trig", lam: 0, deg: 0, omega: 1 };
        else if (k === "r0") odeParams = { p: -3, q: 0, kind: "exp", lam: 0, deg: 1, omega: 1 };
        else if (k === "damp") odeParams = { p: 2, q: 5, kind: "trig", lam: -1, deg: 0, omega: 2 };
        syncInputsFromState();
        updateOde();
      });
    });

    host.querySelectorAll("[data-tcoef]").forEach(function (inp) {
      const key = inp.getAttribute("data-tcoef");
      inp.addEventListener("input", function (e) {
        const raw = e.target.value;
        if (raw === "" || raw === "-") return;
        const n = Number(raw);
        if (Number.isFinite(n)) {
          taylorCombo[key] = n;
          updateTaylor();
        }
      });
      inp.addEventListener("change", function (e) {
        const n = Number(e.target.value);
        taylorCombo[key] = Number.isFinite(n) ? n : 0;
        updateTaylor();
      });
    });
    host.querySelectorAll("[data-tpre]").forEach(function (b) {
      b.addEventListener("click", function () {
        const k = b.getAttribute("data-tpre");
        if (k === "tansin") taylorCombo = { tan: 1, sin: -1 };
        else if (k === "xsin") taylorCombo = { x: 1, sin: -1 };
        else if (k === "xarc") taylorCombo = { x: 1, arctan: -1 };
        else if (k === "exln") taylorCombo = { exp1: 1, ln: -1 };
        else taylorCombo = {};
        syncInputsFromState();
        updateTaylor();
      });
    });
  }

  function render(viewEl, DATA, STORE) {
    let html = '<section class="card hero-card stack">';
    html += '  <div class="card-title"><span>⚡ 推演工坊（替代被动翻闪卡的主动破题训练）</span><span class="badge gold">全部配超大演算草稿板</span></div>';
    html += '  <div class="lab-tabs">';
    html += '    <button type="button" class="lab-tab' + (wsState.tab === "firstMove" ? " active" : "") + '" data-wstab="firstMove">🧭 第一步破题选型 (' + DATA.workshop.firstMoves.length + ")</button>";
    html += '    <button type="button" class="lab-tab' + (wsState.tab === "clinic" ? " active" : "") + '" data-wstab="clinic">🩺 错解找茬诊所 (' + DATA.workshop.clinicCases.length + ")</button>";
    html += '    <button type="button" class="lab-tab' + (wsState.tab === "solver" ? " active" : "") + '" data-wstab="solver">🧮 微分方程 &amp; 泰勒推演器</button>';
    html += "  </div>";
    html += "</section>";
    html += '<div id="wsHost" class="stack"></div>';

    viewEl.innerHTML = html;
    const host = viewEl.querySelector("#wsHost");
    if (wsState.tab === "firstMove") renderFirstMove(host, DATA, STORE);
    else if (wsState.tab === "clinic") renderClinic(host, DATA, STORE);
    else renderSolver(host);

    viewEl.querySelectorAll("[data-wstab]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        wsState.tab = btn.getAttribute("data-wstab");
        render(viewEl, DATA, STORE);
      });
    });
  }

  global.CALC_WORKSHOP = { render: render, setTab: setTab };
})(window);
