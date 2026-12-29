// Offline zero-dependency LaTeX -> Semantic HTML mathematical typesetter
// Namespace: window.CALC_MATH
// Safe against XSS (all raw characters escaped) and file:// safe.
(function (global) {
  "use strict";

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  const SYMBOLS = {
    // Greek lowercase
    alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ϵ", varepsilon: "ε",
    zeta: "ζ", eta: "η", theta: "θ", vartheta: "ϑ", iota: "ι", kappa: "κ",
    lambda: "λ", mu: "μ", nu: "ν", xi: "ξ", omicron: "ο", pi: "π", varpi: "ϖ",
    rho: "ρ", varrho: "ϱ", sigma: "σ", varsigma: "ς", tau: "τ", upsilon: "υ",
    phi: "ϕ", varphi: "φ", chi: "χ", psi: "ψ", omega: "ω",
    // Greek uppercase
    Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ", Xi: "Ξ", Pi: "Π",
    Sigma: "Σ", Upsilon: "Υ", Phi: "Φ", Psi: "Ψ", Omega: "Ω",
    // Relations & arrows
    to: "→", rightarrow: "→", leftarrow: "←", leftrightarrow: "↔",
    Rightarrow: "⇒", Leftarrow: "⇐", Leftrightarrow: "⇔", iff: "⟺",
    implies: "⟹", mapsto: "↦", longrightarrow: "⟶", Longrightarrow: "⟹",
    le: "≤", leq: "≤", ge: "≥", geq: "≥", ne: "≠", neq: "≠",
    approx: "≈", sim: "∼", simeq: "≃", equiv: "≡", cong: "≅", propto: "∝",
    ll: "≪", gg: "≫", prec: "≺", succ: "≻",
    // Operators & symbols
    pm: "±", mp: "∓", cdot: "·", times: "×", div: "÷", ast: "∗", star: "⋆",
    circ: "∘", bullet: "•", oplus: "⊕", otimes: "⊗",
    partial: "∂", nabla: "∇", infty: "∞", aleph: "ℵ",
    forall: "∀", exists: "∃", nexists: "∄", empty: "∅", varnothing: "∅",
    in: "∈", notin: "∉", ni: "∋", subset: "⊂", supset: "⊃",
    subseteq: "⊆", supseteq: "⊇", cup: "∪", cap: "∩", setminus: "∖",
    land: "∧", lor: "∨", lnot: "¬", neg: "¬",
    angle: "∠", perp: "⊥", parallel: "∥", triangle: "△",
    therefore: "∴", because: "∵",
    // Dots & spacing
    cdots: "⋯", ldots: "…", dots: "…", vdots: "⋮", ddots: "⋱",
    prime: "′",
    // Brackets
    langle: "⟨", rangle: "⟩", lfloor: "⌊", rfloor: "⌋", lceil: "⌈", rceil: "⌉",
    vert: "|", Vert: "‖",
    // Miscellaneous
    Re: "Re", Im: "Im", ell: "ℓ", hbar: "ℏ", wp: "℘",
    quad: '<span class="m-sp-quad"></span>',
    qquad: '<span class="m-sp-qquad"></span>',
    // Special symbols
    degree: "°",
  };

  const FUNCS = new Set([
    "sin", "cos", "tan", "cot", "sec", "csc",
    "arcsin", "arccos", "arctan", "arccot",
    "sinh", "cosh", "tanh", "coth", "sech", "csch",
    "ln", "log", "lg", "exp", "max", "min", "sup", "inf",
    "det", "dim", "ker", "deg", "gcd", "sgn", "mod", "arg", "const", "dx", "dy", "dt",
  ]);

  const BIG_OPS = {
    int: { ch: "∫", cls: "m-int", underOver: false },
    iint: { ch: "∬", cls: "m-int", underOver: false },
    iiint: { ch: "∭", cls: "m-int", underOver: false },
    oint: { ch: "∮", cls: "m-int", underOver: false },
    sum: { ch: "∑", cls: "m-sum", underOver: true },
    prod: { ch: "∏", cls: "m-sum", underOver: true },
    bigcup: { ch: "⋃", cls: "m-sum", underOver: true },
    bigcap: { ch: "⋂", cls: "m-sum", underOver: true },
    lim: { ch: "lim", cls: "m-lim", underOver: true },
    limsup: { ch: "lim sup", cls: "m-lim", underOver: true },
    liminf: { ch: "lim inf", cls: "m-lim", underOver: true },
    max: { ch: "max", cls: "m-lim", underOver: true },
    min: { ch: "min", cls: "m-lim", underOver: true },
    sup: { ch: "sup", cls: "m-lim", underOver: true },
    inf: { ch: "inf", cls: "m-lim", underOver: true },
  };

  const SPACES = {
    ",": '<span class="m-sp-thin"></span>',
    ":": '<span class="m-sp-med"></span>',
    ";": '<span class="m-sp-thick"></span>',
    "!": "",
    " ": " ",
  };

  function skipWs(src, i) {
    while (i < src.length && /\s/.test(src[i])) i++;
    return i;
  }

  function readBraced(src, i) {
    i = skipWs(src, i);
    if (i >= src.length) return ["", i];
    if (src[i] === "{") {
      let depth = 1;
      let start = i + 1;
      i++;
      while (i < src.length && depth > 0) {
        if (src[i] === "\\" && i + 1 < src.length) {
          i += 2;
          continue;
        }
        if (src[i] === "{") depth++;
        else if (src[i] === "}") depth--;
        i++;
      }
      const inner = depth === 0 ? src.slice(start, i - 1) : src.slice(start);
      return [inner, i];
    }
    if (src[i] === "\\") {
      let j = i + 1;
      if (j < src.length && /[a-zA-Z]/.test(src[j])) {
        while (j < src.length && /[a-zA-Z]/.test(src[j])) j++;
        return [src.slice(i, j), j];
      }
      return [src.slice(i, Math.min(src.length, i + 2)), Math.min(src.length, i + 2)];
    }
    return [src[i], i + 1];
  }

  function readOptBracket(src, i) {
    i = skipWs(src, i);
    if (i >= src.length || src[i] !== "[") return [null, i];
    let depth = 1;
    let start = i + 1;
    i++;
    while (i < src.length && depth > 0) {
      if (src[i] === "\\" && i + 1 < src.length) {
        i += 2;
        continue;
      }
      if (src[i] === "[") depth++;
      else if (src[i] === "]") depth--;
      i++;
    }
    return [depth === 0 ? src.slice(start, i - 1) : src.slice(start), i];
  }

  function readCommand(src, i) {
    // Assumes src[i] === '\\'
    let j = i + 1;
    if (j >= src.length) return ["", j];
    if (/[a-zA-Z]/.test(src[j])) {
      while (j < src.length && /[a-zA-Z]/.test(src[j])) j++;
      return [src.slice(i + 1, j), j];
    }
    return [src[j], j + 1];
  }

  function splitAtTopLevel(src, sep) {
    const parts = [];
    let brace = 0;
    let envDepth = 0;
    let start = 0;
    for (let i = 0; i < src.length; i++) {
      const ch = src[i];
      if (ch === "\\") {
        if (src.startsWith("\\begin{", i)) {
          envDepth++;
          i += 6;
          continue;
        }
        if (src.startsWith("\\end{", i)) {
          if (envDepth > 0) envDepth--;
          i += 4;
          continue;
        }
        if (sep === "\\\\" && brace === 0 && envDepth === 0 && src[i + 1] === "\\") {
          parts.push(src.slice(start, i));
          i += 1;
          start = i + 1;
          continue;
        }
        i += 1;
        continue;
      }
      if (ch === "{") brace++;
      else if (ch === "}" && brace > 0) brace--;
      else if (sep === "&" && ch === "&" && brace === 0 && envDepth === 0) {
        parts.push(src.slice(start, i));
        start = i + 1;
      }
    }
    parts.push(src.slice(start));
    return parts;
  }

  function findEnvEnd(src, startIdx, envName) {
    const openTok = "\\begin{" + envName + "}";
    const closeTok = "\\end{" + envName + "}";
    let depth = 1;
    let i = startIdx;
    while (i < src.length && depth > 0) {
      if (src.startsWith(openTok, i)) {
        depth++;
        i += openTok.length;
      } else if (src.startsWith(closeTok, i)) {
        depth--;
        if (depth === 0) return [src.slice(startIdx, i), i + closeTok.length];
        i += closeTok.length;
      } else {
        i++;
      }
    }
    return [src.slice(startIdx), src.length];
  }

  function readDelim(src, i) {
    i = skipWs(src, i);
    if (i >= src.length) return ["", i];
    if (src[i] === "\\") {
      const [cmd, next] = readCommand(src, i);
      if (cmd === "{") return ["{", next];
      if (cmd === "}") return ["}", next];
      if (cmd === "|") return ["‖", next];
      if (SYMBOLS[cmd]) return [SYMBOLS[cmd], next];
      return [cmd, next];
    }
    if (src[i] === ".") return ["", i + 1];
    return [src[i], i + 1];
  }

  function readSubSup(src, i) {
    let sub = null;
    let sup = null;
    while (true) {
      const j = skipWs(src, i);
      if (j >= src.length) break;
      if (src[j] === "_" && sub === null) {
        const [val, next] = readBraced(src, j + 1);
        sub = val;
        i = next;
      } else if (src[j] === "^" && sup === null) {
        const [val, next] = readBraced(src, j + 1);
        sup = val;
        i = next;
      } else if (src[j] === "'") {
        let primes = "";
        let k = j;
        while (k < src.length && src[k] === "'") {
          primes += "′";
          k++;
        }
        sup = (sup ? sup + primes : primes);
        i = k;
      } else {
        break;
      }
    }
    return { sub, sup, next: i };
  }

  function renderTextLiteral(txt) {
    return '<span class="m-text">' + esc(txt).replace(/ /g, "&nbsp;") + "</span>";
  }

  function renderEnv(envName, body, displayMode) {
    const rows = splitAtTopLevel(body.trim(), "\\\\").filter(function (r, idx, arr) {
      return !(idx === arr.length - 1 && r.trim() === "");
    });
    if (envName === "cases") {
      let html = '<span class="m-cases"><span class="m-cases-brace">{</span><span class="m-cases-body">';
      rows.forEach(function (r) {
        const cols = splitAtTopLevel(r, "&");
        const lhs = parse(cols[0] || "", false);
        const cond = cols.length > 1 ? parse(cols.slice(1).join(" "), false) : "";
        html += '<span class="m-cases-row"><span class="m-cases-val">' + lhs + "</span>" +
          (cond ? '<span class="m-cases-cond">' + cond + "</span>" : "") + "</span>";
      });
      html += "</span></span>";
      return html;
    }
    if (envName === "pmatrix" || envName === "bmatrix" || envName === "vmatrix" || envName === "matrix" || envName === "Vmatrix") {
      const lbr = envName === "pmatrix" ? "(" : envName === "bmatrix" ? "[" : envName === "vmatrix" ? "|" : envName === "Vmatrix" ? "‖" : "";
      const rbr = envName === "pmatrix" ? ")" : envName === "bmatrix" ? "]" : envName === "vmatrix" ? "|" : envName === "Vmatrix" ? "‖" : "";
      let tbl = '<span class="m-mat">';
      if (lbr) tbl += '<span class="m-mat-br">' + lbr + "</span>";
      tbl += '<span class="m-mat-grid">';
      rows.forEach(function (r) {
        const cols = splitAtTopLevel(r, "&");
        tbl += '<span class="m-mat-row">';
        cols.forEach(function (c) {
          tbl += '<span class="m-mat-cell">' + parse(c, false) + "</span>";
        });
        tbl += "</span>";
      });
      tbl += "</span>";
      if (rbr) tbl += '<span class="m-mat-br">' + rbr + "</span>";
      tbl += "</span>";
      return tbl;
    }
    if (envName === "aligned" || envName === "align" || envName === "align*" || envName === "gather" || envName === "split") {
      let html = '<span class="m-aligned">';
      rows.forEach(function (r) {
        const cols = splitAtTopLevel(r, "&");
        html += '<span class="m-aligned-row">' + cols.map(function (c) { return "<span>" + parse(c, displayMode) + "</span>"; }).join("") + "</span>";
      });
      html += "</span>";
      return html;
    }
    return parse(body, displayMode);
  }

  function attachSubSup(atomHtml, sub, sup) {
    if (sub === null && sup === null) return atomHtml;
    if (sub !== null && sup !== null) {
      return '<span class="m-atom">' + atomHtml +
        '<span class="m-subsup"><span class="m-sup-i">' + parse(sup, false) +
        '</span><span class="m-sub-i">' + parse(sub, false) + "</span></span></span>";
    }
    if (sup !== null) {
      return '<span class="m-atom">' + atomHtml + '<sup class="m-sup">' + parse(sup, false) + "</sup></span>";
    }
    return '<span class="m-atom">' + atomHtml + '<sub class="m-sub">' + parse(sub, false) + "</sub></span>";
  }

  function parse(src, displayMode) {
    let out = "";
    let i = 0;
    const len = src.length;

    while (i < len) {
      const ch = src[i];

      if (/\s/.test(ch)) {
        i++;
        continue;
      }

      if (ch === "{") {
        const [inner, next] = readBraced(src, i);
        const atom = parse(inner, displayMode);
        const ss = readSubSup(src, next);
        out += attachSubSup(atom, ss.sub, ss.sup);
        i = ss.next;
        continue;
      }

      if (ch === "}") {
        i++;
        continue;
      }

      if (ch === "^" || ch === "_") {
        const ss = readSubSup(src, i);
        out += attachSubSup("", ss.sub, ss.sup);
        i = ss.next;
        continue;
      }

      if (ch === "'") {
        let primes = "";
        while (i < len && src[i] === "'") {
          primes += "′";
          i++;
        }
        out += '<sup class="m-prime">' + primes + "</sup>";
        continue;
      }

      if (ch === "\\") {
        const [cmd, next] = readCommand(src, i);
        i = next;

        if (cmd in SPACES) {
          out += SPACES[cmd];
          continue;
        }
        if (cmd === "{" || cmd === "}" || cmd === "%" || cmd === "$" || cmd === "_" || cmd === "#" || cmd === "&") {
          const ss = readSubSup(src, i);
          out += attachSubSup('<span class="m-punct">' + esc(cmd) + "</span>", ss.sub, ss.sup);
          i = ss.next;
          continue;
        }
        if (cmd === "|") {
          const ss = readSubSup(src, i);
          out += attachSubSup('<span class="m-delim">‖</span>', ss.sub, ss.sup);
          i = ss.next;
          continue;
        }
        if (cmd === "\\") {
          out += "<br/>";
          continue;
        }
        if (cmd === "frac" || cmd === "dfrac" || cmd === "tfrac") {
          const [num, n1] = readBraced(src, i);
          const [den, n2] = readBraced(src, n1);
          const fCls = cmd === "tfrac" ? "m-frac m-tfrac" : "m-frac";
          const fracHtml = '<span class="' + fCls + '"><span class="m-num">' + parse(num, false) +
            '</span><span class="m-den">' + parse(den, false) + "</span></span>";
          const ss = readSubSup(src, n2);
          out += attachSubSup(fracHtml, ss.sub, ss.sup);
          i = ss.next;
          continue;
        }
        if (cmd === "sqrt") {
          const [idx, n1] = readOptBracket(src, i);
          const [rad, n2] = readBraced(src, n1);
          const sqHtml = '<span class="m-sqrt">' +
            (idx !== null ? '<sup class="m-sqrt-idx">' + parse(idx, false) + "</sup>" : "") +
            '<span class="m-sqrt-sign">√</span><span class="m-rad">' + parse(rad, false) + "</span></span>";
          const ss = readSubSup(src, n2);
          out += attachSubSup(sqHtml, ss.sub, ss.sup);
          i = ss.next;
          continue;
        }
        if (cmd === "text" || cmd === "textrm" || cmd === "mbox") {
          const [inner, n1] = readBraced(src, i);
          out += renderTextLiteral(inner);
          i = n1;
          continue;
        }
        if (cmd === "mathrm" || cmd === "operatorname") {
          const [inner, n1] = readBraced(src, i);
          const atom = '<span class="m-rm">' + parse(inner, false) + "</span>";
          const ss = readSubSup(src, n1);
          out += attachSubSup(atom, ss.sub, ss.sup);
          i = ss.next;
          continue;
        }
        if (cmd === "mathbf" || cmd === "boldsymbol" || cmd === "bm") {
          const [inner, n1] = readBraced(src, i);
          const atom = '<span class="m-bf">' + parse(inner, false) + "</span>";
          const ss = readSubSup(src, n1);
          out += attachSubSup(atom, ss.sub, ss.sup);
          i = ss.next;
          continue;
        }
        if (cmd === "overline" || cmd === "bar") {
          const [inner, n1] = readBraced(src, i);
          const atom = '<span class="m-over">' + parse(inner, false) + "</span>";
          const ss = readSubSup(src, n1);
          out += attachSubSup(atom, ss.sub, ss.sup);
          i = ss.next;
          continue;
        }
        if (cmd === "underline") {
          const [inner, n1] = readBraced(src, i);
          out += '<span class="m-under">' + parse(inner, false) + "</span>";
          i = n1;
          continue;
        }
        if (cmd === "vec") {
          const [inner, n1] = readBraced(src, i);
          out += '<span class="m-acc"><span class="m-acc-top">→</span><span>' + parse(inner, false) + "</span></span>";
          i = n1;
          continue;
        }
        if (cmd === "hat") {
          const [inner, n1] = readBraced(src, i);
          out += '<span class="m-acc"><span class="m-acc-top">^</span><span>' + parse(inner, false) + "</span></span>";
          i = n1;
          continue;
        }
        if (cmd === "tilde") {
          const [inner, n1] = readBraced(src, i);
          out += '<span class="m-acc"><span class="m-acc-top">˜</span><span>' + parse(inner, false) + "</span></span>";
          i = n1;
          continue;
        }
        if (cmd === "begin") {
          const [envName, n1] = readBraced(src, i);
          const [body, n2] = findEnvEnd(src, n1, envName.trim());
          out += renderEnv(envName.trim(), body, displayMode);
          i = n2;
          continue;
        }
        if (cmd === "left" || cmd === "right") {
          const [delim, n1] = readDelim(src, i);
          i = n1;
          const dHtml = delim ? '<span class="m-delim m-delim-lg">' + esc(delim) + "</span>" : "";
          const ss = readSubSup(src, i);
          out += attachSubSup(dHtml, ss.sub, ss.sup);
          i = ss.next;
          continue;
        }
        if (cmd === "big" || cmd === "Big" || cmd === "bigg" || cmd === "Bigg" || cmd === "bigl" || cmd === "bigr" || cmd === "Bigl" || cmd === "Bigr" || cmd === "biggl" || cmd === "biggr" || cmd === "Biggl" || cmd === "Biggr") {
          const [delim, n1] = readDelim(src, i);
          i = n1;
          const szCls = (cmd.startsWith("bigg") || cmd.startsWith("Bigg")) ? "m-delim-xl" : "m-delim-lg";
          const dHtml = delim ? '<span class="m-delim ' + szCls + '">' + esc(delim) + "</span>" : "";
          const ss = readSubSup(src, i);
          out += attachSubSup(dHtml, ss.sub, ss.sup);
          i = ss.next;
          continue;
        }
        if (cmd === "limits" || cmd === "nolimits" || cmd === "displaystyle" || cmd === "textstyle") {
          continue;
        }
        if (cmd === "binom" || cmd === "dbinom" || cmd === "tbinom") {
          const [top, n1] = readBraced(src, i);
          const [bot, n2] = readBraced(src, n1);
          out += '<span class="m-delim-lg">(</span><span class="m-binom"><span>' + parse(top, false) + "</span><span>" + parse(bot, false) + '</span></span><span class="m-delim-lg">)</span>';
          i = n2;
          continue;
        }
        if (cmd in BIG_OPS) {
          const spec = BIG_OPS[cmd];
          const ss = readSubSup(src, i);
          i = ss.next;
          const isLimStack = (spec.underOver && (displayMode || cmd === "lim" || cmd === "limsup" || cmd === "liminf"));
          if (isLimStack) {
            out += '<span class="m-bigop-stack">';
            if (ss.sup !== null) out += '<span class="m-bo-sup">' + parse(ss.sup, false) + "</span>";
            out += '<span class="m-bo-sym ' + spec.cls + '">' + esc(spec.ch) + "</span>";
            if (ss.sub !== null) out += '<span class="m-bo-sub">' + parse(ss.sub, false) + "</span>";
            out += "</span>";
          } else {
            const opHtml = '<span class="m-bo-sym ' + spec.cls + '">' + esc(spec.ch) + "</span>";
            out += attachSubSup(opHtml, ss.sub, ss.sup);
          }
          continue;
        }
        if (FUNCS.has(cmd)) {
          const fnHtml = '<span class="m-fn">' + esc(cmd) + "</span>";
          const ss = readSubSup(src, i);
          out += attachSubSup(fnHtml, ss.sub, ss.sup);
          i = ss.next;
          continue;
        }
        if (cmd in SYMBOLS) {
          const sym = SYMBOLS[cmd];
          if (sym.startsWith("<span")) {
            out += sym;
          } else {
            const isRel = ["=", "≠", "≈", "∼", "≃", "≡", "≅", "≤", "≥", "≪", "≫", "→", "←", "↔", "⇒", "⇐", "⇔", "⟺", "⟹", "⟶", "↦", "∈", "∉", "⊂", "⊃", "⊆", "⊇"].indexOf(sym) !== -1;
            const isBin = ["+", "−", "±", "∓", "·", "×", "÷", "∘", "∪", "∩", "∖"].indexOf(sym) !== -1;
            const cls = isRel ? "m-rel" : isBin ? "m-op" : "m-sym";
            const atom = '<span class="' + cls + '">' + esc(sym) + "</span>";
            const ss = readSubSup(src, i);
            out += attachSubSup(atom, ss.sub, ss.sup);
            i = ss.next;
          }
          continue;
        }
        // Unknown command fallback: render upright text safely
        out += '<span class="m-rm">' + esc(cmd) + "</span>";
        continue;
      }

      // Plain characters
      if (ch === "-") {
        const ss = readSubSup(src, i + 1);
        out += attachSubSup('<span class="m-op">−</span>', ss.sub, ss.sup);
        i = ss.next;
        continue;
      }
      if (ch === "+") {
        out += '<span class="m-op">+</span>';
        i++;
        continue;
      }
      if (ch === "=" || ch === "<" || ch === ">") {
        out += '<span class="m-rel">' + esc(ch) + "</span>";
        i++;
        continue;
      }
      if (/[0-9]/.test(ch)) {
        let num = "";
        while (i < len && /[0-9.]/.test(src[i])) {
          num += src[i];
          i++;
        }
        const ss = readSubSup(src, i);
        out += attachSubSup('<span class="m-num-lit">' + esc(num) + "</span>", ss.sub, ss.sup);
        i = ss.next;
        continue;
      }
      if (/[a-zA-Z]/.test(ch)) {
        const ss = readSubSup(src, i + 1);
        out += attachSubSup('<span class="m-var">' + esc(ch) + "</span>", ss.sub, ss.sup);
        i = ss.next;
        continue;
      }
      // Punctuation & Unicode characters (Chinese, Greek, etc.)
      const ss = readSubSup(src, i + 1);
      out += attachSubSup('<span class="m-punct">' + esc(ch) + "</span>", ss.sub, ss.sup);
      i = ss.next;
    }

    return out;
  }

  function render(tex, displayMode) {
    if (tex == null) return "";
    const cleaned = String(tex).trim();
    if (!cleaned) return "";
    const body = parse(cleaned, Boolean(displayMode));
    if (displayMode) {
      return '<div class="math-display"><span class="math-expr">' + body + "</span></div>";
    }
    return '<span class="math-inline">' + body + "</span>";
  }

  // Render mixed Chinese text containing $...$ or $$...$$ safely (XSS-escaped outside math)
  function renderMixed(text) {
    if (text == null) return "";
    const raw = String(text);
    const out = [];
    let i = 0;
    while (i < raw.length) {
      if (raw[i] === "$" && raw[i + 1] === "$") {
        const end = raw.indexOf("$$", i + 2);
        if (end !== -1) {
          out.push(render(raw.slice(i + 2, end), true));
          i = end + 2;
          continue;
        }
      }
      if (raw[i] === "$" && raw[i - 1] !== "\\") {
        let end = i + 1;
        while (end < raw.length) {
          if (raw[end] === "$" && raw[end - 1] !== "\\") break;
          end++;
        }
        if (end < raw.length && end > i + 1) {
          out.push(render(raw.slice(i + 1, end), false));
          i = end + 1;
          continue;
        }
      }
      let next = raw.indexOf("$", i + 1);
      if (next === -1) next = raw.length;
      out.push(esc(raw.slice(i, next)));
      i = next;
    }
    return out.join("");
  }

  global.CALC_MATH = { render: render, renderMixed: renderMixed, escape: esc };
})(window);
