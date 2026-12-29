// Interactive SVG Geometric & Deep-Intuition Calculus Lab
// Namespace: window.CALC_LAB
// 5 live interactive labs: taylor | mvt | ftc | micro | ode
(function (global) {
  "use strict";

  const M = function () { return global.CALC_MATH; };
  function math(tex, disp) {
    return M() ? M().render(tex, Boolean(disp)) : tex;
  }

  function fact(n) {
    let r = 1;
    for (let i = 2; i <= n; i++) r *= i;
    return r;
  }

  function makeCoord(w, h, pad, xMin, xMax, yMin, yMax) {
    const sx = function (x) { return pad.l + ((x - xMin) / (xMax - xMin)) * (w - pad.l - pad.r); };
    const sy = function (y) { return pad.t + ((yMax - y) / (yMax - yMin)) * (h - pad.t - pad.b); };
    return { w, h, pad, xMin, xMax, yMin, yMax, sx, sy };
  }

  function axesSvg(c, opts) {
    const o = opts || {};
    const x0 = Math.max(c.pad.l, Math.min(c.w - c.pad.r, c.sx(0)));
    const y0 = Math.max(c.pad.t, Math.min(c.h - c.pad.b, c.sy(0)));
    let s = "";
    // subtle grid
    const xStep = o.xStep || 1;
    const yStep = o.yStep || 1;
    for (let gx = Math.ceil(c.xMin / xStep) * xStep; gx <= c.xMax + 1e-6; gx += xStep) {
      const px = c.sx(gx);
      s += '<line x1="' + px.toFixed(1) + '" y1="' + c.pad.t + '" x2="' + px.toFixed(1) + '" y2="' + (c.h - c.pad.b) + '" class="lab-grid"/>';
      if (Math.abs(gx) > 1e-6 && (!o.skipX || o.skipX(gx))) {
        const lbl = Number.isInteger(gx) ? String(gx) : gx.toFixed(1);
        s += '<text x="' + px.toFixed(1) + '" y="' + Math.min(c.h - 6, y0 + 14).toFixed(1) + '" class="lab-tick" text-anchor="middle">' + lbl + "</text>";
      }
    }
    for (let gy = Math.ceil(c.yMin / yStep) * yStep; gy <= c.yMax + 1e-6; gy += yStep) {
      const py = c.sy(gy);
      s += '<line x1="' + c.pad.l + '" y1="' + py.toFixed(1) + '" x2="' + (c.w - c.pad.r) + '" y2="' + py.toFixed(1) + '" class="lab-grid"/>';
      if (Math.abs(gy) > 1e-6) {
        const lbl = Number.isInteger(gy) ? String(gy) : gy.toFixed(1);
        s += '<text x="' + Math.max(6, x0 - 6).toFixed(1) + '" y="' + (py + 3).toFixed(1) + '" class="lab-tick" text-anchor="end">' + lbl + "</text>";
      }
    }
    // main axes
    if (c.yMin <= 0 && c.yMax >= 0) {
      s += '<line x1="' + c.pad.l + '" y1="' + y0.toFixed(1) + '" x2="' + (c.w - c.pad.r + 6) + '" y2="' + y0.toFixed(1) + '" class="lab-axis"/>';
    }
    if (c.xMin <= 0 && c.xMax >= 0) {
      s += '<line x1="' + x0.toFixed(1) + '" y1="' + (c.h - c.pad.b) + '" x2="' + x0.toFixed(1) + '" y2="' + (c.pad.t - 6) + '" class="lab-axis"/>';
    }
    s += '<text x="' + (c.w - c.pad.r + 10) + '" y="' + (y0 + 4).toFixed(1) + '" class="lab-axis-lbl">' + (o.xLabel || "x") + "</text>";
    s += '<text x="' + (x0 + 6).toFixed(1) + '" y="' + (c.pad.t + 2) + '" class="lab-axis-lbl">' + (o.yLabel || "y") + "</text>";
    return s;
  }

  function curvePath(c, fn, steps, xA, xB) {
    const a = xA == null ? c.xMin : xA;
    const b = xB == null ? c.xMax : xB;
    const n = steps || 180;
    let d = "";
    let pen = false;
    for (let i = 0; i <= n; i++) {
      const x = a + (b - a) * (i / n);
      const y = fn(x);
      if (!Number.isFinite(y) || y < c.yMin - 3 || y > c.yMax + 3) {
        pen = false;
        continue;
      }
      const px = c.sx(x).toFixed(1);
      const py = c.sy(Math.max(c.yMin - 0.5, Math.min(c.yMax + 0.5, y))).toFixed(1);
      d += (pen ? "L" : "M") + px + "," + py;
      pen = true;
    }
    return d;
  }

  // ==========================================================
  // LAB 1: Taylor Expansion & Equivalent Infinitesimal Trap
  // ==========================================================
  const TAYLOR_FUNCS = {
    sin: {
      label: "sin(x)",
      f: Math.sin,
      range: [-5, 5, -2.5, 2.5],
      formula: "\\sin x = x - \\frac{x^3}{3!} + \\frac{x^5}{5!} - \\frac{x^7}{7!} + \\cdots",
      poly: function (x, n) {
        let s = 0;
        for (let k = 1; k <= n; k += 2) s += Math.pow(-1, (k - 1) / 2) * Math.pow(x, k) / fact(k);
        return s;
      },
      tip: "奇函数只含奇次幂！展开到 3 阶就能精确破解 $x - \\sin x \\sim \\frac{1}{6}x^3$。",
    },
    cos: {
      label: "cos(x)",
      f: Math.cos,
      range: [-5, 5, -2.5, 2.5],
      formula: "\\cos x = 1 - \\frac{x^2}{2!} + \\frac{x^4}{4!} - \\frac{x^6}{6!} + \\cdots",
      poly: function (x, n) {
        let s = 0;
        for (let k = 0; k <= n; k += 2) s += Math.pow(-1, k / 2) * Math.pow(x, k) / fact(k);
        return s;
      },
      tip: "偶函数只含偶次幂！$n=2$ 即对应高频等价 $1 - \\cos x \\sim \\frac{1}{2}x^2$。",
    },
    exp: {
      label: "e^x",
      f: Math.exp,
      range: [-3, 3, -1.5, 6],
      formula: "e^x = 1 + x + \\frac{x^2}{2!} + \\frac{x^3}{3!} + \\cdots",
      poly: function (x, n) {
        let s = 0;
        for (let k = 0; k <= n; k++) s += Math.pow(x, k) / fact(k);
        return s;
      },
      tip: "所有导数在 $0$ 处恒为 $1$，全正系数导致在 $x>0$ 端逼近飞快，在 $x<0$ 端出现交错震荡。",
    },
    ln1px: {
      label: "ln(1+x)",
      f: function (x) { return x > -0.99 ? Math.log(1 + x) : NaN; },
      range: [-0.95, 3, -2.8, 2.0],
      formula: "\\ln(1+x) = x - \\frac{x^2}{2} + \\frac{x^3}{3} - \\frac{x^4}{4} + \\cdots \\quad (-1 < x \\le 1)",
      poly: function (x, n) {
        let s = 0;
        for (let k = 1; k <= n; k++) s += Math.pow(-1, k - 1) * Math.pow(x, k) / k;
        return s;
      },
      tip: "⚠️ 收敛域仅 $(-1, 1]$！把 $x$ 滑过 $1$ 会看到多项式瞬间爆炸偏离 $\\ln(1+x)$。",
    },
    arctan: {
      label: "arctan(x)",
      f: Math.atan,
      range: [-3, 3, -2.0, 2.0],
      formula: "\\arctan x = x - \\frac{x^3}{3} + \\frac{x^5}{5} - \\frac{x^7}{7} + \\cdots \\quad (|x| \\le 1)",
      poly: function (x, n) {
        let s = 0;
        for (let k = 1; k <= n; k += 2) s += Math.pow(-1, (k - 1) / 2) * Math.pow(x, k) / k;
        return s;
      },
      tip: "分母是奇数 $2k+1$（没有阶乘！），与 $\\sin x$ 极易混淆，务必牢记 $x - \\arctan x \\sim \\frac{1}{3}x^3$。",
    },
    tan_sin: {
      label: "tan(x) − sin(x)（失效透视）",
      f: function (x) { return Math.abs(x) < 1.38 ? Math.tan(x) - Math.sin(x) : NaN; },
      range: [-1.25, 1.25, -1.6, 1.6],
      formula: "\\tan x - \\sin x = \\frac{1}{2}x^3 + \\frac{1}{8}x^5 + o(x^5)",
      poly: function (x, n) {
        if (n < 3) return 0; // 一阶替换完全抵消成 0！
        let s = 0.5 * Math.pow(x, 3);
        if (n >= 5) s += 0.125 * Math.pow(x, 5);
        if (n >= 7) s += (17 / 360) * Math.pow(x, 7);
        if (n >= 9) s += (23 / 1260) * Math.pow(x, 9);
        return s;
      },
      tip: "🔥 **核心顿悟**：当阶数 $n < 3$ 时，$P_n(x) \\equiv 0$（模拟错误地把 $\\tan x$ 和 $\\sin x$ 都替换成 $x$）！只有展到 $n=3$，主部 $\\frac{1}{2}x^3$ 才会现身！",
    },
  };

  function renderTaylorLab(el) {
    let fnKey = "tan_sin";
    let deg = 3;
    let x0 = 0.6;

    function paint() {
      const spec = TAYLOR_FUNCS[fnKey];
      const [xMin, xMax, yMin, yMax] = spec.range;
      const c = makeCoord(600, 280, { l: 38, r: 22, t: 18, b: 26 }, xMin, xMax, yMin, yMax);
      const xStep = (xMax - xMin) > 5 ? 1 : 0.5;
      const yStep = (yMax - yMin) > 5 ? 1 : 0.5;
      const fx = spec.f(x0);
      const px = spec.poly(x0, deg);
      const err = Number.isFinite(fx) ? Math.abs(fx - px) : NaN;
      const clampedX0 = Math.max(xMin, Math.min(xMax, x0));

      let svg = '<svg class="lab-svg" viewBox="0 0 600 280" role="img" aria-label="泰勒展开动态曲线">';
      svg += '<defs><clipPath id="tClip"><rect x="' + c.pad.l + '" y="' + c.pad.t + '" width="' + (c.w - c.pad.l - c.pad.r) + '" height="' + (c.h - c.pad.t - c.pad.b) + '"/></clipPath></defs>';
      svg += axesSvg(c, { xStep, yStep });
      svg += '<g clip-path="url(#tClip)">';
      svg += '<path d="' + curvePath(c, spec.f, 220) + '" class="lab-curve-main"/>';
      svg += '<path d="' + curvePath(c, function (x) { return spec.poly(x, deg); }, 220) + '" class="lab-curve-alt"/>';
      if (Number.isFinite(fx) && Number.isFinite(px)) {
        const sx0 = c.sx(clampedX0).toFixed(1);
        svg += '<line x1="' + sx0 + '" y1="' + c.sy(Math.max(yMin, Math.min(yMax, fx))).toFixed(1) + '" x2="' + sx0 + '" y2="' + c.sy(Math.max(yMin, Math.min(yMax, px))).toFixed(1) + '" class="lab-err-line"/>';
        svg += '<circle cx="' + sx0 + '" cy="' + c.sy(Math.max(yMin, Math.min(yMax, fx))).toFixed(1) + '" r="4.5" class="lab-dot-main"/>';
        svg += '<circle cx="' + sx0 + '" cy="' + c.sy(Math.max(yMin, Math.min(yMax, px))).toFixed(1) + '" r="4.5" class="lab-dot-alt"/>';
      }
      svg += "</g></svg>";

      el.innerHTML =
        '<div class="lab-controls">' +
        '  <label class="lab-ctrl"><span>目标函数</span><select id="labTFn">' +
        Object.keys(TAYLOR_FUNCS).map(function (k) {
          return '<option value="' + k + '"' + (k === fnKey ? " selected" : "") + ">" + TAYLOR_FUNCS[k].label + "</option>";
        }).join("") +
        "  </select></label>" +
        '  <label class="lab-ctrl"><span>展开阶数 n = <strong>' + deg + '</strong></span><input type="range" id="labTDeg" min="1" max="9" step="1" value="' + deg + '"/></label>' +
        '  <label class="lab-ctrl"><span>检测点 x₀ = <strong>' + x0.toFixed(2) + '</strong></span><input type="range" id="labTX0" min="' + (xMin * 0.85).toFixed(2) + '" max="' + (xMax * 0.85).toFixed(2) + '" step="0.05" value="' + clampedX0.toFixed(2) + '"/></label>' +
        "</div>" +
        '<div class="lab-legend"><span><i class="lg-main"></i>原函数 f(x)</span><span><i class="lg-alt"></i>泰勒多项式 Pₙ(x)</span><span><i class="lg-err"></i>余项误差 |Rₙ(x₀)|</span></div>' +
        svg +
        '<div class="lab-readout">' +
        '  <div>' + math(spec.formula, true) + "</div>" +
        '  <div class="grid-3 small">' +
        '    <div class="lab-stat"><span>f(' + clampedX0.toFixed(2) + ")</span><strong>" + (Number.isFinite(fx) ? fx.toFixed(5) : "未定义") + "</strong></div>" +
        '    <div class="lab-stat"><span>P<sub>' + deg + "</sub>(" + clampedX0.toFixed(2) + ")</span><strong>" + px.toFixed(5) + "</strong></div>" +
        '    <div class="lab-stat"><span>|R<sub>' + deg + '</sub>| 误差</span><strong class="gold-txt">' + (Number.isFinite(err) ? err.toExponential(2) : "—") + "</strong></div>" +
        "  </div>" +
        '  <div class="hint-box small">' + global.CALC_MD.inline(spec.tip) + "</div>" +
        "</div>";

      el.querySelector("#labTFn").addEventListener("change", function (e) {
        fnKey = e.target.value;
        const r = TAYLOR_FUNCS[fnKey].range;
        x0 = Math.max(r[0] * 0.8, Math.min(r[1] * 0.8, x0));
        paint();
      });
      el.querySelector("#labTDeg").addEventListener("input", function (e) {
        deg = Number(e.target.value);
        paint();
      });
      el.querySelector("#labTX0").addEventListener("input", function (e) {
        x0 = Number(e.target.value);
        paint();
      });
    }
    paint();
  }

  // ==========================================================
  // LAB 2: Mean Value Theorems & Auxiliary Function φ(x)
  // ==========================================================
  function renderMvtLab(el) {
    let mode = "lagrange"; // rolle | lagrange | cauchy
    let bVal = 2.6;
    let skew = 0.35;

    function paint() {
      const a = 0.2;
      const b = bVal;
      // f(x) = skew*(x-1.2)^2 + 0.5*sin(1.8*x) + 1.0  (or adjusted for Rolle)
      const f = function (x) {
        if (mode === "rolle") {
          return 1.2 + skew * 2.2 * (x - a) * (b - x) + 0.28 * Math.sin(2.5 * (x - a));
        }
        return 0.6 + 0.45 * skew * x * x + 0.6 * Math.sin(1.3 * x);
      };
      const df = function (x) {
        const h = 1e-4;
        return (f(x + h) - f(x - h)) / (2 * h);
      };
      const fa = f(a);
      const fb = f(b);
      const chordSlope = mode === "rolle" ? 0 : (fb - fa) / (b - a);
      const phi = function (x) { return f(x) - fa - chordSlope * (x - a); };

      // Find xi where df(xi) ≈ chordSlope
      let bestXi = (a + b) / 2;
      let bestDiff = Infinity;
      for (let k = 1; k < 200; k++) {
        const x = a + (b - a) * (k / 200);
        const diff = Math.abs(df(x) - chordSlope);
        if (diff < bestDiff) {
          bestDiff = diff;
          bestXi = x;
        }
      }

      const c = makeCoord(600, 280, { l: 38, r: 22, t: 18, b: 26 }, -0.2, 3.6, -1.2, 3.6);
      const xA = c.sx(a), yA = c.sy(fa);
      const xB = c.sx(b), yB = c.sy(fb);
      const xX = c.sx(bestXi), yX = c.sy(f(bestXi));
      const tL = bestXi - 0.8, tR = bestXi + 0.8;
      const tanY1 = f(bestXi) + chordSlope * (tL - bestXi);
      const tanY2 = f(bestXi) + chordSlope * (tR - bestXi);

      let svg = '<svg class="lab-svg" viewBox="0 0 600 280" role="img" aria-label="中值定理几何桥梁">';
      svg += '<defs><clipPath id="mClip"><rect x="' + c.pad.l + '" y="' + c.pad.t + '" width="' + (c.w - c.pad.l - c.pad.r) + '" height="' + (c.h - c.pad.t - c.pad.b) + '"/></clipPath></defs>';
      svg += axesSvg(c, { xStep: 0.5, yStep: 1 });
      svg += '<g clip-path="url(#mClip)">';
      // φ(x) auxiliary curve
      svg += '<path d="' + curvePath(c, phi, 160, a, b) + '" class="lab-curve-aux"/>';
      // f(x) curve
      svg += '<path d="' + curvePath(c, f, 200, a - 0.2, b + 0.3) + '" class="lab-curve-main"/>';
      // chord AB
      svg += '<line x1="' + xA.toFixed(1) + '" y1="' + yA.toFixed(1) + '" x2="' + xB.toFixed(1) + '" y2="' + yB.toFixed(1) + '" class="lab-chord"/>';
      // tangent at xi
      svg += '<line x1="' + c.sx(tL).toFixed(1) + '" y1="' + c.sy(tanY1).toFixed(1) + '" x2="' + c.sx(tR).toFixed(1) + '" y2="' + c.sy(tanY2).toFixed(1) + '" class="lab-curve-alt"/>';
      // vertical drop from xi to phi(xi)
      svg += '<line x1="' + xX.toFixed(1) + '" y1="' + yX.toFixed(1) + '" x2="' + xX.toFixed(1) + '" y2="' + c.sy(phi(bestXi)).toFixed(1) + '" class="lab-err-line"/>';
      svg += '<circle cx="' + xA.toFixed(1) + '" cy="' + yA.toFixed(1) + '" r="4.5" class="lab-dot-main"/>';
      svg += '<circle cx="' + xB.toFixed(1) + '" cy="' + yB.toFixed(1) + '" r="4.5" class="lab-dot-main"/>';
      svg += '<circle cx="' + xX.toFixed(1) + '" cy="' + yX.toFixed(1) + '" r="5" class="lab-dot-alt"/>';
      svg += '<circle cx="' + xX.toFixed(1) + '" cy="' + c.sy(phi(bestXi)).toFixed(1) + '" r="4.5" class="lab-dot-aux"/>';
      svg += '<text x="' + (xX + 7).toFixed(1) + '" y="' + (yX - 8).toFixed(1) + '" class="lab-annot">ξ=' + bestXi.toFixed(2) + "</text>";
      svg += "</g></svg>";

      const desc = mode === "rolle"
        ? math("f(a)=f(b) \\implies \\exists \\xi \\in (a,b),\\; f'(\\xi) = 0", true)
        : mode === "lagrange"
          ? math("\\varphi(x) = f(x) - f(a) - \\frac{f(b)-f(a)}{b-a}(x-a),\\quad \\varphi(a)=\\varphi(b)=0", true)
          : math("\\varphi(x) = [f(b)-f(a)]g(x) - [g(b)-g(a)]f(x) \\implies \\frac{f'(\\xi)}{g'(\\xi)} = \\frac{f(b)-f(a)}{g(b)-g(a)}", true);

      el.innerHTML =
        '<div class="lab-controls">' +
        '  <label class="lab-ctrl"><span>定理视角</span><select id="labMMode">' +
        '    <option value="rolle"' + (mode === "rolle" ? " selected" : "") + ">罗尔定理（水平切线）</option>" +
        '    <option value="lagrange"' + (mode === "lagrange" ? " selected" : "") + ">拉格朗日（辅助函数归约）</option>" +
        '    <option value="cauchy"' + (mode === "cauchy" ? " selected" : "") + ">柯西定理（参数曲线斜率）</option>" +
        "  </select></label>" +
        '  <label class="lab-ctrl"><span>右端点 b = <strong>' + b.toFixed(2) + '</strong></span><input type="range" id="labMB" min="1.2" max="3.3" step="0.05" value="' + b + '"/></label>' +
        '  <label class="lab-ctrl"><span>曲率系数 k = <strong>' + skew.toFixed(2) + '</strong></span><input type="range" id="labMK" min="0.1" max="1.2" step="0.05" value="' + skew + '"/></label>' +
        "</div>" +
        '<div class="lab-legend"><span><i class="lg-main"></i>原曲线 f(x)</span><span><i class="lg-alt"></i>ξ 处平行切线</span><span><i class="lg-aux"></i>辅助函数 φ(x)（两端归零）</span></div>' +
        svg +
        '<div class="lab-readout">' + desc +
        '  <div class="grid-3 small">' +
        '    <div class="lab-stat"><span>弦斜率 k<sub>AB</sub></span><strong>' + chordSlope.toFixed(3) + "</strong></div>" +
        '    <div class="lab-stat"><span>切点 ξ</span><strong class="gold-txt">' + bestXi.toFixed(3) + "</strong></div>" +
        '    <div class="lab-stat"><span>切线斜率 f′(ξ)</span><strong>' + df(bestXi).toFixed(3) + "</strong></div>" +
        "  </div>" +
        '  <div class="hint-box small"><strong>本质洞察</strong>：拉格朗日并非新发明，而是把曲线沿着弦 AB 方向“拉平”成紫色辅助函数 φ(x)，让 φ(a)=φ(b)=0，瞬间化归为罗尔定理的极值点！</div>' +
        "</div>";

      el.querySelector("#labMMode").addEventListener("change", function (e) { mode = e.target.value; paint(); });
      el.querySelector("#labMB").addEventListener("input", function (e) { bVal = Number(e.target.value); paint(); });
      el.querySelector("#labMK").addEventListener("input", function (e) { skew = Number(e.target.value); paint(); });
    }
    paint();
  }

  // ==========================================================
  // LAB 3: Riemann Sum & Fundamental Theorem of Calculus
  // ==========================================================
  const FTC_FUNCS = {
    sin: { label: "sin(t)", f: Math.sin, tip: "光滑曲线 $\\sin t$ 的变上限积分 $\\Phi(x)=1-\\cos x$ 处处可导且 $\\Phi'(x)=\\sin x$。" },
    parabola: { label: "t² − 1（有正负抵消）", f: function (t) { return t * t - 1; }, tip: "注意！$t\\in(0,1)$ 位于 $t$ 轴下方，积分值累计为负，故 $\\Phi(x)$ 在 $(0,1)$ 单调递减，在 $x=1$ 取得极小值。" },
    gauss: { label: "exp(−t²/2)（积不出原函数）", f: function (t) { return Math.exp(-0.5 * t * t); }, tip: "🔥 **惊人结论**：$e^{-t^2/2}$ 的原函数无法写成初等函数，但变上限积分 $\\Phi(x)=\\int_0^x e^{-t^2/2}\\mathrm{d}t$ 却是严格存在的连续可导函数！" },
    jump: { label: "阶跃间断函数（可积不可导）", f: function (t) { return t < 1.5 ? 0.8 : 2.1; }, tip: "⚡ **核心辨析**：$f(t)$ 在 $t=1.5$ 有第一类跳跃间断点，但 $\\Phi(x)$ 依然**连续**！不过在 $x=1.5$ 处出现尖角（左导数 $0.8 \\ne$ 右导数 $2.1$），不可导！" },
  };

  function renderFtcLab(el) {
    let fnKey = "jump";
    let upper = 2.4;
    let nRect = 16;

    function paint() {
      const spec = FTC_FUNCS[fnKey];
      const f = spec.f;
      const a = 0;
      const xMax = 3.2;
      const c = makeCoord(600, 280, { l: 38, r: 22, t: 18, b: 26 }, -0.1, xMax, -1.5, 4.2);

      // Compute Phi(x) by fine midpoint sum
      const phi = function (x) {
        if (x <= a) return 0;
        const steps = 120;
        const dt = (x - a) / steps;
        let sum = 0;
        for (let i = 0; i < steps; i++) sum += f(a + (i + 0.5) * dt) * dt;
        return sum;
      };
      // Riemann sum with nRect rectangles on [a, upper]
      const dx = (upper - a) / nRect;
      let rSum = 0;
      let rects = "";
      for (let i = 0; i < nRect; i++) {
        const xm = a + (i + 0.5) * dx;
        const h = f(xm);
        rSum += h * dx;
        const rx = c.sx(a + i * dx);
        const rw = Math.max(1, c.sx(a + (i + 1) * dx) - rx);
        const ryTop = c.sy(Math.max(0, h));
        const ryBot = c.sy(Math.min(0, h));
        const cls = h >= 0 ? "lab-rect-pos" : "lab-rect-neg";
        rects += '<rect x="' + rx.toFixed(1) + '" y="' + ryTop.toFixed(1) + '" width="' + rw.toFixed(1) + '" height="' + Math.max(1, ryBot - ryTop).toFixed(1) + '" class="' + cls + '"/>';
      }

      const exactVal = phi(upper);
      let svg = '<svg class="lab-svg" viewBox="0 0 600 280" role="img" aria-label="黎曼和与变上限积分">';
      svg += '<defs><clipPath id="fClip"><rect x="' + c.pad.l + '" y="' + c.pad.t + '" width="' + (c.w - c.pad.l - c.pad.r) + '" height="' + (c.h - c.pad.t - c.pad.b) + '"/></clipPath></defs>';
      svg += axesSvg(c, { xStep: 0.5, yStep: 1, xLabel: "t / x" });
      svg += '<g clip-path="url(#fClip)">';
      svg += rects;
      svg += '<path d="' + curvePath(c, f, 200, a, xMax) + '" class="lab-curve-main"/>';
      svg += '<path d="' + curvePath(c, phi, 160, a, xMax) + '" class="lab-curve-alt"/>';
      svg += '<line x1="' + c.sx(upper).toFixed(1) + '" y1="' + c.pad.t + '" x2="' + c.sx(upper).toFixed(1) + '" y2="' + (c.h - c.pad.b) + '" class="lab-err-line"/>';
      svg += '<circle cx="' + c.sx(upper).toFixed(1) + '" cy="' + c.sy(exactVal).toFixed(1) + '" r="5" class="lab-dot-alt"/>';
      svg += "</g></svg>";

      el.innerHTML =
        '<div class="lab-controls">' +
        '  <label class="lab-ctrl"><span>被积函数 f(t)</span><select id="labFFn">' +
        Object.keys(FTC_FUNCS).map(function (k) {
          return '<option value="' + k + '"' + (k === fnKey ? " selected" : "") + ">" + FTC_FUNCS[k].label + "</option>";
        }).join("") +
        "  </select></label>" +
        '  <label class="lab-ctrl"><span>上限 x = <strong>' + upper.toFixed(2) + '</strong></span><input type="range" id="labFX" min="0.2" max="3.1" step="0.05" value="' + upper + '"/></label>' +
        '  <label class="lab-ctrl"><span>分区数 n = <strong>' + nRect + '</strong></span><input type="range" id="labFN" min="4" max="60" step="2" value="' + nRect + '"/></label>' +
        "</div>" +
        '<div class="lab-legend"><span><i class="lg-main"></i>被积函数 f(t)</span><span><i class="lg-alt"></i>变上限积分 Φ(x)</span><span><i class="lg-pos"></i>正面积</span><span><i class="lg-neg"></i>负面积</span></div>' +
        svg +
        '<div class="lab-readout">' +
        '  <div>' + math("\\Phi(x) = \\int_0^{" + upper.toFixed(2) + "} f(t)\\,\\mathrm{d}t \\approx \\sum_{i=1}^{" + nRect + "} f(\\xi_i)\\Delta t", true) + "</div>" +
        '  <div class="grid-3 small">' +
        '    <div class="lab-stat"><span>黎曼和近似</span><strong>' + rSum.toFixed(4) + "</strong></div>" +
        '    <div class="lab-stat"><span>精确 Φ(x)</span><strong class="gold-txt">' + exactVal.toFixed(4) + "</strong></div>" +
        '    <div class="lab-stat"><span>逼近误差</span><strong>' + Math.abs(exactVal - rSum).toExponential(2) + "</strong></div>" +
        "  </div>" +
        '  <div class="hint-box small">' + global.CALC_MD.inline(spec.tip) + "</div>" +
        "</div>";

      el.querySelector("#labFFn").addEventListener("change", function (e) { fnKey = e.target.value; paint(); });
      el.querySelector("#labFX").addEventListener("input", function (e) { upper = Number(e.target.value); paint(); });
      el.querySelector("#labFN").addEventListener("input", function (e) { nRect = Number(e.target.value); paint(); });
    }
    paint();
  }

  // ==========================================================
  // LAB 4: Method of Micro-elements (Disk vs Cylindrical Shell)
  // ==========================================================
  function renderMicroLab(el) {
    let region = "arch"; // arch: y=x-x^2 | sqrt: y=sqrt(x)
    let axis = "y"; // x (disk) | y (shell)
    let x0 = 0.55;

    function paint() {
      const f = region === "arch"
        ? function (x) { return Math.max(0, 3.2 * x * (1 - x)); }
        : function (x) { return Math.sqrt(Math.max(0, x)); };
      const exactVol = region === "arch"
        ? (axis === "x"
          ? Math.PI * (3.2 * 3.2) / 30
          : 2 * Math.PI * 3.2 / 12)
        : (axis === "x"
          ? Math.PI * 0.5
          : 2 * Math.PI * (2 / 5));

      const xSlice = Math.max(0.08, Math.min(0.95, x0));
      const ySlice = f(xSlice);
      const c = makeCoord(600, 280, { l: 42, r: 24, t: 20, b: 28 }, -0.2, 1.35, -0.35, 1.3);

      // Filled region path
      let fillD = "M" + c.sx(0).toFixed(1) + "," + c.sy(0).toFixed(1);
      for (let i = 0; i <= 80; i++) {
        const xv = i / 80;
        fillD += "L" + c.sx(xv).toFixed(1) + "," + c.sy(f(xv)).toFixed(1);
      }
      fillD += "L" + c.sx(1).toFixed(1) + "," + c.sy(0).toFixed(1) + "Z";

      let microSvg = "";
      if (axis === "x") {
        // Disk projection along x-axis
        const cx = c.sx(xSlice);
        const ry = Math.abs(c.sy(0) - c.sy(ySlice));
        microSvg += '<ellipse cx="' + cx.toFixed(1) + '" cy="' + c.sy(0).toFixed(1) + '" rx="9" ry="' + Math.max(3, ry * 0.85).toFixed(1) + '" class="lab-micro-shape"/>';
        microSvg += '<line x1="' + cx.toFixed(1) + '" y1="' + c.sy(0).toFixed(1) + '" x2="' + cx.toFixed(1) + '" y2="' + c.sy(ySlice).toFixed(1) + '" class="lab-curve-alt"/>';
      } else {
        // Cylindrical shell around y-axis
        const xL = c.sx(-xSlice * 0.16);
        const xR = c.sx(xSlice);
        const midX = c.sx(0);
        const rx = Math.max(4, xR - midX);
        const yTop = c.sy(ySlice);
        const yBot = c.sy(0);
        microSvg += '<rect x="' + (xR - 5).toFixed(1) + '" y="' + yTop.toFixed(1) + '" width="10" height="' + Math.max(2, yBot - yTop).toFixed(1) + '" class="lab-micro-shape"/>';
        microSvg += '<ellipse cx="' + midX.toFixed(1) + '" cy="' + yTop.toFixed(1) + '" rx="' + rx.toFixed(1) + '" ry="10" class="lab-micro-rim"/>';
        microSvg += '<ellipse cx="' + midX.toFixed(1) + '" cy="' + yBot.toFixed(1) + '" rx="' + rx.toFixed(1) + '" ry="10" class="lab-micro-rim-dash"/>';
        microSvg += '<line x1="' + xL.toFixed(1) + '" y1="' + yTop.toFixed(1) + '" x2="' + xR.toFixed(1) + '" y2="' + yTop.toFixed(1) + '" class="lab-err-line" opacity="0.3"/>';
      }

      let svg = '<svg class="lab-svg" viewBox="0 0 600 280" role="img" aria-label="微元法旋转体体积">';
      svg += axesSvg(c, { xStep: 0.25, yStep: 0.5 });
      svg += '<path d="' + fillD + '" class="lab-area-fill"/>';
      svg += '<path d="' + curvePath(c, f, 120, 0, 1) + '" class="lab-curve-main"/>';
      svg += microSvg;
      svg += '<text x="' + c.sx(xSlice + 0.04).toFixed(1) + '" y="' + Math.max(28, c.sy(ySlice) - 8).toFixed(1) + '" class="lab-annot">x₀=' + xSlice.toFixed(2) + ", h=" + ySlice.toFixed(2) + "</text>";
      svg += "</svg>";

      const dVTex = axis === "x"
        ? "\\mathrm{d}V = \\pi [f(x)]^2\\,\\mathrm{d}x \\quad\\Longrightarrow\\quad V = \\pi \\int_0^1 [f(x)]^2\\,\\mathrm{d}x \\approx " + exactVol.toFixed(4)
        : "\\mathrm{d}V = 2\\pi x\\, f(x)\\,\\mathrm{d}x \\quad\\Longrightarrow\\quad V = 2\\pi \\int_0^1 x\\,f(x)\\,\\mathrm{d}x \\approx " + exactVol.toFixed(4);

      const dVAtX0 = axis === "x"
        ? (Math.PI * ySlice * ySlice).toFixed(3) + "·dx"
        : (2 * Math.PI * xSlice * ySlice).toFixed(3) + "·dx";

      el.innerHTML =
        '<div class="lab-controls">' +
        '  <label class="lab-ctrl"><span>平面区域</span><select id="labUReg">' +
        '    <option value="arch"' + (region === "arch" ? " selected" : "") + ">拱形 y = 3.2x(1−x)</option>" +
        '    <option value="sqrt"' + (region === "sqrt" ? " selected" : "") + ">根式 y = √x (x∈[0,1])</option>" +
        "  </select></label>" +
        '  <label class="lab-ctrl"><span>旋转轴与方法</span><select id="labUAx">' +
        '    <option value="x"' + (axis === "x" ? " selected" : "") + ">绕 x 轴（圆盘法 πy²dx）</option>" +
        '    <option value="y"' + (axis === "y" ? " selected" : "") + ">绕 y 轴（柱壳法 2πxy dx）</option>" +
        "  </select></label>" +
        '  <label class="lab-ctrl"><span>微元切片 x₀ = <strong>' + xSlice.toFixed(2) + '</strong></span><input type="range" id="labUX0" min="0.1" max="0.92" step="0.02" value="' + xSlice + '"/></label>' +
        "</div>" +
        svg +
        '<div class="lab-readout">' +
        '  <div>' + math(dVTex, true) + "</div>" +
        '  <div class="grid-3 small">' +
        '    <div class="lab-stat"><span>当前切片高 y</span><strong>' + ySlice.toFixed(3) + "</strong></div>" +
        '    <div class="lab-stat"><span>微元体积 dV</span><strong class="gold-txt">' + dVAtX0 + "</strong></div>" +
        '    <div class="lab-stat"><span>总体积 V</span><strong>' + exactVol.toFixed(4) + "</strong></div>" +
        "  </div>" +
        '  <div class="hint-box small"><strong>口诀</strong>：绕 y 轴旋转时，如果反解 $x(y)$ 很麻烦（比如拱形或 $\\sin x$），果断用**柱壳法** $2\\pi x f(x)\\,\\mathrm{d}x$：把薄圆筒剪开摊平 = 周长 $2\\pi x$ × 高 $f(x)$ × 厚 $\\mathrm{d}x$！</div>' +
        "</div>";

      el.querySelector("#labUReg").addEventListener("change", function (e) { region = e.target.value; paint(); });
      el.querySelector("#labUAx").addEventListener("change", function (e) { axis = e.target.value; paint(); });
      el.querySelector("#labUX0").addEventListener("input", function (e) { x0 = Number(e.target.value); paint(); });
    }
    paint();
  }

  // ==========================================================
  // LAB 5: 2nd-Order Linear ODE Damping & Resonance (Ch 7)
  // ==========================================================
  function renderOdeLab(el) {
    let p = 0.6;
    let q = 4.0;
    let F0 = 1.0;
    let w = 2.0;

    function solveOdeRK4(xEnd, steps) {
      // y'' + p y' + q y = F0 cos(w x), y(0)=1, y'(0)=0
      const dt = xEnd / steps;
      const pts = [];
      let y = 1.0, v = 0.0;
      const acc = function (x, yy, vv) { return F0 * Math.cos(w * x) - p * vv - q * yy; };
      for (let i = 0; i <= steps; i++) {
        const x = i * dt;
        pts.push([x, y]);
        const k1y = v, k1v = acc(x, y, v);
        const k2y = v + 0.5 * dt * k1v, k2v = acc(x + 0.5 * dt, y + 0.5 * dt * k1y, v + 0.5 * dt * k1v);
        const k3y = v + 0.5 * dt * k2v, k3v = acc(x + 0.5 * dt, y + 0.5 * dt * k2y, v + 0.5 * dt * k2v);
        const k4y = v + dt * k3v, k4v = acc(x + dt, y + dt * k3y, v + dt * k3v);
        y += (dt / 6) * (k1y + 2 * k2y + 2 * k3y + k4y);
        v += (dt / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
      }
      return pts;
    }

    function paint() {
      const disc = p * p - 4 * q;
      const w0 = Math.sqrt(q);
      const isResonance = (F0 > 0.05 && Math.abs(p) < 0.05 && Math.abs(w - w0) < 0.08);
      const pts = solveOdeRK4(14, 280);
      let maxAbs = 1.8;
      pts.forEach(function (pt) { if (Math.abs(pt[1]) > maxAbs) maxAbs = Math.abs(pt[1]); });
      maxAbs = Math.min(6, maxAbs * 1.15);

      const c = makeCoord(600, 280, { l: 40, r: 22, t: 18, b: 26 }, 0, 14, -maxAbs, maxAbs);
      let d = "";
      pts.forEach(function (pt, idx) {
        const px = c.sx(pt[0]).toFixed(1);
        const py = c.sy(Math.max(-maxAbs, Math.min(maxAbs, pt[1]))).toFixed(1);
        d += (idx === 0 ? "M" : "L") + px + "," + py;
      });

      let regime = "";
      let yhTex = "";
      if (disc > 0.05) {
        regime = "过阻尼（Δ > 0，两不等实根）";
        const r1 = (-p + Math.sqrt(disc)) / 2;
        const r2 = (-p - Math.sqrt(disc)) / 2;
        yhTex = "y_h = C_1 e^{" + r1.toFixed(2) + "x} + C_2 e^{" + r2.toFixed(2) + "x}";
      } else if (Math.abs(disc) <= 0.05) {
        regime = "临界阻尼（Δ = 0，二重实根）";
        yhTex = "y_h = (C_1 + C_2 x)e^{" + (-p / 2).toFixed(2) + "x}";
      } else if (Math.abs(p) < 0.05) {
        regime = isResonance ? "🔥 无阻尼共振！（iω 是特征根，k = 1）" : "等幅简谐振动（纯虚根 ±" + w0.toFixed(2) + "i）";
        yhTex = "y_h = C_1 \\cos(" + w0.toFixed(2) + "x) + C_2 \\sin(" + w0.toFixed(2) + "x)";
      } else {
        const al = -p / 2;
        const be = Math.sqrt(-disc) / 2;
        regime = "欠阻尼衰减振荡（Δ < 0，共轭复根）";
        yhTex = "y_h = e^{" + al.toFixed(2) + "x}(C_1 \\cos " + be.toFixed(2) + "x + C_2 \\sin " + be.toFixed(2) + "x)";
      }

      const kVal = isResonance ? 1 : 0;
      const ypTex = F0 < 0.05
        ? "y^* = 0"
        : "y^* = " + (kVal ? "x" : "") + "(A\\cos " + w.toFixed(1) + "x + B\\sin " + w.toFixed(1) + "x)";

      let svg = '<svg class="lab-svg" viewBox="0 0 600 280" role="img" aria-label="二阶常系数微分方程响应">';
      svg += axesSvg(c, { xStep: 2, yStep: maxAbs > 3 ? 2 : 1 });
      if (isResonance) {
        // draw linear growth envelope
        const env = curvePath(c, function (x) { return 1 + (F0 / (2 * w0)) * x; }, 60, 0, 14);
        const env2 = curvePath(c, function (x) { return -(1 + (F0 / (2 * w0)) * x); }, 60, 0, 14);
        svg += '<path d="' + env + '" class="lab-curve-aux"/>';
        svg += '<path d="' + env2 + '" class="lab-curve-aux"/>';
      }
      svg += '<path d="' + d + '" class="lab-curve-main"/>';
      svg += "</svg>";

      el.innerHTML =
        '<div class="lab-controls">' +
        '  <label class="lab-ctrl"><span>阻尼 p = <strong>' + p.toFixed(1) + '</strong></span><input type="range" id="labOP" min="0" max="5" step="0.2" value="' + p + '"/></label>' +
        '  <label class="lab-ctrl"><span>刚度 q = <strong>' + q.toFixed(1) + '</strong></span><input type="range" id="labOQ" min="1" max="9" step="0.5" value="' + q + '"/></label>' +
        '  <label class="lab-ctrl"><span>外力 F₀ = <strong>' + F0.toFixed(1) + '</strong></span><input type="range" id="labOF" min="0" max="2" step="0.2" value="' + F0 + '"/></label>' +
        '  <label class="lab-ctrl"><span>激励 ω = <strong>' + w.toFixed(1) + '</strong></span><input type="range" id="labOW" min="0.5" max="3.5" step="0.1" value="' + w + '"/></label>' +
        "</div>" +
        svg +
        '<div class="lab-readout">' +
        '  <div>' + math("y'' + " + p.toFixed(1) + "y' + " + q.toFixed(1) + "y = " + F0.toFixed(1) + "\\cos(" + w.toFixed(1) + "x), \\quad y(0)=1,\\; y'(0)=0", true) + "</div>" +
        '  <div class="grid-2 small">' +
        '    <div class="lab-stat"><span>特征判别 Δ = p²−4q = ' + disc.toFixed(2) + "</span><strong" + (isResonance ? ' class="bad-txt"' : "") + ">" + regime + "</strong></div>" +
        '    <div class="lab-stat"><span>特解重根阶数 k = ' + kVal + "</span><div>" + math(ypTex, false) + "</div></div>" +
        "  </div>" +
        '  <div class="small" style="overflow-x:auto;">齐次通解：' + math(yhTex, false) + "</div>" +
        '  <div class="hint-box small">💡 试试把 <strong>p 拖到 0、q=4、ω=2.0、F₀>0</strong>：你将亲眼看到为什么 $r=\\pm 2i$ 与激励频率重合时特解必须乘 $x$（<strong>k=1</strong>）——振幅随 $x$ 线性发散发生共振！</div>' +
        "</div>";

      el.querySelector("#labOP").addEventListener("input", function (e) { p = Number(e.target.value); paint(); });
      el.querySelector("#labOQ").addEventListener("input", function (e) { q = Number(e.target.value); paint(); });
      el.querySelector("#labOF").addEventListener("input", function (e) { F0 = Number(e.target.value); paint(); });
      el.querySelector("#labOW").addEventListener("input", function (e) { w = Number(e.target.value); paint(); });
    }
    paint();
  }

  const LABS = {
    taylor: { title: "泰勒逼近 & 等价失效透视", ch: "Ch 1 & 3", render: renderTaylorLab },
    mvt: { title: "中值定理 & 辅助函数桥梁", ch: "Ch 3", render: renderMvtLab },
    ftc: { title: "黎曼和 & 变上限积分联动", ch: "Ch 5", render: renderFtcLab },
    micro: { title: "微元法：圆盘 vs 柱壳", ch: "Ch 6", render: renderMicroLab },
    ode: { title: "二阶微分方程阻尼与共振", ch: "Ch 7", render: renderOdeLab },
  };

  function mount(mode, container) {
    const key = (mode && LABS[mode]) ? mode : "taylor";
    LABS[key].render(container);
    return key;
  }

  global.CALC_LAB = { LABS: LABS, mount: mount };
})(window);
