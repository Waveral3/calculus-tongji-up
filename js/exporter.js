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
          const sStyle = o.solStyle || "both";
          body += '  <div class="sig-panel"><strong>题眼信号：</strong>' + mm(p.signal) + "</div>";
          if (sStyle === "simple" || sStyle === "both") {
            body += '  <div class="sol-panel"><strong>⚡ 简明题解：</strong>' + md(p.simpleSolution || p.solution) + "</div>";
          }
          if (sStyle === "detailed" || sStyle === "both") {
            body += '  <div class="sol-panel" style="background:#f6f3fc;border-left-color:#6d28d9;"><strong>✨ 详细精讲：</strong>' + md(p.detailedSolution || p.solution) + "</div>";
          }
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
          const sStyle = o.solStyle || "both";
          h += '<p class="meta"><strong>题眼：</strong>' + esc(texToReadable(p.signal)) + "</p>";
          if (sStyle === "simple" || sStyle === "both") {
            h += '<div class="sol"><strong>⚡ 简明题解：</strong><br/>' + esc(texToReadable(p.simpleSolution || p.solution)).replace(/\n/g, "<br/>") + "</div>";
          }
          if (sStyle === "detailed" || sStyle === "both") {
            h += '<div class="sol" style="background:#f6f3fc;border-left-color:#6d28d9;"><strong>✨ 详细精讲：</strong><br/>' + esc(texToReadable(p.detailedSolution || p.solution)).replace(/\n/g, "<br/>") + "</div>";
          }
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
          const sStyle = o.solStyle || "both";
          lines.push("- **题眼信号**：" + p.signal);
          if (sStyle === "simple" || sStyle === "both") {
            lines.push("- **⚡ 简明题解**：");
            lines.push("");
            lines.push(p.simpleSolution || p.solution);
            lines.push("");
          }
          if (sStyle === "detailed" || sStyle === "both") {
            lines.push("- **✨ 详细精讲**：");
            lines.push("");
            lines.push(p.detailedSolution || p.solution);
            lines.push("");
          }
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
          const sStyle = o.solStyle || "both";
          pctx.font = "400 19px " + FONT_MATH;
          const solTxt = sStyle === "simple"
            ? "【简明解】" + texToReadable(p.simpleSolution || p.solution)
            : sStyle === "detailed"
              ? "【详细精讲】" + texToReadable(p.detailedSolution || p.solution)
              : "【简明解】" + texToReadable(p.simpleSolution || p.solution) + "\n【详细精讲】" + texToReadable(p.detailedSolution || p.solution);
          solLines = wrapTextLines(pctx, solTxt, INNER_W - 60);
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

  let activePrintOverlay = null;

  function closePrintOverlay() {
    if (!activePrintOverlay) return;
    const { overlay, keyListener } = activePrintOverlay;
    if (keyListener) window.removeEventListener("keydown", keyListener);
    if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    activePrintOverlay = null;
    document.body.classList.remove("print-overlay-mode");
    document.body.style.overflow = "";
  }

  function openInAppPrintOverlay(title, fullHtmlDoc, fallbackFilename) {
    closeModal();
    closePrintOverlay();
    const bodyMatch = fullHtmlDoc.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
    const styleMatch = fullHtmlDoc.match(/<style[^>]*>([\s\S]*?)<\/style>/i);
    const rawBody = (bodyMatch ? bodyMatch[1] : fullHtmlDoc).replace(/<div class="no-print">[\s\S]*?<\/div>/i, "");

    const overlay = document.createElement("div");
    overlay.id = "calcInAppPrintOverlay";
    overlay.className = "inapp-print-overlay";
    overlay.innerHTML =
      '<div class="inapp-print-bar">' +
      '  <button type="button" class="btn primary sm" id="inappPrintBack">← 返回</button>' +
      '  <strong class="small" style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + esc(title) + "</strong>" +
      '  <button type="button" class="btn gold sm" id="inappPrintGo">🖨️ 打印 / 存 PDF</button>' +
      '  <button type="button" class="btn sm" id="inappPrintDl">🌐 下载 HTML</button>' +
      "</div>" +
      '<div id="calcInAppPrintBody" class="inapp-print-body">' +
      (styleMatch ? "<style>" + styleMatch[1].replace(/\bbody\b/g, ".inapp-print-body") + "</style>" : "") +
      rawBody +
      "</div>";

    document.body.appendChild(overlay);
    document.body.classList.add("print-overlay-mode");
    document.body.style.overflow = "hidden";

    overlay.querySelector("#inappPrintBack").addEventListener("click", closePrintOverlay);
    overlay.querySelector("#inappPrintGo").addEventListener("click", function () {
      try { window.print(); } catch (e) {}
    });
    overlay.querySelector("#inappPrintDl").addEventListener("click", function () {
      downloadBlob(fullHtmlDoc, fallbackFilename, "text/html;charset=utf-8");
    });

    const keyListener = function (e) { if (e.key === "Escape") closePrintOverlay(); };
    window.addEventListener("keydown", keyListener);
    activePrintOverlay = { overlay: overlay, keyListener: keyListener };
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
    html += '  <label class="toggle-label"><input type="radio" name="expMode" value="sol"/> 完整含解答卷</label>';
    html += '  <select id="expSolStyle" aria-label="解答详略" style="font-size:12px;padding:3px 6px;"><option value="both" selected>简+详双版</option><option value="simple">仅简明解</option><option value="detailed">仅详细精讲</option></select>';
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
      const styleEl = modal.querySelector("#expSolStyle");
      return {
        includeSolutions: Boolean(modeEl && modeEl.value === "sol"),
        solStyle: styleEl ? styleEl.value : "both",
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
      const fn = sanitizeFilename(info.title + (info.opts.includeSolutions ? "_含解答" : "_纯题卷")) + ".html";
      openInAppPrintOverlay(info.title, htmlDoc, fn);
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

  // ==========================================================
  // AUTHENTIC 1:1 UNIVERSITY PRINTED EXAM PAPER (2-page A4, 100 pts, 24 qs)
  // ==========================================================
  const STANDARD_EXAM_CSS = [
    "@page { size: A4; margin: 12mm 14mm 12mm 14mm; }",
    "* { box-sizing: border-box; }",
    "body { margin: 0; padding: 0; background: #e3dfd4; color: #111111; font-family: 'SimSun', 'Songti SC', 'STSong', 'Noto Serif CJK SC', Georgia, serif; font-size: 13.5px; line-height: 1.56; }",
    ".no-print { position: sticky; top: 0; z-index: 20; background: #222; color: #fff; padding: 9px 16px; display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; font-family: -apple-system, 'PingFang SC', 'Microsoft YaHei', sans-serif; font-size: 13px; }",
    ".no-print button { background: #fff; color: #111; border: 1px solid #ccc; border-radius: 5px; padding: 6px 13px; font-weight: 700; cursor: pointer; font-size: 12.5px; }",
    ".exam-page { width: 210mm; height: 296mm; padding: 14mm 15mm 11mm 15mm; margin: 12px auto; background: #f6f4ec; color: #111; box-shadow: 0 3px 18px rgba(0,0,0,0.16); display: flex; flex-direction: column; overflow: hidden; page-break-after: always; break-after: page; }",
    ".exam-page:last-of-type { page-break-after: auto; break-after: auto; }",
    ".std-title-main { font-family: 'SimHei', 'Heiti SC', 'PingFang SC', 'Microsoft YaHei', sans-serif; font-size: 24px; font-weight: 800; text-align: center; letter-spacing: 3px; margin: 2px 0 4px; color: #111; }",
    ".std-title-sub { font-family: 'SimHei', 'Heiti SC', 'PingFang SC', 'Microsoft YaHei', sans-serif; font-size: 17px; font-weight: 700; text-align: center; letter-spacing: 1px; margin: 0 0 9px; color: #111; }",
    ".std-meta-row { text-align: center; font-size: 12.5px; font-weight: 600; font-family: 'SimHei', 'PingFang SC', 'Microsoft YaHei', sans-serif; margin: 0 0 8px; letter-spacing: 0.3px; }",
    ".std-meta-row span { margin: 0 9px; white-space: nowrap; }",
    ".std-stu-row { display: flex; justify-content: space-between; align-items: baseline; gap: 6px; font-size: 12.5px; font-family: 'SimSun', 'Songti SC', serif; margin: 0 0 8px; white-space: nowrap; }",
    ".std-stu-line { display: inline-block; border-bottom: 1px solid #222; min-width: 68px; height: 14px; }",
    ".std-stu-line.wide { min-width: 90px; }",
    ".std-grade-tbl { width: 100%; border-collapse: collapse; margin: 0 0 8px; font-size: 12.5px; text-align: center; font-family: 'SimSun', 'Songti SC', serif; }",
    ".std-grade-tbl th, .std-grade-tbl td { border: 1px solid #222; padding: 3px 6px; height: 24px; font-weight: normal; }",
    ".std-grade-tbl th { font-family: 'SimHei', 'PingFang SC', 'Microsoft YaHei', sans-serif; font-weight: 700; }",
    ".std-sec-hd { font-family: 'SimHei', 'Heiti SC', 'PingFang SC', 'Microsoft YaHei', sans-serif; font-size: 13.8px; font-weight: 700; margin: 8px 0 4px; color: #111; }",
    ".std-q-mcq { margin: 3px 0 5px; }",
    ".std-q-stem { margin: 0 0 2px; line-height: 1.44; }",
    ".std-opts { display: grid; gap: 2px 10px; padding-left: 20px; margin-top: 1px; }",
    ".std-opts.c4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }",
    ".std-opts.c2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }",
    ".std-opt { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; line-height: 1.45; }",
    ".std-q-fill { margin: 6px 0; line-height: 1.56; }",
    ".std-blank { display: inline-block; border-bottom: 1px solid #222; min-width: 112px; margin: 0 3px; height: 14px; vertical-align: -2px; }",
    ".std-p2-hd { font-family: 'SimHei', 'Heiti SC', 'PingFang SC', 'Microsoft YaHei', sans-serif; font-size: 18px; font-weight: 800; text-align: center; line-height: 1.45; letter-spacing: 1px; padding-bottom: 10px; margin-bottom: 16px; border-bottom: 1.5px solid #222; }",
    ".std-q-calc { margin: 16px 0 24px; line-height: 1.65; }",
    ".std-q-proof { margin: 18px 0 26px; line-height: 1.68; }",
    ".std-q-calc > p:first-child, .std-q-proof > p:first-child { display: inline; }",
    ".std-q-calc > p:first-child + p, .std-q-proof > p:first-child + p { margin-top: 6px; }",
    ".std-footer { margin-top: auto; padding-top: 8px; text-align: center; font-size: 11.5px; color: #333; font-family: 'SimSun', 'Songti SC', serif; letter-spacing: 0.5px; }",
    // Transparent borderless math printed directly onto exam paper
    ".math-inline, .math-display { font-family: 'Cambria Math', 'STIX Two Math', 'Latin Modern Math', 'Times New Roman', Georgia, serif; color: #111; font-size: 1.04em; line-height: 1.28; }",
    ".math-inline { display: inline; padding: 0 1px; }",
    ".math-display { display: block; margin: 5px 0; padding: 2px 0; background: transparent; border: none; text-align: center; }",
    ".math-expr { display: inline-block; text-align: left; white-space: nowrap; }",
    ".m-var { font-style: italic; padding-right: 0.04em; }",
    ".m-fn, .m-rm { font-style: normal; padding: 0 0.08em; }",
    ".m-bf { font-weight: 700; font-style: normal; }",
    ".m-text { font-family: 'SimSun', 'Songti SC', 'Microsoft YaHei', sans-serif; font-size: 0.88em; font-style: normal; }",
    ".m-op { padding: 0 0.14em; } .m-rel { padding: 0 0.2em; }",
    ".m-sp-thin { display: inline-block; width: 0.16em; } .m-sp-med { display: inline-block; width: 0.26em; } .m-sp-thick { display: inline-block; width: 0.34em; } .m-sp-quad { display: inline-block; width: 0.9em; } .m-sp-qquad { display: inline-block; width: 1.6em; }",
    ".m-frac { display: inline-flex; flex-direction: column; align-items: center; vertical-align: middle; margin: 0 0.14em; line-height: 1.1; font-size: 0.86em; }",
    ".m-tfrac { font-size: 0.78em; }",
    ".m-num { display: block; border-bottom: 1.05px solid currentColor; padding: 0 0.2em 1px; white-space: nowrap; }",
    ".m-den { display: block; padding: 1px 0.2em 0; white-space: nowrap; }",
    ".m-sqrt { display: inline-flex; align-items: baseline; vertical-align: middle; margin: 0 0.06em; }",
    ".m-sqrt-idx { font-size: 0.65em; margin-right: -0.18em; position: relative; top: -0.55em; }",
    ".m-sqrt-sign { font-size: 1.12em; line-height: 1; padding-right: 0.03em; }",
    ".m-rad { border-top: 1.1px solid currentColor; padding: 1px 0.14em 0 0.07em; display: inline-block; }",
    ".m-atom { display: inline; white-space: nowrap; }",
    ".m-sup, .m-prime { font-size: 0.72em; vertical-align: 0.48em; line-height: 0; }",
    ".m-sub { font-size: 0.72em; vertical-align: -0.25em; line-height: 0; }",
    ".m-subsup { display: inline-flex; flex-direction: column; vertical-align: middle; font-size: 0.66em; line-height: 1.02; margin-left: 0.05em; }",
    ".m-sup-i, .m-sub-i { display: block; text-align: left; }",
    ".m-bigop-stack { display: inline-flex; flex-direction: column; align-items: center; vertical-align: middle; line-height: 1.0; margin: 0 0.16em; }",
    ".m-bo-sup, .m-bo-sub { font-size: 0.66em; white-space: nowrap; }",
    ".m-bo-sym.m-int { font-size: 1.42em; } .m-bo-sym.m-sum { font-size: 1.3em; } .m-bo-sym.m-lim { font-family: 'Times New Roman', Georgia, serif; font-style: normal; font-size: 0.94em; }",
    ".m-delim-lg { font-size: 1.18em; vertical-align: middle; } .m-delim-xl { font-size: 1.48em; vertical-align: middle; }",
    ".m-over { border-top: 1.05px solid currentColor; display: inline-block; line-height: 1.1; } .m-under { border-bottom: 1.05px solid currentColor; display: inline-block; }",
    ".m-acc { display: inline-flex; flex-direction: column; align-items: center; vertical-align: middle; line-height: 0.85; } .m-acc-top { font-size: 0.65em; margin-bottom: -0.15em; }",
    ".m-cases { display: inline-flex; align-items: stretch; vertical-align: middle; margin: 0 0.12em; }",
    ".m-cases-brace { font-size: 2.05em; line-height: 0.9; font-weight: 300; padding-right: 0.08em; display: flex; align-items: center; }",
    ".m-cases-body { display: inline-flex; flex-direction: column; gap: 2px; text-align: left; font-size: 0.92em; }",
    ".m-cases-row { display: flex; gap: 10px; align-items: baseline; white-space: nowrap; } .m-cases-cond { color: #111; font-size: 0.92em; }",
    ".m-mat { display: inline-flex; align-items: center; vertical-align: middle; gap: 2px; } .m-mat-br { font-size: 1.7em; line-height: 1; font-weight: 300; } .m-mat-grid { display: inline-flex; flex-direction: column; gap: 2px; padding: 0 3px; } .m-mat-row { display: flex; gap: 8px; justify-content: space-around; }",
    ".m-aligned { display: inline-flex; flex-direction: column; gap: 3px; text-align: left; } .m-aligned-row { display: flex; gap: 4px; align-items: baseline; white-space: nowrap; }",
    ".m-binom { display: inline-flex; flex-direction: column; align-items: center; vertical-align: middle; font-size: 0.8em; line-height: 1.05; padding: 0 2px; }",
    // Companion Answer Key styling
    ".ans-wrap { max-width: 210mm; margin: 12px auto; padding: 14mm 15mm; background: #fff; box-shadow: 0 2px 14px rgba(0,0,0,0.1); page-break-after: always; break-after: page; }",
    ".ans-wrap:last-of-type { page-break-after: auto; break-after: auto; }",
    ".ans-tbl { width: 100%; border-collapse: collapse; margin: 6px 0 12px; text-align: center; font-size: 12.5px; }",
    ".ans-tbl th, .ans-tbl td { border: 1px solid #222; padding: 4px 6px; }",
    ".ans-item { margin: 8px 0; padding-bottom: 7px; border-bottom: 1px dashed #ccc; break-inside: avoid; }",
    ".ans-dsol-block { margin: 5px 0; padding: 6px 9px; border-radius: 3px; font-size: 12.2px; line-height: 1.52; }",
    ".ans-dsol-block.simple { background: #f3faf5; border-left: 3px solid #15803d; }",
    ".ans-dsol-block.detailed { background: #f6f3fc; border-left: 3px solid #6d28d9; }",
    ".ans-dsol-tag { font-family: 'SimHei', 'PingFang SC', 'Microsoft YaHei', sans-serif; font-weight: 700; font-size: 11.2px; display: inline-block; margin-right: 5px; }",
    ".ans-dsol-block.simple .ans-dsol-tag { color: #15803d; }",
    ".ans-dsol-block.detailed .ans-dsol-tag { color: #5b21b6; }",
    ".ans-dsol-block p { margin: 2px 0; } .ans-dsol-block ol, .ans-dsol-block ul { margin: 2px 0; padding-left: 18px; }",
    "p { margin: 3px 0; }",
    "@media print { body { background: #fff !important; } .no-print { display: none !important; } .exam-page { width: auto; height: 272mm; margin: 0; padding: 0; background: #fff !important; box-shadow: none !important; } .ans-wrap { margin: 0; padding: 0; box-shadow: none; max-width: 100%; } }",
  ].join("\n");

  function formatExamStemHtml(stem, isProof) {
    let s = String(stem || "").trim();
    // Collapse short prompt + $$...$$ onto one line for computation questions (matches authentic printed papers!)
    if (!isProof) {
      s = s.replace(/\s*\$\$([\s\S]*?)\$\$\s*/g, function (_, tex) {
        return " $" + tex.replace(/\s+/g, " ").trim() + "$ ";
      });
    }
    return md(s).replace(/<\/p>\s*<p>/g, "<br/>");
  }

  function renderSingleStandardExamPages(DATA, ex) {
    const letters = ["A", "B", "C", "D"];
    let p1 = '<section class="exam-page" data-paper="' + esc(ex.id) + '" data-page="1">';
    p1 += '<div class="std-title-main">' + esc(ex.title) + "</div>";
    p1 += '<div class="std-title-sub">' + esc(ex.subtitle) + "</div>";
    p1 += '<div class="std-meta-row"><span>课程名称：《高等数学（上）》</span><span>考试时间：' + ex.duration + ' 分钟</span><span>满分：' + ex.totalScore + ' 分</span><span>考试形式：闭卷</span></div>';
    p1 += '<div class="std-stu-row"><span>学院：<i class="std-stu-line"></i></span><span>专业：<i class="std-stu-line"></i></span><span>班级：<i class="std-stu-line"></i></span><span>学号：<i class="std-stu-line wide"></i></span><span>姓名：<i class="std-stu-line"></i></span></div>';
    p1 += '<table class="std-grade-tbl"><thead><tr><th>题号</th><th>一</th><th>二</th><th>三</th><th>四</th><th>总分</th><th>评卷人</th></tr></thead><tbody>';
    p1 += '<tr><td>得分</td><td></td><td></td><td></td><td></td><td></td><td rowspan="2"></td></tr>';
    p1 += '<tr><td>阅卷人</td><td></td><td></td><td></td><td></td><td></td></tr></tbody></table>';

    p1 += '<div class="std-sec-hd">一、单项选择题（本大题共 8 小题，每小题 3 分，共 24 分）</div>';
    ex.mcqs.forEach(function (q, i) {
      const colsCls = q.cols === 2 ? "c2" : "c4";
      p1 += '<div class="std-q-mcq">';
      p1 += '  <div class="std-q-stem">' + (i + 1) + ". " + mm(q.stem) + "</div>";
      p1 += '  <div class="std-opts ' + colsCls + '">';
      q.options.forEach(function (opt, oi) {
        p1 += '<div class="std-opt">(' + letters[oi] + ") " + mm(opt) + "</div>";
      });
      p1 += "  </div>";
      p1 += "</div>";
    });

    p1 += '<div class="std-sec-hd" style="margin-top:12px;">二、填空题（本大题共 6 小题，每小题 3 分，共 18 分）</div>';
    ex.blanks.forEach(function (b, i) {
      const bStem = mm(b.stem).replace(/___/g, '<span class="std-blank"></span>');
      p1 += '<div class="std-q-fill">' + (i + 9) + ". " + bStem + "</div>";
    });

    p1 += '<div class="std-footer">' + esc(ex.title) + "期末综合模拟试题（" + esc(ex.code) + "）　第 1 页（共 2 页）</div>";
    p1 += "</section>";

    let p2 = '<section class="exam-page" data-paper="' + esc(ex.id) + '" data-page="2">';
    p2 += '<div class="std-p2-hd">' + esc(ex.title) + "期末综合模拟试题<br/>（" + esc(ex.code) + " · " + esc(ex.shortTitle) + "）</div>";

    p2 += '<div class="std-sec-hd">三、计算题（本大题共 8 小题，每小题 6 分，共 48 分）</div>';
    ex.computeQids.forEach(function (qid, i) {
      const p = getProb(DATA, qid);
      if (!p) return;
      p2 += '<div class="std-q-calc">' + (i + 15) + ". " + formatExamStemHtml(p.stem, false) + "</div>";
    });

    p2 += '<div class="std-sec-hd" style="margin-top:10px;">四、证明题（本大题共 2 小题，每小题 5 分，共 10 分）</div>';
    ex.proofQids.forEach(function (qid, i) {
      const p = getProb(DATA, qid);
      if (!p) return;
      p2 += '<div class="std-q-proof">' + (i + 23) + ". " + formatExamStemHtml(p.stem, true) + "</div>";
    });

    p2 += '<div class="std-footer">' + esc(ex.title) + "期末综合模拟试题（" + esc(ex.code) + "）　第 2 页（共 2 页）</div>";
    p2 += "</section>";
    return p1 + p2;
  }

  function normalizeAnsStyle(opts) {
    const s = opts && opts.ansStyle;
    return (s === "simple" || s === "detailed" || s === "both") ? s : "both";
  }

  function renderDualBlocksHtml(simpleMd, detailedMd, style) {
    let h = "";
    if (style === "simple" || style === "both") {
      h += '<div class="ans-dsol-block simple"><span class="ans-dsol-tag">⚡ 简明题解</span>' + md(simpleMd || "") + "</div>";
    }
    if (style === "detailed" || style === "both") {
      h += '<div class="ans-dsol-block detailed"><span class="ans-dsol-tag">✨ 详细精讲</span>' + md(detailedMd || "") + "</div>";
    }
    return h;
  }

  function renderSingleStandardAnswerHtml(DATA, ex, opts) {
    const style = normalizeAnsStyle(opts);
    const styleLabel = style === "simple" ? "简明答案版" : style === "detailed" ? "详细精讲版" : "简+详双版";
    const letters = ["A", "B", "C", "D"];
    let body = '<div class="ans-wrap">';
    body += '<div class="std-title-main" style="font-size:20px;">' + esc(ex.title) + "期末模拟试题（" + esc(ex.code) + "）</div>";
    body += '<div class="std-title-sub" style="font-size:15px;">参考答案与评分标准（' + styleLabel + "）</div>";
    body += '<div class="std-sec-hd">一、单项选择题答案（每题 3 分，共 24 分）</div>';
    body += '<table class="ans-tbl"><thead><tr><th>题号</th>';
    for (let i = 1; i <= 8; i++) body += "<th>" + i + "</th>";
    body += "</tr></thead><tbody><tr><td>答案</td>";
    ex.mcqs.forEach(function (q) { body += "<td><strong>" + letters[q.answer] + "</strong></td>"; });
    body += "</tr></tbody></table>";
    ex.mcqs.forEach(function (q, i) {
      body += '<div class="ans-item"><div><strong>' + (i + 1) + ". （" + letters[q.answer] + "）</strong>" + mm(q.stem) + "</div>";
      body += renderDualBlocksHtml(q.simpleSolution || q.note, q.detailedSolution || q.note, style);
      body += "</div>";
    });
    body += '<div class="std-sec-hd">二、填空题答案（每题 3 分，共 18 分）</div>';
    ex.blanks.forEach(function (b, i) {
      body += '<div class="ans-item"><div><strong>' + (i + 9) + ".</strong> 答案：" + mm(b.answer) + "</div>";
      body += renderDualBlocksHtml(b.simpleSolution || b.answer, b.detailedSolution || b.answer, style);
      body += "</div>";
    });
    body += '<div class="std-sec-hd">三、计算题解析（每题 6 分，共 48 分）</div>';
    ex.computeQids.forEach(function (qid, i) {
      const p = getProb(DATA, qid);
      if (!p) return;
      body += '<div class="ans-item"><div><strong>' + (i + 15) + ".</strong> " + mm(p.title) + " <span>[" + p.id.toUpperCase() + "]</span></div>";
      body += renderDualBlocksHtml(p.simpleSolution || p.solution, p.detailedSolution || p.solution, style);
      body += '<div style="font-size:11.8px;color:#333;"><strong>易错提示：</strong>' + mm(p.pitfall) + "</div></div>";
    });
    body += '<div class="std-sec-hd">四、证明题解析（每题 5 分，共 10 分）</div>';
    ex.proofQids.forEach(function (qid, i) {
      const p = getProb(DATA, qid);
      if (!p) return;
      body += '<div class="ans-item"><div><strong>' + (i + 23) + ".</strong> " + mm(p.title) + " <span>[" + p.id.toUpperCase() + "]</span></div>";
      body += renderDualBlocksHtml(p.simpleSolution || p.solution, p.detailedSolution || p.solution, style);
      body += '<div style="font-size:11.8px;color:#333;"><strong>易错提示：</strong>' + mm(p.pitfall) + "</div></div>";
    });
    body += "</div>";
    return body;
  }

  function renderStandardExamFragment(DATA, paperIds, isAnswer, opts) {
    const list = (DATA.standardExams || []).filter(function (ex) { return !paperIds || !paperIds.length || paperIds.indexOf(ex.id) !== -1; });
    let out = "";
    list.forEach(function (ex) {
      out += isAnswer ? renderSingleStandardAnswerHtml(DATA, ex, opts) : renderSingleStandardExamPages(DATA, ex);
    });
    return out;
  }

  function buildStandardExamHtml(DATA, paperIds) {
    const list = (DATA.standardExams || []).filter(function (ex) { return !paperIds || !paperIds.length || paperIds.indexOf(ex.id) !== -1; });
    const title = list.length === 1 ? (list[0].title + " " + list[0].subtitle) : "同济版《高等数学（上册）》标准期末模拟试卷合集";
    let body = '<div class="no-print"><span><strong>仿印刷黑白标准期末卷</strong> · ' + esc(title) + "（每套 2 页 A4，满分 100 分）</span><div><button type=\"button\" onclick=\"history.length>1?history.back():window.close()\" style=\"margin-right:8px;\">← 返回</button><button type=\"button\" onclick=\"window.print()\">🖨 打印 / 另存为 PDF</button></div></div>";
    body += renderStandardExamFragment(DATA, paperIds, false);
    return "<!DOCTYPE html>\n<html lang=\"zh-CN\"><head><meta charset=\"UTF-8\"/><meta name=\"viewport\" content=\"width=device-width,initial-scale=1.0\"/><title>" + esc(title) + "</title><style>\n" + STANDARD_EXAM_CSS + "\n</style></head><body>\n" + body + "\n</body></html>\n";
  }

  function buildStandardAnswerHtml(DATA, paperIds, opts) {
    const list = (DATA.standardExams || []).filter(function (ex) { return !paperIds || !paperIds.length || paperIds.indexOf(ex.id) !== -1; });
    const title = list.length === 1 ? (list[0].code + " · 参考答案与评分标准") : "同济版《高等数学（上册）》5套标准试卷参考答案与评分标准";
    let body = '<div class="no-print"><span><strong>参考答案与评分标准</strong> · ' + esc(title) + '</span><div><button type="button" onclick="history.length>1?history.back():window.close()" style="margin-right:8px;">← 返回</button><button type="button" onclick="window.print()">🖨 打印 / 另存为 PDF</button></div></div>';
    body += renderStandardExamFragment(DATA, paperIds, true, opts);
    return "<!DOCTYPE html>\n<html lang=\"zh-CN\"><head><meta charset=\"UTF-8\"/><meta name=\"viewport\" content=\"width=device-width,initial-scale=1.0\"/><title>" + esc(title) + "</title><style>\n" + STANDARD_EXAM_CSS + "\n</style></head><body>\n" + body + "\n</body></html>\n";
  }

  function buildStandardExamWordHtml(DATA, paperIds, isAnswer, opts) {
    const style = normalizeAnsStyle(opts);
    const letters = ["A", "B", "C", "D"];
    const list = (DATA.standardExams || []).filter(function (ex) { return !paperIds || !paperIds.length || paperIds.indexOf(ex.id) !== -1; });
    const title = isAnswer ? "高数上_标准期末试卷_参考答案" : "高数上_标准期末试卷_试题卷";
    let h = '\uFEFF<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>' + esc(title) + "</title>";
    h += "<style>body{font-family:'SimSun','Microsoft YaHei',serif;font-size:10.5pt;color:#111;line-height:1.5;}h1{font-family:'SimHei',sans-serif;font-size:16pt;text-align:center;margin:4pt 0;}h2{font-family:'SimHei',sans-serif;font-size:12pt;text-align:center;margin:2pt 0 8pt;}h3{font-family:'SimHei',sans-serif;font-size:11pt;margin:10pt 0 4pt;}table.g{width:100%;border-collapse:collapse;text-align:center;margin:6pt 0 10pt;}table.g th,table.g td{border:1pt solid #222;padding:3pt 5pt;}p{margin:3pt 0;}.br{page-break-before:always;}.ds-s{background:#f3faf5;border-left:2.5pt solid #15803d;padding:4pt 7pt;margin:3pt 0;}.ds-d{background:#f6f3fc;border-left:2.5pt solid #6d28d9;padding:4pt 7pt;margin:3pt 0;}</style></head><body>";
    function wordDual(simpleMd, detailedMd) {
      let out = "";
      if (style === "simple" || style === "both") out += '<div class="ds-s"><b>【简明题解】</b><br/>' + esc(texToReadable(simpleMd || "")).replace(/\n/g, "<br/>") + "</div>";
      if (style === "detailed" || style === "both") out += '<div class="ds-d"><b>【详细精讲】</b><br/>' + esc(texToReadable(detailedMd || "")).replace(/\n/g, "<br/>") + "</div>";
      return out;
    }
    list.forEach(function (ex, idx) {
      if (idx > 0) h += '<p class="br"></p>';
      h += "<h1>" + esc(ex.title) + "</h1><h2>" + esc(isAnswer ? (ex.code + " · 参考答案与评分标准") : ex.subtitle) + "</h2>";
      if (!isAnswer) {
        h += '<p style="text-align:center;">课程名称：《高等数学（上）》　考试时间：120 分钟　满分：100 分　考试形式：闭卷</p>';
        h += '<p>学院：________　专业：________　班级：________　学号：__________　姓名：________</p>';
        h += '<table class="g"><tr><th>题号</th><th>一</th><th>二</th><th>三</th><th>四</th><th>总分</th><th>评卷人</th></tr><tr><td>得分</td><td></td><td></td><td></td><td></td><td></td><td rowspan="2"></td></tr><tr><td>阅卷人</td><td></td><td></td><td></td><td></td><td></td></tr></table>';
        h += "<h3>一、单项选择题（本大题共 8 小题，每小题 3 分，共 24 分）</h3>";
        ex.mcqs.forEach(function (q, i) {
          h += "<p>" + (i + 1) + ". " + esc(texToReadable(q.stem)) + "<br/>" + q.options.map(function (o, oi) { return "(" + letters[oi] + ") " + esc(texToReadable(o)); }).join("　　") + "</p>";
        });
        h += "<h3>二、填空题（本大题共 6 小题，每小题 3 分，共 18 分）</h3>";
        ex.blanks.forEach(function (b, i) {
          h += "<p>" + (i + 9) + ". " + esc(texToReadable(b.stem).replace(/___/g, "______________")) + "</p>";
        });
        h += '<p class="br"></p><h2>' + esc(ex.title) + "期末综合模拟试题（" + esc(ex.code) + "）</h2><hr/>";
        h += "<h3>三、计算题（本大题共 8 小题，每小题 6 分，共 48 分）</h3>";
        ex.computeQids.forEach(function (qid, i) {
          const p = getProb(DATA, qid);
          if (p) h += "<p>" + (i + 15) + ". " + esc(texToReadable(p.stem)).replace(/\n/g, " ") + "</p><p>&nbsp;</p>";
        });
        h += "<h3>四、证明题（本大题共 2 小题，每小题 5 分，共 10 分）</h3>";
        ex.proofQids.forEach(function (qid, i) {
          const p = getProb(DATA, qid);
          if (p) h += "<p>" + (i + 23) + ". " + esc(texToReadable(p.stem)).replace(/\n/g, "<br/>") + "</p><p>&nbsp;</p>";
        });
      } else {
        h += "<h3>一、单项选择题答案（每题 3 分，共 24 分）</h3>";
        h += '<table class="g"><tr><th>题号</th>' + [1,2,3,4,5,6,7,8].map(function (n) { return "<th>" + n + "</th>"; }).join("") + "</tr><tr><td>答案</td>" + ex.mcqs.map(function (q) { return "<td><b>" + letters[q.answer] + "</b></td>"; }).join("") + "</tr></table>";
        ex.mcqs.forEach(function (q, i) {
          h += "<p><b>" + (i + 1) + ". （" + letters[q.answer] + "）</b></p>" + wordDual(q.simpleSolution || q.note, q.detailedSolution || q.note);
        });
        h += "<h3>二、填空题答案（每题 3 分，共 18 分）</h3>";
        ex.blanks.forEach(function (b, i) {
          h += "<p><b>" + (i + 9) + ". 答案：" + esc(texToReadable(b.answer)) + "</b></p>" + wordDual(b.simpleSolution || b.answer, b.detailedSolution || b.answer);
        });
        h += "<h3>三、计算题解答（每题 6 分，共 48 分）</h3>";
        ex.computeQids.forEach(function (qid, i) {
          const p = getProb(DATA, qid);
          if (p) h += "<p><b>" + (i + 15) + ". " + esc(p.title) + "</b></p>" + wordDual(p.simpleSolution || p.solution, p.detailedSolution || p.solution);
        });
        h += "<h3>四、证明题解答（每题 5 分，共 10 分）</h3>";
        ex.proofQids.forEach(function (qid, i) {
          const p = getProb(DATA, qid);
          if (p) h += "<p><b>" + (i + 23) + ". " + esc(p.title) + "</b></p>" + wordDual(p.simpleSolution || p.solution, p.detailedSolution || p.solution);
        });
      }
    });
    h += "</body></html>";
    return h;
  }

  function buildStandardExamMarkdown(DATA, paperIds, isAnswer, opts) {
    const style = normalizeAnsStyle(opts);
    const letters = ["A", "B", "C", "D"];
    const list = (DATA.standardExams || []).filter(function (ex) { return !paperIds || !paperIds.length || paperIds.indexOf(ex.id) !== -1; });
    const lines = [];
    function pushDual(simpleMd, detailedMd) {
      if (style === "simple" || style === "both") {
        lines.push("**⚡ 简明题解：**\n" + (simpleMd || ""));
        lines.push("");
      }
      if (style === "detailed" || style === "both") {
        lines.push("**✨ 详细精讲：**\n" + (detailedMd || ""));
        lines.push("");
      }
    }
    list.forEach(function (ex, idx) {
      if (idx > 0) lines.push("\n---\n");
      lines.push("# " + ex.title + " " + (isAnswer ? (ex.code + " · 参考答案与评分标准") : ex.subtitle));
      lines.push("");
      if (!isAnswer) {
        lines.push("> 课程名称：《高等数学（上）》 | 考试时间：120 分钟 | 满分：100 分 | 考试形式：闭卷");
        lines.push("");
        lines.push("## 一、单项选择题（本大题共 8 小题，每小题 3 分，共 24 分）");
        ex.mcqs.forEach(function (q, i) {
          lines.push((i + 1) + ". " + q.stem);
          lines.push("   " + q.options.map(function (o, oi) { return "(" + letters[oi] + ") " + o; }).join("　"));
        });
        lines.push("\n## 二、填空题（本大题共 6 小题，每小题 3 分，共 18 分）");
        ex.blanks.forEach(function (b, i) { lines.push((i + 9) + ". " + b.stem.replace(/___/g, "__________")); });
        lines.push("\n## 三、计算题（本大题共 8 小题，每小题 6 分，共 48 分）");
        ex.computeQids.forEach(function (qid, i) {
          const p = getProb(DATA, qid);
          if (p) lines.push((i + 15) + ". " + p.stem);
        });
        lines.push("\n## 四、证明题（本大题共 2 小题，每小题 5 分，共 10 分）");
        ex.proofQids.forEach(function (qid, i) {
          const p = getProb(DATA, qid);
          if (p) lines.push((i + 23) + ". " + p.stem);
        });
      } else {
        lines.push("## 一、单项选择题答案");
        lines.push(ex.mcqs.map(function (q, i) { return (i + 1) + "." + letters[q.answer]; }).join("　"));
        lines.push("");
        ex.mcqs.forEach(function (q, i) {
          lines.push("### " + (i + 1) + ". （" + letters[q.answer] + "）");
          pushDual(q.simpleSolution || q.note, q.detailedSolution || q.note);
        });
        lines.push("## 二、填空题答案");
        ex.blanks.forEach(function (b, i) {
          lines.push("### " + (i + 9) + ". 答案：" + b.answer);
          pushDual(b.simpleSolution || b.answer, b.detailedSolution || b.answer);
        });
        lines.push("## 三、计算题解答");
        ex.computeQids.forEach(function (qid, i) {
          const p = getProb(DATA, qid);
          if (p) {
            lines.push("### " + (i + 15) + ". " + p.title);
            pushDual(p.simpleSolution || p.solution, p.detailedSolution || p.solution);
          }
        });
        lines.push("## 四、证明题解答");
        ex.proofQids.forEach(function (qid, i) {
          const p = getProb(DATA, qid);
          if (p) {
            lines.push("### " + (i + 23) + ". " + p.title);
            pushDual(p.simpleSolution || p.solution, p.detailedSolution || p.solution);
          }
        });
      }
      lines.push("");
    });
    return lines.join("\n");
  }

  // Pure Canvas 2D authentic off-white 2-page university printed exam photo renderer
  function renderStandardExamPngPages(DATA, paperId) {
    const ex = (DATA.standardExams || []).find(function (x) { return x.id === paperId; }) || (DATA.standardExams || [])[0];
    if (!ex) return [];
    const letters = ["A", "B", "C", "D"];
    const W = 900, H = 1273, DPR = 2, PX = 54, IW = W - PX * 2;
    const PAPER_BG = "#f6f4ec";
    const HEI = "'SimHei', 'Heiti SC', 'PingFang SC', 'Microsoft YaHei', sans-serif";
    const SONG = "'SimSun', 'Songti SC', 'STSong', 'Times New Roman', serif";
    const MATH = "'Cambria Math', 'Times New Roman', 'SimSun', serif";

    function newPage() {
      const c = document.createElement("canvas");
      c.width = W * DPR;
      c.height = H * DPR;
      const ctx = c.getContext("2d");
      ctx.scale(DPR, DPR);
      ctx.fillStyle = PAPER_BG;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#111111";
      ctx.strokeStyle = "#222222";
      return { c: c, ctx: ctx };
    }

    // ---- PAGE 1 ----
    const pg1 = newPage();
    let ctx = pg1.ctx;
    ctx.textAlign = "center";
    ctx.font = "800 32px " + HEI;
    ctx.fillText(ex.title, W / 2, 72);
    ctx.font = "700 22px " + HEI;
    ctx.fillText(ex.subtitle, W / 2, 108);
    ctx.font = "600 15px " + HEI;
    ctx.fillText("课程名称：《高等数学（上）》   考试时间：120 分钟   满分：100 分   考试形式：闭卷", W / 2, 138);
    ctx.textAlign = "left";
    ctx.font = "400 15px " + SONG;
    ctx.fillText("学院：__________  专业：__________  班级：________  学号：____________  姓名：________", PX, 168);

    // 3-row grading box
    const gx = PX, gy = 180, gw = IW, cols = [88, 106, 106, 106, 106, 118, IW - 630];
    const rowH = 30;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(gx, gy, gw, rowH * 3);
    ctx.beginPath();
    ctx.moveTo(gx, gy + rowH); ctx.lineTo(gx + gw, gy + rowH);
    ctx.moveTo(gx, gy + rowH * 2); ctx.lineTo(gx + gw - cols[6], gy + rowH * 2);
    let cx = gx;
    const hdrs = ["题号", "一", "二", "三", "四", "总分", "评卷人"];
    for (let i = 0; i < cols.length; i++) {
      if (i > 0) { ctx.moveTo(cx, gy); ctx.lineTo(cx, gy + rowH * 3); }
      cx += cols[i];
    }
    ctx.stroke();
    ctx.textAlign = "center";
    cx = gx;
    for (let i = 0; i < cols.length; i++) {
      ctx.font = "700 15px " + HEI;
      ctx.fillText(hdrs[i], cx + cols[i] / 2, gy + 20);
      cx += cols[i];
    }
    ctx.font = "400 15px " + SONG;
    ctx.fillText("得分", gx + cols[0] / 2, gy + rowH + 20);
    ctx.fillText("阅卷人", gx + cols[0] / 2, gy + rowH * 2 + 20);
    ctx.textAlign = "left";

    // Section 1: MCQs
    let y = gy + rowH * 3 + 32;
    ctx.font = "700 17px " + HEI;
    ctx.fillText("一、单项选择题（本大题共 8 小题，每小题 3 分，共 24 分）", PX, y);
    y += 28;
    ex.mcqs.forEach(function (q, i) {
      ctx.font = "400 16px " + MATH;
      const lines = wrapTextLines(ctx, (i + 1) + ". " + texToReadable(q.stem), IW);
      lines.forEach(function (ln) { ctx.fillText(ln, PX, y); y += 23; });
      if (q.cols === 4) {
        const step = (IW - 26) / 4;
        q.options.forEach(function (o, oi) {
          ctx.fillText("(" + letters[oi] + ") " + texToReadable(o), PX + 22 + oi * step, y);
        });
        y += 27;
      } else {
        const step = (IW - 26) / 2;
        q.options.forEach(function (o, oi) {
          const col = oi % 2;
          const row = Math.floor(oi / 2);
          ctx.fillText("(" + letters[oi] + ") " + texToReadable(o), PX + 22 + col * step, y + row * 24);
        });
        y += 51;
      }
      y += 4;
    });

    // Section 2: Fill-ins
    y += 14;
    ctx.font = "700 17px " + HEI;
    ctx.fillText("二、填空题（本大题共 6 小题，每小题 3 分，共 18 分）", PX, y);
    y += 30;
    ctx.font = "400 16px " + MATH;
    ex.blanks.forEach(function (b, i) {
      const txt = (i + 9) + ". " + texToReadable(b.stem).replace(/___/g, "______________");
      const lines = wrapTextLines(ctx, txt, IW);
      lines.forEach(function (ln) { ctx.fillText(ln, PX, y); y += 30; });
      y += 6;
    });

    ctx.textAlign = "center";
    ctx.font = "400 13px " + SONG;
    ctx.fillText(ex.title + "期末综合模拟试题（" + ex.code + "）   第 1 页（共 2 页）", W / 2, H - 36);

    // ---- PAGE 2 ----
    const pg2 = newPage();
    ctx = pg2.ctx;
    ctx.textAlign = "center";
    ctx.font = "800 24px " + HEI;
    ctx.fillText(ex.title + "期末综合模拟试题", W / 2, 74);
    ctx.font = "700 21px " + HEI;
    ctx.fillText("（" + ex.code + " · " + ex.shortTitle + "）", W / 2, 108);
    ctx.beginPath(); ctx.moveTo(PX, 128); ctx.lineTo(W - PX, 128); ctx.lineWidth = 1.5; ctx.stroke();

    ctx.textAlign = "left";
    let y2 = 166;
    ctx.font = "700 17px " + HEI;
    ctx.fillText("三、计算题（本大题共 8 小题，每小题 6 分，共 48 分）", PX, y2);
    y2 += 34;
    ctx.font = "400 16.5px " + MATH;
    ex.computeQids.forEach(function (qid, i) {
      const p = getProb(DATA, qid);
      if (!p) return;
      const lines = wrapTextLines(ctx, (i + 15) + ". " + texToReadable(p.stem).replace(/\n+/g, " "), IW);
      lines.forEach(function (ln) { ctx.fillText(ln, PX, y2); y2 += 25; });
      y2 += 48;
    });

    y2 += 18;
    ctx.font = "700 17px " + HEI;
    ctx.fillText("四、证明题（本大题共 2 小题，每小题 5 分，共 10 分）", PX, y2);
    y2 += 36;
    ctx.font = "400 16.5px " + MATH;
    ex.proofQids.forEach(function (qid, i) {
      const p = getProb(DATA, qid);
      if (!p) return;
      const lines = wrapTextLines(ctx, (i + 23) + ". " + texToReadable(p.stem).replace(/\n+/g, " "), IW);
      lines.forEach(function (ln) { ctx.fillText(ln, PX, y2); y2 += 26; });
      y2 += 56;
    });

    ctx.textAlign = "center";
    ctx.font = "400 13px " + SONG;
    ctx.fillText(ex.title + "期末综合模拟试题（" + ex.code + "）   第 2 页（共 2 页）", W / 2, H - 36);

    return [
      { filename: "高数上_标准期末试卷_" + ex.code + "_第1页.png", dataUrl: pg1.c.toDataURL("image/png"), width: pg1.c.width, height: pg1.c.height },
      { filename: "高数上_标准期末试卷_" + ex.code + "_第2页.png", dataUrl: pg2.c.toDataURL("image/png"), width: pg2.c.width, height: pg2.c.height },
    ];
  }

  function openStandardModal(DATA, presetPaperId) {
    closeModal();
    const exams = DATA.standardExams || [];
    if (!exams.length) return;
    let selected = new Set();
    if (presetPaperId === "ALL") exams.forEach(function (e) { selected.add(e.id); });
    else if (exams.some(function (e) { return e.id === presetPaperId; })) selected.add(presetPaperId);
    else selected.add(exams[0].id);

    const backdrop = document.createElement("div");
    backdrop.className = "export-modal-backdrop";
    backdrop.id = "calcStandardExportBackdrop";

    const modal = document.createElement("div");
    modal.className = "export-modal";
    modal.id = "calcStandardExportModal";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");

    let html = '<div class="row-between"><strong>🏛️ 高校标准黑白印刷期末卷导出（100 分 · 24 题 · 2 页 A4）</strong><button type="button" class="btn sm" id="stdClose">✕ 关闭</button></div>';
    html += '<div class="row"><button type="button" class="btn sm gold" id="stdSelAll">全部 5 套 (120 题)</button><span class="badge accent" id="stdBadge"></span></div>';
    html += '<div class="export-sheet-grid">';
    exams.forEach(function (ex) {
      html += '<label class="export-sheet-opt essence"><input type="checkbox" data-stdchk="' + ex.id + '"' + (selected.has(ex.id) ? " checked" : "") + '/><span><strong>' + esc(ex.code) + "</strong> · " + esc(ex.shortTitle) + ' <small class="muted">(24题/100分)</small></span></label>';
    });
    html += "</div>";
    html += '<div class="grid-2">';
    html += '  <button type="button" class="btn gold" id="stdGenPng">🖼️ 生成仿印刷试卷照片 (第1+2页 PNG)</button>';
    html += '  <button type="button" class="btn primary" id="stdPrintExam">🖨️ 打印 / 导出 2 页 A4 试题卷 PDF</button>';
    html += '  <button type="button" class="btn" id="stdPrintAns">✅ 打印 / 导出参考答案 PDF</button>';
    html += '  <button type="button" class="btn" id="stdDlDoc">📘 导出 Word 试题卷 (.doc)</button>';
    html += '  <button type="button" class="btn" id="stdDlAnsDoc">📘 导出 Word 参考答案 (.doc)</button>';
    html += '  <button type="button" class="btn" id="stdDlHtml">🌐 下载独立排版试题 (.html)</button>';
    html += "</div>";
    html += '<button type="button" class="btn sm" id="stdDlMd">📝 下载 Markdown 源码 (.md，含完整 LaTeX)</button>';
    html += '<div id="stdStatus" class="small muted"></div>';
    html += '<div id="stdPreview" class="export-png-preview"></div>';

    modal.innerHTML = html;
    backdrop.appendChild(modal);
    document.body.appendChild(backdrop);
    document.body.style.overflow = "hidden";

    const badge = modal.querySelector("#stdBadge");
    const status = modal.querySelector("#stdStatus");
    const preview = modal.querySelector("#stdPreview");

    function syncBadge() {
      badge.textContent = "已选 " + selected.size + " 套 · 共 " + (selected.size * 24) + " 题";
    }
    syncBadge();

    modal.querySelectorAll("[data-stdchk]").forEach(function (cb) {
      cb.addEventListener("change", function () {
        const id = cb.getAttribute("data-stdchk");
        if (cb.checked) selected.add(id); else selected.delete(id);
        syncBadge();
      });
    });
    modal.querySelector("#stdSelAll").addEventListener("click", function () {
      exams.forEach(function (e) { selected.add(e.id); });
      modal.querySelectorAll("[data-stdchk]").forEach(function (cb) { cb.checked = true; });
      syncBadge();
    });

    modal.querySelector("#stdGenPng").addEventListener("click", function () {
      const ids = Array.from(selected);
      if (!ids.length) { status.textContent = "⚠ 请至少选择 1 套试卷！"; return; }
      status.textContent = "正在生成仿印刷米白试卷照片…";
      setTimeout(function () {
        const allImgs = [];
        ids.forEach(function (id) {
          renderStandardExamPngPages(DATA, id).forEach(function (im) { allImgs.push(im); });
        });
        status.textContent = "✅ 已生成 " + allImgs.length + " 张仿印刷试卷照片（电脑点下载，手机长按保存相册）";
        let ph = "";
        allImgs.forEach(function (im, i) {
          ph += '<div class="export-png-card"><div class="row-between small"><strong>' + esc(im.filename) + '</strong><span>' + im.width + "×" + im.height + 'px</span><button type="button" class="btn sm primary" data-stdpng="' + i + '">下载此页</button></div><img src="' + im.dataUrl + '" alt="' + esc(im.filename) + '"/></div>';
        });
        preview.innerHTML = ph;
        preview.querySelectorAll("[data-stdpng]").forEach(function (b) {
          b.addEventListener("click", function () {
            const im = allImgs[Number(b.getAttribute("data-stdpng"))];
            if (im) downloadDataUrl(im.dataUrl, im.filename);
          });
        });
      }, 20);
    });

    modal.querySelector("#stdPrintExam").addEventListener("click", function () {
      const ids = Array.from(selected);
      if (!ids.length) { status.textContent = "⚠ 请至少选择 1 套试卷！"; return; }
      const spec = ids.length === 1 ? ids[0] : "ALL";
      closeModal();
      location.hash = "#/print/" + spec;
    });
    modal.querySelector("#stdPrintAns").addEventListener("click", function () {
      const ids = Array.from(selected);
      if (!ids.length) { status.textContent = "⚠ 请至少选择 1 套试卷！"; return; }
      const spec = ids.length === 1 ? ids[0] : "ALL";
      closeModal();
      location.hash = "#/print/" + spec + "/ans";
    });
    modal.querySelector("#stdDlDoc").addEventListener("click", function () {
      const ids = Array.from(selected);
      if (!ids.length) { status.textContent = "⚠ 请至少选择 1 套试卷！"; return; }
      downloadBlob(buildStandardExamWordHtml(DATA, ids, false), "高数上_标准期末试卷_" + ids.join("+") + ".doc", "application/msword;charset=utf-8");
      status.textContent = "✅ 已导出 Word 标准试题卷（Word / WPS 直接打开）。";
    });
    modal.querySelector("#stdDlAnsDoc").addEventListener("click", function () {
      const ids = Array.from(selected);
      if (!ids.length) { status.textContent = "⚠ 请至少选择 1 套试卷！"; return; }
      downloadBlob(buildStandardExamWordHtml(DATA, ids, true), "高数上_标准期末试卷_" + ids.join("+") + "_参考答案.doc", "application/msword;charset=utf-8");
      status.textContent = "✅ 已导出 Word 参考答案。";
    });
    modal.querySelector("#stdDlHtml").addEventListener("click", function () {
      const ids = Array.from(selected);
      if (!ids.length) { status.textContent = "⚠ 请至少选择 1 套试卷！"; return; }
      downloadBlob(buildStandardExamHtml(DATA, ids), "高数上_标准期末试卷_" + ids.join("+") + ".html", "text/html;charset=utf-8");
      status.textContent = "✅ 已下载独立 2 页 A4 HTML 试卷。";
    });
    modal.querySelector("#stdDlMd").addEventListener("click", function () {
      const ids = Array.from(selected);
      if (!ids.length) { status.textContent = "⚠ 请至少选择 1 套试卷！"; return; }
      downloadBlob(buildStandardExamMarkdown(DATA, ids, false), "高数上_标准期末试卷_" + ids.join("+") + ".md", "text/markdown;charset=utf-8");
      status.textContent = "✅ 已下载 Markdown 试题源码。";
    });

    modal.querySelector("#stdClose").addEventListener("click", closeModal);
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
    renderStandardExamFragment: renderStandardExamFragment,
    buildStandardExamHtml: buildStandardExamHtml,
    buildStandardAnswerHtml: buildStandardAnswerHtml,
    buildStandardExamWordHtml: buildStandardExamWordHtml,
    buildStandardExamMarkdown: buildStandardExamMarkdown,
    renderStandardExamPngPages: renderStandardExamPngPages,
    openStandardModal: openStandardModal,
    closePrintOverlay: closePrintOverlay,
    closeModal: closeModal,
  };
})(window);
