// Progress store backed by localStorage (prefix: calcUp.v1.)
// Completely isolated namespace for Tongji Higher Mathematics Vol. 1 (Ch 1-7).
// Leitner 5-box SRS (intervals: 0, 1, 2, 4, 8 days; Box 1 hard = +10 min deferral) & CALC1. sync codes.
(function (global) {
  "use strict";

  const PREFIX = "calcUp.v1.";
  const DAY_MS = 24 * 60 * 60 * 1000;
  const LEITNER_DAYS = [0, 1, 2, 4, 8];

  const DEFAULT_STATE = {
    version: 1,
    savedAt: 0,
    theme: "auto", // auto | light | dark
    levelsDone: {}, // { l1: true }
    formulaStars: {}, // { f001: true }
    formulaMastered: {}, // { f001: true }
    workshopDone: {}, // { fm01: true, cf01: true }
    srs: {}, // legacy backward compatibility
    questions: {}, // { q01: { attempts, lastScore, bestScore, lastRating, wrong, lastAt } }
    mockHistory: [], // [{ id, sheetId, sheetName, mode, ts, scores, weightedPct, notes, missed }]
    streak: { count: 0, lastDate: "" },
    uiPrefs: { timerChallenge: false, cardDir: "prompt2ans", mockRole: "self", maskFormulas: false },
  };

  function todayStr() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  }

  function yesterdayStr() {
    const d = new Date(Date.now() - DAY_MS);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function loadRaw(key, fallback) {
    try {
      const v = localStorage.getItem(PREFIX + key);
      if (v === null) return fallback;
      return JSON.parse(v);
    } catch (e) {
      return fallback;
    }
  }

  function saveRaw(key, val) {
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(val));
      return true;
    } catch (e) {
      return false;
    }
  }

  let state = clone(DEFAULT_STATE);

  function normalizeState(obj) {
    const out = clone(DEFAULT_STATE);
    if (!obj || typeof obj !== "object") return out;
    out.version = 1;
    out.savedAt = Number(obj.savedAt) || 0;
    out.theme = (obj.theme === "light" || obj.theme === "dark") ? obj.theme : "auto";
    out.levelsDone = (obj.levelsDone && typeof obj.levelsDone === "object") ? clone(obj.levelsDone) : {};
    out.formulaStars = (obj.formulaStars && typeof obj.formulaStars === "object") ? clone(obj.formulaStars) : {};
    out.formulaMastered = (obj.formulaMastered && typeof obj.formulaMastered === "object") ? clone(obj.formulaMastered) : {};
    out.workshopDone = (obj.workshopDone && typeof obj.workshopDone === "object") ? clone(obj.workshopDone) : {};
    out.srs = (obj.srs && typeof obj.srs === "object") ? clone(obj.srs) : {};
    out.questions = (obj.questions && typeof obj.questions === "object") ? clone(obj.questions) : {};
    out.mockHistory = Array.isArray(obj.mockHistory) ? clone(obj.mockHistory) : [];
    out.streak = (obj.streak && typeof obj.streak === "object")
      ? { count: Number(obj.streak.count) || 0, lastDate: String(obj.streak.lastDate || "") }
      : { count: 0, lastDate: "" };
    if (obj.uiPrefs && typeof obj.uiPrefs === "object") {
      out.uiPrefs = Object.assign({}, DEFAULT_STATE.uiPrefs, clone(obj.uiPrefs));
    }
    return out;
  }

  (function init() {
    const saved = loadRaw("state", null);
    if (saved) state = normalizeState(saved);
  })();

  let pushTimer = null;
  function sidecarHeaders() {
    const sc = global.CALC_SIDECAR;
    const h = { "Content-Type": "application/json" };
    if (sc && sc.token) h["x-sidecar-token"] = sc.token;
    return h;
  }

  function sidecarUrl(path) {
    const sc = global.CALC_SIDECAR;
    if (!sc || !sc.apiBase) return "";
    return sc.apiBase.replace(/\/$/, "") + path;
  }

  function schedulePush() {
    if (!global.CALC_SIDECAR) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(pushToServer, 300);
  }

  function pushToServer() {
    const url = sidecarUrl("/api/state");
    if (!url || typeof fetch !== "function") return Promise.resolve(false);
    return fetch(url, {
      method: "POST",
      headers: sidecarHeaders(),
      body: JSON.stringify(state),
    })
      .then(function (r) { return r.ok; })
      .catch(function () { return false; });
  }

  function syncFromServer() {
    const url = sidecarUrl("/api/state");
    if (!url || typeof fetch !== "function") return Promise.resolve(false);
    return fetch(url, { method: "GET", headers: sidecarHeaders() })
      .then(function (r) {
        if (!r.ok) return null;
        return r.json();
      })
      .then(function (remote) {
        if (!remote || typeof remote !== "object" || !Object.keys(remote).length) {
          if (state.savedAt > 0) pushToServer();
          return false;
        }
        const remSaved = Number(remote.savedAt) || 0;
        if (remSaved > (Number(state.savedAt) || 0)) {
          state = normalizeState(remote);
          saveRaw("state", state);
          return true;
        }
        if ((Number(state.savedAt) || 0) > remSaved) {
          pushToServer();
        }
        return false;
      })
      .catch(function () { return false; });
  }

  function persist() {
    state.savedAt = Date.now();
    saveRaw("state", state);
    schedulePush();
  }

  function touchStreak() {
    const t = todayStr();
    if (state.streak.lastDate === t) return;
    if (state.streak.lastDate === yesterdayStr()) {
      state.streak.count = (Number(state.streak.count) || 0) + 1;
    } else {
      state.streak.count = 1;
    }
    state.streak.lastDate = t;
  }

  function getStreak() {
    const t = todayStr();
    const y = yesterdayStr();
    if (state.streak.lastDate === t || state.streak.lastDate === y) {
      return Number(state.streak.count) || 0;
    }
    return 0;
  }

  // SRS (Leitner 5-box)
  function rateSrs(cardKey, rating) {
    // rating: "again" | "hard" | "good" | "easy"
    const now = Date.now();
    const prev = state.srs[cardKey] || { box: 1, due: 0, reviews: 0, last: 0 };
    let box = Number(prev.box) || 1;
    let due = now;

    if (rating === "again") {
      box = 1;
      due = now + 60 * 1000; // 1 minute re-queue
    } else if (rating === "hard") {
      if (box <= 1) {
        box = 1;
        due = now + 10 * 60 * 1000; // Box 1 hard MUST defer 10 min so dueOnly won't loop
      } else {
        box = Math.max(1, box - 1);
        due = now + LEITNER_DAYS[box - 1] * DAY_MS * 0.5;
      }
    } else if (rating === "good") {
      box = Math.min(5, box + 1);
      due = now + LEITNER_DAYS[box - 1] * DAY_MS;
    } else if (rating === "easy") {
      box = Math.min(5, box + 2);
      due = now + LEITNER_DAYS[box - 1] * DAY_MS * 1.5;
    }

    const rec = {
      box: box,
      due: Math.round(due),
      reviews: (Number(prev.reviews) || 0) + 1,
      last: now,
    };
    state.srs[cardKey] = rec;
    touchStreak();
    persist();
    return rec;
  }

  function isDue(cardKey) {
    const rec = state.srs[cardKey];
    if (!rec) return true;
    return (Number(rec.due) || 0) <= Date.now();
  }

  function isMastered(cardKey) {
    const rec = state.srs[cardKey];
    return Boolean(rec && rec.box >= 4);
  }

  // Formulas
  function toggleFormulaStar(fid) {
    if (state.formulaStars[fid]) delete state.formulaStars[fid];
    else state.formulaStars[fid] = true;
    persist();
    return Boolean(state.formulaStars[fid]);
  }

  function toggleFormulaMastered(fid) {
    if (state.formulaMastered[fid]) delete state.formulaMastered[fid];
    else state.formulaMastered[fid] = true;
    touchStreak();
    persist();
    return Boolean(state.formulaMastered[fid]);
  }

  function markWorkshopDone(id) {
    if (!id) return false;
    state.workshopDone[id] = true;
    touchStreak();
    persist();
    return true;
  }

  // Questions
  function recordQuestion(qid, stepPct, rating, touchedSteps) {
    const prev = state.questions[qid] || {
      attempts: 0,
      lastScore: 0,
      bestScore: 0,
      lastRating: "",
      wrong: false,
      lastAt: 0,
    };
    let score = Math.max(0, Math.min(100, Math.round(Number(stepPct) || 0)));
    if (!touchedSteps) {
      if (rating === "solid") score = Math.max(score, 88);
      else if (rating === "ok") score = Math.max(score, 68);
      else if (rating === "miss") score = Math.min(score, 35);
    }
    const wrong = rating === "miss" || (touchedSteps && score < 60 && rating !== "solid");
    const rec = {
      attempts: (Number(prev.attempts) || 0) + 1,
      lastScore: score,
      bestScore: Math.max(Number(prev.bestScore) || 0, score),
      lastRating: rating || prev.lastRating,
      wrong: wrong,
      lastAt: Date.now(),
    };
    state.questions[qid] = rec;
    touchStreak();
    persist();
    return rec;
  }

  function toggleWrong(qid, forceVal) {
    const prev = state.questions[qid] || {
      attempts: 0,
      lastScore: 0,
      bestScore: 0,
      lastRating: "",
      wrong: false,
      lastAt: Date.now(),
    };
    prev.wrong = typeof forceVal === "boolean" ? forceVal : !prev.wrong;
    state.questions[qid] = prev;
    persist();
    return prev.wrong;
  }

  function markWrongBatch(qids) {
    let added = 0;
    (qids || []).forEach(function (qid) {
      const prev = state.questions[qid];
      if (!prev || !prev.wrong) {
        toggleWrong(qid, true);
        added++;
      }
    });
    return added;
  }

  // Levels
  function toggleLevel(lid, done) {
    if (done) {
      state.levelsDone[lid] = true;
      touchStreak();
    } else {
      delete state.levelsDone[lid];
    }
    persist();
    return Boolean(state.levelsDone[lid]);
  }

  // Mock history (deduplicated by record.id)
  function addMockRecord(rec) {
    if (!rec || !rec.id) return;
    const idx = state.mockHistory.findIndex(function (x) { return x && x.id === rec.id; });
    if (idx !== -1) state.mockHistory[idx] = clone(rec);
    else state.mockHistory.unshift(clone(rec));
    if (state.mockHistory.length > 40) state.mockHistory = state.mockHistory.slice(0, 40);
    touchStreak();
    persist();
  }

  function deleteMockRecord(id) {
    state.mockHistory = state.mockHistory.filter(function (x) { return x && x.id !== id; });
    persist();
  }

  function setTheme(t) {
    state.theme = (t === "light" || t === "dark") ? t : "auto";
    persist();
  }

  function setPref(k, v) {
    state.uiPrefs[k] = v;
    persist();
  }

  function exportJson() {
    return JSON.stringify(state, null, 2);
  }

  function mergeIncoming(inc) {
    const clean = normalizeState(inc);
    Object.keys(clean.levelsDone).forEach(function (k) {
      if (clean.levelsDone[k]) state.levelsDone[k] = true;
    });
    Object.keys(clean.formulaStars).forEach(function (k) {
      if (clean.formulaStars[k]) state.formulaStars[k] = true;
    });
    Object.keys(clean.formulaMastered).forEach(function (k) {
      if (clean.formulaMastered[k]) state.formulaMastered[k] = true;
    });
    Object.keys(clean.workshopDone).forEach(function (k) {
      if (clean.workshopDone[k]) state.workshopDone[k] = true;
    });
    Object.keys(clean.srs).forEach(function (k) {
      const a = state.srs[k];
      const b = clean.srs[k];
      if (!a || (Number(b.last) || 0) >= (Number(a.last) || 0)) {
        state.srs[k] = b;
      }
    });
    Object.keys(clean.questions).forEach(function (k) {
      const a = state.questions[k];
      const b = clean.questions[k];
      if (!a || (Number(b.lastAt) || 0) >= (Number(a.lastAt) || 0)) {
        state.questions[k] = b;
      }
    });
    const byId = {};
    state.mockHistory.forEach(function (m) { if (m && m.id) byId[m.id] = m; });
    clean.mockHistory.forEach(function (m) { if (m && m.id) byId[m.id] = m; });
    state.mockHistory = Object.keys(byId).map(function (id) { return byId[id]; })
      .sort(function (x, y) { return (Number(y.ts) || 0) - (Number(x.ts) || 0); })
      .slice(0, 40);
    if ((Number(clean.streak.count) || 0) > (Number(state.streak.count) || 0)) {
      state.streak = clean.streak;
    }
    state.theme = clean.theme;
    state.uiPrefs = Object.assign({}, state.uiPrefs, clean.uiPrefs);
  }

  function importJson(raw) {
    const parsed = JSON.parse(String(raw || ""));
    if (!parsed || typeof parsed !== "object") throw new Error("JSON 内容无效");
    mergeIncoming(parsed);
    persist();
    return state;
  }

  // Base64URL UTF-8 helpers (compatible with Node & browser)
  function toBase64Url(str) {
    let b64;
    if (typeof Buffer !== "undefined") {
      b64 = Buffer.from(str, "utf-8").toString("base64");
    } else {
      const bytes = new TextEncoder().encode(str);
      let bin = "";
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      b64 = btoa(bin);
    }
    return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function fromBase64Url(b64u) {
    let b64 = String(b64u).replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    if (typeof Buffer !== "undefined") {
      return Buffer.from(b64, "base64").toString("utf-8");
    }
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  const RATING_TO_IDX = { "": 0, miss: 1, ok: 2, solid: 3 };
  const IDX_TO_RATING = ["", "miss", "ok", "solid"];

  function exportSyncCode() {
    const srsCompact = {};
    Object.keys(state.srs).forEach(function (k) {
      const r = state.srs[k];
      if (!r) return;
      srsCompact[k] = [r.box || 1, Math.round((Number(r.due) || 0) / 60000), r.reviews || 0];
    });
    const qCompact = {};
    Object.keys(state.questions).forEach(function (k) {
      const q = state.questions[k];
      if (!q) return;
      qCompact[k] = [q.attempts || 0, q.lastScore || 0, q.bestScore || 0, RATING_TO_IDX[q.lastRating] || 0, q.wrong ? 1 : 0];
    });
    const payload = {
      v: 1,
      t: state.savedAt || Date.now(),
      l: Object.keys(state.levelsDone).filter(function (k) { return state.levelsDone[k]; }),
      fs: Object.keys(state.formulaStars).filter(function (k) { return state.formulaStars[k]; }),
      fm: Object.keys(state.formulaMastered).filter(function (k) { return state.formulaMastered[k]; }),
      wd: Object.keys(state.workshopDone).filter(function (k) { return state.workshopDone[k]; }),
      s: srsCompact,
      q: qCompact,
      m: state.mockHistory.slice(0, 10),
      k: [state.streak.count || 0, state.streak.lastDate || ""],
      p: [state.theme || "auto", state.uiPrefs.timerChallenge ? 1 : 0, state.uiPrefs.cardDir || "prompt2ans", state.uiPrefs.mockRole || "self", state.uiPrefs.maskFormulas ? 1 : 0],
    };
    return "CALC1." + toBase64Url(JSON.stringify(payload));
  }

  function importSyncCode(rawInput) {
    const raw = String(rawInput || "").replace(/[\s\u200B-\u200D\uFEFF]+/g, "");
    if (/^calc1[:.~#]/i.test(raw)) {
      const body = raw.replace(/^calc1[:.~#]/i, "");
      const c = JSON.parse(fromBase64Url(body));
      const levelsDone = {};
      (c.l || []).forEach(function (id) { levelsDone[id] = true; });
      const formulaStars = {};
      (c.fs || []).forEach(function (id) { formulaStars[id] = true; });
      const formulaMastered = {};
      (c.fm || []).forEach(function (id) { formulaMastered[id] = true; });
      const workshopDone = {};
      (c.wd || []).forEach(function (id) { workshopDone[id] = true; });
      const srs = {};
      Object.keys(c.s || {}).forEach(function (k) {
        const a = c.s[k];
        if (!Array.isArray(a)) return;
        srs[k] = {
          box: Number(a[0]) || 1,
          due: (Number(a[1]) || 0) * 60000,
          reviews: Number(a[2]) || 0,
          last: (Number(a[1]) || 0) * 60000,
        };
      });
      const questions = {};
      Object.keys(c.q || {}).forEach(function (qid) {
        const a = c.q[qid];
        if (!Array.isArray(a)) return;
        questions[qid] = {
          attempts: Number(a[0]) || 0,
          lastScore: Number(a[1]) || 0,
          bestScore: Number(a[2]) || 0,
          lastRating: IDX_TO_RATING[Number(a[3]) || 0] || "",
          wrong: Boolean(a[4]),
          lastAt: Number(c.t) || Date.now(),
        };
      });
      const p = Array.isArray(c.p) ? c.p : [];
      const incoming = {
        version: 1,
        savedAt: Number(c.t) || Date.now(),
        theme: p[0] || "auto",
        levelsDone: levelsDone,
        formulaStars: formulaStars,
        formulaMastered: formulaMastered,
        workshopDone: workshopDone,
        srs: srs,
        questions: questions,
        mockHistory: Array.isArray(c.m) ? c.m : [],
        streak: Array.isArray(c.k) ? { count: Number(c.k[0]) || 0, lastDate: c.k[1] || "" } : { count: 0, lastDate: "" },
        uiPrefs: {
          timerChallenge: Boolean(p[1]),
          cardDir: p[2] || "prompt2ans",
          mockRole: p[3] || "self",
          maskFormulas: Boolean(p[4]),
        },
      };
      mergeIncoming(incoming);
      persist();
      return state;
    }
    return importJson(raw);
  }

  function resetAll() {
    state = clone(DEFAULT_STATE);
    persist();
  }

  global.CALC_STORE = {
    getState: function () { return state; },
    getStreak: getStreak,
    rateSrs: rateSrs,
    isDue: isDue,
    isMastered: isMastered,
    toggleFormulaStar: toggleFormulaStar,
    toggleFormulaMastered: toggleFormulaMastered,
    markWorkshopDone: markWorkshopDone,
    recordQuestion: recordQuestion,
    toggleWrong: toggleWrong,
    markWrongBatch: markWrongBatch,
    toggleLevel: toggleLevel,
    addMockRecord: addMockRecord,
    deleteMockRecord: deleteMockRecord,
    setTheme: setTheme,
    setPref: setPref,
    exportJson: exportJson,
    importJson: importJson,
    exportSyncCode: exportSyncCode,
    importSyncCode: importSyncCode,
    resetAll: resetAll,
    syncFromServer: syncFromServer,
    pushToServer: pushToServer,
    LEITNER_DAYS: LEITNER_DAYS,
    PREFIX: PREFIX,
  };
})(window);
