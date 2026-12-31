// Offline Exam Suite Exporter (Photos PNG + A4 Print/PDF + Standalone HTML + Word .doc + Markdown .md)
// Zero external dependencies, 100% file:// & iOS Safari safe.
// Namespace: window.CALC_EXPORT
(function (global) {
  "use strict";

  let activeBackdrop = null;

  function esc(s) {
    return (global.CALC_MD && global.CALC_MD.escape)
      ? global.CALC_MD.escape(s)
      : String(s || "")
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;");
  }

  function mm(s) { return global.CALC_MATH ? global.CALC_MATH.renderMixed(s) : esc(s); }
  function md(s) { return global.CALC_MD ? global.CALC_MD.render(s) : esc(s); }

  const DIM_LABEL = {
    concept: "概念与判别",
    compute: "计算与变形",
    model: "建模与微分方程",
    proof: "中值与逻辑证明",
  };

  const SUP_MAP = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "+": "⁺", "-": "⁻", "=": "⁼", "(": "⁽", ")": "⁾", "n": "ⁿ", "i": "ⁱ", "x": "ˣ", "t": "ᵗ", "k": "ᵏ", "m": "ᵐ" };
  const SUB_MAP = { "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉", "+": "₊", "-": "₋", "n": "ₙ", "i": "ᵢ", "x": "ₓ", "k": "ₖ", "m": "ₘ" };

  function toSup(s) {
    return String(s).split("").map(function (c) { return SUP_MAP[c] || c; }).join("");
  }
  function toSub(s) {
    return String(s).split("").map(function (c) { return SUB_MAP[c] || c; }).join("");
  }

  function readBraced(str, idx) {
    if (str[idx] !== "{") return null;
    let depth = 0;
    for (let i = idx; i < str.length; i++) {
      if (str[i] === "\\" && i + 1 < str.length) { i++; continue; }
      if (str[i] === "{") depth++;
      else if (str[i] === "}") {
        depth--;
        if (depth === 0) return { content: str.slice(idx + 1, i), end: i + 1 };
      }
    }
    return null;
  }

  function convertTexCmds(tex) {
    let s = String(tex || "");
    // Handle \begin{cases}...\end{cases}
    s = s.replace(/\\begin\{cases\}([\s\S]*?)\\end\{cases\}/g, function (_, body) {
      return "{ " + body.replace(/\\\\/g, " ; ").replace(/&/g, " ") + " }";
    });
    s = s.replace(/\\begin\{aligned\}([\s\S]*?)\\end\{aligned\}/g, function (_, body) {
      return body.replace(/\\\\/g, "\n").replace(/&/g, " ");
    });
    // Iteratively resolve \frac, \tfrac, \dfrac, \sqrt, \mathrm, \text, \mathbf, \overline
    for (let pass = 0; pass < 6; pass++) {
      let changed = false;
      const fracIdx = s.search(/\\[dt]?frac\{/);
      if (fracIdx !== -1) {
        const open1 = s.indexOf("{", fracIdx);
        const a = readBraced(s, open1);
        if (a && s[a.end] === "{") {
          const b = readBraced(s, a.end);
          if (b) {
            const ac = a.content.trim();
            const bc = b.content.trim();
            const left = ac.length <= 2 && !/[+\-*/\s]/.test(ac) ? ac : "(" + ac + ")";
            const right = bc.length <= 2 && !/[+\-*/\s]/.test(bc) ? bc : "(" + bc + ")";
            s = s.slice(0, fracIdx) + left + "/" + right + s.slice(b.end);
            changed = true;
          }
        }
      }
      const sqIdx = s.indexOf("\\sqrt");
      if (sqIdx !== -1) {
        let pos = sqIdx + 5;
        let idxTxt = "";
        if (s[pos] === "[") {
          const closeB = s.indexOf("]", pos);
          if (closeB !== -1) { idxTxt = s.slice(pos + 1, closeB); pos = closeB + 1; }
        }
        if (s[pos] === "{") {
          const rad = readBraced(s, pos);
          if (rad) {
            const pre = idxTxt === "3" ? "∛" : (idxTxt ? toSup(idxTxt) + "√" : "√");
            s = s.slice(0, sqIdx) + pre + "(" + rad.content.trim() + ")" + s.slice(rad.end);
            changed = true;
          }
        }
      }
      const wrapRe = /\\(?:mathrm|text|mathbf|operatorname)\{/;
      const wm = wrapRe.exec(s);
      if (wm) {
        const open = s.indexOf("{", wm.index);
        const inner = readBraced(s, open);
        if (inner) {
          s = s.slice(0, wm.index) + inner.content + s.slice(inner.end);
          changed = true;
        }
      }
      if (!changed) break;
    }

    // Superscripts / subscripts
    s = s.replace(/\^\{([^{}]+)\}/g, function (_, g) {
      return /^[0-9+\-=()nixtkm]+$/.test(g) ? toSup(g) : "^(" + g + ")";
    });
    s = s.replace(/\^([0-9nixtkm])/g, function (_, g) { return toSup(g); });
    s = s.replace(/_\{([^{}]+)\}/g, function (_, g) {
      return /^[0-9+\-nixkm]+$/.test(g) ? toSub(g) : "_(" + g + ")";
    });
    s = s.replace(/_([0-9nixkm])/g, function (_, g) { return toSub(g); });

    const syms = [
      [/\\left|\\right|\\big|\\Big|\\bigg|\\Bigg/g, ""],
      [/\\quad|\\qquad/g, "  "],
      [/\\[,;:!]/g, " "],
      [/\\infty/g, "∞"], [/\\pi/g, "π"], [/\\alpha/g, "α"], [/\\beta/g, "β"],
      [/\\gamma/g, "γ"], [/\\delta/g, "δ"], [/\\Delta/g, "Δ"], [/\\theta/g, "θ"],
      [/\\lambda/g, "λ"], [/\\mu/g, "μ"], [/\\xi/g, "ξ"], [/\\eta/g, "η"],
      [/\\rho/g, "ρ"], [/\\sigma/g, "σ"], [/\\phi|\\varphi/g, "φ"], [/\\omega/g, "ω"],
      [/\\varepsilon|\\epsilon/g, "ε"], [/\\tau/g, "τ"],
      [/\\int/g, "∫"], [/\\sum/g, "∑"], [/\\prod/g, "∏"], [/\\lim/g, "lim"],
      [/\\cdot/g, "·"], [/\\times/g, "×"], [/\\pm/g, "±"], [/\\mp/g, "∓"],
      [/\\le|\\leq/g, "≤"], [/\\ge|\\geq/g, "≥"], [/\\ne|\\neq/g, "≠"],
      [/\\approx/g, "≈"], [/\\equiv/g, "≡"], [/\\sim/g, "∼"], [/\\in/g, "∈"],
      [/\\notin/g, "∉"], [/\\subset/g, "⊂"], [/\\cup/g, "∪"], [/\\cap/g, "∩"],
      [/\\forall/g, "∀"], [/\\exists/g, "∃"], [/\\partial/g, "∂"],
      [/\\to|\\rightarrow/g, "→"], [/\\leftarrow/g, "←"], [/\\leftrightarrow/g, "↔"],
      [/\\Rightarrow/g, "⇒"], [/\\implies/g, "⟹"], [/\\iff|\\Leftrightarrow/g, "⇔"],
      [/\\ldots|\\cdots|\\dots/g, "…"], [/\\mathbb\{R\}/g, "ℝ"], [/\\mathbb\{N\}/g, "ℕ"],
      [/\\mathbb\{Z\}/g, "ℤ"], [/\\ln/g, "ln"], [/\\log/g, "log"],
      [/\\arcsin/g, "arcsin"], [/\\arccos/g, "arccos"], [/\\arctan/g, "arctan"],
      [/\\sin/g, "sin"], [/\\cos/g, "cos"], [/\\tan/g, "tan"], [/\\cot/g, "cot"],
      [/\\sec/g, "sec"], [/\\csc/g, "csc"], [/\\sinh/g, "sinh"], [/\\cosh/g, "cosh"],
      [/\\exp/g, "exp"], [/\\max/g, "max"], [/\\min/g, "min"],
      [/\\{/g, "{"], [/\\}/g, "}"], [/\\\\/g, "\n"], [/\\ /g, " "],
      [/[{}]/g, ""],
    ];
    syms.forEach(function (pair) { s = s.replace(pair[0], pair[1]); });
    return s.replace(/ +/g, " ").trim();
  }

  function texToReadable(raw) {
    let s = String(raw || "");
    s = s.replace(/\$\$([\s\S]*?)\$\$/g, function (_, tex) { return "\n  " + convertTexCmds(tex) + "\n"; });
    s = s.replace(/\$([^$]+)\$/g, function (_, tex) { return convertTexCmds(tex); });
    s = s.replace(/\*\*([^*]+)\*\*/g, "$1").replace(/`([^`]+)`/g, "$1");
    s = s.replace(/^#{1,4}\s*/gm, "").replace(/^>\s*/gm, "· ");
    s = s.replace(/\n{3,}/g, "\n\n");
    return s.trim();
  }

  function sanitizeFilename(s) {
    return String(s || "calculus_paper").replace(/[\\/:*?"<>|\s]+/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "").slice(0, 80) || "calculus_paper";
  }

  function getProb(DATA, qid) {
    return DATA.problems.find(function (p) { return p.id === qid; }) || null;
  }

  function getCh(DATA, chId) {
    return DATA.chapters.find(function (c) { return c.id === chId; }) || null;
  }

  function collectSections(DATA, sheetIds, opts) {
    const o = opts || {};
    const dedupe = Boolean(o.dedupe);
    const seen = new Set();
    const sections = [];
    let globalNum = 0;
    let skipped = 0;

    if (o.customItems && o.customItems.length) {
      const probs = [];
      o.customItems.forEach(function (it, i) {
        const p = getProb(DATA, it.qid);
        if (!p) return;
        globalNum++;
        probs.push({ num: globalNum, localNum: i + 1, isBonus: false, prob: p, label: it.text || p.title });
      });
      sections.push({
        id: "CUSTOM",
        name: o.customTitle || "当前试卷",
        tag: "自定义组卷",
        desc: "包含 " + probs.length + " 道题",
        highlights: "",
        minutes: probs.reduce(function (a, x) { return a + (x.prob.minutes || 5); }, 0),
        problems: probs,
      });
      return { sections: sections, totalCount: globalNum, skippedCount: 0 };
    }

    (sheetIds || []).forEach(function (sid) {
      const sh = DATA.mockSheets.find(function (s) { return s.id === sid; });
      if (!sh) return;
      const all = sh.items.concat(sh.bonus ? [sh.bonus] : []);
      const probs = [];
      all.forEach(function (it, i) {
        const p = getProb(DATA, it.qid);
        if (!p) return;
        if (dedupe && seen.has(p.id)) { skipped++; return; }
        seen.add(p.id);
        globalNum++;
        probs.push({
          num: globalNum,
          localNum: i + 1,
          isBonus: Boolean(sh.bonus && i === all.length - 1),
          prob: p,
          label: it.text || p.title,
        });
      });
      if (probs.length) {
        sections.push({
          id: sh.id,
          name: sh.name,
          tag: sh.tag || (sh.group === "essence" ? "精华套卷" : "专项模拟卷"),
          desc: sh.desc || "",
          highlights: sh.highlights || "",
          minutes: sh.minutes || 90,
          problems: probs,
        });
      }
    });

    return { sections: sections, totalCount: globalNum, skippedCount: skipped };
  }

  // Standalone A4 Print/HTML CSS (embeds full CALC_MATH offline typesetting styles)
  const PRINT_CSS = [
    "@page { size: A4; margin: 13mm 13mm 15mm 13mm; }",
    "* { box-sizing: border-box; }",
    "body { margin: 0; padding: 0; background: #f3f1f8; color: #191426; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif; font-size: 13px; line-height: 1.58; }",
    ".no-print { position: sticky; top: 0; z-index: 10; background: #2e1065; color: #fff; padding: 10px 16px; display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }",
    ".no-print button { background: #f59e0b; color: #1e1200; border: none; border-radius: 7px; padding: 7px 14px; font-weight: 700; cursor: pointer; font-size: 13px; }",
    ".paper-wrap { max-width: 210mm; margin: 14px auto; background: #fff; padding: 14mm 14mm 16mm; box-shadow: 0 2px 16px rgba(0,0,0,0.08); }",
    ".paper-header { border-bottom: 2.5px solid #5b21b6; padding-bottom: 10px; margin-bottom: 14px; }",
    ".paper-badge { display: inline-block; background: #fef3c7; color: #92400e; border: 1px solid #f59e0b; font-size: 11px; font-weight: 700; padding: 2px 9px; border-radius: 999px; margin-bottom: 6px; }",
    ".paper-header h1 { margin: 0 0 4px; font-size: 20px; color: #1e1040; }",
    ".paper-meta { font-size: 11.5px; color: #5b5370; display: flex; flex-wrap: wrap; gap: 12px; }",
    ".sec-banner { background: #f3effc; border-left: 4px solid #6d28d9; padding: 8px 11px; margin: 16px 0 10px; page-break-after: avoid; break-after: avoid; }",
    ".sec-banner h2 { margin: 0 0 2px; font-size: 15px; color: #3b0764; }",
    ".sec-banner .sec-sub { font-size: 11.5px; color: #5b5370; }",
    ".prob-item { border: 1px solid #dcd6ec; border-radius: 7px; padding: 10px 12px; margin-bottom: 10px; page-break-inside: avoid; break-inside: avoid; background: #fff; }",
    ".prob-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; margin-bottom: 5px; }",
    ".prob-num { display: inline-block; background: #6d28d9; color: #fff; font-weight: 700; font-size: 11.5px; padding: 1px 7px; border-radius: 5px; margin-right: 5px; }",
    ".prob-num.bonus { background: #b45309; }",
    ".prob-tag { display: inline-block; background: #efecf8; color: #4c1d95; font-size: 10.5px; font-weight: 600; padding: 1px 6px; border-radius: 999px; margin-left: 4px; }",
    ".prob-title { font-weight: 700; font-size: 13.5px; color: #191426; }",
    ".prob-stem { font-size: 13px; line-height: 1.62; margin: 4px 0; }",
    ".answer-space { min-height: 92px; margin-top: 8px; border: 1px dashed #c8bede; border-radius: 5px; background: repeating-linear-gradient(to bottom, transparent, transparent 22px, rgba(109,40,217,0.06) 23px); padding: 4px 8px; font-size: 10.5px; color: #8c82a5; }",
    ".sol-panel { margin-top: 8px; padding: 8px 10px; background: #f7faf8; border-left: 3px solid #15803d; border-radius: 0 5px 5px 0; font-size: 12.2px; }",
    ".sig-panel { margin-top: 6px; padding: 5px 9px; background: #f5f3ff; border-left: 3px solid #6d28d9; font-size: 11.8px; }",
    ".pit-panel { margin-top: 6px; padding: 5px 9px; background: #fffbeb; border-left: 3px solid #b45309; font-size: 11.8px; }",
    ".paper-footer { margin-top: 16px; border-top: 1px dashed #dcd6ec; padding-top: 8px; font-size: 11px; color: #6c6382; text-align: center; }",
    // Embedded CALC_MATH styles
    ".math-inline, .math-display { font-family: 'Cambria Math', 'STIX Two Math', 'Latin Modern Math', 'Times New Roman', Georgia, serif; font-size: 1.04em; line-height: 1.35; }",
    ".math-inline { display: inline; padding: 0 1px; }",
    ".math-display { display: block; margin: 6px 0; padding: 7px 9px; background: #f7f5fc; border: 1px solid #e2dcf0; border-left: 3px solid #b45309; text-align: center; overflow-x: auto; }",
    ".math-expr { display: inline-block; text-align: left; white-space: nowrap; }",
    ".m-var { font-style: italic; padding-right: 0.04em; }",
    ".m-fn, .m-rm { font-style: normal; padding: 0 0.08em; }",
    ".m-bf { font-weight: 700; font-style: normal; }",
    ".m-text { font-family: 'PingFang SC', 'Microsoft YaHei', sans-serif; font-size: 0.88em; font-style: normal; }",
    ".m-op { padding: 0 0.14em; } .m-rel { padding: 0 0.22em; }",
    ".m-sp-thin { display: inline-block; width: 0.18em; } .m-sp-med { display: inline-block; width: 0.28em; } .m-sp-thick { display: inline-block; width: 0.36em; } .m-sp-quad { display: inline-block; width: 1em; } .m-sp-qquad { display: inline-block; width: 1.8em; }",
    ".m-frac { display: inline-flex; flex-direction: column; align-items: center; vertical-align: middle; margin: 0 0.15em; line-height: 1.15; font-size: 0.9em; }",
    ".m-tfrac { font-size: 0.8em; }",
    ".m-num { display: block; border-bottom: 1.15px solid currentColor; padding: 0 0.22em 1px; white-space: nowrap; }",
    ".m-den { display: block; padding: 1px 0.22em 0; white-space: nowrap; }",
    ".m-sqrt { display: inline-flex; align-items: baseline; vertical-align: middle; margin: 0 0.08em; }",
    ".m-sqrt-idx { font-size: 0.65em; margin-right: -0.18em; position: relative; top: -0.55em; }",
    ".m-sqrt-sign { font-size: 1.14em; line-height: 1; padding-right: 0.04em; }",
    ".m-rad { border-top: 1.2px solid currentColor; padding: 1px 0.15em 0 0.08em; display: inline-block; }",
    ".m-atom { display: inline; white-space: nowrap; }",
    ".m-sup, .m-prime { font-size: 0.72em; vertical-align: 0.48em; line-height: 0; }",
    ".m-sub { font-size: 0.72em; vertical-align: -0.25em; line-height: 0; }",
    ".m-subsup { display: inline-flex; flex-direction: column; vertical-align: middle; font-size: 0.68em; line-height: 1.02; margin-left: 0.06em; }",
    ".m-sup-i, .m-sub-i { display: block; text-align: left; }",
    ".m-bigop-stack { display: inline-flex; flex-direction: column; align-items: center; vertical-align: middle; line-height: 1.0; margin: 0 0.18em; }",
    ".m-bo-sup, .m-bo-sub { font-size: 0.68em; white-space: nowrap; }",
    ".m-bo-sym.m-int { font-size: 1.44em; } .m-bo-sym.m-sum { font-size: 1.34em; } .m-bo-sym.m-lim { font-family: 'Times New Roman', Georgia, serif; font-style: normal; font-size: 0.96em; }",
    ".m-delim-lg { font-size: 1.2em; vertical-align: middle; } .m-delim-xl { font-size: 1.5em; vertical-align: middle; }",
    ".m-over { border-top: 1.1px solid currentColor; display: inline-block; line-height: 1.1; } .m-under { border-bottom: 1.1px solid currentColor; display: inline-block; }",
    ".m-acc { display: inline-flex; flex-direction: column; align-items: center; vertical-align: middle; line-height: 0.85; } .m-acc-top { font-size: 0.65em; margin-bottom: -0.15em; }",
    ".m-cases { display: inline-flex; align-items: stretch; vertical-align: middle; margin: 0 0.14em; }",
    ".m-cases-brace { font-size: 2.1em; line-height: 0.9; font-weight: 300; padding-right: 0.1em; display: flex; align-items: center; }",
    ".m-cases-body { display: inline-flex; flex-direction: column; gap: 2px; text-align: left; font-size: 0.92em; }",
    ".m-cases-row { display: flex; gap: 10px; align-items: baseline; white-space: nowrap; } .m-cases-cond { color: #5b5370; font-size: 0.9em; }",
    ".m-mat { display: inline-flex; align-items: center; vertical-align: middle; gap: 2px; } .m-mat-br { font-size: 1.8em; line-height: 1; font-weight: 300; } .m-mat-grid { display: inline-flex; flex-direction: column; gap: 2px; padding: 0 3px; } .m-mat-row { display: flex; gap: 9px; justify-content: space-around; }",
    ".m-aligned { display: inline-flex; flex-direction: column; gap: 4px; text-align: left; } .m-aligned-row { display: flex; gap: 5px; align-items: baseline; white-space: nowrap; }",
    ".m-binom { display: inline-flex; flex-direction: column; align-items: center; vertical-align: middle; font-size: 0.82em; line-height: 1.05; padding: 0 2px; }",
    "p { margin: 4px 0; } ul, ol { margin: 4px 0; padding-left: 18px; }",
    "@media print { body { background: #fff; } .no-print { display: none !important; } .paper-wrap { margin: 0; padding: 0; box-shadow: none; max-width: 100%; } .prob-item { break-inside: avoid; } }",
  ].join("\n");

  function buildPrintHtml(DATA, bundleTitle, collected, opts) {
    const o = opts || {};
    const incSol = Boolean(o.includeSolutions);
    const today = new Date().toISOString().slice(0, 10);
    let body = "";
    body += '<div class="no-print"><span><strong>高数(上)研习站</strong> · ' + esc(bundleTitle) + '（共 ' + collected.totalCount + ' 题）</span><button type="button" onclick="window.print()">🖨 打印 / 另存为 PDF</button></div>';
    body += '<div class="paper-wrap">';
    body += '<header class="paper-header">';
    body += '  <div class="paper-badge">' + (incSol ? "完整解析版（含题眼 · 规范解 · 易错陷阱）" : "纯题目打印刷题卷（留白作答）") + "</div>";
    body += "  <h1>" + esc(bundleTitle) + "</h1>";
    body += '  <div class="paper-meta"><span>教材：同济大学《高等数学（上册）》第 1–7 章</span><span>题量：<strong>' + collected.totalCount + "</strong> 题" + (collected.skippedCount ? "（已去重 " + collected.skippedCount + " 题）" : "") + "</span><span>套卷数：" + collected.sections.length + " 套</span><span>生成日期：" + today + "</span></div>";
    body += "</header>";

    collected.sections.forEach(function (sec) {
      body += '<div class="sec-banner"><h2>' + esc(sec.name) + '</h2><div class="sec-sub">' + esc(sec.tag) + " · " + sec.problems.length + " 题 · 建议用时 " + sec.minutes + " min" + (sec.highlights ? " ｜ " + mm(sec.highlights) : "") + "</div></div>";
      sec.problems.forEach(function (entry) {
        const p = entry.prob;
        const ch = getCh(DATA, p.chapter);
        body += '<article class="prob-item">';
        body += '  <div class="prob-head"><div><span class="prob-num' + (entry.isBonus ? " bonus" : "") + '">' + (entry.isBonus ? "压轴加试 · " : "") + "第 " + entry.num + ' 题</span><span class="prob-title">' + esc(p.title) + '</span></div><div>' + (ch ? '<span class="prob-tag">Ch ' + ch.num + "</span>" : "") + '<span class="prob-tag">' + p.id.toUpperCase() + '</span><span class="prob-tag">' + esc(DIM_LABEL[p.dim] || p.dim) + '</span><span class="prob-tag">' + esc(p.difficulty) + "</span></div></div>";
        body += '  <div class="prob-stem">' + md(p.stem) + "</div>";
        if (incSol) {
          body += '  <div class="sig-panel"><strong>题眼信号：</strong>' + mm(p.signal) + "</div>";
          body += '  <div class="sol-panel"><strong>规范解答：</strong>' + md(p.solution) + "</div>";
          body += '  <div class="pit-panel"><strong>易错陷阱：</strong>' + mm(p.pitfall) + "</div>";
        } else {
          body += '  <div class="answer-space">作答 / 演算区</div>';
        }
        body += "</article>";
      });
    });
    body += '<footer class="paper-footer">同济版《高等数学（上册）》深度思维研习站 v2.2 · 纯离线生成（所有公式均已矢量排版）</footer>';
    body += "</div>";

    return "<!DOCTYPE html>\n<html lang=\"zh-CN\"><head><meta charset=\"UTF-8\" /><meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\" /><title>" + esc(bundleTitle) + "</title><style>\n" + PRINT_CSS + "\n</style></head><body>\n" + body + "\n</body></html>\n";
  }

  function buildWordHtml(DATA, bundleTitle, collected, opts) {
    const o = opts || {};
    const incSol = Boolean(o.includeSolutions);
    const today = new Date().toISOString().slice(0, 10);
    let h = '\uFEFF<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">';
    h += '<head><meta charset="utf-8"><title>' + esc(bundleTitle) + "</title>";
    h += "<style>body{font-family:'Microsoft YaHei','PingFang SC',sans-serif;font-size:10.5pt;color:#1a1428;line-height:1.55;}h1{color:#3b0764;border-bottom:2pt solid #5b21b6;padding-bottom:4pt;font-size:16pt;}h2{background:#f3effc;border-left:3pt solid #6d28d9;padding:4pt 8pt;font-size:12pt;color:#3b0764;margin-top:14pt;}table.q{width:100%;border-collapse:collapse;margin:7pt 0;}table.q td{border:1pt solid #d4cee6;padding:6pt 9pt;vertical-align:top;}.meta{color:#5b5370;font-size:9pt;}.math-inline,.math-display{font-family:'Cambria Math','Times New Roman',serif;}.m-frac{display:inline-block;text-align:center;}.sol{background:#f4fbf6;border-left:2.5pt solid #15803d;padding:5pt 8pt;margin-top:4pt;}.pit{background:#fffbeb;border-left:2.5pt solid #b45309;padding:4pt 8pt;margin-top:4pt;}.space{height:68pt;color:#9b92b5;font-size:8.5pt;}</style>";
    h += "</head><body>";
    h += "<h1>" + esc(bundleTitle) + "</h1>";
    h += '<p class="meta">教材：同济大学《高等数学（上册）》第 1–7 章 ｜ 版本：' + (incSol ? "完整含解答版" : "纯题目空白刷题卷") + " ｜ 题量：" + collected.totalCount + " 题" + (collected.skippedCount ? "（已去重 " + collected.skippedCount + " 题）" : "") + " ｜ 生成日期：" + today + "</p>";

    collected.sections.forEach(function (sec) {
      h += "<h2>" + esc(sec.name) + "（" + sec.problems.length + " 题 · " + sec.minutes + " min）</h2>";
      if (sec.highlights) h += '<p class="meta">' + esc(texToReadable(sec.highlights)) + "</p>";
      sec.problems.forEach(function (entry) {
        const p = entry.prob;
        const ch = getCh(DATA, p.chapter);
        h += '<table class="q"><tr><td>';
        h += "<p><strong>【" + (entry.isBonus ? "压轴加试 · " : "") + "第 " + entry.num + " 题】 " + esc(p.title) + "</strong> <span class=\"meta\">[" + p.id.toUpperCase() + (ch ? " · Ch " + ch.num : "") + " · " + esc(p.difficulty) + "]</span></p>";
        h += "<p>" + esc(texToReadable(p.stem)).replace(/\n/g, "<br/>") + "</p>";
        if (incSol) {
          h += '<p class="meta"><strong>题眼：</strong>' + esc(texToReadable(p.signal)) + "</p>";
          h += '<div class="sol"><strong>规范解答：</strong><br/>' + esc(texToReadable(p.solution)).replace(/\n/g, "<br/>") + "</div>";
          h += '<div class="pit"><strong>易错陷阱：</strong>' + esc(texToReadable(p.pitfall)) + "</div>";
        } else {
          h += '<p class="space">（演算 / 作答区）</p>';
        }
        h += "</td></tr></table>";
      });
    });
    h += "</body></html>";
    return h;
  }

  function buildMarkdown(DATA, bundleTitle, collected, opts) {
    const o = opts || {};
    const incSol = Boolean(o.includeSolutions);
    const today = new Date().toISOString().slice(0, 10);
    const lines = [];
    lines.push("# " + bundleTitle);
    lines.push("");
    lines.push("> 同济大学《高等数学（上册）》第 1–7 章 ｜ " + (incSol ? "完整含解答版" : "纯题目空白刷题卷") + " ｜ 共 **" + collected.totalCount + "** 题" + (collected.skippedCount ? "（已去重 " + collected.skippedCount + " 题）" : "") + " ｜ 生成于 " + today);
    lines.push("");
    collected.sections.forEach(function (sec) {
      lines.push("## " + sec.name);
      lines.push("");
      if (sec.desc) lines.push("*" + sec.desc + "*");
      if (sec.highlights) lines.push(sec.highlights);
      lines.push("");
      sec.problems.forEach(function (entry) {
        const p = entry.prob;
        const ch = getCh(DATA, p.chapter);
        lines.push("### " + (entry.isBonus ? "【压轴加试】" : "") + entry.num + ". " + p.title + " `[" + p.id.toUpperCase() + (ch ? " · Ch " + ch.num : "") + " · " + p.difficulty + "]`");
        lines.push("");
        lines.push(p.stem);
        lines.push("");
        if (incSol) {
          lines.push("- **题眼信号**：" + p.signal);
          lines.push("- **规范解答**：");
          lines.push("");
          lines.push(p.solution);
          lines.push("");
          lines.push("- **易错陷阱**：" + p.pitfall);
        } else {
          lines.push("---");
        }
        lines.push("");
      });
    });
    return lines.join("\n");
  }

  // Pure Canvas 2D Exam Paper Photo Generator (zero CORS taint, auto-paginated)
  function wrapTextLines(ctx, text, maxW) {
    const out = [];
    const paras = String(text || "").split(/\n/);
    paras.forEach(function (para) {
      if (!para.trim()) { out.push(""); return; }
      let line = "";
      for (let i = 0; i < para.length; i++) {
        const ch = para[i];
        const test = line + ch;
        if (ctx.measureText(test).width > maxW && line.length > 0) {
          out.push(line);
          line = ch;
        } else {
          line = test;
        }
      }
      if (line) out.push(line);
    });
    return out;
  }

  function renderPaperToPngPages(DATA, bundleTitle, collected, opts) {
    const o = opts || {};
    const incSol = Boolean(o.includeSolutions);
    const W = 1080;
    const PAD_X = 48;
    const INNER_W = W - PAD_X * 2;
    const MAX_PAGE_H = 5200;
    const DPR = 1.5;
    const FONT_SANS = "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', 'Segoe UI', sans-serif";
    const FONT_MATH = "'Cambria Math', 'PingFang SC', 'Microsoft YaHei', sans-serif";

    const probe = document.createElement("canvas");
    const pctx = probe.getContext("2d");

    // Pre-layout blocks into pages
    const pages = [];
    let curBlocks = [];
    let curY = 170;

    function flushPage() {
      if (!curBlocks.length) return;
      pages.push({ blocks: curBlocks, height: curY + 70 });
      curBlocks = [];
      curY = 76;
    }

    collected.sections.forEach(function (sec) {
      pctx.font = "700 24px " + FONT_SANS;
      const subLines = sec.highlights ? wrapTextLines(pctx, texToReadable(sec.highlights), INNER_W - 28) : [];
      const secH = 66 + (subLines.length ? subLines.length * 26 + 8 : 0);
      if (curBlocks.length && curY + secH + 200 > MAX_PAGE_H) flushPage();
      curBlocks.push({ kind: "section", y: curY, h: secH, title: sec.name, sub: subLines, meta: sec.tag + " · " + sec.problems.length + " 题 · " + sec.minutes + " min" });
      curY += secH + 16;

      sec.problems.forEach(function (entry) {
        const p = entry.prob;
        const ch = getCh(DATA, p.chapter);
        pctx.font = "700 23px " + FONT_SANS;
        const headText = (entry.isBonus ? "【加试】" : "") + entry.num + ". " + p.title;
        const headLines = wrapTextLines(pctx, headText, INNER_W - 210);
        pctx.font = "400 21px " + FONT_MATH;
        const stemLines = wrapTextLines(pctx, texToReadable(p.stem), INNER_W - 44);
        let solLines = [];
        let pitLines = [];
        if (incSol) {
          pctx.font = "400 19px " + FONT_MATH;
          solLines = wrapTextLines(pctx, "【解】" + texToReadable(p.solution), INNER_W - 60);
          pitLines = wrapTextLines(pctx, "【避坑】" + texToReadable(p.pitfall), INNER_W - 60);
        }
        const blankH = incSol ? (solLines.length * 27 + pitLines.length * 26 + 44) : 112;
        const cardH = 30 + headLines.length * 32 + 12 + stemLines.length * 31 + 16 + blankH + 18;
        if (curBlocks.length > 1 && curY + cardH > MAX_PAGE_H) flushPage();
        curBlocks.push({
          kind: "prob",
          y: curY,
          h: cardH,
          isBonus: entry.isBonus,
          headLines: headLines,
          tag: p.id.toUpperCase() + (ch ? " · Ch" + ch.num : "") + " · " + p.difficulty,
          stemLines: stemLines,
          solLines: solLines,
          pitLines: pitLines,
          incSol: incSol,
        });
        curY += cardH + 18;
      });
    });
    flushPage();

    const baseName = sanitizeFilename(bundleTitle + (incSol ? "_含解答" : "_纯题卷"));
    const totalPages = pages.length;
    return pages.map(function (pg, pi) {
      const c = document.createElement("canvas");
      c.width = Math.round(W * DPR);
      c.height = Math.round(pg.height * DPR);
      const ctx = c.getContext("2d");
      ctx.scale(DPR, DPR);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, W, pg.height);

      // Header on page 1, slim bar on subsequent pages
      if (pi === 0) {
        const grad = ctx.createLinearGradient(0, 0, W, 140);
        grad.addColorStop(0, "#3b0764");
        grad.addColorStop(1, "#6d28d9");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, W, 142);
        ctx.fillStyle = "#fbbf24";
        ctx.font = "700 18px " + FONT_SANS;
        ctx.fillText("同济版《高等数学（上册）》第 1–7 章 · " + (incSol ? "完整解析版" : "纯题目打印刷题卷"), PAD_X, 42);
        ctx.fillStyle = "#ffffff";
        ctx.font = "800 30px " + FONT_SANS;
        ctx.fillText(bundleTitle.slice(0, 30), PAD_X, 88);
        ctx.fillStyle = "#e9d5ff";
        ctx.font = "400 18px " + FONT_SANS;
        ctx.fillText("共 " + collected.totalCount + " 题 · " + collected.sections.length + " 套卷 · 第 " + (pi + 1) + "/" + totalPages + " 页", PAD_X, 122);
      } else {
        ctx.fillStyle = "#f3effc";
        ctx.fillRect(0, 0, W, 52);
        ctx.fillStyle = "#4c1d95";
        ctx.font = "700 18px " + FONT_SANS;
        ctx.fillText(bundleTitle.slice(0, 34) + "（续）", PAD_X, 33);
        ctx.textAlign = "right";
        ctx.fillText("第 " + (pi + 1) + " / " + totalPages + " 页", W - PAD_X, 33);
        ctx.textAlign = "left";
      }

      pg.blocks.forEach(function (blk) {
        if (blk.kind === "section") {
          ctx.fillStyle = "#f3effc";
          ctx.fillRect(PAD_X, blk.y, INNER_W, blk.h);
          ctx.fillStyle = "#6d28d9";
          ctx.fillRect(PAD_X, blk.y, 7, blk.h);
          ctx.fillStyle = "#3b0764";
          ctx.font = "800 23px " + FONT_SANS;
          ctx.fillText(blk.title, PAD_X + 20, blk.y + 32);
          ctx.fillStyle = "#6d28d9";
          ctx.font = "600 16px " + FONT_SANS;
          ctx.fillText(blk.meta, PAD_X + 20, blk.y + 56);
          ctx.fillStyle = "#5b5370";
          ctx.font = "400 17px " + FONT_SANS;
          blk.sub.forEach(function (ln, li) {
            ctx.fillText(ln, PAD_X + 20, blk.y + 82 + li * 26);
          });
        } else {
          // Problem Card
          ctx.fillStyle = "#ffffff";
          ctx.strokeStyle = blk.isBonus ? "#d97706" : "#d6cfe8";
          ctx.lineWidth = blk.isBonus ? 2 : 1.5;
          ctx.fillRect(PAD_X, blk.y, INNER_W, blk.h);
          ctx.strokeRect(PAD_X, blk.y, INNER_W, blk.h);

          let ty = blk.y + 36;
          ctx.fillStyle = blk.isBonus ? "#92400e" : "#1c1629";
          ctx.font = "700 23px " + FONT_SANS;
          blk.headLines.forEach(function (ln, li) {
            ctx.fillText(ln, PAD_X + 20, ty + li * 32);
          });
          ctx.fillStyle = "#6d28d9";
          ctx.font = "600 16px " + FONT_SANS;
          ctx.textAlign = "right";
          ctx.fillText(blk.tag, PAD_X + INNER_W - 18, blk.y + 33);
          ctx.textAlign = "left";
          ty += blk.headLines.length * 32 + 8;

          ctx.fillStyle = "#241d33";
          ctx.font = "400 21px " + FONT_MATH;
          blk.stemLines.forEach(function (ln, li) {
            ctx.fillText(ln, PAD_X + 20, ty + li * 31);
          });
          ty += blk.stemLines.length * 31 + 14;

          if (blk.incSol) {
            const solH = blk.solLines.length * 27 + 16;
            ctx.fillStyle = "#f2fbf5";
            ctx.fillRect(PAD_X + 18, ty, INNER_W - 36, solH);
            ctx.fillStyle = "#15803d";
            ctx.fillRect(PAD_X + 18, ty, 5, solH);
            ctx.fillStyle = "#14532d";
            ctx.font = "400 19px " + FONT_MATH;
            blk.solLines.forEach(function (ln, li) {
              ctx.fillText(ln, PAD_X + 32, ty + 25 + li * 27);
            });
            ty += solH + 10;

            const pitH = blk.pitLines.length * 26 + 14;
            ctx.fillStyle = "#fffbeb";
            ctx.fillRect(PAD_X + 18, ty, INNER_W - 36, pitH);
            ctx.fillStyle = "#d97706";
            ctx.fillRect(PAD_X + 18, ty, 5, pitH);
            ctx.fillStyle = "#78350f";
            ctx.font = "400 18px " + FONT_MATH;
            blk.pitLines.forEach(function (ln, li) {
              ctx.fillText(ln, PAD_X + 32, ty + 24 + li * 26);
            });
          } else {
            ctx.strokeStyle = "#cbc2e0";
            ctx.setLineDash([6, 5]);
            ctx.strokeRect(PAD_X + 18, ty, INNER_W - 36, 102);
            ctx.setLineDash([]);
            ctx.fillStyle = "#9c93b5";
            ctx.font = "400 15px " + FONT_SANS;
            ctx.fillText("作答 / 演算区", PAD_X + 30, ty + 24);
          }
        }
      });

      // Footer
      ctx.fillStyle = "#7a7191";
      ctx.font = "400 15px " + FONT_SANS;
      ctx.textAlign = "center";
      ctx.fillText("高数(上)·深度思维研习站 v2.2  ｜  第 " + (pi + 1) + " / " + totalPages + " 页", W / 2, pg.height - 28);
      ctx.textAlign = "left";

      return {
        filename: baseName + (totalPages > 1 ? "_P" + (pi + 1) : "") + ".png",
        dataUrl: c.toDataURL("image/png"),
        width: c.width,
        height: c.height,
        pageNum: pi + 1,
        totalPages: totalPages,
      };
    });
  }

  function downloadBlob(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function downloadDataUrl(dataUrl, filename) {
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  function closeModal() {
    if (!activeBackdrop) return;
    const { backdrop, keyListener } = activeBackdrop;
    if (keyListener) window.removeEventListener("keydown", keyListener);
    if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
    activeBackdrop = null;
    document.body.style.overflow = "";
  }

  function openModal(DATA, preset) {
    closeModal();
    const isCustom = Boolean(preset && typeof preset === "object" && preset.customItems);
    const essenceIds = DATA.mockSheets.filter(function (s) { return s.group === "essence"; }).map(function (s) { return s.id; });
    let selected = new Set();
    if (!isCustom) {
      if (preset === "ESSENCE_ALL") essenceIds.forEach(function (id) { selected.add(id); });
      else if (preset === "ALL_10") DATA.mockSheets.forEach(function (s) { selected.add(s.id); });
      else if (typeof preset === "string" && DATA.mockSheets.some(function (s) { return s.id === preset; })) selected.add(preset);
      else essenceIds.forEach(function (id) { selected.add(id); });
    }

    const backdrop = document.createElement("div");
    backdrop.className = "export-modal-backdrop";
    backdrop.id = "calcExportBackdrop";

    const modal = document.createElement("div");
    modal.className = "export-modal";
    modal.id = "calcExportModal";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");

    let html = '<div class="row-between"><strong>📤 导出试卷为高清照片 (PNG) / 文档 (PDF · Word · MD)</strong><button type="button" class="btn sm" id="expClose">✕ 关闭</button></div>';

    if (isCustom) {
      html += '<div class="signal-box small">当前导出：<strong>' + esc(preset.customTitle || "当前试卷") + "</strong>（共 " + preset.customItems.length + " 题）</div>";
    } else {
      html += '<div class="row">';
      html += '  <button type="button" class="btn sm gold" id="expPreEssence">🌟 5套精华合集 (S1–S5)</button>';
      html += '  <button type="button" class="btn sm" id="expPreAll">📚 全部10套合集</button>';
      html += '  <button type="button" class="btn sm" id="expPreNone">清空选择</button>';
      html += '  <span class="badge accent" id="expCountBadge"></span>';
      html += "</div>";
      html += '<div class="export-sheet-grid" id="expSheetGrid">';
      DATA.mockSheets.forEach(function (sh) {
        const cnt = sh.items.length + (sh.bonus ? 1 : 0);
        const isEss = sh.group === "essence";
        html += '<label class="export-sheet-opt' + (isEss ? " essence" : "") + '"><input type="checkbox" data-expsheet="' + sh.id + '"' + (selected.has(sh.id) ? " checked" : "") + '/><span><strong>' + esc(sh.id) + "</strong> · " + esc(sh.tag || sh.name.slice(0, 12)) + ' <small class="muted">(' + cnt + "题)</small></span></label>";
      });
      html += "</div>";
    }

    html += '<div class="row">';
    html += '  <label class="toggle-label"><input type="radio" name="expMode" value="blank" checked/> 纯题目空白刷题卷</label>';
    html += '  <label class="toggle-label"><input type="radio" name="expMode" value="sol"/> 完整含解答卷（含题眼·步骤·避坑）</label>';
    if (!isCustom) html += '  <label class="toggle-label"><input type="checkbox" id="expDedupe" checked/> 多套合并自动去重</label>';
    html += "</div>";

    html += '<div class="grid-2">';
    html += '  <button type="button" class="btn gold" id="expGenPng">🖼️ 生成高清长图 (PNG 照片)</button>';
    html += '  <button type="button" class="btn primary" id="expPrintPdf">🖨️ 打印 / 另存为 A4 PDF</button>';
    html += '  <button type="button" class="btn" id="expDlHtml">🌐 下载 A4 排版文档 (.html)</button>';
    html += '  <button type="button" class="btn" id="expDlDoc">📘 导出 Word 文档 (.doc)</button>';
    html += "</div>";
    html += '<button type="button" class="btn sm" id="expDlMd">📝 导出 Markdown 源码 (.md，含完整 LaTeX 公式)</button>';
    html += '<div id="expStatus" class="small muted"></div>';
    html += '<div id="expPngPreview" class="export-png-preview"></div>';

    modal.innerHTML = html;
    backdrop.appendChild(modal);
    document.body.appendChild(backdrop);
    document.body.style.overflow = "hidden";

    const statusEl = modal.querySelector("#expStatus");
    const previewEl = modal.querySelector("#expPngPreview");
    const badgeEl = modal.querySelector("#expCountBadge");

    function getOpts() {
      const modeEl = modal.querySelector('input[name="expMode"]:checked');
      const dedupeEl = modal.querySelector("#expDedupe");
      return {
        includeSolutions: Boolean(modeEl && modeEl.value === "sol"),
        dedupe: Boolean(dedupeEl && dedupeEl.checked),
      };
    }

    function getBundleTitle(ids) {
      if (isCustom) return preset.customTitle || "当前试卷";
      if (ids.length === 1) {
        const sh = DATA.mockSheets.find(function (s) { return s.id === ids[0]; });
        return sh ? sh.name : ids[0];
      }
      if (ids.length === essenceIds.length && essenceIds.every(function (id) { return ids.indexOf(id) !== -1; })) {
        return "高数(上)_精华与重点综合5套合集(S1-S5)";
      }
      if (ids.length === DATA.mockSheets.length) {
        return "高数(上)_全部10套模拟卷总集";
      }
      return "高数(上)_自选套卷合集(" + ids.join("+") + ")";
    }

    function getCollected() {
      const opts = getOpts();
      if (isCustom) {
        const col = collectSections(DATA, [], { customTitle: preset.customTitle, customItems: preset.customItems });
        return { title: getBundleTitle([]), collected: col, opts: opts };
      }
      const ids = Array.from(selected);
      const col = collectSections(DATA, ids, opts);
      return { title: getBundleTitle(ids), collected: col, opts: opts };
    }

    function syncBadge() {
      if (!badgeEl) return;
      const { collected } = getCollected();
      badgeEl.textContent = "已选 " + collected.sections.length + " 套 · 共 " + collected.totalCount + " 题" + (collected.skippedCount ? "（去重 " + collected.skippedCount + "）" : "");
    }

    function syncCheckboxes() {
      modal.querySelectorAll("[data-expsheet]").forEach(function (cb) {
        cb.checked = selected.has(cb.getAttribute("data-expsheet"));
      });
      syncBadge();
    }

    syncBadge();

    modal.querySelectorAll("[data-expsheet]").forEach(function (cb) {
      cb.addEventListener("change", function () {
        const id = cb.getAttribute("data-expsheet");
        if (cb.checked) selected.add(id); else selected.delete(id);
        syncBadge();
      });
    });
    const dedEl = modal.querySelector("#expDedupe");
    if (dedEl) dedEl.addEventListener("change", syncBadge);
    const pe = modal.querySelector("#expPreEssence");
    if (pe) pe.addEventListener("click", function () { selected = new Set(essenceIds); syncCheckboxes(); });
    const pa = modal.querySelector("#expPreAll");
    if (pa) pa.addEventListener("click", function () { selected = new Set(DATA.mockSheets.map(function (s) { return s.id; })); syncCheckboxes(); });
    const pn = modal.querySelector("#expPreNone");
    if (pn) pn.addEventListener("click", function () { selected = new Set(); syncCheckboxes(); });

    modal.querySelector("#expGenPng").addEventListener("click", function () {
      const info = getCollected();
      if (!info.collected.totalCount) { statusEl.textContent = "⚠ 请至少选择 1 套试卷！"; return; }
      statusEl.textContent = "正在渲染高清 PNG 长图…";
      setTimeout(function () {
        try {
          const imgs = renderPaperToPngPages(DATA, info.title, info.collected, info.opts);
          statusEl.textContent = "✅ 已生成 " + imgs.length + " 张高清 PNG 长图（电脑点「下载」，手机可长按图片直接存相册）";
          let ph = "";
          imgs.forEach(function (im, i) {
            ph += '<div class="export-png-card">';
            ph += '  <div class="row-between small"><strong>' + esc(im.filename) + '</strong><span>' + im.width + "×" + im.height + 'px</span><button type="button" class="btn sm primary" data-dlpng="' + i + '">下载这张照片</button></div>';
            ph += '  <img src="' + im.dataUrl + '" alt="' + esc(im.filename) + '" />';
            ph += "</div>";
          });
          previewEl.innerHTML = ph;
          previewEl.querySelectorAll("[data-dlpng]").forEach(function (b) {
            b.addEventListener("click", function () {
              const im = imgs[Number(b.getAttribute("data-dlpng"))];
              if (im) downloadDataUrl(im.dataUrl, im.filename);
            });
          });
        } catch (err) {
          statusEl.textContent = "生成长图失败：" + err.message;
        }
      }, 20);
    });

    modal.querySelector("#expPrintPdf").addEventListener("click", function () {
      const info = getCollected();
      if (!info.collected.totalCount) { statusEl.textContent = "⚠ 请至少选择 1 套试卷！"; return; }
      const htmlDoc = buildPrintHtml(DATA, info.title, info.collected, info.opts);
      const win = window.open("", "_blank");
      if (win && win.document) {
        win.document.open();
        win.document.write(htmlDoc);
        win.document.close();
        setTimeout(function () { try { win.focus(); win.print(); } catch (e) {} }, 250);
        statusEl.textContent = "✅ 已打开 A4 排版打印窗口，请选择「另存为 PDF」保存！";
      } else {
        const fn = sanitizeFilename(info.title + (info.opts.includeSolutions ? "_含解答" : "_纯题卷")) + ".html";
        downloadBlob(htmlDoc, fn, "text/html;charset=utf-8");
        statusEl.textContent = "⚠ 浏览器拦截了弹窗，已自动下载独立 A4 HTML 文档，打开后按 Ctrl+P 即可另存 PDF。";
      }
    });

    modal.querySelector("#expDlHtml").addEventListener("click", function () {
      const info = getCollected();
      if (!info.collected.totalCount) { statusEl.textContent = "⚠ 请至少选择 1 套试卷！"; return; }
      const fn = sanitizeFilename(info.title + (info.opts.includeSolutions ? "_含解答" : "_纯题卷")) + ".html";
      downloadBlob(buildPrintHtml(DATA, info.title, info.collected, info.opts), fn, "text/html;charset=utf-8");
      statusEl.textContent = "✅ 已下载独立排版文档：" + fn;
    });

    modal.querySelector("#expDlDoc").addEventListener("click", function () {
      const info = getCollected();
      if (!info.collected.totalCount) { statusEl.textContent = "⚠ 请至少选择 1 套试卷！"; return; }
      const fn = sanitizeFilename(info.title + (info.opts.includeSolutions ? "_含解答" : "_纯题卷")) + ".doc";
      downloadBlob(buildWordHtml(DATA, info.title, info.collected, info.opts), fn, "application/msword;charset=utf-8");
      statusEl.textContent = "✅ 已导出 Word 文档（可用 Word / WPS 直接打开编辑）：" + fn;
    });

    modal.querySelector("#expDlMd").addEventListener("click", function () {
      const info = getCollected();
      if (!info.collected.totalCount) { statusEl.textContent = "⚠ 请至少选择 1 套试卷！"; return; }
      const fn = sanitizeFilename(info.title + (info.opts.includeSolutions ? "_含解答" : "_纯题卷")) + ".md";
      downloadBlob(buildMarkdown(DATA, info.title, info.collected, info.opts), fn, "text/markdown;charset=utf-8");
      statusEl.textContent = "✅ 已导出 Markdown 源码：" + fn;
    });

    modal.querySelector("#expClose").addEventListener("click", closeModal);
    backdrop.addEventListener("click", function (e) { if (e.target === backdrop) closeModal(); });
    const keyListener = function (e) { if (e.key === "Escape") closeModal(); };
    window.addEventListener("keydown", keyListener);
    activeBackdrop = { backdrop: backdrop, keyListener: keyListener };
  }

  global.CALC_EXPORT = {
    collectSections: collectSections,
    texToReadable: texToReadable,
    renderPaperToPngPages: renderPaperToPngPages,
    buildPrintHtml: buildPrintHtml,
    buildWordHtml: buildWordHtml,
    buildMarkdown: buildMarkdown,
    openModal: openModal,
    closeModal: closeModal,
  };
})(window);
