// Safe XSS-escaped Markdown renderer with first-class LaTeX protection
// Namespace: window.CALC_MD
// Extracts $$...$$ and $...$ BEFORE Markdown emphasis/code regexes so subscripts x_1
// and stars y^* inside LaTeX are NEVER corrupted by <em> tags.
(function (global) {
  "use strict";

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function extractMath(raw, bucket) {
    const src = String(raw || "");
    let out = "";
    let i = 0;
    while (i < src.length) {
      if (src[i] === "`") {
        const endTick = src.indexOf("`", i + 1);
        if (endTick !== -1) {
          out += src.slice(i, endTick + 1);
          i = endTick + 1;
          continue;
        }
      }
      if (src[i] === "$" && src[i + 1] === "$") {
        const endD = src.indexOf("$$", i + 2);
        if (endD !== -1) {
          const idx = bucket.length;
          bucket.push({ display: true, tex: src.slice(i + 2, endD) });
          out += "\u0000MATHD" + idx + "\u0000";
          i = endD + 2;
          continue;
        }
      }
      if (src[i] === "$" && (i === 0 || src[i - 1] !== "\\")) {
        let endS = i + 1;
        while (endS < src.length) {
          if (src[endS] === "$" && src[endS - 1] !== "\\") break;
          if (src[endS] === "\n" && src[endS + 1] === "\n") {
            endS = -1;
            break;
          }
          endS++;
        }
        if (endS !== -1 && endS < src.length && endS > i + 1) {
          const idx = bucket.length;
          bucket.push({ display: false, tex: src.slice(i + 1, endS) });
          out += "\u0000MATHI" + idx + "\u0000";
          i = endS + 1;
          continue;
        }
      }
      out += src[i];
      i++;
    }
    return out;
  }

  function restoreMath(html, bucket) {
    const M = global.CALC_MATH;
    return html.replace(/\u0000MATH([DI])(\d+)\u0000/g, function (_, kind, idxStr) {
      const item = bucket[Number(idxStr)];
      if (!item) return "";
      if (M && typeof M.render === "function") {
        return M.render(item.tex, kind === "D");
      }
      return esc(item.tex);
    });
  }

  function inline(text, bucketOpt) {
    const bucket = bucketOpt || [];
    const protectedText = bucketOpt ? String(text || "") : extractMath(text, bucket);
    let s = esc(protectedText);
    const codes = [];
    s = s.replace(/`([^`]+)`/g, function (_, c) {
      codes.push('<code class="inline">' + c + "</code>");
      return "\u0000CODE" + (codes.length - 1) + "\u0000";
    });
    s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (_, label, url) {
      if (/^https?:\/\//i.test(url)) {
        return '<a href="' + url + '" target="_blank" rel="noopener">' + label + "</a>";
      }
      return label;
    });
    s = s.replace(/\u0000CODE(\d+)\u0000/g, function (_, idx) {
      return codes[Number(idx)];
    });
    return bucketOpt ? s : restoreMath(s, bucket);
  }

  function formatListItemText(raw, bucket) {
    const txt = raw.replace(/^(?:[-*]|\d+\.)\s+/, "");
    const cb = txt.match(/^\[([ xX])\]\s+(.*)$/);
    if (cb) {
      const checked = cb[1].toLowerCase() === "x" ? " checked" : "";
      return '<input type="checkbox" disabled' + checked + "> " + inline(cb[2], bucket);
    }
    return inline(txt, bucket);
  }

  function indentOf(line) {
    const m = line.match(/^(\s*)/);
    return m ? m[1].replace(/\t/g, "  ").length : 0;
  }

  function renderListBlock(listLines, rootTag, bucket) {
    if (!listLines.length) return "";
    const baseIndent = indentOf(listLines[0]);
    const items = [];
    let idx = 0;
    while (idx < listLines.length) {
      const cur = listLines[idx];
      const curIndent = indentOf(cur);
      const body = formatListItemText(cur.trim(), bucket);
      idx++;
      const subLines = [];
      while (idx < listLines.length && indentOf(listLines[idx]) > curIndent) {
        subLines.push(listLines[idx]);
        idx++;
      }
      if (subLines.length) {
        const subTag = /^\s*\d+\.\s+/.test(subLines[0]) ? "ol" : "ul";
        items.push("<li>" + body + renderListBlock(subLines, subTag, bucket) + "</li>");
      } else {
        items.push("<li>" + body + "</li>");
      }
      if (curIndent < baseIndent) break;
    }
    return "<" + rootTag + ">" + items.join("") + "</" + rootTag + ">";
  }

  function render(md) {
    if (!md) return "";
    const bucket = [];
    const safeSrc = extractMath(String(md).replace(/\r\n/g, "\n"), bucket);
    const lines = safeSrc.split("\n");
    const out = [];
    let i = 0;

    function isTableSep(l) {
      const t = l.trim();
      if (!t.startsWith("|")) return false;
      const cells = t.replace(/^\||\|$/g, "").split("|").map(function (c) { return c.trim(); });
      return cells.length > 0 && cells.every(function (c) { return /^:?-{2,}:?$/.test(c); });
    }

    while (i < lines.length) {
      const line = lines[i];
      const trim = line.trim();

      if (!trim) {
        i++;
        continue;
      }

      // Standalone display math block
      if (/^\u0000MATHD\d+\u0000$/.test(trim)) {
        out.push(trim);
        i++;
        continue;
      }

      if (/^---+$/.test(trim)) {
        out.push("<hr>");
        i++;
        continue;
      }

      const mh = trim.match(/^(#{1,4})\s+(.+)$/);
      if (mh) {
        const lvl = mh[1].length;
        out.push("<h" + lvl + ">" + inline(mh[2], bucket) + "</h" + lvl + ">");
        i++;
        continue;
      }

      if (trim.startsWith("|") && i + 1 < lines.length && isTableSep(lines[i + 1])) {
        const parseRow = function (r) {
          return r.trim().replace(/^\||\|$/g, "").split("|").map(function (c) { return c.trim(); });
        };
        const headers = parseRow(line);
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].trim().startsWith("|")) {
          rows.push(parseRow(lines[i]));
          i++;
        }
        let html = '<div class="table-wrap"><table><thead><tr>' +
          headers.map(function (h) { return "<th>" + inline(h, bucket) + "</th>"; }).join("") +
          "</tr></thead><tbody>";
        rows.forEach(function (r) {
          html += "<tr>" + r.map(function (c) { return "<td>" + inline(c, bucket) + "</td>"; }).join("") + "</tr>";
        });
        html += "</tbody></table></div>";
        out.push(html);
        continue;
      }

      if (trim.startsWith(">")) {
        const bq = [];
        while (i < lines.length && lines[i].trim().startsWith(">")) {
          bq.push(lines[i].trim().replace(/^>\s?/, ""));
          i++;
        }
        out.push("<blockquote>" + bq.map(function (b) { return inline(b, bucket); }).join("<br>") + "</blockquote>");
        continue;
      }

      if (/^[-*]\s+/.test(trim)) {
        const listLines = [];
        const baseIndent = indentOf(line);
        while (
          i < lines.length &&
          (/^\s*[-*]\s+/.test(lines[i]) || (indentOf(lines[i]) > baseIndent && /^\s*\d+\.\s+/.test(lines[i])))
        ) {
          listLines.push(lines[i]);
          i++;
        }
        out.push(renderListBlock(listLines, "ul", bucket));
        continue;
      }

      if (/^\d+\.\s+/.test(trim)) {
        const listLines = [];
        while (i < lines.length && /^\s*(?:\d+\.|[-*])\s+/.test(lines[i])) {
          listLines.push(lines[i]);
          i++;
        }
        out.push(renderListBlock(listLines, "ol", bucket));
        continue;
      }

      const pLines = [];
      while (
        i < lines.length &&
        lines[i].trim() &&
        !/^\u0000MATHD\d+\u0000$/.test(lines[i].trim()) &&
        !/^(#{1,4}\s+|[-*]\s+|\d+\.\s+|>|---+$)/.test(lines[i].trim()) &&
        !(lines[i].trim().startsWith("|") && i + 1 < lines.length && isTableSep(lines[i + 1]))
      ) {
        pLines.push(inline(lines[i].trim(), bucket));
        i++;
      }
      out.push("<p>" + pLines.join("<br>") + "</p>");
    }

    return restoreMath(out.join("\n"), bucket);
  }

  function dualSolHtml(idKey, simpleMd, detailedMd, opts) {
    const o = opts || {};
    const init = (o.initialMode === "simple" || o.initialMode === "detailed") ? o.initialMode : "none";
    const allowCollapse = o.allowCollapse !== false;
    const compact = Boolean(o.compact);
    const label = o.label ? esc(o.label) : "";
    const safeKey = esc(String(idKey || "dsol"));
    const sHtml = render(simpleMd || "");
    const dHtml = render(detailedMd || "");
    const sActive = init === "simple";
    const dActive = init === "detailed";
    const openAny = sActive || dActive;

    let h = '<div class="dsol-wrap' + (compact ? " compact" : "") + '" data-dsol-key="' + safeKey + '" data-dsol-mode="' + init + '" data-dsol-collapsible="' + (allowCollapse ? "1" : "0") + '">';
    h += '  <div class="dsol-bar">';
    if (label) h += '    <span class="dsol-label">' + label + "</span>";
    h += '    <div class="dsol-tabs">';
    h += '      <button type="button" class="dsol-tab simple' + (sActive ? " active" : "") + '" data-dsol-btn="simple">⚡ 简单题解</button>';
    h += '      <button type="button" class="dsol-tab detailed' + (dActive ? " active" : "") + '" data-dsol-btn="detailed">✨ 详细题解</button>';
    if (allowCollapse) {
      h += '      <button type="button" class="dsol-close" data-dsol-btn="none"' + (openAny ? "" : " hidden") + ">收起</button>";
    }
    h += "    </div>";
    h += "  </div>";
    h += '  <div class="dsol-panel dsol-simple"' + (sActive ? "" : " hidden") + '>';
    h += '    <div class="dsol-badge simple">⚡ 简单题解 · 极速考场版</div>';
    h += '    <div class="dsol-body">' + sHtml + "</div>";
    h += "  </div>";
    h += '  <div class="dsol-panel dsol-detailed"' + (dActive ? "" : " hidden") + '>';
    h += '    <div class="dsol-badge detailed">✨ 详细题解 · Gemini 保姆级精讲</div>';
    h += '    <div class="dsol-body">' + dHtml + "</div>";
    h += "  </div>";
    h += "</div>";
    return h;
  }

  function bindDualSol(root, onChange) {
    if (!root || !root.querySelectorAll) return;
    root.querySelectorAll(".dsol-wrap").forEach(function (wrap) {
      if (wrap.getAttribute("data-dsol-bound") === "1") return;
      wrap.setAttribute("data-dsol-bound", "1");
      const allowCollapse = wrap.getAttribute("data-dsol-collapsible") !== "0";
      const sPanel = wrap.querySelector(".dsol-panel.dsol-simple");
      const dPanel = wrap.querySelector(".dsol-panel.dsol-detailed");
      const closeBtn = wrap.querySelector('.dsol-close[data-dsol-btn="none"]');

      function applyMode(next) {
        wrap.setAttribute("data-dsol-mode", next);
        wrap.querySelectorAll(".dsol-tab").forEach(function (b) {
          b.classList.toggle("active", b.getAttribute("data-dsol-btn") === next);
        });
        if (sPanel) sPanel.hidden = next !== "simple";
        if (dPanel) dPanel.hidden = next !== "detailed";
        if (closeBtn) closeBtn.hidden = next === "none";
        if (typeof onChange === "function") onChange(next, wrap.getAttribute("data-dsol-key"));
      }

      wrap.querySelectorAll("[data-dsol-btn]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          const target = btn.getAttribute("data-dsol-btn");
          const cur = wrap.getAttribute("data-dsol-mode") || "none";
          if (target === "none") {
            applyMode("none");
          } else if (target === cur && allowCollapse) {
            applyMode("none");
          } else {
            applyMode(target);
          }
        });
      });
    });
  }

  global.CALC_MD = { escape: esc, inline: inline, render: render, dualSolHtml: dualSolHtml, bindDualSol: bindDualSol };
})(window);
