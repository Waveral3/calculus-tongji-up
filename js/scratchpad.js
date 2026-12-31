// Spacious, extendable & fullscreen-with-stem hand-drawn scratchpad engine
// Namespace: window.CALC_PAD
// Session-persisted stroke map keyed by padKey ("q:q01", "fm:fm01", "cf:cf01", "bz:bz01", etc.)
(function (global) {
  "use strict";

  const SESSION = new Map(); // padKey -> { strokes: [], extraHeight: 0, grid: true, tool: "pen", color: "auto", width: 2.6 }
  let activeModal = null;

  function getEntry(key) {
    if (!SESSION.has(key)) {
      SESSION.set(key, {
        strokes: [],
        extraHeight: 0,
        grid: true,
        tool: "pen",
        color: "auto", // auto | red | blue | green
        width: 2.6,
      });
    }
    return SESSION.get(key);
  }

  function isDarkTheme() {
    const dt = document.documentElement.getAttribute("data-theme");
    if (dt === "dark") return true;
    if (dt === "light") return false;
    return Boolean(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
  }

  function resolveColor(entry) {
    if (entry.color === "red") return isDarkTheme() ? "#fb7185" : "#e11d48";
    if (entry.color === "blue") return isDarkTheme() ? "#60a5fa" : "#2563eb";
    if (entry.color === "green") return isDarkTheme() ? "#4ade80" : "#16a34a";
    return isDarkTheme() ? "#ede9fe" : "#2e1065";
  }

  function baseInlineHeight() {
    return window.innerWidth >= 600 ? 440 : 350;
  }

  const MIN_INLINE_H = 220;
  const MAX_INLINE_H = 2600;
  const HEIGHT_STEP = 260;

  function computeInlineHeight(entry) {
    const raw = Math.round(baseInlineHeight() + (entry.extraHeight || 0));
    return Math.max(MIN_INLINE_H, Math.min(MAX_INLINE_H, raw));
  }

  function esc(s) {
    return (global.CALC_MD && global.CALC_MD.escape)
      ? global.CALC_MD.escape(s)
      : String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function toolbarHtml(entry, isFullscreen) {
    const colors = [
      ["auto", "主墨", "var(--text)"],
      ["red", "红", "#e11d48"],
      ["blue", "蓝", "#2563eb"],
      ["green", "绿", "#16a34a"],
    ];
    const widths = [
      [1.8, "细"],
      [2.6, "中"],
      [4.2, "粗"],
    ];
    let h = '<div class="pad-toolbar">';
    h += '<div class="pad-tg">';
    colors.forEach(function (c) {
      h += '<button type="button" class="pad-cbtn' + (entry.tool === "pen" && entry.color === c[0] ? " active" : "") +
        '" data-pcolor="' + c[0] + '" title="' + c[1] + '笔"><span class="color-dot" style="background:' + c[2] + ';"></span></button>';
    });
    h += "</div>";
    h += '<div class="pad-tg">';
    widths.forEach(function (w) {
      h += '<button type="button" class="btn sm pad-tbtn' + (Math.abs(entry.width - w[0]) < 0.2 ? " active" : "") +
        '" data-pwidth="' + w[0] + '">' + w[1] + "</button>";
    });
    h += "</div>";
    h += '<div class="pad-tg">';
    h += '<button type="button" class="btn sm pad-tbtn' + (entry.tool === "eraser" ? " active" : "") + '" data-ptool="eraser">橡皮</button>';
    h += '<button type="button" class="btn sm pad-tbtn' + (entry.grid ? " active" : "") + '" data-pgrid="1"># 方格</button>';
    h += '<button type="button" class="btn sm" data-pundo="1">↩ 撤销</button>';
    h += '<button type="button" class="btn sm" data-pclear="1">🗑 清空</button>';
    if (!isFullscreen) {
      const curH = computeInlineHeight(entry);
      const isDefault = Math.abs(entry.extraHeight || 0) < 2;
      h += '<button type="button" class="btn sm" data-pextend="1"' + (curH >= MAX_INLINE_H ? " disabled" : "") + '>➕ 加长</button>';
      h += '<button type="button" class="btn sm" data-pshrink="1"' + (curH <= MIN_INLINE_H ? " disabled" : "") + '>➖ 缩小</button>';
      h += '<button type="button" class="btn sm" data-preset="1"' + (isDefault ? " disabled" : "") + '>↺ 复原</button>';
      h += '<span class="small muted pad-h-lbl" data-phlbl>' + curH + 'px</span>';
      h += '<button type="button" class="btn sm primary" data-pfs="1">⛶ 全屏带题干演算</button>';
    } else {
      h += '<button type="button" class="btn sm primary" data-pclose="1">✓ 完成并收起全屏</button>';
    }
    h += "</div></div>";
    return h;
  }

  function inlineHtml(padKey, opts) {
    const o = opts || {};
    const entry = getEntry(padKey);
    const hasStrokes = entry.strokes.length > 0;
    const title = o.title || "手绘演算草稿板";
    if (o.open) {
      return (
        '<div class="pad-slot pad-slot-open" data-padkey="' + esc(padKey) + '" data-padopen="1">' +
        '  <div class="row-between" style="margin-bottom:6px;">' +
        '    <span class="small"><strong>✏️ ' + esc(title) + '</strong> <span class="muted" data-pstat>' + (hasStrokes ? "已保留 " + entry.strokes.length + " 笔" : "支持鼠标 / 触屏 / 手写笔") + "</span></span>" +
        (o.collapsible ? '<button type="button" class="btn sm" data-pcollapse="1">收起</button>' : "") +
        "  </div>" +
        '  <div class="pad-body"></div>' +
        "</div>"
      );
    }
    return (
      '<div class="pad-slot pad-slot-compact" data-padkey="' + esc(padKey) + '" data-padopen="0">' +
      '  <div class="row" style="margin-top:4px;">' +
      '    <button type="button" class="btn sm gold" data-pexpand="1">✏️ ' + (hasStrokes ? "继续草稿 (" + entry.strokes.length + " 笔)" : "在此题展开大草稿板") + "</button>" +
      '    <button type="button" class="btn sm" data-pfs="1">⛶ 全屏带题干演算</button>' +
      "  </div>" +
      '  <div class="pad-body"></div>' +
      "</div>"
    );
  }

  function redrawCanvas(canvas, entry, logicalW, logicalH) {
    const ctx = canvas.getContext("2d");
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(10, Math.round(logicalW * dpr));
    canvas.height = Math.max(10, Math.round(logicalH * dpr));
    canvas.style.height = logicalH + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, logicalW, logicalH);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    entry.strokes.forEach(function (st) {
      if (!st.pts || !st.pts.length) return;
      ctx.save();
      if (st.tool === "eraser") {
        ctx.globalCompositeOperation = "destination-out";
        ctx.strokeStyle = "rgba(0,0,0,1)";
        ctx.lineWidth = st.width * 5.2;
      } else {
        ctx.globalCompositeOperation = "source-over";
        ctx.strokeStyle = st.color === "auto-ink" ? resolveColor({ color: "auto" }) : st.color;
        ctx.lineWidth = st.width;
      }
      ctx.beginPath();
      if (st.pts.length === 1) {
        ctx.fillStyle = ctx.strokeStyle;
        ctx.arc(st.pts[0][0], st.pts[0][1], Math.max(1, ctx.lineWidth * 0.5), 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.moveTo(st.pts[0][0], st.pts[0][1]);
        for (let i = 1; i < st.pts.length; i++) ctx.lineTo(st.pts[i][0], st.pts[i][1]);
        ctx.stroke();
      }
      ctx.restore();
    });
  }

  function attachDrawing(canvas, entry, onChange) {
    let current = null;

    function posOf(e) {
      const r = canvas.getBoundingClientRect();
      return [Math.round((e.clientX - r.left) * 10) / 10, Math.round((e.clientY - r.top) * 10) / 10];
    }

    canvas.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      const pt = posOf(e);
      const isEraser = entry.tool === "eraser";
      current = {
        tool: isEraser ? "eraser" : "pen",
        color: entry.color === "auto" ? "auto-ink" : resolveColor(entry),
        width: entry.width,
        pts: [pt],
      };
      entry.strokes.push(current);

      const ctx = canvas.getContext("2d");
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      if (isEraser) {
        ctx.globalCompositeOperation = "destination-out";
        ctx.fillStyle = "rgba(0,0,0,1)";
        ctx.beginPath();
        ctx.arc(pt[0], pt[1], current.width * 2.6, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.globalCompositeOperation = "source-over";
        ctx.fillStyle = current.color === "auto-ink" ? resolveColor({ color: "auto" }) : current.color;
        ctx.beginPath();
        ctx.arc(pt[0], pt[1], Math.max(1, current.width * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    });

    canvas.addEventListener("pointermove", function (e) {
      if (!current) return;
      e.preventDefault();
      const pt = posOf(e);
      const prev = current.pts[current.pts.length - 1];
      current.pts.push(pt);
      const ctx = canvas.getContext("2d");
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      if (current.tool === "eraser") {
        ctx.globalCompositeOperation = "destination-out";
        ctx.strokeStyle = "rgba(0,0,0,1)";
        ctx.lineWidth = current.width * 5.2;
      } else {
        ctx.globalCompositeOperation = "source-over";
        ctx.strokeStyle = current.color === "auto-ink" ? resolveColor({ color: "auto" }) : current.color;
        ctx.lineWidth = current.width;
      }
      ctx.beginPath();
      ctx.moveTo(prev[0], prev[1]);
      ctx.lineTo(pt[0], pt[1]);
      ctx.stroke();
      ctx.restore();
    });

    function finish() {
      if (!current) return;
      current = null;
      if (onChange) onChange();
    }
    canvas.addEventListener("pointerup", finish);
    canvas.addEventListener("pointercancel", finish);
  }

  function wireToolbar(tbRoot, entry, getDims, getCanvas, afterUpdate) {
    tbRoot.querySelectorAll("[data-pcolor]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        entry.tool = "pen";
        entry.color = btn.getAttribute("data-pcolor");
        afterUpdate("tool");
      });
    });
    tbRoot.querySelectorAll("[data-pwidth]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        entry.width = Number(btn.getAttribute("data-pwidth"));
        afterUpdate("tool");
      });
    });
    const er = tbRoot.querySelector("[data-ptool='eraser']");
    if (er) er.addEventListener("click", function () { entry.tool = entry.tool === "eraser" ? "pen" : "eraser"; afterUpdate("tool"); });
    const gr = tbRoot.querySelector("[data-pgrid]");
    if (gr) gr.addEventListener("click", function () { entry.grid = !entry.grid; afterUpdate("grid"); });
    const un = tbRoot.querySelector("[data-pundo]");
    if (un) un.addEventListener("click", function () {
      entry.strokes.pop();
      const d = getDims();
      redrawCanvas(getCanvas(), entry, d.w, d.h);
      afterUpdate("stat");
    });
    const cl = tbRoot.querySelector("[data-pclear]");
    if (cl) cl.addEventListener("click", function () {
      if (entry.strokes.length && !confirm("清空本题草稿纸上的全部笔迹？")) return;
      entry.strokes.length = 0;
      const d = getDims();
      redrawCanvas(getCanvas(), entry, d.w, d.h);
      afterUpdate("stat");
    });
    const ex = tbRoot.querySelector("[data-pextend]");
    if (ex) ex.addEventListener("click", function () {
      const cur = computeInlineHeight(entry);
      entry.extraHeight = Math.min(MAX_INLINE_H, cur + HEIGHT_STEP) - baseInlineHeight();
      afterUpdate("resize");
    });
    const sh = tbRoot.querySelector("[data-pshrink]");
    if (sh) sh.addEventListener("click", function () {
      const cur = computeInlineHeight(entry);
      entry.extraHeight = Math.max(MIN_INLINE_H, cur - HEIGHT_STEP) - baseInlineHeight();
      afterUpdate("resize");
    });
    const rs = tbRoot.querySelector("[data-preset]");
    if (rs) rs.addEventListener("click", function () {
      entry.extraHeight = 0;
      afterUpdate("resize");
    });
  }

  function closeFullscreen() {
    if (!activeModal) return;
    const { modal, onClose, keyListener } = activeModal;
    if (keyListener) window.removeEventListener("keydown", keyListener);
    if (modal.parentNode) modal.parentNode.removeChild(modal);
    activeModal = null;
    document.body.style.overflow = "";
    if (onClose) onClose();
  }

  function openFullscreen(padKey, stemHtml, onSyncBack) {
    closeFullscreen();
    const entry = getEntry(padKey);
    const modal = document.createElement("div");
    modal.id = "calcFullscreenPad";
    modal.className = "pad-fullscreen-modal";
    document.body.style.overflow = "hidden";

    function renderModal() {
      modal.innerHTML =
        '<div class="pad-fs-stem">' +
        '  <div class="row-between" style="margin-bottom:4px;"><strong class="small">⛶ 全屏带题干演算模式</strong><span class="small muted">Esc 或右上角按钮返回</span></div>' +
        '  <div class="pad-fs-stem-body">' + (stemHtml || "<em class='muted'>自由草稿区</em>") + "</div>" +
        "</div>" +
        '<div class="pad-fs-tb">' + toolbarHtml(entry, true) + "</div>" +
        '<div class="pad-fs-canvas-wrap">' +
        '  <canvas class="scratchpad-canvas pad-fs-canvas' + (entry.grid ? " grid-bg" : "") + '" aria-label="全屏演算画板"></canvas>' +
        "</div>";

      const wrap = modal.querySelector(".pad-fs-canvas-wrap");
      const canvas = modal.querySelector(".pad-fs-canvas");
      const r = wrap.getBoundingClientRect();
      const lw = Math.max(280, Math.round(r.width || window.innerWidth - 16));
      const lh = Math.max(280, Math.round(r.height || window.innerHeight - 200));
      redrawCanvas(canvas, entry, lw, lh);
      attachDrawing(canvas, entry, null);

      wireToolbar(
        modal.querySelector(".pad-fs-tb"),
        entry,
        function () {
          const wr = wrap.getBoundingClientRect();
          return { w: Math.max(280, Math.round(wr.width || lw)), h: Math.max(280, Math.round(wr.height || lh)) };
        },
        function () { return canvas; },
        function (kind) {
          if (kind === "grid") { canvas.classList.toggle("grid-bg", entry.grid); renderModal(); }
          else if (kind === "tool") renderModal();
        }
      );

      const closeBtn = modal.querySelector("[data-pclose]");
      if (closeBtn) closeBtn.addEventListener("click", closeFullscreen);
    }

    document.body.appendChild(modal);
    renderModal();

    const keyListener = function (e) {
      if (e.key === "Escape") closeFullscreen();
    };
    window.addEventListener("keydown", keyListener);
    activeModal = { modal, onClose: onSyncBack, keyListener };
  }

  function mountInline(slotEl, stemLookupFn) {
    const padKey = slotEl.getAttribute("data-padkey");
    const entry = getEntry(padKey);
    const body = slotEl.querySelector(".pad-body");
    if (!body) return;

    const h = computeInlineHeight(entry);
    body.innerHTML =
      toolbarHtml(entry, false) +
      '<div class="scratchpad-wrap">' +
      '  <canvas class="scratchpad-canvas' + (entry.grid ? " grid-bg" : "") + '" style="height:' + h + 'px;" aria-label="手绘演算画板"></canvas>' +
      '  <div class="pad-resize-handle" data-presize="1" title="上下拖动自由调节草稿高度">══ 拖动调节高度 · ' + h + 'px ══</div>' +
      "</div>";

    const canvas = body.querySelector("canvas");
    const r = body.getBoundingClientRect();
    const lw = Math.max(260, Math.round(r.width || 320));
    redrawCanvas(canvas, entry, lw, h);

    function syncStat() {
      const stEl = slotEl.querySelector("[data-pstat]");
      if (stEl) stEl.textContent = entry.strokes.length ? "已保留 " + entry.strokes.length + " 笔" : "支持鼠标 / 触屏 / 手写笔";
      const expBtn = slotEl.querySelector("[data-pexpand]");
      if (expBtn) expBtn.textContent = "✏️ " + (entry.strokes.length ? "继续草稿 (" + entry.strokes.length + " 笔)" : "在此题展开大草稿板");
    }

    attachDrawing(canvas, entry, syncStat);

    const handle = body.querySelector("[data-presize]");
    if (handle) {
      let dragging = false;
      let startY = 0;
      let startH = h;
      let liveH = h;
      handle.addEventListener("pointerdown", function (e) {
        e.preventDefault();
        try { handle.setPointerCapture(e.pointerId); } catch (err) {}
        dragging = true;
        startY = e.clientY;
        startH = computeInlineHeight(entry);
        liveH = startH;
        handle.classList.add("dragging");
      });
      handle.addEventListener("pointermove", function (e) {
        if (!dragging) return;
        e.preventDefault();
        liveH = Math.max(MIN_INLINE_H, Math.min(MAX_INLINE_H, Math.round(startH + (e.clientY - startY))));
        canvas.style.height = liveH + "px";
        handle.textContent = "══ 拖动调节高度 · " + liveH + "px ══";
        const lbl = body.querySelector("[data-phlbl]");
        if (lbl) lbl.textContent = liveH + "px";
      });
      const endDrag = function () {
        if (!dragging) return;
        dragging = false;
        handle.classList.remove("dragging");
        entry.extraHeight = liveH - baseInlineHeight();
        mountInline(slotEl, stemLookupFn);
      };
      handle.addEventListener("pointerup", endDrag);
      handle.addEventListener("pointercancel", endDrag);
    }

    wireToolbar(
      body.querySelector(".pad-toolbar"),
      entry,
      function () {
        const br = body.getBoundingClientRect();
        return { w: Math.max(260, Math.round(br.width || lw)), h: computeInlineHeight(entry) };
      },
      function () { return canvas; },
      function (kind) {
        if (kind === "stat") syncStat();
        else mountInline(slotEl, stemLookupFn);
      }
    );

    const fsBtn = body.querySelector("[data-pfs]");
    if (fsBtn) {
      fsBtn.addEventListener("click", function () {
        const stemHtml = stemLookupFn ? stemLookupFn(padKey) : "";
        openFullscreen(padKey, stemHtml, function () {
          mountInline(slotEl, stemLookupFn);
          syncStat();
        });
      });
    }
  }

  function bind(rootEl, stemLookupFn) {
    if (!rootEl) return;
    rootEl.querySelectorAll(".pad-slot").forEach(function (slotEl) {
      const padKey = slotEl.getAttribute("data-padkey");
      const isOpen = slotEl.getAttribute("data-padopen") === "1";
      if (isOpen) {
        mountInline(slotEl, stemLookupFn);
      }
      const expandBtn = slotEl.querySelector("[data-pexpand]");
      if (expandBtn) {
        expandBtn.addEventListener("click", function () {
          const opening = slotEl.getAttribute("data-padopen") !== "1";
          slotEl.setAttribute("data-padopen", opening ? "1" : "0");
          if (opening) {
            mountInline(slotEl, stemLookupFn);
            expandBtn.textContent = "收起草稿板";
          } else {
            const b = slotEl.querySelector(".pad-body");
            if (b) b.innerHTML = "";
            const entry = getEntry(padKey);
            expandBtn.textContent = "✏️ " + (entry.strokes.length ? "继续草稿 (" + entry.strokes.length + " 笔)" : "在此题展开大草稿板");
          }
        });
      }
      const collapseBtn = slotEl.querySelector("[data-pcollapse]");
      if (collapseBtn) {
        collapseBtn.addEventListener("click", function () {
          const b = slotEl.querySelector(".pad-body");
          if (b) b.innerHTML = "";
          slotEl.setAttribute("data-padopen", "0");
        });
      }
      // Compact card fullscreen button (before expanding inline)
      if (!isOpen) {
        const fsBtn = slotEl.querySelector("[data-pfs]");
        if (fsBtn) {
          fsBtn.addEventListener("click", function () {
            const stemHtml = stemLookupFn ? stemLookupFn(padKey) : "";
            openFullscreen(padKey, stemHtml, function () {
              const entry = getEntry(padKey);
              if (expandBtn && slotEl.getAttribute("data-padopen") !== "1") {
                expandBtn.textContent = "✏️ " + (entry.strokes.length ? "继续草稿 (" + entry.strokes.length + " 笔)" : "在此题展开大草稿板");
              } else if (slotEl.getAttribute("data-padopen") === "1") {
                mountInline(slotEl, stemLookupFn);
              }
            });
          });
        }
      }
    });
  }

  global.CALC_PAD = {
    inlineHtml: inlineHtml,
    bind: bind,
    openFullscreen: openFullscreen,
    closeFullscreen: closeFullscreen,
    getStrokeCount: function (padKey) { return getEntry(padKey).strokes.length; },
  };
})(window);
