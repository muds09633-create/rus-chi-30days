/* ==========================================================
   Native Audio Pronunciation Engine (Russian ru-RU & Chinese zh-CN)
   ========================================================== */

window.AudioEngine = (function () {
  const STORAGE_KEY = "ruschi30_audio_prefs";
  let voices = [];
  let prefs = {
    ruVoiceName: "",
    zhVoiceName: "",
    normalRate: 0.95,
    slowRate: 0.65,
    autoPlay: true
  };

  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (saved) prefs = Object.assign(prefs, saved);
  } catch (e) {}

  function savePrefs() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch (e) {}
  }

  function loadVoices() {
    if (!("speechSynthesis" in window)) return [];
    voices = window.speechSynthesis.getVoices() || [];
    return voices;
  }

  if ("speechSynthesis" in window) {
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
  }

  function getVoicesFor(lang) {
    if (!voices.length) loadVoices();
    const prefix = lang === "ru" ? "ru" : "zh";
    return voices.filter((v) => {
      const l = (v.lang || "").toLowerCase();
      if (prefix === "ru") return l.startsWith("ru");
      return l.startsWith("zh") || l.includes("cmn");
    });
  }

  function pickBestVoice(lang) {
    const list = getVoicesFor(lang);
    if (!list.length) return null;

    const chosenName = lang === "ru" ? prefs.ruVoiceName : prefs.zhVoiceName;
    if (chosenName) {
      const found = list.find((v) => v.name === chosenName);
      if (found) return found;
    }

    // Prefer Natural/Neural/Google/Microsoft Mandarin (zh-CN) or Russian (ru-RU)
    const scored = list.map((v) => {
      let score = 0;
      const name = v.name.toLowerCase();
      const l = (v.lang || "").toLowerCase();
      if (lang === "zh" && (l === "zh-cn" || l === "zh_cn")) score += 30;
      if (lang === "ru" && (l === "ru-ru" || l === "ru_ru")) score += 30;
      if (name.includes("natural") || name.includes("online") || name.includes("neural")) score += 25;
      if (name.includes("google") || name.includes("svetlana") || name.includes("xiaoxiao") || name.includes("dmitry") || name.includes("irina") || name.includes("huihui")) score += 15;
      return { v, score };
    });
    scored.sort((a, b) => b.score - a.score);
    return scored[0].v;
  }

  let speakToken = 0;
  let activeUtter = null;

  function speak(text, lang, options = {}) {
    if (!text) return false;
    if (!("speechSynthesis" in window)) {
      if (window.showToast) window.showToast("مرورگر شما از پخش صوت پشتیبانی نمی‌کند. لطفاً از Chrome یا Edge استفاده کنید.");
      return false;
    }

    // Pause background music <audio> so TTS never talks over a playing song
    const bgAudio = document.getElementById("songAudioEl");
    if (bgAudio && !bgAudio.paused) {
      try { bgAudio.pause(); } catch (e) {}
    }

    const token = ++speakToken;
    const wasBusy = window.speechSynthesis.speaking || window.speechSynthesis.pending;
    window.speechSynthesis.cancel();

    const startSpeak = () => {
      if (token !== speakToken) return;
      const utter = new SpeechSynthesisUtterance(text);
      activeUtter = utter; // Keep ref so Chromium GC doesn't drop onend
      const voice = pickBestVoice(lang);
      if (voice) {
        utter.voice = voice;
        utter.lang = voice.lang;
      } else {
        utter.lang = lang === "ru" ? "ru-RU" : "zh-CN";
      }
      utter.rate = options.slow ? prefs.slowRate : (options.rate || prefs.normalRate);
      utter.pitch = typeof options.pitch === "number" ? options.pitch : 1.0;

      const onStartCb = options.onStart || options.onstart;
      const onEndCb = options.onEnd || options.onend;
      const onErrorCb = options.onError || options.onerror;

      let finished = false;
      utter.onstart = () => {
        if (token === speakToken && onStartCb) onStartCb();
      };
      utter.onend = () => {
        if (finished || token !== speakToken) return;
        finished = true;
        activeUtter = null;
        if (onEndCb) onEndCb();
      };
      utter.onerror = (ev) => {
        if (finished || token !== speakToken) return;
        finished = true;
        activeUtter = null;
        if (onErrorCb) onErrorCb(ev);
      };

      window.speechSynthesis.speak(utter);
    };

    if (wasBusy) setTimeout(startSpeak, 45);
    else startSpeak();
    return true;
  }

  function speakSequence(items, lang, options = {}) {
    if (!items || !items.length) return;
    let idx = 0;
    let cancelled = false;

    function next() {
      if (cancelled || idx >= items.length) {
        if (options.onFinish) options.onFinish();
        return;
      }
      const current = items[idx];
      if (options.onItemStart) options.onItemStart(idx);
      speak(current, lang, {
        slow: options.slow,
        onEnd: () => {
          idx++;
          setTimeout(next, 350);
        }
      });
    }
    next();
    return () => {
      cancelled = true;
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }

  function stop() {
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }

  function setPref(key, value) {
    prefs[key] = value;
    savePrefs();
  }

  function getPrefs() {
    return Object.assign({}, prefs);
  }

  function getStatus() {
    loadVoices();
    return {
      supported: "speechSynthesis" in window,
      ruCount: getVoicesFor("ru").length,
      zhCount: getVoicesFor("zh").length,
      ruVoices: getVoicesFor("ru"),
      zhVoices: getVoicesFor("zh"),
      bestRu: pickBestVoice("ru"),
      bestZh: pickBestVoice("zh")
    };
  }

  return {
    speak,
    speakSequence,
    stop,
    setPref,
    getPrefs,
    getStatus,
    loadVoices
  };
})();
