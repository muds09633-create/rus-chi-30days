/* ==========================================================
   Spaced Repetition Engine (SM-2) + User Progress Store
   ========================================================== */

window.SRS = (function () {
  const KEY = "ruschi30_state_v1";

  const defaultState = {
    activeLang: "ru",
    xp: 0,
    streak: 1,
    lastStudyDate: null,
    completedDays: { ru: [], zh: [] },
    cards: {}, // cardId -> { id, lang, day, reps, interval, ease, due, lapses, customWord? }
    hardWords: [], // array of cardIds marked as hard by user
    highScores: { speedMatch: 0, toneQuiz: 0, listeningQuiz: 0 },
    mediaCompleted: [],
    dailyLog: {}
  };

  let state = load();

  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return JSON.parse(JSON.stringify(defaultState));
      const parsed = JSON.parse(raw);
      const merged = Object.assign(JSON.parse(JSON.stringify(defaultState)), parsed);
      if (!Array.isArray(merged.hardWords)) merged.hardWords = [];
      return merged;
    } catch (e) {
      return JSON.parse(JSON.stringify(defaultState));
    }
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {}
  }

  function touchStreak() {
    const today = todayStr();
    if (state.lastStudyDate === today) return;
    if (state.lastStudyDate) {
      const prev = new Date(state.lastStudyDate);
      const curr = new Date(today);
      const diffDays = Math.round((curr - prev) / 86400000);
      if (diffDays === 1) {
        state.streak += 1;
      } else if (diffDays > 1) {
        state.streak = 1;
      }
    } else {
      state.streak = 1;
    }
    state.lastStudyDate = today;
    save();
  }

  function addXp(amount) {
    touchStreak();
    state.xp += amount;
    const today = todayStr();
    state.dailyLog[today] = (state.dailyLog[today] || 0) + amount;
    save();
    return state.xp;
  }

  function ensureCard(cardId, lang, day) {
    if (!state.cards[cardId]) {
      state.cards[cardId] = {
        id: cardId,
        lang,
        day,
        reps: 0,
        interval: 0,
        ease: 2.5,
        due: Date.now(),
        lapses: 0
      };
      save();
    }
    return state.cards[cardId];
  }

  function enrollDayWords(lang, dayObj) {
    if (!dayObj || !dayObj.words) return;
    dayObj.words.forEach((w, idx) => {
      const id = `${lang}_d${dayObj.day}_w${idx}`;
      ensureCard(id, lang, dayObj.day);
    });
    save();
  }

  function addCustomWord(lang, wordObj, sourceLabel) {
    const cleanKey = (wordObj.w || "").replace(/\s+/g, "_").slice(0, 32);
    const id = `${lang}_media_${cleanKey}`;
    const existed = Boolean(state.cards[id]);
    if (!existed) {
      state.cards[id] = {
        id,
        lang,
        day: 0,
        source: sourceLabel || "موزیک و ترانه",
        customWord: {
          w: wordObj.w,
          tr: wordObj.tr || "",
          pron: wordObj.pron || "",
          fa: wordObj.fa || "",
          hook: `از آهنگ «${sourceLabel || "موزیک و ترانه"}» ذخیره شده!`,
          ex: wordObj.ex || wordObj.w,
          exFa: wordObj.exFa || wordObj.fa
        },
        reps: 0,
        interval: 0,
        ease: 2.5,
        due: Date.now(),
        lapses: 0
      };
      addXp(5);
      save();
    }
    return { existed, card: state.cards[id] };
  }

  // quality: 1 = Again, 2 = Hard, 3 = Good, 4 = Easy
  function reviewCard(cardId, quality) {
    const c = state.cards[cardId];
    if (!c) return null;
    const now = Date.now();
    const DAY_MS = 86400000;

    if (quality === 1) {
      c.reps = 0;
      c.interval = 0;
      c.lapses += 1;
      c.ease = Math.max(1.3, c.ease - 0.2);
      c.due = now + 60 * 1000; // 1 minute
    } else {
      if (c.reps === 0) {
        c.interval = quality === 4 ? 3 : quality === 3 ? 1 : 0.5;
      } else if (c.reps === 1) {
        c.interval = quality === 4 ? 6 : quality === 3 ? 3 : 1.5;
      } else {
        const mult = quality === 2 ? 1.2 : quality === 4 ? c.ease * 1.3 : c.ease;
        c.interval = Math.round(c.interval * mult * 10) / 10;
      }
      c.reps += 1;
      if (quality === 2) c.ease = Math.max(1.3, c.ease - 0.15);
      if (quality === 4) c.ease = Math.min(3.0, c.ease + 0.15);
      c.due = now + c.interval * DAY_MS;
    }

    addXp(quality === 1 ? 2 : 6);
    save();
    return c;
  }

  function isHardWord(cardId) {
    return Array.isArray(state.hardWords) && state.hardWords.includes(cardId);
  }

  function toggleHardWord(cardId) {
    if (!Array.isArray(state.hardWords)) state.hardWords = [];
    const idx = state.hardWords.indexOf(cardId);
    let nowHard;
    if (idx === -1) {
      state.hardWords.push(cardId);
      nowHard = true;
    } else {
      state.hardWords.splice(idx, 1);
      nowHard = false;
    }
    save();
    return nowHard;
  }

  function getHardWords(langFilter) {
    if (!Array.isArray(state.hardWords)) return [];
    return state.hardWords.filter((id) => {
      if (!langFilter || langFilter === "all") return true;
      return id.startsWith(langFilter + "_");
    });
  }

  function getAllEnrolledCards(langFilter) {
    return Object.values(state.cards).filter(
      (c) => !langFilter || langFilter === "all" || c.lang === langFilter
    );
  }

  function getDueCards(langFilter) {
    const now = Date.now();
    return Object.values(state.cards)
      .filter((c) => {
        if (langFilter === "hard") return isHardWord(c.id);
        return (!langFilter || langFilter === "all" || c.lang === langFilter) && c.due <= now;
      })
      .sort((a, b) => a.due - b.due);
  }

  function getMasteredCount(langFilter) {
    return Object.values(state.cards).filter(
      (c) => (!langFilter || langFilter === "all" || c.lang === langFilter) && c.reps >= 1
    ).length;
  }

  function markDayCompleted(lang, dayNum) {
    if (!state.completedDays[lang].includes(dayNum)) {
      state.completedDays[lang].push(dayNum);
      state.completedDays[lang].sort((a, b) => a - b);
      addXp(100);
    } else {
      addXp(25);
    }
    save();
  }

  function getNextDay(lang) {
    const done = state.completedDays[lang] || [];
    for (let d = 1; d <= 30; d++) {
      if (!done.includes(d)) return d;
    }
    return 30;
  }

  function markMediaCompleted(mediaId) {
    if (!state.mediaCompleted.includes(mediaId)) {
      state.mediaCompleted.push(mediaId);
      addXp(60);
    } else {
      addXp(15);
    }
    save();
  }

  function updateHighScore(gameKey, score) {
    if (score > (state.highScores[gameKey] || 0)) {
      state.highScores[gameKey] = score;
      save();
      return true;
    }
    return false;
  }

  function getRank() {
    const xp = state.xp;
    const levels = [
      { min: 0, lvl: 1, title: "تازه‌نفس" },
      { min: 250, lvl: 2, title: "کاوشگر الفبا و تن" },
      { min: 650, lvl: 3, title: "مسافر مسکو و پکن" },
      { min: 1300, lvl: 4, title: "مکالمه‌گر کافه و مترو" },
      { min: 2200, lvl: 5, title: "شکارچی گرامر (A2)" },
      { min: 3500, lvl: 6, title: "هم‌صحبت روان" },
      { min: 5200, lvl: 7, title: "قهرمان دو زبانه (B1)" }
    ];
    let curr = levels[0];
    let next = levels[1];
    for (let i = 0; i < levels.length; i++) {
      if (xp >= levels[i].min) {
        curr = levels[i];
        next = levels[i + 1] || null;
      }
    }
    const pct = next ? Math.min(100, Math.round(((xp - curr.min) / (next.min - curr.min)) * 100)) : 100;
    return { ...curr, pct, nextMin: next ? next.min : curr.min };
  }

  function exportJSON() {
    return JSON.stringify(state, null, 2);
  }

  function importJSON(jsonStr) {
    const parsed = JSON.parse(jsonStr);
    if (!parsed || typeof parsed.xp !== "number") throw new Error("فرمت فایل بکاپ نامعتبر است");
    state = Object.assign(JSON.parse(JSON.stringify(defaultState)), parsed);
    if (!Array.isArray(state.hardWords)) state.hardWords = [];
    save();
    return state;
  }

  function resetAll() {
    state = JSON.parse(JSON.stringify(defaultState));
    save();
  }

  return {
    getState: () => state,
    setActiveLang: (l) => { state.activeLang = l; save(); },
    addXp,
    ensureCard,
    enrollDayWords,
    addCustomWord,
    reviewCard,
    isHardWord,
    toggleHardWord,
    getHardWords,
    getAllEnrolledCards,
    getDueCards,
    getMasteredCount,
    markDayCompleted,
    getNextDay,
    markMediaCompleted,
    updateHighScore,
    getRank,
    exportJSON,
    importJSON,
    resetAll
  };
})();
