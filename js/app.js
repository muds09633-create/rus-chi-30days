/* ==========================================================
   RusChi 30 — Main Application Controller & Interactive Views
   ========================================================== */

(function () {
  let currentView = "dashboard";
  let activeLang = window.SRS.getState().activeLang || "ru";
  let currentLesson = null; // { lang, dayNum, step, quizState, stopSeq }
  let activeMediaId = null;
  let mediaFilter = "all";
  let srsFilter = "all";
  let srsQueue = [];
  let srsRevealed = false;
  let foundationsTab = "grammar_lessons";
  let grammarLangFilter = "all";
  let grammarLevelFilter = "all";
  let grammarExam = null;
  let vocabScope = "learned"; // "learned" | "hard" | "all_course"
  let vocabLang = "all"; // "all" | "ru" | "zh"
  let vocabQuery = "";
  let slangLangFilter = "all";
  let slangLevelFilter = "all";
  let slangQuiz = null;
  let arcadeTab = "match";
  let deferredInstallPrompt = null;
  let pwaOfflineReady = false;
  let activeTimer = null;
  let stopAudioSeq = null;

  // Helpers
  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function getDays(lang) {
    return lang === "ru" ? window.RUSSIAN_DAYS : window.CHINESE_DAYS;
  }

  function getDayObj(lang, dayNum) {
    return getDays(lang).find((d) => d.day === Number(dayNum));
  }

  function lookupCardWord(card) {
    if (card.customWord) return card.customWord;
    const dayObj = getDayObj(card.lang, card.day);
    if (!dayObj) return null;
    const match = card.id.match(/_w(\d+)$/);
    if (!match) return null;
    return dayObj.words[Number(match[1])] || null;
  }

  let cinemaTimeout = null;

  function cleanupRunningTasks() {
    if (activeTimer) {
      clearInterval(activeTimer);
      activeTimer = null;
    }
    if (cinemaTimeout) {
      clearTimeout(cinemaTimeout);
      cinemaTimeout = null;
    }
    if (stopAudioSeq) {
      stopAudioSeq();
      stopAudioSeq = null;
    }
    const audioEl = document.getElementById("songAudioEl");
    if (audioEl) {
      try { audioEl.pause(); } catch (e) {}
    }
    window.AudioEngine.stop();
  }

  // Toast
  window.showToast = function (msg) {
    const box = document.getElementById("toastContainer");
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transform = "translateY(8px)";
      el.style.transition = "all 0.25s";
      setTimeout(() => el.remove(), 260);
    }, 2800);
  };

  // Confetti burst
  function launchConfetti() {
    const canvas = document.getElementById("confettiCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const colors = ["#38bdf8", "#f43f5e", "#f59e0b", "#10b981", "#a855f7", "#fde047"];
    const parts = Array.from({ length: 85 }, () => ({
      x: Math.random() * canvas.width,
      y: -10 - Math.random() * 140,
      r: 4 + Math.random() * 5,
      dx: (Math.random() - 0.5) * 4,
      dy: 3 + Math.random() * 5,
      color: colors[Math.floor(Math.random() * colors.length)],
      rot: Math.random() * 360,
      dr: (Math.random() - 0.5) * 10
    }));
    let frames = 0;
    function tick() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      parts.forEach((p) => {
        p.x += p.dx;
        p.y += p.dy;
        p.rot += p.dr;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate((p.rot * Math.PI) / 180);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r);
        ctx.restore();
      });
      frames++;
      if (frames < 110) requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    tick();
  }

  // Global Audio Click Delegation (safe for quotes & special chars)
  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-speak]");
    if (!btn) return;
    e.stopPropagation();
    const text = btn.getAttribute("data-speak");
    const lang = btn.getAttribute("data-speak-lang") || activeLang;
    const slow = btn.getAttribute("data-speak-slow") === "1";
    window.AudioEngine.speak(text, lang, { slow });
  });

  // Global Hard-Word Toggle Delegation (works in Lessons, SRS & Vocab Bank)
  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-toggle-hard]");
    if (!btn) return;
    e.stopPropagation();
    const cardId = btn.getAttribute("data-toggle-hard");
    if (!cardId) return;
    // Ensure course word is enrolled in SRS cards so Hard-Word flashcard drill works immediately
    const m = cardId.match(/^(ru|zh)_d(\d+)_w(\d+)$/);
    if (m) window.SRS.ensureCard(cardId, m[1], Number(m[2]));
    const nowHard = window.SRS.toggleHardWord(cardId);
    btn.classList.toggle("is-hard", nowHard);
    btn.textContent = nowHard ? "☑️ ذخیره در سخت‌ها" : "⬜ سخته";
    const cardEl = btn.closest(".vocab-bank-card");
    if (cardEl) cardEl.classList.toggle("hard-marked", nowHard);
    updateChrome();
    window.showToast(nowHard ? "⚠️ به لیست کلمات سخت اضافه شد!" : "✓ از لیست کلمات سخت برداشته شد.");
    if (currentView === "vocab") {
      // Refresh counts & remove from "hard" list if unticked while viewing hard tab
      const hardCountEl = document.getElementById("vocabHardCountStat");
      const hardTabBtn = document.querySelector('[data-vscope="hard"]');
      const hardCnt = window.SRS.getHardWords("all").length;
      if (hardCountEl) hardCountEl.textContent = hardCnt;
      if (hardTabBtn) hardTabBtn.textContent = `⚠️ کلمات سخت من (${hardCnt})`;
      if (vocabScope === "hard" && !nowHard) render();
    }
  });

  // Update Header & Sidebar Chrome
  function updateChrome() {
    const st = window.SRS.getState();
    const rank = window.SRS.getRank();
    const dueCount = window.SRS.getDueCards("all").length;
    const mastered = window.SRS.getMasteredCount("all");

    document.body.classList.remove("theme-ru", "theme-zh", "theme-dual");
    document.body.classList.add(activeLang === "ru" ? "theme-ru" : "theme-zh");

    document.getElementById("statStreak").textContent = st.streak;
    document.getElementById("statXp").textContent = st.xp;
    document.getElementById("statMastered").textContent = mastered;
    document.getElementById("sidebarRankTitle").textContent = `سطح ${rank.lvl} • ${rank.title}`;
    document.getElementById("sidebarXpText").textContent = `${st.xp} XP`;
    document.getElementById("sidebarXpBar").style.width = `${rank.pct}%`;

    const badge = document.getElementById("navSrsBadge");
    badge.textContent = dueCount;
    badge.style.display = dueCount > 0 ? "inline-block" : "none";

    const hardBadge = document.getElementById("navHardBadge");
    if (hardBadge) {
      const hardCount = window.SRS.getHardWords("all").length;
      hardBadge.textContent = hardCount;
      hardBadge.style.display = hardCount > 0 ? "inline-block" : "none";
    }

    document.querySelectorAll(".lang-pill, .m-lang-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.lang === activeLang);
    });

    const navView = currentView === "lesson" ? "roadmap" : currentView;
    document.querySelectorAll(".nav-item, .m-nav-item").forEach((b) => {
      b.classList.toggle("active", b.dataset.view === navView);
    });
  }

  function setActiveLang(lang) {
    activeLang = lang;
    window.SRS.setActiveLang(lang);
    updateChrome();
    if (["roadmap", "arcade", "dashboard"].includes(currentView)) {
      render();
    }
  }

  function navigate(view, opts = {}) {
    cleanupRunningTasks();
    currentView = view;
    if (view !== "media") activeMediaId = null;
    if (opts.mediaId) activeMediaId = opts.mediaId;
    if (opts.foundationsTab) foundationsTab = opts.foundationsTab;
    if (opts.arcadeTab) arcadeTab = opts.arcadeTab;
    if (opts.vocabScope) vocabScope = opts.vocabScope;
    if (opts.srsFilter) srsFilter = opts.srsFilter;
    updateChrome();
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openLesson(lang, dayNum, step = 0) {
    cleanupRunningTasks();
    activeLang = lang;
    window.SRS.setActiveLang(lang);
    const dayObj = getDayObj(lang, dayNum);
    if (!dayObj) return;
    window.SRS.enrollDayWords(lang, dayObj);
    currentLesson = {
      lang,
      dayNum: Number(dayNum),
      step,
      quiz: buildLessonQuiz(lang, dayObj),
      quizIdx: 0,
      quizScore: 0,
      quizAnswered: false,
      builderSelected: [],
      showDialogueFa: true
    };
    currentView = "lesson";
    updateChrome();
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // ==========================================================
  // VIEW 1: DASHBOARD (Zero-Friction Daily Mission Hub)
  // ==========================================================
  function renderDashboard() {
    const st = window.SRS.getState();
    const nextRuDay = window.SRS.getNextDay("ru");
    const nextZhDay = window.SRS.getNextDay("zh");
    const ruObj = getDayObj("ru", nextRuDay);
    const zhObj = getDayObj("zh", nextZhDay);
    const ruDone = st.completedDays.ru.length;
    const zhDone = st.completedDays.zh.length;
    const dueAll = window.SRS.getDueCards("all").length;
    const featuredMedia = window.MEDIA_LAB.find((m) => m.id === "ru_song_moyray") || window.MEDIA_LAB[0];
    const featuredZhMedia = window.MEDIA_LAB.find((m) => m.id === "zh_song_actor") || window.MEDIA_LAB[0];

    return `
      <section class="hero-banner">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:14px;">
          <div>
            <span class="badge badge-b1" style="margin-bottom:8px;">🎯 برنامه فشرده ۳۰ روزه تا B1</span>
            <h2 class="hero-title">سلام محدثه! ماموریت امروزت آماده است 🚀</h2>
            <p class="hero-sub">
              لازم نیست فکر کنی چی بخونی؛ هر روز فقط ۱۰ دقیقه <strong>روسی</strong> (تم آبی) + ۱۰ دقیقه <strong>چینی</strong> (تم طلایی) با تلفظ بومی، بازی و موزیک!
            </p>
            <div style="display:flex; gap:8px; flex-wrap:wrap; margin:10px 0 14px;">
              <button class="preview-chip ltr" data-speak="Меня зовут Мохаддесе." data-speak-lang="ru" title="کلیک کن تا معرفی خودت به روسی رو بشنوی">🔊 🇷🇺 Меня зовут Мохаддесе (موهادِسه)</button>
              <button class="preview-chip zh-font" data-speak="我叫莫哈德塞。" data-speak-lang="zh" title="کلیک کن تا معرفی خودت به چینی رو بشنوی">🔊 🇨🇳 我叫莫哈德塞 (Mòhādésài)</button>
            </div>
            <div class="hero-actions">
              <button class="btn btn-ru btn-lg" id="dashStartRu">🇷🇺 شروع ماموریت روز ${nextRuDay} روسی</button>
              <button class="btn btn-zh btn-lg" id="dashStartZh">🇨🇳 شروع ماموریت روز ${nextZhDay} چینی</button>
              ${dueAll > 0 ? `<button class="btn btn-secondary btn-lg" id="dashGoSrs">🧠 مرور هوشمند (${dueAll} کلمه آماده)</button>` : ""}
            </div>
          </div>
        </div>
      </section>

      <!-- Dual Mission Preview -->
      <div class="grid-2" style="margin-bottom:22px;">
        <div class="card mission-card ru">
          <div class="mission-card-head">
            <span class="badge badge-ru">🇷🇺 روسی • روز ${ruObj.day} از ۳۰ (${ruObj.level})</span>
            <span class="badge">${ruDone}/30 تکمیل شده</span>
          </div>
          <div class="mission-day-title">${esc(ruObj.title)}</div>
          <p class="section-sub">${esc(ruObj.desc)}</p>
          <div class="mission-preview-words">
            ${ruObj.words.slice(0, 5).map((w) => `
              <button class="preview-chip ltr" data-speak="${esc(w.w)}" data-speak-lang="ru" title="کلیک کن تا تلفظش رو بشنوی">🔊 ${esc(w.w)}</button>
            `).join("")}
          </div>
          <div class="progress-bar small"><div class="progress-fill" style="width:${Math.round((ruDone / 30) * 100)}%; background:linear-gradient(90deg,#0284c7,#38bdf8)"></div></div>
          <button class="btn btn-ru" id="cardStartRu">ورود به ماموریت روز ${ruObj.day} روسی ←</button>
        </div>

        <div class="card mission-card zh">
          <div class="mission-card-head">
            <span class="badge badge-zh">🇨🇳 چینی • روز ${zhObj.day} از ۳۰ (${zhObj.level})</span>
            <span class="badge">${zhDone}/30 تکمیل شده</span>
          </div>
          <div class="mission-day-title">${esc(zhObj.title)}</div>
          <p class="section-sub">${esc(zhObj.desc)}</p>
          <div class="mission-preview-words">
            ${zhObj.words.slice(0, 5).map((w) => `
              <button class="preview-chip zh-font" data-speak="${esc(w.w)}" data-speak-lang="zh" title="کلیک کن تا تلفظش رو بشنوی">🔊 ${esc(w.w)} (${esc(w.tr)})</button>
            `).join("")}
          </div>
          <div class="progress-bar small"><div class="progress-fill" style="width:${Math.round((zhDone / 30) * 100)}%; background:linear-gradient(90deg,#d97706,#f59e0b)"></div></div>
          <button class="btn btn-zh" id="cardStartZh">ورود به ماموریت روز ${zhObj.day} چینی ←</button>
        </div>
      </div>

      <!-- Fun Shortcuts: Music, Cinema, Arcade, Foundations -->
      <div class="section-header">
        <div>
          <h3 class="section-title">بخش‌های سرگرم‌کننده (وقتی حوصله درس خشک نداری!) 🎧</h3>
          <p class="section-sub">با موزیک روسی و چینی و بازی‌های ۶۰ ثانیه‌ای یاد بگیر بدون اینکه حس درس خشک داشته باشی</p>
        </div>
      </div>

      <div class="grid-3">
        <div class="card" style="cursor:pointer" id="dashMediaRu">
          <div style="font-size:1.8rem; margin-bottom:6px;">🎵</div>
          <span class="badge badge-ru">موزیک و ترانه روسی (صوتی)</span>
          <h4 style="margin:8px 0 4px;">${esc(featuredMedia.title)}</h4>
          <p class="section-sub" style="font-size:0.83rem;">پخش صوتی آهنگ‌های МакSим (Мой рай)، JONY، ELMAN و Сергей Лазарев همراه با متن ۴ لایه و آزمون!</p>
        </div>

        <div class="card" style="cursor:pointer" id="dashMediaZh">
          <div style="font-size:1.8rem; margin-bottom:6px;">🎧</div>
          <span class="badge badge-zh">موزیک و ترانه چینی (صوتی)</span>
          <h4 style="margin:8px 0 4px;">${esc(featuredZhMedia.title)}</h4>
          <p class="section-sub" style="font-size:0.83rem;">پخش صوتی آهنگ‌های 邓丽君 (ترزا تنگ)، 薛之谦 و 周杰伦 (جی چو) با پین‌یین، تلفظ فارسی و آزمون!</p>
        </div>

        <div class="card" style="cursor:pointer" id="dashArcade">
          <div style="font-size:1.8rem; margin-bottom:6px;">🎮</div>
          <span class="badge badge-b1">آرکِید و شنیداری</span>
          <h4 style="margin:8px 0 4px;">بازی ۶۰ ثانیه‌ای + آزمون ۴ تن</h4>
          <p class="section-sub" style="font-size:0.83rem;">رکوردت در تطبیق سریع: <strong>${st.highScores.speedMatch || 0}</strong> امتیاز — بیا بشکنش!</p>
        </div>
      </div>

      <div class="grid-2" style="margin-top:18px;">
        <div class="card" style="display:flex; flex-direction:column; justify-content:space-between; gap:12px;">
          <div>
            <strong>📚 آموزش کامل و امتحان گرامر (روسی + چینی تا B1)</strong>
            <p class="section-sub" style="font-size:0.85rem; margin-top:4px;">۱۴ درس کامل گرامر با مثال‌های صوتی + ۲۸ سوال امتحان گرامر با توضیح فارسی!</p>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button class="btn btn-primary btn-sm" id="dashGrammarLearnBtn">📚 آموزش کامل گرامر</button>
            <button class="btn btn-success btn-sm" id="dashGrammarExamBtn">📝 امتحان گرامر</button>
            <button class="btn btn-secondary btn-sm" id="dashAlphaBtn">🇷🇺 الفبا</button>
            <button class="btn btn-secondary btn-sm" id="dashTonesBtn">🇨🇳 ۴ تن</button>
          </div>
        </div>

        <div class="card" style="display:flex; flex-direction:column; justify-content:space-between; gap:12px;">
          <div>
            <strong>📖 کل کلمات یادگرفته‌شده و «کلمات سخت»</strong>
            <p class="section-sub" style="font-size:0.85rem; margin-top:4px;">
              همه کلمات روسی و چینی تا الان رو یکجا ببین و روی سخت‌ها تیک بزن!
              (<strong>${window.SRS.getAllEnrolledCards("all").length}</strong> یادگرفته • <strong>${window.SRS.getHardWords("all").length}</strong> سخت)
            </p>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button class="btn btn-primary btn-sm" id="dashVocabAllBtn">📖 دفترچه کلمات من</button>
            <button class="btn btn-secondary btn-sm" id="dashVocabHardBtn">⚠️ کلمات سخت (${window.SRS.getHardWords("all").length})</button>
            <button class="btn btn-secondary btn-sm" id="dashSlangBtn">🔥 اسلنگ و فحش‌ها (۱۸+)</button>
          </div>
        </div>
      </div>
    `;
  }

  function bindDashboard() {
    const nextRu = window.SRS.getNextDay("ru");
    const nextZh = window.SRS.getNextDay("zh");
    document.getElementById("dashStartRu")?.addEventListener("click", () => openLesson("ru", nextRu));
    document.getElementById("cardStartRu")?.addEventListener("click", () => openLesson("ru", nextRu));
    document.getElementById("dashStartZh")?.addEventListener("click", () => openLesson("zh", nextZh));
    document.getElementById("cardStartZh")?.addEventListener("click", () => openLesson("zh", nextZh));
    document.getElementById("dashGoSrs")?.addEventListener("click", () => navigate("srs"));
    document.getElementById("dashMediaRu")?.addEventListener("click", () => navigate("media", { mediaId: "ru_song_moyray" }));
    document.getElementById("dashMediaZh")?.addEventListener("click", () => navigate("media", { mediaId: "zh_song_actor" }));
    document.getElementById("dashArcade")?.addEventListener("click", () => navigate("arcade"));
    document.getElementById("dashGrammarLearnBtn")?.addEventListener("click", () => navigate("foundations", { foundationsTab: "grammar_lessons" }));
    document.getElementById("dashGrammarExamBtn")?.addEventListener("click", () => navigate("foundations", { foundationsTab: "grammar_exam" }));
    document.getElementById("dashAlphaBtn")?.addEventListener("click", () => navigate("foundations", { foundationsTab: "cyrillic" }));
    document.getElementById("dashTonesBtn")?.addEventListener("click", () => navigate("foundations", { foundationsTab: "tones" }));
    document.getElementById("dashVocabAllBtn")?.addEventListener("click", () => navigate("vocab", { vocabScope: "learned" }));
    document.getElementById("dashVocabHardBtn")?.addEventListener("click", () => navigate("vocab", { vocabScope: "hard" }));
    document.getElementById("dashSlangBtn")?.addEventListener("click", () => navigate("slang"));
  }

  // ==========================================================
  // VIEW 2: 30-DAY ROADMAP
  // ==========================================================
  function renderRoadmap() {
    const days = getDays(activeLang);
    const doneList = window.SRS.getState().completedDays[activeLang] || [];
    const nextDay = window.SRS.getNextDay(activeLang);
    const weeks = [
      { w: 1, label: "هفته ۱ (روز ۱ تا ۷) — شکستن سد اولیه و مکالمه پایه", badge: "A1 → A1+" },
      { w: 2, label: "هفته ۲ (روز ۸ تا ۱۴) — بقا، سفر، گذشته و زمان‌ها", badge: "A1+ → A2" },
      { w: 3, label: "هفته ۳ (روز ۱۵ تا ۲۱) — کار، احساسات، استدلال و پرش به B1", badge: "A2+ → B1" },
      { w: 4, label: "هفته ۴ (روز ۲۲ تا ۳۰) — اخبار، اسلنگ واقعی، مناظره و فینال B1", badge: "B1 کامل" }
    ];

    return `
      <div class="section-header">
        <div>
          <h2 class="section-title">🗺️ نقشه ۳۰ روزه ${activeLang === "ru" ? "روسی 🇷🇺" : "چینی 🇨🇳"} (A1 تا B1)</h2>
          <p class="section-sub">روی هر روزی که می‌خوای کلیک کن — همه‌شون باز و آماده تمرین‌اند! (${doneList.length} از ۳۰ روز تکمیل شده)</p>
        </div>
        <div class="tabs-bar" style="margin:0;">
          <button class="tab-btn ${activeLang === "ru" ? "active" : ""}" data-road-lang="ru">🇷🇺 نقشه روسی</button>
          <button class="tab-btn ${activeLang === "zh" ? "active" : ""}" data-road-lang="zh">🇨🇳 نقشه چینی</button>
        </div>
      </div>

      ${weeks.map((wk) => {
        const wkDays = days.filter((d) => d.week === wk.w);
        return `
          <div class="week-block">
            <div class="week-header">
              <strong>${wk.label}</strong>
              <span class="badge badge-b1">${wk.badge}</span>
            </div>
            <div class="days-grid">
              ${wkDays.map((d) => {
                const isDone = doneList.includes(d.day);
                const isCurr = d.day === nextDay;
                return `
                  <div class="day-tile ${isDone ? "done" : ""} ${isCurr ? "current" : ""}" data-open-day="${d.day}">
                    <div class="day-tile-top">
                      <span class="day-num">روز ${d.day}</span>
                      <span class="badge ${isDone ? "badge-done" : ""}">${isDone ? "✓ تکمیل شد" : d.level}</span>
                    </div>
                    <div class="day-tile-title">${esc(d.title)}</div>
                    <div class="day-tile-meta">${esc(d.desc)}</div>
                    <div class="day-tile-meta" style="margin-top:auto; padding-top:6px; color:var(--accent);">
                      ${d.words.length} لغت + گرامر + مکالمه ←
                    </div>
                  </div>
                `;
              }).join("")}
            </div>
          </div>
        `;
      }).join("")}
    `;
  }

  function bindRoadmap() {
    document.querySelectorAll("[data-road-lang]").forEach((b) => {
      b.addEventListener("click", () => setActiveLang(b.dataset.roadLang));
    });
    document.querySelectorAll("[data-open-day]").forEach((tile) => {
      tile.addEventListener("click", () => openLesson(activeLang, Number(tile.dataset.openDay)));
    });
  }

  // ==========================================================
  // VIEW 3: INTERACTIVE DAILY LESSON / MISSION RUNNER
  // ==========================================================
  function buildLessonQuiz(lang, dayObj) {
    const words = dayObj.words;
    const questions = [];

    // Q1 & Q2: Word -> Meaning
    shuffle(words).slice(0, 2).forEach((w) => {
      const distractors = shuffle(words.filter((x) => x.w !== w.w)).slice(0, 3).map((x) => x.fa);
      questions.push({
        type: "meaning",
        label: "معنی این کلمه چیه؟",
        word: w.w,
        tr: w.tr,
        speakText: w.w,
        answer: w.fa,
        options: shuffle([w.fa, ...distractors])
      });
    });

    // Q3 & Q4: Listening Quiz (Audio -> Meaning!)
    shuffle(words).slice(0, 2).forEach((w) => {
      const distractors = shuffle(words.filter((x) => x.w !== w.w)).slice(0, 3).map((x) => x.fa);
      questions.push({
        type: "listen",
        label: "🎧 گوش بده و بگو چه کلمه‌ای گفته شد!",
        word: w.w,
        tr: w.tr,
        speakText: w.w,
        answer: w.fa,
        options: shuffle([w.fa, ...distractors])
      });
    });

    // Q5: Sentence Builder (tap tiles in order!)
    const exWord = words.find((w) => w.ex && w.ex.length > 6) || words[0];
    let tokens = [];
    if (lang === "ru") {
      tokens = exWord.ex.replace(/[.,!?«»—]/g, "").split(/\s+/).filter(Boolean);
    } else {
      // Split Chinese sentence into readable 1-2 char chunks
      const clean = exWord.ex.replace(/[，。！？、«»「」]/g, "");
      for (let i = 0; i < clean.length; ) {
        const take = clean.length - i >= 4 && Math.random() > 0.35 ? 2 : 1;
        tokens.push(clean.slice(i, i + take));
        i += take;
      }
    }
    if (tokens.length >= 2) {
      questions.push({
        type: "builder",
        label: "🧩 جمله زیر را با چیدن کارت‌ها به ترتیب درست بساز:",
        faPrompt: exWord.exFa,
        speakText: exWord.ex,
        answerTokens: tokens,
        scrambled: shuffle(tokens.map((t, idx) => ({ t, id: idx })))
      });
    }

    return questions;
  }

  function renderLesson() {
    const L = currentLesson;
    const dayObj = getDayObj(L.lang, L.dayNum);
    const isZh = L.lang === "zh";
    const stepNames = [
      "۱. کلمات با صوت",
      "۲. گرامر لقمه",
      "۳. تمرین و بازی",
      "۴. باس‌فایت مکالمه"
    ];

    let bodyHtml = "";

    // STEP 0: Vocabulary Cards
    if (L.step === 0) {
      bodyHtml = `
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
          <p class="section-sub">روی دکمه <strong>🔊 عادی</strong> یا <strong>🐢 آهسته</strong> کلیک کن و همراهش بلند تکرار کن!</p>
          <button class="btn btn-secondary btn-sm" id="playAllWordsBtn">▶️ پخش خودکار همه کلمات روز</button>
        </div>
        <div class="grid-2">
          ${dayObj.words.map((w, wIdx) => {
            const cId = `${L.lang}_d${dayObj.day}_w${wIdx}`;
            const isHard = window.SRS.isHardWord(cId);
            return `
            <div class="vocab-card">
              <div class="vocab-main-row">
                <div>
                  <div class="vocab-word ${isZh ? "zh-font" : "ltr"}">${esc(w.w)}</div>
                  <div class="vocab-translit ltr">${esc(w.tr)}</div>
                  <div class="vocab-fa-pron">تلفظ فارسی: <strong>${esc(w.pron)}</strong></div>
                </div>
                <div style="display:flex; gap:6px; flex-shrink:0; flex-wrap:wrap; justify-content:flex-end;">
                  <button class="audio-btn" data-speak="${esc(w.w)}" data-speak-lang="${L.lang}">🔊 بشنو</button>
                  <button class="audio-btn slow" data-speak="${esc(w.w)}" data-speak-lang="${L.lang}" data-speak-slow="1" title="سرعت آهسته">🐢</button>
                  <button class="hard-check-btn ${isHard ? "is-hard" : ""}" data-toggle-hard="${cId}" title="تیک بزن تا در کلمات سخت ذخیره شه">${isHard ? "☑️ ذخیره در سخت‌ها" : "⬜ سخته"}</button>
                </div>
              </div>
              <div class="vocab-meaning">✨ ${esc(w.fa)}</div>
              <div class="vocab-mnemonic">💡 <strong>رمز حافظه:</strong> ${esc(w.hook)}</div>
              <div class="vocab-example">
                <div>
                  <div class="${isZh ? "zh-font" : "ltr"}" style="font-weight:700; font-size:0.94rem;">${esc(w.ex)}</div>
                  <div style="font-size:0.82rem; color:var(--text-muted);">${esc(w.exFa)}</div>
                </div>
                <button class="audio-btn" data-speak="${esc(w.ex)}" data-speak-lang="${L.lang}" title="پخش مثال">🔊</button>
              </div>
            </div>`;
          }).join("")}
        </div>
        <div style="margin-top:22px; display:flex; justify-content:flex-end;">
          <button class="btn btn-primary btn-lg" id="nextStepBtn">عالی بود! بریم سراغ گرامر لقمه ←</button>
        </div>
      `;
    }

    // STEP 1: Grammar Pill
    else if (L.step === 1) {
      const g = dayObj.grammar;
      bodyHtml = `
        <div class="grammar-box">
          <span class="badge badge-b1" style="margin-bottom:10px;">⚡ گرامر ۱ دقیقه‌ای روز ${dayObj.day}</span>
          <h3 style="font-size:1.3rem; margin-bottom:10px;">${esc(g.title)}</h3>
          <p style="color:#e2e8f0; margin-bottom:16px; font-size:0.98rem;">${esc(g.summary)}</p>
          <div style="display:flex; flex-direction:column; gap:10px;">
            ${g.points.map((pt, i) => `
              <div class="card-subtle" style="display:flex; gap:10px; align-items:flex-start;">
                <span class="badge badge-b1">${i + 1}</span>
                <span>${esc(pt)}</span>
              </div>
            `).join("")}
          </div>
        </div>
        <div style="margin-top:22px; display:flex; justify-content:space-between;">
          <button class="btn btn-secondary" id="prevStepBtn">→ برگشت به کلمات</button>
          <button class="btn btn-primary btn-lg" id="nextStepBtn">گرفتم! بریم برای تمرین و بازی ←</button>
        </div>
      `;
    }

    // STEP 2: Active Quiz & Sentence Builder
    else if (L.step === 2) {
      const q = L.quiz[L.quizIdx];
      if (!q) {
        bodyHtml = `
          <div class="card quiz-box" style="text-align:center; padding:34px;">
            <div style="font-size:3rem;">🔥</div>
            <h3 style="margin:10px 0;">آفرین! مرحله تمرین رو رد کردی!</h3>
            <p class="section-sub">امتیازت: <strong>${L.quizScore} از ${L.quiz.length}</strong> (+${L.quizScore * 10} XP)</p>
            <div style="margin-top:20px; display:flex; justify-content:center; gap:10px; flex-wrap:wrap;">
              <button class="btn btn-secondary" id="retryQuizBtn">🔄 تمرین مجدد</button>
              <button class="btn btn-primary btn-lg" id="nextStepBtn">ورود به باس‌فایت مکالمه ⚔️ ←</button>
            </div>
          </div>
        `;
      } else {
        const progressPct = Math.round(((L.quizIdx) / L.quiz.length) * 100);
        bodyHtml = `
          <div class="card quiz-box">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
              <span class="badge badge-b1">سوال ${L.quizIdx + 1} از ${L.quiz.length}</span>
              <span class="badge">امتیاز: ${L.quizScore}</span>
            </div>
            <div class="progress-bar small" style="margin-bottom:16px;"><div class="progress-fill" style="width:${progressPct}%"></div></div>
            <p style="text-align:center; color:var(--text-muted); font-weight:700;">${esc(q.label)}</p>

            ${q.type === "meaning" ? `
              <div class="quiz-prompt ${isZh ? "zh-font" : "ltr"}">${esc(q.word)}</div>
              <div style="text-align:center; margin-bottom:10px;">
                <span style="color:var(--accent); font-size:0.9rem; margin-left:8px;" class="ltr">${esc(q.tr)}</span>
                <button class="audio-btn" data-speak="${esc(q.speakText)}" data-speak-lang="${L.lang}">🔊 بشنو</button>
              </div>
              <div class="quiz-options">
                ${q.options.map((opt, idx) => `<button class="quiz-option" data-quiz-opt="${idx}">${esc(opt)}</button>`).join("")}
              </div>
            ` : ""}

            ${q.type === "listen" ? `
              <div style="text-align:center; margin:22px 0;">
                <button class="btn btn-primary btn-lg" id="listenPlayMain" data-speak="${esc(q.speakText)}" data-speak-lang="${L.lang}">🔊 پخش صدا (کلیک کن)</button>
                <button class="btn btn-secondary" style="margin-right:8px;" data-speak="${esc(q.speakText)}" data-speak-lang="${L.lang}" data-speak-slow="1">🐢 آهسته</button>
                <div id="listenRevealWord" style="margin-top:10px; font-size:1.1rem; font-weight:800; color:var(--accent); min-height:26px;"></div>
              </div>
              <div class="quiz-options">
                ${q.options.map((opt, idx) => `<button class="quiz-option" data-quiz-opt="${idx}">${esc(opt)}</button>`).join("")}
              </div>
            ` : ""}

            ${q.type === "builder" ? `
              <div class="quiz-prompt" style="font-size:1.2rem; color:#fde68a;">«${esc(q.faPrompt)}»</div>
              <div style="text-align:center; margin-bottom:8px;">
                <button class="audio-btn" data-speak="${esc(q.speakText)}" data-speak-lang="${L.lang}">🔊 تقلب صوتی (بشنو)</button>
              </div>
              <div class="builder-zone ltr" id="builderAnswerZone">
                ${L.builderSelected.length === 0 ? `<span style="color:var(--text-dim); font-size:0.85rem;">کلمات زیر را به ترتیب کلیک کن تا جمله ساخته شود...</span>` :
                  L.builderSelected.map((item, pos) => `<button class="word-tile ${isZh ? "zh-font" : ""}" data-remove-tile="${pos}">${esc(item.t)}</button>`).join("")}
              </div>
              <div class="builder-zone ltr" style="border-style:solid; background:transparent;">
                ${q.scrambled.map((item) => {
                  const used = L.builderSelected.some((s) => s.id === item.id);
                  return `<button class="word-tile ${isZh ? "zh-font" : ""} ${used ? "used" : ""}" data-pick-tile="${item.id}">${esc(item.t)}</button>`;
                }).join("")}
              </div>
              <div id="builderFeedback" style="text-align:center; min-height:24px; font-weight:700; margin-bottom:10px;"></div>
              <div style="display:flex; justify-content:center; gap:10px;">
                <button class="btn btn-secondary btn-sm" id="builderClearBtn">پاک کردن</button>
                <button class="btn btn-primary" id="builderCheckBtn">بررسی جمله ✓</button>
              </div>
            ` : ""}

            <div id="quizNextRow" style="display:none; margin-top:18px; text-align:center;">
              <button class="btn btn-primary" id="quizNextBtn">سوال بعدی ←</button>
            </div>
          </div>
        `;
      }
    }

    // STEP 3: Boss Fight Dialogue
    else if (L.step === 3) {
      const dlg = dayObj.dialogue;
      bodyHtml = `
        <div class="card">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
            <div>
              <span class="badge badge-b1">⚔️ باس‌فایت روز ${dayObj.day}</span>
              <h3 style="margin-top:6px;">${esc(dlg.title)}</h3>
              <p class="section-sub" style="font-size:0.86rem;">${esc(dlg.context)}</p>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <button class="btn btn-primary btn-sm" id="playFullDlgBtn">▶️ پخش کل مکالمه</button>
              <button class="btn btn-secondary btn-sm" id="toggleDlgFaBtn">${L.showDialogueFa ? "🙈 مخفی کردن ترجمه (تست گوش)" : "👁️ نمایش ترجمه فارسی"}</button>
            </div>
          </div>

          <div class="dialogue-list">
            ${dlg.lines.map((ln, idx) => {
              const txt = ln.ru || ln.zh;
              const isMe = idx % 2 === 1;
              return `
                <div class="dialogue-line ${isMe ? "speaker-b" : ""}" id="dlgLine_${idx}">
                  <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                    <strong style="font-size:0.8rem; color:var(--accent);">${esc(ln.speaker)}</strong>
                    <div style="display:flex; gap:5px;">
                      <button class="audio-btn" data-speak="${esc(txt)}" data-speak-lang="${L.lang}">🔊</button>
                      <button class="audio-btn slow" data-speak="${esc(txt)}" data-speak-lang="${L.lang}" data-speak-slow="1">🐢</button>
                    </div>
                  </div>
                  <div class="${isZh ? "zh-font" : "ltr"}" style="font-size:1.12rem; font-weight:800;">${esc(txt)}</div>
                  <div class="ltr" style="font-size:0.84rem; color:var(--text-muted);">${esc(ln.tr)}</div>
                  ${L.showDialogueFa ? `<div style="font-size:0.9rem; color:#fde68a; margin-top:2px;">${esc(ln.fa)}</div>` : ""}
                </div>
              `;
            }).join("")}
          </div>

          <div style="margin-top:24px; display:flex; justify-content:space-between; flex-wrap:wrap; gap:10px;">
            <button class="btn btn-secondary" id="prevStepBtn">→ برگشت به تمرین</button>
            <button class="btn btn-success btn-lg" id="finishDayBtn">🏆 تکمیل ماموریت روز ${dayObj.day} (+100 XP)</button>
          </div>
        </div>
      `;
    }

    return `
      <div class="section-header">
        <div>
          <button class="btn btn-secondary btn-sm" id="backToRoadBtn" style="margin-bottom:8px;">→ برگشت به نقشه ۳۰ روزه</button>
          <h2 class="section-title">${L.lang === "ru" ? "🇷🇺 روسی" : "🇨🇳 چینی"} • روز ${dayObj.day}: ${esc(dayObj.title)}</h2>
        </div>
        <span class="badge badge-b1">${dayObj.level}</span>
      </div>

      <div class="lesson-steps-bar">
        ${stepNames.map((name, idx) => `
          <button class="step-pill ${L.step === idx ? "active" : ""} ${L.step > idx ? "completed" : ""}" data-jump-step="${idx}">${name}</button>
        `).join("")}
      </div>

      ${bodyHtml}
    `;
  }

  function bindLesson() {
    const L = currentLesson;
    const dayObj = getDayObj(L.lang, L.dayNum);

    document.getElementById("backToRoadBtn")?.addEventListener("click", () => navigate("roadmap"));
    document.querySelectorAll("[data-jump-step]").forEach((b) => {
      b.addEventListener("click", () => {
        cleanupRunningTasks();
        L.step = Number(b.dataset.jumpStep);
        render();
      });
    });

    document.getElementById("nextStepBtn")?.addEventListener("click", () => {
      cleanupRunningTasks();
      L.step += 1;
      render();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    document.getElementById("prevStepBtn")?.addEventListener("click", () => {
      cleanupRunningTasks();
      L.step -= 1;
      render();
    });

    // Play all words sequentially
    document.getElementById("playAllWordsBtn")?.addEventListener("click", () => {
      cleanupRunningTasks();
      window.showToast("در حال پخش خودکار همه کلمات روز...");
      stopAudioSeq = window.AudioEngine.speakSequence(dayObj.words.map((w) => w.w), L.lang, {
        onFinish: () => window.showToast("پخش همه کلمات تموم شد! ✨")
      });
    });

    // Quiz bindings
    if (L.step === 2) {
      const q = L.quiz[L.quizIdx];
      document.getElementById("retryQuizBtn")?.addEventListener("click", () => {
        L.quiz = buildLessonQuiz(L.lang, dayObj);
        L.quizIdx = 0;
        L.quizScore = 0;
        L.quizAnswered = false;
        L.builderSelected = [];
        render();
      });

      if (q && q.type === "listen" && !L.quizAnswered) {
        setTimeout(() => window.AudioEngine.speak(q.speakText, L.lang), 220);
      }

      document.querySelectorAll("[data-quiz-opt]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (L.quizAnswered) return;
          L.quizAnswered = true;
          const picked = q.options[Number(btn.dataset.quizOpt)];
          const isCorrect = picked === q.answer;
          if (isCorrect) {
            btn.classList.add("correct");
            L.quizScore += 1;
            window.SRS.addXp(10);
            updateChrome();
          } else {
            btn.classList.add("wrong");
            document.querySelectorAll("[data-quiz-opt]").forEach((b) => {
              if (q.options[Number(b.dataset.quizOpt)] === q.answer) b.classList.add("correct");
            });
          }
          if (q.type === "listen") {
            const rev = document.getElementById("listenRevealWord");
            if (rev) rev.textContent = `${q.word} (${q.tr})`;
          }
          document.querySelectorAll("[data-quiz-opt]").forEach((b) => (b.disabled = true));
          document.getElementById("quizNextRow").style.display = "block";
        });
      });

      // Sentence builder
      document.querySelectorAll("[data-pick-tile]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = Number(btn.dataset.pickTile);
          const item = q.scrambled.find((x) => x.id === id);
          if (item) {
            L.builderSelected.push(item);
            window.AudioEngine.speak(item.t, L.lang);
            render();
          }
        });
      });

      document.querySelectorAll("[data-remove-tile]").forEach((btn) => {
        btn.addEventListener("click", () => {
          L.builderSelected.splice(Number(btn.dataset.removeTile), 1);
          render();
        });
      });

      document.getElementById("builderClearBtn")?.addEventListener("click", () => {
        L.builderSelected = [];
        render();
      });

      document.getElementById("builderCheckBtn")?.addEventListener("click", () => {
        if (L.quizAnswered) return;
        const built = L.builderSelected.map((x) => x.t).join("");
        const expected = q.answerTokens.join("");
        const fb = document.getElementById("builderFeedback");
        L.quizAnswered = true;
        if (built === expected) {
          L.quizScore += 1;
          window.SRS.addXp(15);
          updateChrome();
          fb.style.color = "#86efac";
          fb.textContent = "🎉 فوق‌العاده! دقیقاً درست ساختیش!";
          window.AudioEngine.speak(q.speakText, L.lang);
        } else {
          fb.style.color = "#fca5a5";
          fb.textContent = `جمله درست: ${q.answerTokens.join(L.lang === "ru" ? " " : "")}`;
        }
        document.getElementById("quizNextRow").style.display = "block";
      });

      document.getElementById("quizNextBtn")?.addEventListener("click", () => {
        L.quizIdx += 1;
        L.quizAnswered = false;
        L.builderSelected = [];
        render();
      });
    }

    // Dialogue bindings
    if (L.step === 3) {
      document.getElementById("toggleDlgFaBtn")?.addEventListener("click", () => {
        L.showDialogueFa = !L.showDialogueFa;
        render();
      });

      document.getElementById("playFullDlgBtn")?.addEventListener("click", () => {
        cleanupRunningTasks();
        const texts = dayObj.dialogue.lines.map((ln) => ln.ru || ln.zh);
        stopAudioSeq = window.AudioEngine.speakSequence(texts, L.lang, {
          onItemStart: (i) => {
            document.querySelectorAll(".dialogue-line").forEach((el) => el.classList.remove("speaking"));
            document.getElementById(`dlgLine_${i}`)?.classList.add("speaking");
          },
          onFinish: () => {
            document.querySelectorAll(".dialogue-line").forEach((el) => el.classList.remove("speaking"));
          }
        });
      });

      document.getElementById("finishDayBtn")?.addEventListener("click", () => {
        window.SRS.markDayCompleted(L.lang, L.dayNum);
        updateChrome();
        launchConfetti();
        window.showToast(`🏆 ایول! ماموریت روز ${L.dayNum} تکمیل شد (+100 XP) و همه کلمات رفتن تو مرور هوشمند!`);
        setTimeout(() => navigate("dashboard"), 1300);
      });
    }
  }

  // ==========================================================
  // VIEW 4: SMART SRS REVIEW (Anti-Forgetting Engine)
  // ==========================================================
  function renderSrs() {
    srsQueue = window.SRS.getDueCards(srsFilter);
    const totalCards = Object.keys(window.SRS.getState().cards).length;
    const current = srsQueue[0];

    let stageHtml = "";
    if (totalCards === 0) {
      stageHtml = `
        <div class="card flashcard-stage" style="text-align:center; padding:34px;">
          <div style="font-size:3rem;">🧠</div>
          <h3 style="margin:10px 0;">هنوز کلمه‌ای وارد مغز هوشمند نشده!</h3>
          <p class="section-sub" style="margin-bottom:18px;">هر روزی رو که شروع کنی، کلماتش خودکار وارد سیستم ضد فراموشی می‌شن. یا همین الان کلمات روز ۱ روسی و چینی رو وارد کن:</p>
          <button class="btn btn-primary btn-lg" id="srsSeedBtn">⚡ وارد کردن کلمات روز ۱ (روسی + چینی) و شروع مرور</button>
        </div>
      `;
    } else if (!current) {
      stageHtml = `
        <div class="card flashcard-stage" style="text-align:center; padding:34px;">
          <div style="font-size:3rem;">🎉</div>
          <h3 style="margin:10px 0;">همه کلمات موعددار مرور شدن!</h3>
          <p class="section-sub" style="margin-bottom:18px;">مغزت الان همه لغات این بخش رو تثبیت کرده. می‌تونی بری روز بعدی رو باز کنی یا تو بخش بازی‌ها تمرین کنی!</p>
          <div style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap;">
            <button class="btn btn-primary" id="srsGoDashBtn">🎯 رفتن به ماموریت امروز</button>
            <button class="btn btn-secondary" id="srsPracticeAllBtn">🔄 مرور آزاد کل کلمات ذخیره شده (${totalCards})</button>
          </div>
        </div>
      `;
    } else {
      const w = lookupCardWord(current);
      const isZh = current.lang === "zh";
      const isHardCard = window.SRS.isHardWord(current.id);
      stageHtml = `
        <div class="flashcard-stage">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
            <span class="badge ${isZh ? "badge-zh" : "badge-ru"}">${isZh ? "🇨🇳 چینی" : "🇷🇺 روسی"} • ${current.source ? "🎵 " + esc(current.source) : "روز " + current.day}</span>
            <div style="display:flex; gap:8px; align-items:center;">
              <button class="hard-check-btn ${isHardCard ? "is-hard" : ""}" data-toggle-hard="${current.id}">${isHardCard ? "☑️ ذخیره در سخت‌ها" : "⬜ سخته"}</button>
              <span class="badge">باقی‌مانده: ${srsQueue.length}</span>
            </div>
          </div>

          <div class="flashcard">
            <div class="vocab-word ${isZh ? "zh-font" : "ltr"}" style="font-size:2.2rem;">${esc(w.w)}</div>
            <div style="display:flex; gap:8px;">
              <button class="audio-btn" data-speak="${esc(w.w)}" data-speak-lang="${current.lang}">🔊 پخش صدا</button>
              <button class="audio-btn slow" data-speak="${esc(w.w)}" data-speak-lang="${current.lang}" data-speak-slow="1">🐢 آهسته</button>
            </div>

            ${!srsRevealed ? `
              <p class="section-sub" style="margin-top:10px;">اول تو ذهنت معنی و تلفظش رو بیار، بعد دکمه زیر رو بزن:</p>
              <button class="btn btn-primary btn-lg" id="srsRevealBtn">👁️ نمایش معنی و رمز حافظه</button>
            ` : `
              <div style="width:100%; border-top:1px solid var(--border); padding-top:14px; margin-top:6px;">
                <div class="vocab-translit ltr" style="font-size:1.05rem;">${esc(w.tr)} • <span style="color:var(--text-muted)">${esc(w.pron)}</span></div>
                <div class="vocab-meaning" style="font-size:1.35rem; margin:8px 0;">✨ ${esc(w.fa)}</div>
                <div class="vocab-mnemonic" style="text-align:right; margin-bottom:10px;">💡 ${esc(w.hook)}</div>
                <div class="vocab-example" style="text-align:right;">
                  <div>
                    <div class="${isZh ? "zh-font" : "ltr"}" style="font-weight:700;">${esc(w.ex)}</div>
                    <div style="font-size:0.82rem; color:var(--text-muted);">${esc(w.exFa)}</div>
                  </div>
                  <button class="audio-btn" data-speak="${esc(w.ex)}" data-speak-lang="${current.lang}">🔊</button>
                </div>
              </div>
            `}
          </div>

          ${srsRevealed ? `
            <p style="text-align:center; font-size:0.82rem; color:var(--text-muted); margin-top:14px;">چقدر راحت یادت اومد؟ (زمان تکرار بعدی هوشمندانه تنظیم می‌شه)</p>
            <div class="srs-rating-grid">
              <button class="srs-btn srs-again" data-srs-rate="1">اصلاً یادم نبود<small>۱ دقیقه بعد</small></button>
              <button class="srs-btn srs-hard" data-srs-rate="2">سخت بود<small>۱۲ ساعت بعد</small></button>
              <button class="srs-btn srs-good" data-srs-rate="3">خوب بود<small>${current.reps === 0 ? "۱ روز بعد" : "۳+ روز بعد"}</small></button>
              <button class="srs-btn srs-easy" data-srs-rate="4">خیلی آسون!<small>${current.reps === 0 ? "۳ روز بعد" : "۶+ روز بعد"}</small></button>
            </div>
          ` : ""}
        </div>
      `;
    }

    return `
      <div class="section-header">
        <div>
          <h2 class="section-title">🧠 مرور هوشمند (الگوریتم ضد فراموشی SM-2)</h2>
          <p class="section-sub">دقیقاً قبل از اینکه کلمه‌ای از حافظه‌ات بپره، دوباره میارتش جلوت تا بره تو حافظه بلندمدت!</p>
        </div>
        <div class="tabs-bar" style="margin:0;">
          <button class="tab-btn ${srsFilter === "all" ? "active" : ""}" data-srs-filter="all">همه</button>
          <button class="tab-btn ${srsFilter === "ru" ? "active" : ""}" data-srs-filter="ru">🇷🇺 روسی</button>
          <button class="tab-btn ${srsFilter === "zh" ? "active" : ""}" data-srs-filter="zh">🇨🇳 چینی</button>
          <button class="tab-btn ${srsFilter === "hard" ? "active" : ""}" data-srs-filter="hard">⚠️ فقط سخت‌ها (${window.SRS.getHardWords("all").length})</button>
        </div>
      </div>
      ${stageHtml}
    `;
  }

  function bindSrs() {
    document.querySelectorAll("[data-srs-filter]").forEach((b) => {
      b.addEventListener("click", () => {
        srsFilter = b.dataset.srsFilter;
        srsRevealed = false;
        render();
      });
    });

    document.getElementById("srsSeedBtn")?.addEventListener("click", () => {
      window.SRS.enrollDayWords("ru", getDayObj("ru", 1));
      window.SRS.enrollDayWords("zh", getDayObj("zh", 1));
      srsRevealed = false;
      updateChrome();
      render();
    });

    document.getElementById("srsGoDashBtn")?.addEventListener("click", () => navigate("dashboard"));

    document.getElementById("srsPracticeAllBtn")?.addEventListener("click", () => {
      const cards = window.SRS.getState().cards;
      Object.values(cards).forEach((c) => (c.due = Date.now() - 1000));
      srsRevealed = false;
      render();
    });

    document.getElementById("srsRevealBtn")?.addEventListener("click", () => {
      srsRevealed = true;
      render();
    });

    document.querySelectorAll("[data-srs-rate]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const card = srsQueue[0];
        if (!card) return;
        window.SRS.reviewCard(card.id, Number(btn.dataset.srsRate));
        srsRevealed = false;
        updateChrome();
        render();
      });
    });

    // Auto-speak front of card if user prefers
    if (srsQueue[0] && !srsRevealed && window.AudioEngine.getPrefs().autoPlay) {
      const w = lookupCardWord(srsQueue[0]);
      if (w) setTimeout(() => window.AudioEngine.speak(w.w, srsQueue[0].lang), 180);
    }
  }

  // ==========================================================
  // VIEW 5: MUSIC & LYRICS LAB (Custom Spotify Audio + Theater TTS)
  // ==========================================================
  const SongVault = (function () {
    const DB = "ruschi30_songs_v1";
    const STORE = "tracks";
    function openDb() {
      return new Promise((resolve, reject) => {
        if (!("indexedDB" in window)) return reject(new Error("no-idb"));
        const req = indexedDB.open(DB, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }
    return {
      async save(mediaId, file) {
        const db = await openDb();
        return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE, "readwrite");
          tx.objectStore(STORE).put({ blob: file, name: file.name }, mediaId);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => reject(tx.error);
        });
      },
      async load(mediaId) {
        const db = await openDb();
        return new Promise((resolve) => {
          const tx = db.transaction(STORE, "readonly");
          const req = tx.objectStore(STORE).get(mediaId);
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => resolve(null);
        });
      },
      async remove(mediaId) {
        const db = await openDb();
        return new Promise((resolve) => {
          const tx = db.transaction(STORE, "readwrite");
          tx.objectStore(STORE).delete(mediaId);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        });
      }
    };
  })();

  function formatSec(sec) {
    if (!sec || !isFinite(sec) || sec < 0) return "0:00";
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, "0")}`;
  }

  let theaterRunId = 0;

  let musicState = {
    mediaId: null,
    mode: "audio", // "audio" | "theater"
    localAudioUrl: "",
    localAudioName: "",
    audioPlaying: false,
    theaterPlaying: false,
    activeIdx: 0,
    passedSet: new Set(),
    slow: false,
    loopTrack: false,
    shadowMode: false,
    shadowWaiting: false,
    blindMode: false,
    showOrig: true,
    showPron: true,
    showFa: true,
    volume: 1,
    muted: false,
    examAnswers: {},
    examSubmitted: false
  };

  function stopTheater() {
    theaterRunId++;
    musicState.theaterPlaying = false;
    musicState.shadowWaiting = false;
    if (cinemaTimeout) {
      clearTimeout(cinemaTimeout);
      cinemaTimeout = null;
    }
    window.AudioEngine.stop();
  }

  function resetMusicFor(mediaId) {
    cleanupRunningTasks();
    stopTheater();
    if (musicState.localAudioUrl) {
      try { URL.revokeObjectURL(musicState.localAudioUrl); } catch (e) {}
    }
    const m = window.MEDIA_LAB.find((x) => x.id === mediaId);
    musicState = {
      mediaId,
      mode: "audio",
      localAudioUrl: "",
      localAudioName: "",
      audioPlaying: false,
      theaterPlaying: false,
      activeIdx: 0,
      passedSet: new Set(),
      slow: false,
      loopTrack: false,
      shadowMode: false,
      shadowWaiting: false,
      blindMode: false,
      showOrig: true,
      showPron: true,
      showFa: true,
      volume: 1,
      muted: false,
      examAnswers: {},
      examSubmitted: false
    };
    if (m) {
      activeLang = m.lang;
      window.SRS.setActiveLang(m.lang);
      updateChrome();
    }
  }

  function applySavedVaultTrack(mediaId) {
    SongVault.load(mediaId).then((rec) => {
      if (!rec || !rec.blob || musicState.mediaId !== mediaId || currentView !== "media" || activeMediaId !== mediaId) return;
      if (musicState.localAudioUrl) {
        try { URL.revokeObjectURL(musicState.localAudioUrl); } catch (e) {}
      }
      musicState.localAudioUrl = URL.createObjectURL(rec.blob);
      musicState.localAudioName = rec.name || "نسخه کامل MP3";

      const aEl = document.getElementById("songAudioEl");
      if (aEl && aEl.paused) {
        aEl.src = musicState.localAudioUrl;
        aEl.load();
      }
      const badge = document.getElementById("songSourceBadge");
      if (badge) badge.textContent = "✅ نسخه کامل ذخیره‌شده در مرورگر (آفلاین و بدون تبلیغ)";
      const mp3Lbl = document.getElementById("songMp3BtnText");
      if (mp3Lbl) mp3Lbl.textContent = "📁 فایل کامل: " + musicState.localAudioName.slice(0, 18);
      const resetBtn = document.getElementById("songResetAudioBtn");
      if (resetBtn) resetBtn.style.display = "inline-flex";
    }).catch(() => {});
  }

  function updateMusicDOM(m) {
    const ln = m.lines[musicState.activeIdx] || m.lines[0];
    if (!ln) return;

    // Live study pill in Audio mode
    const mCounter = document.getElementById("musicPillCounter");
    const mOrig = document.getElementById("musicLiveOrig");
    const mPron = document.getElementById("musicLivePron");
    const mFa = document.getElementById("musicLiveFa");
    if (mCounter) mCounter.textContent = `عبارت ${musicState.activeIdx + 1} از ${m.lines.length}`;
    if (mOrig) {
      mOrig.textContent = ln.text;
      mOrig.style.display = musicState.showOrig ? "block" : "none";
      mOrig.classList.toggle("blind-blur", musicState.blindMode);
    }
    if (mPron) {
      mPron.textContent = ln.tr + (ln.pron ? "  •  " + ln.pron : "");
      mPron.style.display = musicState.showPron ? "block" : "none";
      mPron.classList.toggle("blind-blur", musicState.blindMode);
    }
    if (mFa) {
      mFa.textContent = "🇮🇷 " + ln.fa;
      mFa.style.display = musicState.showFa ? "block" : "none";
      mFa.classList.toggle("blind-blur", musicState.blindMode);
    }

    // Theater slow-pronunciation stage
    const tSpeaker = document.getElementById("theaterSpeaker");
    const tOrig = document.getElementById("theaterOrig");
    const tTr = document.getElementById("theaterTr");
    const tPron = document.getElementById("theaterPron");
    const tFa = document.getElementById("theaterFa");
    const sBanner = document.getElementById("shadowBanner");
    if (tSpeaker) tSpeaker.textContent = `🎙️ ${ln.speaker} • خط ${musicState.activeIdx + 1} از ${m.lines.length}`;
    if (tOrig) {
      tOrig.textContent = ln.text;
      tOrig.style.display = musicState.showOrig ? "block" : "none";
      tOrig.classList.toggle("blind-blur", musicState.blindMode);
    }
    if (tTr) {
      tTr.textContent = ln.tr;
      tTr.style.display = musicState.showPron ? "block" : "none";
      tTr.classList.toggle("blind-blur", musicState.blindMode);
    }
    if (tPron) {
      tPron.textContent = ln.pron ? "تلفظ فارسی: " + ln.pron : "";
      tPron.style.display = musicState.showPron && ln.pron ? "block" : "none";
      tPron.classList.toggle("blind-blur", musicState.blindMode);
    }
    if (tFa) {
      tFa.textContent = ln.fa;
      tFa.style.display = musicState.showFa ? "inline-block" : "none";
      tFa.classList.toggle("blind-blur", musicState.blindMode);
    }
    if (sBanner) sBanner.style.display = musicState.shadowWaiting ? "block" : "none";

    // Highlight active & passed lines in lyric script
    document.querySelectorAll(".lyric-line[data-line-idx]").forEach((el) => {
      const idx = Number(el.dataset.lineIdx);
      const isAct = idx === musicState.activeIdx;
      const isPassed = musicState.passedSet.has(idx) && !isAct;
      el.classList.toggle("active-line", isAct);
      el.classList.toggle("passed-line", isPassed);
      const pill = el.querySelector(".line-status-pill");
      if (pill) {
        if (isAct && musicState.theaterPlaying) {
          pill.className = "line-status-pill live";
          pill.textContent = "🔊 در حال خواندن...";
          pill.style.display = "inline-block";
        } else if (isPassed) {
          pill.className = "line-status-pill done";
          pill.textContent = "✓ خوانده شد";
          pill.style.display = "inline-block";
        } else {
          pill.style.display = "none";
        }
      }
      const oEl = el.querySelector('[data-layer="orig"]');
      const pEl = el.querySelector('[data-layer="pron"]');
      const fEl = el.querySelector('[data-layer="fa"]');
      if (oEl) { oEl.style.display = musicState.showOrig ? "block" : "none"; oEl.classList.toggle("blind-blur", musicState.blindMode); }
      if (pEl) { pEl.style.display = musicState.showPron ? "flex" : "none"; pEl.classList.toggle("blind-blur", musicState.blindMode); }
      if (fEl) { fEl.style.display = musicState.showFa ? "block" : "none"; fEl.classList.toggle("blind-blur", musicState.blindMode); }
    });

    // Theater scrubber & buttons
    document.querySelectorAll(".scrub-seg").forEach((seg, i) => {
      seg.classList.toggle("active", i === musicState.activeIdx);
      seg.classList.toggle("passed", musicState.passedSet.has(i) && i !== musicState.activeIdx);
    });
    const counter = document.getElementById("cinemaLineCounter");
    if (counter) counter.textContent = `${musicState.activeIdx + 1} / ${m.lines.length}`;
    const playBtn = document.getElementById("cinemaPlayBtn");
    if (playBtn) {
      playBtn.textContent = musicState.theaterPlaying ? "⏸️ توقف" : "▶️ پخش تلفظ";
    }

    // Audio player speed & loop button states
    const spSpeed = document.getElementById("spSpeedBtn");
    if (spSpeed) {
      spSpeed.textContent = musicState.slow ? "🐢 0.75x" : "سرعت: 1x";
      spSpeed.classList.toggle("on", musicState.slow);
    }
    const spLoop = document.getElementById("spLoopBtn");
    if (spLoop) spLoop.classList.toggle("on", musicState.loopTrack);

    document.getElementById("toggleSlowBtn")?.classList.toggle("on", musicState.slow);
    document.getElementById("toggleLoopBtn")?.classList.toggle("on", musicState.loopTrack);
    document.getElementById("toggleShadowBtn")?.classList.toggle("on", musicState.shadowMode);
    document.getElementById("toggleBlindBtn")?.classList.toggle("on", musicState.blindMode);
    document.getElementById("toggleOrigBtn")?.classList.toggle("on", musicState.showOrig);
    document.getElementById("togglePronBtn")?.classList.toggle("on", musicState.showPron);
    document.getElementById("toggleFaBtn")?.classList.toggle("on", musicState.showFa);
  }

  function playTheaterFrom(m, startIdx) {
    stopTheater();
    const myRun = ++theaterRunId;
    musicState.theaterPlaying = true;
    musicState.shadowWaiting = false;
    let idx = Math.max(0, Math.min(m.lines.length - 1, startIdx));

    function runLine() {
      if (myRun !== theaterRunId || !musicState.theaterPlaying) return;
      if (idx >= m.lines.length) {
        musicState.theaterPlaying = false;
        musicState.shadowWaiting = false;
        updateMusicDOM(m);
        window.showToast("🎵 همه خطوط خونده شد! حالا پایین امتحانش رو بده!");
        return;
      }
      musicState.activeIdx = idx;
      musicState.shadowWaiting = false;
      updateMusicDOM(m);
      const ln = m.lines[idx];
      const pitch = ln.gender === "f" ? 1.06 : 0.94;

      const onDone = () => {
        if (myRun !== theaterRunId || !musicState.theaterPlaying) return;
        musicState.passedSet.add(idx);
        const advance = () => {
          if (myRun !== theaterRunId || !musicState.theaterPlaying) return;
          musicState.shadowWaiting = false;
          if (!musicState.loopTrack) idx += 1;
          runLine();
        };
        if (musicState.shadowMode) {
          musicState.shadowWaiting = true;
          updateMusicDOM(m);
          cinemaTimeout = setTimeout(advance, 2500);
        } else {
          cinemaTimeout = setTimeout(advance, 500);
        }
      };

      const ok = window.AudioEngine.speak(ln.text, m.lang, {
        slow: musicState.slow,
        pitch,
        onEnd: onDone,
        onError: () => {
          if (myRun !== theaterRunId) return;
          musicState.theaterPlaying = false;
          musicState.shadowWaiting = false;
          updateMusicDOM(m);
        }
      });

      if (!ok) {
        musicState.theaterPlaying = false;
        updateMusicDOM(m);
      }
    }

    runLine();
  }

  function renderMedia() {
    if (activeMediaId) {
      return renderMusicDetail(activeMediaId);
    }

    const completed = window.SRS.getState().mediaCompleted || [];
    const ruCount = window.MEDIA_LAB.filter((m) => m.lang === "ru").length;
    const zhCount = window.MEDIA_LAB.filter((m) => m.lang === "zh").length;
    const items = window.MEDIA_LAB.filter((m) => {
      if (mediaFilter === "all") return true;
      return m.lang === mediaFilter;
    });

    return `
      <div class="section-header">
        <div>
          <h2 class="section-title">🎵 موزیک و ترانه (روسی و چینی)</h2>
          <p class="section-sub">پخش صوتی استودیویی (فقط صدا، بدون تبلیغ) + عبارت‌های آموزشی ۴ لایه، تمرین تلفظ شمرده، سایه‌گویی و آزمون!</p>
        </div>
      </div>

      <div class="tabs-bar">
        <button class="tab-btn ${mediaFilter === "all" ? "active" : ""}" data-mfilter="all">🎵 همه آهنگ‌ها (${window.MEDIA_LAB.length})</button>
        <button class="tab-btn ${mediaFilter === "ru" ? "active" : ""}" data-mfilter="ru">🇷🇺 موزیک روسی (${ruCount})</button>
        <button class="tab-btn ${mediaFilter === "zh" ? "active" : ""}" data-mfilter="zh">🇨🇳 موزیک چینی (${zhCount})</button>
      </div>

      <div class="grid-2">
        ${items.map((m) => {
          const isDone = completed.includes(m.id);
          return `
            <div class="card media-card ${m.lang}" data-open-media="${m.id}">
              <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px;">
                <div style="display:flex; gap:12px; align-items:center;">
                  ${m.coverArt
                    ? `<img src="${esc(m.coverArt)}" alt="${esc(m.title)}" style="width:62px; height:62px; border-radius:14px; object-fit:cover; flex-shrink:0; border:1px solid var(--border);" />`
                    : `<div style="width:62px; height:62px; border-radius:14px; background:rgba(255,255,255,0.06); display:flex; align-items:center; justify-content:center; font-size:1.8rem; flex-shrink:0;">${m.posterEmoji || "🎵"}</div>`
                  }
                  <div>
                    <div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:4px;">
                      <span class="badge ${m.lang === "ru" ? "badge-ru" : "badge-zh"}">${m.lang === "ru" ? "🇷🇺 روسی" : "🇨🇳 چینی"}</span>
                      <span class="badge badge-b1">${esc(m.level)}</span>
                      ${isDone ? '<span class="badge badge-done">✓ تکمیل شد</span>' : ""}
                    </div>
                    <h3 style="font-size:1.08rem; font-weight:900;">${esc(m.title)}</h3>
                    <div style="font-size:0.83rem; color:var(--accent); font-weight:700;">🎤 ${esc(m.artist)} • ${m.year}</div>
                  </div>
                </div>
              </div>
              <p class="section-sub" style="font-size:0.84rem; margin-top:10px;">${esc(m.vibe)}</p>
              <div style="display:flex; justify-content:space-between; align-items:center; margin-top:12px; padding-top:10px; border-top:1px solid var(--border);">
                <span style="font-size:0.78rem; color:var(--text-muted);">${esc(m.rating || "")} • ${m.lines.length} عبارت + آزمون</span>
                <span class="btn btn-primary btn-sm">🎧 باز کردن پلیر ←</span>
              </div>
            </div>
          `;
        }).join("")}
      </div>
    `;
  }

  function renderMusicDetail(id) {
    const m = window.MEDIA_LAB.find((x) => x.id === id);
    if (!m) {
      activeMediaId = null;
      return renderMedia();
    }
    if (musicState.mediaId !== id) resetMusicFor(id);

    const isZh = m.lang === "zh";
    const curLine = m.lines[musicState.activeIdx] || m.lines[0];

    let examCorrect = 0;
    m.quiz.forEach((q, idx) => {
      if (musicState.examAnswers[idx] === q.answer) examCorrect += 1;
    });
    const examPct = m.quiz.length ? Math.round((examCorrect / m.quiz.length) * 100) : 100;
    const examGrade = examPct === 100 ? "S+" : examPct >= 75 ? "A" : examPct >= 50 ? "B" : "C";

    return `
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
        <button class="btn btn-secondary btn-sm" id="backMediaBtn">→ برگشت به لیست موزیک و ترانه</button>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          <span class="badge">${esc(m.rating || "")}</span>
          <span class="badge badge-b1">${esc(m.genreLabel || m.level)}</span>
          <span class="badge">${esc(m.level)}</span>
        </div>
      </div>

      <div class="cinema-stage-card">
        <div class="cinema-top-bar">
          <div>
            <h2 style="font-size:1.25rem; font-weight:900;">${m.posterEmoji || "🎵"} ${esc(m.title)}</h2>
            <div style="font-size:0.82rem; color:var(--text-muted);">${esc(m.durationLabel || m.vibe)} • ${esc(m.artist)}</div>
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <button class="btn btn-sm ${musicState.mode === "audio" ? "btn-primary" : "btn-secondary"}" id="modeAudioBtn">🎵 پخش آهنگ اصلی (فقط صدا)</button>
            <button class="btn btn-sm ${musicState.mode === "theater" ? "btn-primary" : "btn-secondary"}" id="modeTheaterBtn">🗣️ تمرین تلفظ آهسته و سایه‌گویی</button>
          </div>
        </div>

        ${musicState.mode === "audio" ? `
          <div class="music-audio-stage ${isZh ? "zh-bg" : ""}">
            <div class="music-hero-row">
              ${m.coverArt
                ? `<img class="music-album-art" src="${esc(m.coverArt)}" alt="${esc(m.title)}" />`
                : `<div class="music-album-art">${m.posterEmoji || "🎵"}</div>`
              }
              <div style="flex:1; min-width:220px;">
                <span class="badge badge-done" id="songSourceBadge" style="margin-bottom:8px;">
                  ${musicState.localAudioUrl
                    ? "✅ نسخه کامل ذخیره‌شده در مرورگر (آفلاین و بدون تبلیغ)"
                    : "🎧 پیش‌نمایش استودیویی Apple Music (فقط صدا • بدون تبلیغ)"}
                </span>
                <h2 style="font-size:1.45rem; font-weight:900; color:#fff;">${esc(m.title)}</h2>
                <p style="color:var(--accent); font-weight:700; margin:2px 0 10px;">🎤 ${esc(m.artist)}</p>
                <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
                  <label class="btn btn-primary btn-sm" style="cursor:pointer;">
                    <span id="songMp3BtnText">📁 ${musicState.localAudioName ? "فایل کامل: " + esc(musicState.localAudioName.slice(0, 18)) : "ذخیره دائمی فایل MP3 کامل"}</span>
                    <input type="file" id="songLocalMp3Input" accept="audio/*" style="display:none;" />
                  </label>
                  <a class="btn btn-secondary btn-sm" href="https://music.youtube.com/search?q=${encodeURIComponent(m.artist + " " + m.title)}" target="_blank" rel="noopener">🎵 نسخه کامل در YouTube Music ↗</a>
                  <button class="btn btn-secondary btn-sm" id="songResetAudioBtn" style="display:${musicState.localAudioUrl ? "inline-flex" : "none"};">↩️ حذف MP3 ذخیره شده</button>
                </div>
              </div>
            </div>

            <audio id="songAudioEl" class="music-audio-el" src="${esc(musicState.localAudioUrl || m.audioUrl)}" preload="metadata" ${musicState.loopTrack ? "loop" : ""}></audio>

            <!-- Custom LTR Spotify-Style Player Bar (zero RTL scrubber glitches!) -->
            <div class="sp-player">
              <div class="sp-main-row">
                <button class="sp-play-btn" id="spPlayBtn" aria-label="پخش یا توقف">▶</button>
                <button class="sp-skip-btn" id="spBack5Btn" title="۵ ثانیه عقب">-5s</button>
                <button class="sp-skip-btn" id="spFwd5Btn" title="۵ ثانیه جلو">+5s</button>
                <div class="sp-seek-wrap">
                  <span class="sp-time" id="spCurTime">0:00</span>
                  <input type="range" class="sp-seek" id="spSeek" min="0" max="1000" value="0" aria-label="موقعیت پخش" />
                  <span class="sp-time" id="spDurTime">0:30</span>
                </div>
              </div>
              <div class="sp-sub-row">
                <div style="display:flex; gap:6px; flex-wrap:wrap; direction:rtl;">
                  <button class="chip-toggle ${musicState.slow ? "on" : ""}" id="spSpeedBtn">${musicState.slow ? "🐢 0.75x" : "سرعت: 1x"}</button>
                  <button class="chip-toggle ${musicState.loopTrack ? "on" : ""}" id="spLoopBtn">🔁 تکرار آهنگ</button>
                </div>
                <div class="sp-vol-wrap">
                  <button class="sp-skip-btn" id="spMuteBtn" title="قطع/وصل صدا">🔊</button>
                  <input type="range" class="sp-vol" id="spVol" min="0" max="100" value="${Math.round(musicState.volume * 100)}" aria-label="میزان صدا" />
                </div>
              </div>
            </div>

            <!-- Interactive Study Phrase Card (Manual step + instant TTS without fake desync) -->
            <div class="music-live-lyric-pill">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:4px;">
                <span class="badge" id="musicPillCounter">عبارت ${musicState.activeIdx + 1} از ${m.lines.length}</span>
                <div class="cinema-toggle-group">
                  <button class="chip-toggle ${musicState.blindMode ? "on" : ""}" id="toggleBlindBtn" title="متن رو تار می‌کنه تا فقط با گوش بفهمی">🙈 چالش گوش</button>
                  <button class="chip-toggle ${musicState.showOrig ? "on" : ""}" id="toggleOrigBtn">نوشتار اصلی</button>
                  <button class="chip-toggle ${musicState.showPron ? "on" : ""}" id="togglePronBtn">تلفظ</button>
                  <button class="chip-toggle ${musicState.showFa ? "on" : ""}" id="toggleFaBtn">ترجمه فارسی</button>
                </div>
              </div>

              <div class="${isZh ? "zh-font" : "ltr"} ${musicState.blindMode ? "blind-blur" : ""}" id="musicLiveOrig" style="font-size:1.25rem; font-weight:900; color:#fff; display:${musicState.showOrig ? "block" : "none"};">${esc(curLine.text)}</div>
              <div class="ltr ${musicState.blindMode ? "blind-blur" : ""}" id="musicLivePron" style="font-size:0.88rem; color:var(--accent); display:${musicState.showPron ? "block" : "none"};">${esc(curLine.tr)}${curLine.pron ? "  •  " + esc(curLine.pron) : ""}</div>
              <div class="${musicState.blindMode ? "blind-blur" : ""}" id="musicLiveFa" style="font-size:1.02rem; font-weight:800; color:#fde68a; display:${musicState.showFa ? "block" : "none"};">🇮🇷 ${esc(curLine.fa)}</div>

              <div class="music-pill-nav">
                <button class="btn btn-secondary btn-sm" id="pillPrevBtn">⏮️ عبارت قبلی</button>
                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                  <button class="btn btn-primary btn-sm" id="pillSpeakBtn">🔊 تلفظ این عبارت</button>
                  <button class="btn btn-secondary btn-sm" id="pillSpeakSlowBtn">🐢 تلفظ آهسته</button>
                </div>
                <button class="btn btn-secondary btn-sm" id="pillNextBtn">عبارت بعدی ⏭️</button>
              </div>
            </div>
          </div>
        ` : `
          <div class="cinema-screen ${isZh ? "zh-bg" : ""}">
            <div class="theater-visual">
              <div class="shadowing-banner" id="shadowBanner" style="display:${musicState.shadowWaiting ? "block" : "none"};">
                🎙️ نوبت توئه! همین خط رو با صدای بلند تکرار کن...
              </div>
              <div class="theater-speaker-pill" id="theaterSpeaker">🎙️ ${esc(curLine.speaker)} • خط ${musicState.activeIdx + 1} از ${m.lines.length}</div>
              <div class="theater-sub-orig ${isZh ? "zh-font" : "ltr"} ${musicState.blindMode ? "blind-blur" : ""}" id="theaterOrig" style="display:${musicState.showOrig ? "block" : "none"};">
                ${esc(curLine.text)}
              </div>
              <div class="theater-sub-tr ltr ${musicState.blindMode ? "blind-blur" : ""}" id="theaterTr" style="display:${musicState.showPron ? "block" : "none"};">
                ${esc(curLine.tr)}
              </div>
              <div class="theater-sub-pron ${musicState.blindMode ? "blind-blur" : ""}" id="theaterPron" style="display:${musicState.showPron && curLine.pron ? "block" : "none"};">
                ${curLine.pron ? "تلفظ فارسی: " + esc(curLine.pron) : ""}
              </div>
              <div class="theater-sub-fa ${musicState.blindMode ? "blind-blur" : ""}" id="theaterFa" style="display:${musicState.showFa ? "inline-block" : "none"};">
                ${esc(curLine.fa)}
              </div>
            </div>
          </div>

          <div class="cinema-controls">
            <div class="cinema-timeline-bar">
              <span class="badge" id="cinemaLineCounter">${musicState.activeIdx + 1} / ${m.lines.length}</span>
              <div class="cinema-scrubber" title="روی هر تکه کلیک کن تا از همون خط پخش بشه!">
                ${m.lines.map((_, i) => `
                  <div class="scrub-seg ${i === musicState.activeIdx ? "active" : ""} ${musicState.passedSet.has(i) && i !== musicState.activeIdx ? "passed" : ""}" data-scrub-idx="${i}"></div>
                `).join("")}
              </div>
            </div>

            <div class="cinema-btn-row">
              <div style="display:flex; gap:6px; flex-wrap:wrap;">
                <button class="btn btn-primary btn-sm" id="cinemaPlayBtn">${musicState.theaterPlaying ? "⏸️ توقف" : "▶️ پخش تلفظ"}</button>
                <button class="btn btn-secondary btn-sm" id="cinemaPrevBtn" title="خط قبلی">⏮️</button>
                <button class="btn btn-secondary btn-sm" id="cinemaNextBtn" title="خط بعدی">⏭️</button>
                <button class="chip-toggle ${musicState.slow ? "on" : ""}" id="toggleSlowBtn">🐢 آهسته</button>
                <button class="chip-toggle ${musicState.loopTrack ? "on" : ""}" id="toggleLoopBtn">🔁 تکرار همین خط</button>
                <button class="chip-toggle ${musicState.shadowMode ? "on" : ""}" id="toggleShadowBtn" title="بعد هر خط ۲.۵ ثانیه مکث می‌کنه تا بلند تکرار کنی">🎙️ سایه‌گویی</button>
              </div>

              <div class="cinema-toggle-group">
                <button class="chip-toggle ${musicState.blindMode ? "on" : ""}" id="toggleBlindBtn" title="متن رو تار می‌کنه تا فقط با گوش بفهمی">🙈 چالش گوش</button>
                <button class="chip-toggle ${musicState.showOrig ? "on" : ""}" id="toggleOrigBtn">نوشتار اصلی</button>
                <button class="chip-toggle ${musicState.showPron ? "on" : ""}" id="togglePronBtn">تلفظ</button>
                <button class="chip-toggle ${musicState.showFa ? "on" : ""}" id="toggleFaBtn">ترجمه فارسی</button>
              </div>
            </div>
          </div>
        `}
      </div>

      <div class="card-subtle" style="margin-bottom:18px;">
        <strong>🎵 درباره این آهنگ:</strong> <span style="color:var(--text-muted); font-size:0.9rem;">${esc(m.intro)}</span>
      </div>

      <!-- 4-Layer Interactive Study Phrases -->
      <div class="section-header" style="margin-bottom:12px;">
        <div>
          <h3 style="font-size:1.15rem;">📜 عبارت‌های آموزشی ۴ لایه (روی هر کارت کلیک کن تا تلفظش رو بشنوی!)</h3>
          <p class="section-sub" style="font-size:0.83rem;">روی هر لغت بزنی تلفظش پخش می‌شه و با <strong>+🧠</strong> مستقیم وارد مرور هوشمندت می‌شه!</p>
        </div>
      </div>

      <div style="display:flex; flex-direction:column; gap:12px; margin-bottom:26px;">
        ${m.lines.map((ln, idx) => {
          const isAct = idx === musicState.activeIdx;
          const isPassed = musicState.passedSet.has(idx) && !isAct;
          return `
            <div class="lyric-line ${isAct ? "active-line" : ""} ${isPassed ? "passed-line" : ""}" data-line-idx="${idx}" id="mediaLine_${idx}">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
                <div style="display:flex; align-items:center; gap:8px;">
                  <span class="badge ${isZh ? "badge-zh" : "badge-ru"}">${idx + 1} • ${esc(ln.speaker)}</span>
                  <span class="line-status-pill ${isAct && musicState.theaterPlaying ? "live" : isPassed ? "done" : ""}" style="display:${(isAct && musicState.theaterPlaying) || isPassed ? "inline-block" : "none"};">
                    ${isAct && musicState.theaterPlaying ? "🔊 در حال خواندن..." : isPassed ? "✓ خوانده شد" : ""}
                  </span>
                </div>
                <div style="display:flex; gap:6px;">
                  <button class="audio-btn" data-play-from="${idx}">🔊 تلفظ این خط</button>
                  <button class="audio-btn slow" data-speak="${esc(ln.text)}" data-speak-lang="${m.lang}" data-speak-slow="1">🐢 آهسته</button>
                </div>
              </div>

              <div data-layer="orig" class="${isZh ? "zh-font" : "ltr"} ${musicState.blindMode ? "blind-blur" : ""}" style="font-size:1.2rem; font-weight:900; color:#fff; margin-top:4px; display:${musicState.showOrig ? "block" : "none"};">${esc(ln.text)}</div>

              <div data-layer="pron" class="${musicState.blindMode ? "blind-blur" : ""}" style="display:${musicState.showPron ? "flex" : "none"}; flex-wrap:wrap; gap:10px; align-items:center;">
                <span class="ltr" style="font-size:0.86rem; color:var(--accent); font-weight:700;">${esc(ln.tr)}</span>
                ${ln.pron ? `<span style="font-size:0.84rem; color:#cbd5e1;">🗣️ تلفظ: <strong>${esc(ln.pron)}</strong></span>` : ""}
              </div>

              <div data-layer="fa" class="${musicState.blindMode ? "blind-blur" : ""}" style="color:#fde68a; font-weight:800; font-size:0.98rem; display:${musicState.showFa ? "block" : "none"};">🇮🇷 ${esc(ln.fa)}</div>

              <div style="font-size:0.82rem; color:#d8b4fe;">💡 ${esc(ln.note)}</div>

              <div class="lyric-vocab-chips">
                ${ln.vocab.map((v, vIdx) => `
                  <span class="vocab-save-chip">
                    <button data-speak="${esc(v.w)}" data-speak-lang="${m.lang}" style="display:inline-flex; align-items:center; gap:4px;">
                      🔊 <strong class="${isZh ? "zh-font" : "ltr"}">${esc(v.w)}</strong>
                      <span style="color:var(--text-muted);">(${esc(v.fa)})</span>
                    </button>
                    <button class="vocab-save-btn" data-save-srs="${idx}_${vIdx}" title="افزودن این کلمه به مرور هوشمند">+🧠</button>
                  </span>
                `).join("")}
              </div>
            </div>
          `;
        }).join("")}
      </div>

      <!-- Interactive Song Exam -->
      <div class="card" id="cinemaExamBox">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
          <div>
            <span class="badge badge-b1">📝 امتحان نهایی این آهنگ</span>
            <h3 style="margin-top:6px;">آهنگ و عبارت‌ها رو یاد گرفتی؟ الان جاهای خالی رو پر کن! (+80 XP)</h3>
          </div>
          ${musicState.examSubmitted ? `
            <span class="badge badge-done" style="font-size:0.95rem; padding:6px 14px;">🏆 نمره: ${examGrade} (${examCorrect}/${m.quiz.length})</span>
          ` : ""}
        </div>

        <div style="display:flex; flex-direction:column; gap:16px;">
          ${m.quiz.map((q, qIdx) => {
            const refLine = typeof q.lineIdx === "number" ? m.lines[q.lineIdx] : null;
            const chosen = musicState.examAnswers[qIdx];
            return `
              <div class="card-subtle">
                <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
                  <span class="badge">سوال ${qIdx + 1} • ✍️ جای خالی ترانه</span>
                  ${refLine ? `<button class="audio-btn" data-speak="${esc(refLine.text)}" data-speak-lang="${m.lang}">🔊 بشنو همین مصرع رو</button>` : ""}
                </div>
                <div class="${isZh ? "zh-font" : "ltr"}" style="font-size:1.18rem; font-weight:900; margin-bottom:6px;">${esc(q.prompt)}</div>
                <div style="font-size:0.84rem; color:var(--text-muted); margin-bottom:10px;">راهنما: <strong>${esc(q.hint)}</strong></div>
                <div class="quiz-options" style="margin-top:8px;">
                  ${q.options.map((opt) => {
                    let cls = "";
                    if (chosen) {
                      if (opt === q.answer) cls = "correct";
                      else if (opt === chosen && opt !== q.answer) cls = "wrong";
                    }
                    return `<button class="quiz-option ${isZh ? "zh-font" : "ltr"} ${cls}" data-mq-idx="${qIdx}" data-mq-val="${esc(opt)}">${esc(opt)}</button>`;
                  }).join("")}
                </div>
              </div>
            `;
          }).join("")}
        </div>

        <div style="margin-top:20px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <button class="btn btn-secondary btn-sm" id="retryExamBtn">🔄 شروع مجدد امتحان</button>
          <button class="btn btn-success btn-lg" id="completeMediaBtn">🏆 ثبت نمره و دریافت +80 XP</button>
        </div>
      </div>
    `;
  }

  function bindMedia() {
    if (!activeMediaId) {
      document.querySelectorAll("[data-mfilter]").forEach((b) => {
        b.addEventListener("click", () => {
          mediaFilter = b.dataset.mfilter;
          render();
        });
      });
      document.querySelectorAll("[data-open-media]").forEach((card) => {
        card.addEventListener("click", () => {
          activeMediaId = card.dataset.openMedia;
          resetMusicFor(activeMediaId);
          render();
          window.scrollTo({ top: 0, behavior: "smooth" });
        });
      });
      return;
    }

    const m = window.MEDIA_LAB.find((x) => x.id === activeMediaId);
    if (!m) return;

    // Load saved full MP3 from IndexedDB in-place (no flashing re-render)
    if (musicState.mode === "audio" && !musicState.localAudioUrl) {
      applySavedVaultTrack(m.id);
    }

    document.getElementById("backMediaBtn")?.addEventListener("click", () => {
      cleanupRunningTasks();
      stopTheater();
      musicState.audioPlaying = false;
      activeMediaId = null;
      render();
    });

    document.getElementById("modeAudioBtn")?.addEventListener("click", () => {
      if (musicState.mode === "audio") return;
      cleanupRunningTasks();
      stopTheater();
      musicState.mode = "audio";
      render();
    });

    document.getElementById("modeTheaterBtn")?.addEventListener("click", () => {
      if (musicState.mode === "theater") return;
      cleanupRunningTasks();
      stopTheater();
      musicState.audioPlaying = false;
      musicState.mode = "theater";
      render();
    });

    // ---- Custom Spotify-Style Audio Player Bindings ----
    const audioEl = document.getElementById("songAudioEl");
    if (audioEl) {
      const spPlayBtn = document.getElementById("spPlayBtn");
      const spSeek = document.getElementById("spSeek");
      const spCur = document.getElementById("spCurTime");
      const spDur = document.getElementById("spDurTime");
      const spMute = document.getElementById("spMuteBtn");
      const spVol = document.getElementById("spVol");
      let isSeeking = false;

      audioEl.playbackRate = musicState.slow ? 0.75 : 1.0;
      audioEl.loop = musicState.loopTrack;
      audioEl.volume = musicState.volume;
      audioEl.muted = musicState.muted;

      const syncTimeUI = () => {
        const dur = audioEl.duration;
        const cur = audioEl.currentTime || 0;
        if (spCur) spCur.textContent = formatSec(cur);
        if (dur && isFinite(dur)) {
          if (spDur) spDur.textContent = formatSec(dur);
          if (spSeek && !isSeeking) spSeek.value = String(Math.round((cur / dur) * 1000));
        }
      };

      audioEl.addEventListener("loadedmetadata", syncTimeUI);
      audioEl.addEventListener("durationchange", syncTimeUI);
      audioEl.addEventListener("timeupdate", syncTimeUI);
      audioEl.addEventListener("waiting", () => {
        if (spPlayBtn && !audioEl.paused) spPlayBtn.textContent = "⏳";
      });
      audioEl.addEventListener("playing", () => {
        musicState.audioPlaying = true;
        if (spPlayBtn) spPlayBtn.textContent = "⏸";
      });
      audioEl.addEventListener("play", () => {
        stopTheater(); // Stop TTS so it never collides with music
        musicState.audioPlaying = true;
        if (spPlayBtn) spPlayBtn.textContent = "⏸";
      });
      audioEl.addEventListener("pause", () => {
        musicState.audioPlaying = false;
        if (spPlayBtn) spPlayBtn.textContent = "▶";
      });
      audioEl.addEventListener("ended", () => {
        musicState.audioPlaying = false;
        if (spPlayBtn) spPlayBtn.textContent = "▶";
      });
      audioEl.addEventListener("error", () => {
        musicState.audioPlaying = false;
        if (spPlayBtn) spPlayBtn.textContent = "▶";
        window.showToast("⚠️ خطا در بارگذاری صوت! اینترنت را چک کن یا فایل MP3 خودت را انتخاب کن.");
      });

      spPlayBtn?.addEventListener("click", () => {
        if (audioEl.paused) {
          stopTheater();
          spPlayBtn.textContent = "⏳";
          audioEl.play().catch(() => {
            spPlayBtn.textContent = "▶";
            window.showToast("⚠️ مرورگر اجازه پخش نداد یا صدا بارگذاری نشد. دوباره بزن!");
          });
        } else {
          audioEl.pause();
        }
      });

      document.getElementById("spBack5Btn")?.addEventListener("click", () => {
        audioEl.currentTime = Math.max(0, (audioEl.currentTime || 0) - 5);
        syncTimeUI();
      });

      document.getElementById("spFwd5Btn")?.addEventListener("click", () => {
        const maxT = audioEl.duration && isFinite(audioEl.duration) ? audioEl.duration : 30;
        audioEl.currentTime = Math.min(maxT, (audioEl.currentTime || 0) + 5);
        syncTimeUI();
      });

      spSeek?.addEventListener("input", () => {
        isSeeking = true;
        if (audioEl.duration && isFinite(audioEl.duration)) {
          const target = (Number(spSeek.value) / 1000) * audioEl.duration;
          if (spCur) spCur.textContent = formatSec(target);
        }
      });
      spSeek?.addEventListener("change", () => {
        if (audioEl.duration && isFinite(audioEl.duration)) {
          audioEl.currentTime = (Number(spSeek.value) / 1000) * audioEl.duration;
        }
        isSeeking = false;
      });

      document.getElementById("spSpeedBtn")?.addEventListener("click", () => {
        musicState.slow = !musicState.slow;
        audioEl.playbackRate = musicState.slow ? 0.75 : 1.0;
        updateMusicDOM(m);
        window.showToast(musicState.slow ? "🐢 سرعت پخش آهنگ: 0.75x" : "سرعت پخش آهنگ: 1x (عادی)");
      });

      document.getElementById("spLoopBtn")?.addEventListener("click", () => {
        musicState.loopTrack = !musicState.loopTrack;
        audioEl.loop = musicState.loopTrack;
        updateMusicDOM(m);
        window.showToast(musicState.loopTrack ? "🔁 تکرار خودکار آهنگ روشن شد!" : "تکرار خاموش شد.");
      });

      spMute?.addEventListener("click", () => {
        musicState.muted = !musicState.muted;
        audioEl.muted = musicState.muted;
        spMute.textContent = musicState.muted || musicState.volume === 0 ? "🔇" : "🔊";
      });

      spVol?.addEventListener("input", () => {
        const v = Number(spVol.value) / 100;
        musicState.volume = v;
        musicState.muted = v === 0;
        audioEl.volume = v;
        audioEl.muted = musicState.muted;
        if (spMute) spMute.textContent = musicState.muted ? "🔇" : "🔊";
      });
    }

    // Persistent Full MP3 Save / Remove via IndexedDB SongVault
    document.getElementById("songLocalMp3Input")?.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (musicState.localAudioUrl) {
        try { URL.revokeObjectURL(musicState.localAudioUrl); } catch (err) {}
      }
      musicState.localAudioUrl = URL.createObjectURL(file);
      musicState.localAudioName = file.name;
      const aEl = document.getElementById("songAudioEl");
      if (aEl) {
        aEl.pause();
        aEl.src = musicState.localAudioUrl;
        aEl.load();
      }
      const badge = document.getElementById("songSourceBadge");
      if (badge) badge.textContent = "✅ نسخه کامل ذخیره‌شده در مرورگر (آفلاین و بدون تبلیغ)";
      const mp3Lbl = document.getElementById("songMp3BtnText");
      if (mp3Lbl) mp3Lbl.textContent = "📁 فایل کامل: " + file.name.slice(0, 18);
      const resetBtn = document.getElementById("songResetAudioBtn");
      if (resetBtn) resetBtn.style.display = "inline-flex";
      SongVault.save(m.id, file)
        .then(() => window.showToast("✅ فایل MP3 کامل برای همیشه ذخیره شد! الان دکمه ▶ رو بزن."))
        .catch(() => window.showToast("🎵 فایل MP3 کامل آماده پخشه!"));
    });

    document.getElementById("songResetAudioBtn")?.addEventListener("click", () => {
      SongVault.remove(m.id).finally(() => {
        if (musicState.localAudioUrl) {
          try { URL.revokeObjectURL(musicState.localAudioUrl); } catch (err) {}
        }
        musicState.localAudioUrl = "";
        musicState.localAudioName = "";
        const aEl = document.getElementById("songAudioEl");
        if (aEl) {
          aEl.pause();
          aEl.src = m.audioUrl;
          aEl.load();
        }
        const badge = document.getElementById("songSourceBadge");
        if (badge) badge.textContent = "🎧 پیش‌نمایش استودیویی Apple Music (فقط صدا • بدون تبلیغ)";
        const mp3Lbl = document.getElementById("songMp3BtnText");
        if (mp3Lbl) mp3Lbl.textContent = "📁 ذخیره دائمی فایل MP3 کامل";
        const resetBtn = document.getElementById("songResetAudioBtn");
        if (resetBtn) resetBtn.style.display = "none";
        window.showToast("↩️ برگشت به پیش‌نمایش استودیویی.");
      });
    });

    // Audio mode study pill navigation
    document.getElementById("pillPrevBtn")?.addEventListener("click", () => {
      musicState.activeIdx = (musicState.activeIdx - 1 + m.lines.length) % m.lines.length;
      updateMusicDOM(m);
    });
    document.getElementById("pillNextBtn")?.addEventListener("click", () => {
      musicState.activeIdx = (musicState.activeIdx + 1) % m.lines.length;
      updateMusicDOM(m);
    });
    document.getElementById("pillSpeakBtn")?.addEventListener("click", () => {
      const ln = m.lines[musicState.activeIdx];
      if (ln) window.AudioEngine.speak(ln.text, m.lang, { slow: false });
    });
    document.getElementById("pillSpeakSlowBtn")?.addEventListener("click", () => {
      const ln = m.lines[musicState.activeIdx];
      if (ln) window.AudioEngine.speak(ln.text, m.lang, { slow: true });
    });

    // ---- Theater Mode Playback Controls ----
    document.getElementById("cinemaPlayBtn")?.addEventListener("click", () => {
      if (musicState.theaterPlaying) {
        stopTheater();
        updateMusicDOM(m);
      } else {
        playTheaterFrom(m, musicState.activeIdx);
      }
    });

    document.getElementById("cinemaPrevBtn")?.addEventListener("click", () => {
      const next = Math.max(0, musicState.activeIdx - 1);
      if (musicState.theaterPlaying) playTheaterFrom(m, next);
      else {
        musicState.activeIdx = next;
        updateMusicDOM(m);
        window.AudioEngine.speak(m.lines[next].text, m.lang, { slow: musicState.slow });
      }
    });

    document.getElementById("cinemaNextBtn")?.addEventListener("click", () => {
      const next = Math.min(m.lines.length - 1, musicState.activeIdx + 1);
      if (musicState.theaterPlaying) playTheaterFrom(m, next);
      else {
        musicState.activeIdx = next;
        updateMusicDOM(m);
        window.AudioEngine.speak(m.lines[next].text, m.lang, { slow: musicState.slow });
      }
    });

    document.querySelectorAll("[data-scrub-idx]").forEach((seg) => {
      seg.addEventListener("click", () => playTheaterFrom(m, Number(seg.dataset.scrubIdx)));
    });

    document.getElementById("toggleSlowBtn")?.addEventListener("click", () => {
      musicState.slow = !musicState.slow;
      updateMusicDOM(m);
      window.showToast(musicState.slow ? "🐢 سرعت تلفظ آهسته روشن شد!" : "سرعت تلفظ عادی شد.");
    });

    document.getElementById("toggleLoopBtn")?.addEventListener("click", () => {
      musicState.loopTrack = !musicState.loopTrack;
      updateMusicDOM(m);
      window.showToast(musicState.loopTrack ? "🔁 تکرار همین خط روشن شد!" : "تکرار خط خاموش شد.");
    });

    document.getElementById("toggleShadowBtn")?.addEventListener("click", () => {
      musicState.shadowMode = !musicState.shadowMode;
      updateMusicDOM(m);
      window.showToast(musicState.shadowMode ? "🎙️ سایه‌گویی روشن شد! بعد هر خط ۲.۵ ثانیه مکث می‌کنه تا تکرار کنی." : "سایه‌گویی خاموش شد.");
    });

    // Shared layer toggles (in-place!)
    document.getElementById("toggleBlindBtn")?.addEventListener("click", () => {
      musicState.blindMode = !musicState.blindMode;
      updateMusicDOM(m);
    });
    document.getElementById("toggleOrigBtn")?.addEventListener("click", () => {
      musicState.showOrig = !musicState.showOrig;
      updateMusicDOM(m);
    });
    document.getElementById("togglePronBtn")?.addEventListener("click", () => {
      musicState.showPron = !musicState.showPron;
      updateMusicDOM(m);
    });
    document.getElementById("toggleFaBtn")?.addEventListener("click", () => {
      musicState.showFa = !musicState.showFa;
      updateMusicDOM(m);
    });

    // Clicking ANY lyric card selects & pronounces it cleanly
    document.querySelectorAll(".lyric-line[data-line-idx]").forEach((card) => {
      card.addEventListener("click", (e) => {
        if (e.target.closest("button")) return;
        const idx = Number(card.dataset.lineIdx);
        musicState.activeIdx = idx;
        updateMusicDOM(m);
        if (musicState.mode === "theater") playTheaterFrom(m, idx);
        else window.AudioEngine.speak(m.lines[idx].text, m.lang, { slow: musicState.slow });
      });
    });

    document.querySelectorAll("[data-play-from]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const idx = Number(btn.dataset.playFrom);
        musicState.activeIdx = idx;
        updateMusicDOM(m);
        if (musicState.mode === "theater") playTheaterFrom(m, idx);
        else window.AudioEngine.speak(m.lines[idx].text, m.lang, { slow: musicState.slow });
      });
    });

    // Save word directly to SRS deck
    document.querySelectorAll("[data-save-srs]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const [lIdx, vIdx] = btn.dataset.saveSrs.split("_").map(Number);
        const ln = m.lines[lIdx];
        const v = ln && ln.vocab[vIdx];
        if (!v) return;
        const res = window.SRS.addCustomWord(m.lang, {
          w: v.w, tr: v.tr, pron: v.pron, fa: v.fa, ex: ln.text, exFa: ln.fa
        }, m.title);
        updateChrome();
        window.showToast(res.existed ? `«${v.w}» قبلاً تو مرور هوشمندت هست!` : `🧠 «${v.w}» به مرور هوشمند اضافه شد! (+5 XP)`);
      });
    });

    // In-place Exam binding (never interrupts <audio>!)
    function bindExamButtons() {
      const box = document.getElementById("cinemaExamBox");
      if (!box) return;
      box.querySelectorAll("[data-mq-idx]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const qIdx = Number(btn.dataset.mqIdx);
          const val = btn.dataset.mqVal;
          const q = m.quiz[qIdx];
          musicState.examAnswers[qIdx] = val;
          if (val === q.answer) {
            window.AudioEngine.speak(val, m.lang);
            window.SRS.addXp(15);
            updateChrome();
            window.showToast("🎯 عالی! دقیقاً درسته (+15 XP)");
          } else {
            window.showToast("❌ اشتباه بود، جواب درست با رنگ سبز مشخص شد!");
          }
          refreshExamBox();
        });
      });

      box.querySelector("#retryExamBtn")?.addEventListener("click", () => {
        musicState.examAnswers = {};
        musicState.examSubmitted = false;
        refreshExamBox();
      });

      box.querySelector("#completeMediaBtn")?.addEventListener("click", () => {
        musicState.examSubmitted = true;
        window.SRS.markMediaCompleted(m.id);
        window.SRS.addXp(20);
        updateChrome();
        launchConfetti();
        window.showToast("🏆 ایول! امتحان این آهنگ ثبت شد (+80 XP)!");
        refreshExamBox();
      });
    }

    function refreshExamBox() {
      const box = document.getElementById("cinemaExamBox");
      if (!box) return;
      const isZh = m.lang === "zh";
      let examCorrect = 0;
      m.quiz.forEach((q, idx) => { if (musicState.examAnswers[idx] === q.answer) examCorrect += 1; });
      const examPct = m.quiz.length ? Math.round((examCorrect / m.quiz.length) * 100) : 100;
      const examGrade = examPct === 100 ? "S+" : examPct >= 75 ? "A" : examPct >= 50 ? "B" : "C";
      box.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
          <div>
            <span class="badge badge-b1">📝 امتحان نهایی این آهنگ</span>
            <h3 style="margin-top:6px;">آهنگ و عبارت‌ها رو یاد گرفتی؟ الان جاهای خالی رو پر کن! (+80 XP)</h3>
          </div>
          ${musicState.examSubmitted ? `<span class="badge badge-done" style="font-size:0.95rem; padding:6px 14px;">🏆 نمره: ${examGrade} (${examCorrect}/${m.quiz.length})</span>` : ""}
        </div>
        <div style="display:flex; flex-direction:column; gap:16px;">
          ${m.quiz.map((q, qIdx) => {
            const refLine = typeof q.lineIdx === "number" ? m.lines[q.lineIdx] : null;
            const chosen = musicState.examAnswers[qIdx];
            return `
              <div class="card-subtle">
                <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
                  <span class="badge">سوال ${qIdx + 1} • ✍️ جای خالی ترانه</span>
                  ${refLine ? `<button class="audio-btn" data-speak="${esc(refLine.text)}" data-speak-lang="${m.lang}">🔊 بشنو همین مصرع رو</button>` : ""}
                </div>
                <div class="${isZh ? "zh-font" : "ltr"}" style="font-size:1.18rem; font-weight:900; margin-bottom:6px;">${esc(q.prompt)}</div>
                <div style="font-size:0.84rem; color:var(--text-muted); margin-bottom:10px;">راهنما: <strong>${esc(q.hint)}</strong></div>
                <div class="quiz-options" style="margin-top:8px;">
                  ${q.options.map((opt) => {
                    let cls = "";
                    if (chosen) {
                      if (opt === q.answer) cls = "correct";
                      else if (opt === chosen && opt !== q.answer) cls = "wrong";
                    }
                    return `<button class="quiz-option ${isZh ? "zh-font" : "ltr"} ${cls}" data-mq-idx="${qIdx}" data-mq-val="${esc(opt)}">${esc(opt)}</button>`;
                  }).join("")}
                </div>
              </div>
            `;
          }).join("")}
        </div>
        <div style="margin-top:20px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <button class="btn btn-secondary btn-sm" id="retryExamBtn">🔄 شروع مجدد امتحان</button>
          <button class="btn btn-success btn-lg" id="completeMediaBtn">🏆 ثبت نمره و دریافت +80 XP</button>
        </div>
      `;
      bindExamButtons();
    }

    bindExamButtons();
  }

  // ==========================================================
  // VIEW 6: ARCADE & LISTENING GAMES
  // ==========================================================
  let matchState = null;
  let listenState = null;
  let toneState = null;

  function initSpeedMatch() {
    const days = getDays(activeLang);
    const pool = [];
    days.forEach((d) => d.words.forEach((w) => pool.push(w)));
    matchState = {
      running: false,
      timeLeft: 60,
      score: 0,
      combo: 0,
      pool: shuffle(pool),
      roundItems: [],
      leftSel: null,
      rightSel: null,
      matchedIds: []
    };
    nextMatchRound();
  }

  function nextMatchRound() {
    const items = shuffle(matchState.pool).slice(0, 5).map((w, idx) => ({ id: idx, w: w.w, tr: w.tr, fa: w.fa }));
    matchState.roundItems = items;
    matchState.leftList = shuffle(items);
    matchState.rightList = shuffle(items);
    matchState.matchedIds = [];
    matchState.leftSel = null;
    matchState.rightSel = null;
  }

  function initListeningGame() {
    const pool = [];
    getDays(activeLang).forEach((d) => d.words.forEach((w) => pool.push(w)));
    const target = pool[Math.floor(Math.random() * pool.length)];
    const distractors = shuffle(pool.filter((x) => x.w !== target.w)).slice(0, 3);
    listenState = {
      score: listenState ? listenState.score : 0,
      streak: listenState ? listenState.streak : 0,
      target,
      options: shuffle([target, ...distractors]),
      answered: false
    };
  }

  function initToneGame() {
    const all = [];
    window.REFERENCE_DATA.toneMinimalPairs.forEach((g) => g.items.forEach((it) => all.push(it)));
    const target = all[Math.floor(Math.random() * all.length)];
    toneState = {
      score: toneState ? toneState.score : 0,
      target,
      answered: false
    };
  }

  function renderArcade() {
    const isZh = activeLang === "zh";
    const st = window.SRS.getState();

    let gameHtml = "";
    if (arcadeTab === "match") {
      if (!matchState) initSpeedMatch();
      gameHtml = `
        <div class="card">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
            <div>
              <h3>⚡ بازی تطبیق سریع ۶۰ ثانیه‌ای (${activeLang === "ru" ? "روسی 🇷🇺" : "چینی 🇨🇳"})</h3>
              <p class="section-sub" style="font-size:0.84rem;">هر کلمه رو با معنی فارسیش جفت کن — روی هر کلمه بزنی تلفظش هم پخش می‌شه!</p>
            </div>
            <div style="display:flex; gap:10px; align-items:center;">
              <span class="badge">⏱️ <strong id="matchTimer">${matchState.timeLeft}</strong> ثانیه</span>
              <span class="badge badge-b1">امتیاز: <strong id="matchScore">${matchState.score}</strong></span>
              <span class="badge badge-done">کمبو: x${Math.max(1, matchState.combo)}</span>
            </div>
          </div>

          ${!matchState.running ? `
            <div style="text-align:center; padding:30px 10px;">
              <div style="font-size:2.6rem; margin-bottom:8px;">⚡</div>
              <p class="section-sub" style="margin-bottom:16px;">رکورد فعلی تو: <strong>${st.highScores.speedMatch || 0}</strong> امتیاز — آماده‌ای ۶۰ ثانیه بترکونی؟</p>
              <button class="btn btn-primary btn-lg" id="startMatchBtn">🚀 شروع راند ۶۰ ثانیه‌ای</button>
            </div>
          ` : `
            <div class="match-grid">
              <div class="match-col">
                ${matchState.leftList.map((it) => `
                  <button class="match-tile ${isZh ? "zh-font" : "ltr"} ${matchState.leftSel === it.id ? "selected" : ""} ${matchState.matchedIds.includes(it.id) ? "matched" : ""}" data-mleft="${it.id}">
                    ${esc(it.w)} <small style="display:block; color:var(--accent); font-weight:500;">${esc(it.tr)}</small>
                  </button>
                `).join("")}
              </div>
              <div class="match-col">
                ${matchState.rightList.map((it) => `
                  <button class="match-tile ${matchState.rightSel === it.id ? "selected" : ""} ${matchState.matchedIds.includes(it.id) ? "matched" : ""}" data-mright="${it.id}">
                    ${esc(it.fa)}
                  </button>
                `).join("")}
              </div>
            </div>
          `}
        </div>
      `;
    } else if (arcadeTab === "listen") {
      if (!listenState) initListeningGame();
      const t = listenState.target;
      gameHtml = `
        <div class="card quiz-box">
          <div style="display:flex; justify-content:space-between; margin-bottom:14px;">
            <span class="badge badge-b1">🎧 چالش شنیداری (${activeLang === "ru" ? "روسی 🇷🇺" : "چینی 🇨🇳"})</span>
            <span class="badge badge-done">امتیاز: ${listenState.score} | زنجیره: 🔥 ${listenState.streak}</span>
          </div>
          <div style="text-align:center; padding:18px 0;">
            <p class="section-sub" style="margin-bottom:14px;">فقط گوش بده (نوشته مخفیه!) و بگو معنی چی بود:</p>
            <button class="btn btn-primary btn-lg" data-speak="${esc(t.w)}" data-speak-lang="${activeLang}">🔊 پخش صدا</button>
            <button class="btn btn-secondary" style="margin-right:8px;" data-speak="${esc(t.w)}" data-speak-lang="${activeLang}" data-speak-slow="1">🐢 آهسته</button>
            ${listenState.answered ? `
              <div style="margin-top:14px; font-size:1.3rem; font-weight:900; color:var(--accent);" class="${isZh ? "zh-font" : "ltr"}">
                ${esc(t.w)} <span style="font-size:0.9rem; color:var(--text-muted);">(${esc(t.tr)})</span>
              </div>
            ` : ""}
          </div>
          <div class="quiz-options">
            ${listenState.options.map((opt, idx) => `
              <button class="quiz-option ${listenState.answered && opt.w === t.w ? "correct" : ""}" data-lopt="${idx}" ${listenState.answered ? "disabled" : ""}>${esc(opt.fa)}</button>
            `).join("")}
          </div>
          ${listenState.answered ? `<div style="text-align:center; margin-top:16px;"><button class="btn btn-primary" id="nextListenBtn">کلمه بعدی ←</button></div>` : ""}
        </div>
      `;
    } else if (arcadeTab === "tones") {
      if (!toneState) initToneGame();
      const t = toneState.target;
      gameHtml = `
        <div class="card quiz-box">
          <div style="display:flex; justify-content:space-between; margin-bottom:14px;">
            <span class="badge badge-zh">🇨🇳 آزمون گوش برای ۴ تن چینی</span>
            <span class="badge badge-done">امتیاز: ${toneState.score}</span>
          </div>
          <div style="text-align:center; padding:16px 0;">
            <p class="section-sub" style="margin-bottom:12px;">به لحن کلمه گوش بده و بگو تنِ چندمه (۱ صاف، ۲ بالارونده، ۳ پایین‌بالا، ۴ تیز پایین)!</p>
            <button class="btn btn-zh btn-lg" data-speak="${esc(t.w)}" data-speak-lang="zh">🔊 پخش کلمه چینی</button>
            <button class="btn btn-secondary" style="margin-right:8px;" data-speak="${esc(t.w)}" data-speak-lang="zh" data-speak-slow="1">🐢 آهسته</button>
            ${toneState.answered ? `
              <div style="margin-top:14px; font-size:1.35rem; font-weight:900; color:var(--zh-primary);">
                <span class="zh-font">${esc(t.w)}</span> (${esc(t.p)}) = ${esc(t.fa)} — تن ${t.tone}
              </div>
            ` : ""}
          </div>
          <div class="quiz-options">
            ${window.REFERENCE_DATA.chineseTones.map((tn) => `
              <button class="quiz-option ${toneState.answered && tn.num === t.tone ? "correct" : ""}" data-tone-pick="${tn.num}" ${toneState.answered ? "disabled" : ""}>
                ${tn.name} <div style="color:var(--zh-primary); font-size:0.85rem;">${tn.curve} (${tn.mark})</div>
              </button>
            `).join("")}
          </div>
          ${toneState.answered ? `<div style="text-align:center; margin-top:16px;"><button class="btn btn-zh" id="nextToneBtn">چالش بعدی ←</button></div>` : ""}
        </div>
      `;
    }

    return `
      <div class="section-header">
        <div>
          <h2 class="section-title">🎮 آرکِید بازی‌ها و تمرین شنیداری</h2>
          <p class="section-sub">تثبیت لغات و تقویت گوش بدون ذره‌ای حس خستگی!</p>
        </div>
        <div class="tabs-bar" style="margin:0;">
          <button class="tab-btn ${activeLang === "ru" ? "active" : ""}" data-arc-lang="ru">🇷🇺 روسی</button>
          <button class="tab-btn ${activeLang === "zh" ? "active" : ""}" data-arc-lang="zh">🇨🇳 چینی</button>
        </div>
      </div>

      <div class="tabs-bar">
        <button class="tab-btn ${arcadeTab === "match" ? "active" : ""}" data-atab="match">⚡ تطبیق سریع ۶۰ ثانیه‌ای</button>
        <button class="tab-btn ${arcadeTab === "listen" ? "active" : ""}" data-atab="listen">🎧 چالش شنیداری (بدون متن)</button>
        <button class="tab-btn ${arcadeTab === "tones" ? "active" : ""}" data-atab="tones">🎼 آزمون ۴ تن چینی</button>
      </div>

      ${gameHtml}
    `;
  }

  function bindArcade() {
    document.querySelectorAll("[data-arc-lang]").forEach((b) => {
      b.addEventListener("click", () => {
        cleanupRunningTasks();
        matchState = null;
        listenState = null;
        setActiveLang(b.dataset.arcLang);
      });
    });

    document.querySelectorAll("[data-atab]").forEach((b) => {
      b.addEventListener("click", () => {
        cleanupRunningTasks();
        arcadeTab = b.dataset.atab;
        matchState = null;
        listenState = null;
        toneState = null;
        render();
      });
    });

    if (arcadeTab === "match" && matchState) {
      document.getElementById("startMatchBtn")?.addEventListener("click", () => {
        initSpeedMatch();
        matchState.running = true;
        render();
        activeTimer = setInterval(() => {
          matchState.timeLeft -= 1;
          const tEl = document.getElementById("matchTimer");
          if (tEl) tEl.textContent = matchState.timeLeft;
          if (matchState.timeLeft <= 0) {
            cleanupRunningTasks();
            matchState.running = false;
            const isRecord = window.SRS.updateHighScore("speedMatch", matchState.score);
            window.SRS.addXp(Math.max(10, Math.round(matchState.score / 5)));
            updateChrome();
            if (isRecord) launchConfetti();
            window.showToast(`⏱️ وقت تموم شد! امتیازت: ${matchState.score}${isRecord ? " 🏆 رکورد جدید!" : ""}`);
            render();
          }
        }, 1000);
      });

      function tryPair() {
        if (matchState.leftSel === null || matchState.rightSel === null) return;
        if (matchState.leftSel === matchState.rightSel) {
          matchState.matchedIds.push(matchState.leftSel);
          matchState.combo += 1;
          matchState.score += 10 * Math.min(5, matchState.combo);
          matchState.leftSel = null;
          matchState.rightSel = null;
          if (matchState.matchedIds.length === matchState.roundItems.length) {
            nextMatchRound();
          }
          render();
        } else {
          matchState.combo = 0;
          matchState.leftSel = null;
          matchState.rightSel = null;
          window.showToast("اشتباه شد! دوباره امتحان کن");
          render();
        }
      }

      document.querySelectorAll("[data-mleft]").forEach((b) => {
        b.addEventListener("click", () => {
          const id = Number(b.dataset.mleft);
          const item = matchState.roundItems.find((x) => x.id === id);
          if (item) window.AudioEngine.speak(item.w, activeLang);
          matchState.leftSel = id;
          if (matchState.rightSel !== null) tryPair();
          else render();
        });
      });

      document.querySelectorAll("[data-mright]").forEach((b) => {
        b.addEventListener("click", () => {
          matchState.rightSel = Number(b.dataset.mright);
          if (matchState.leftSel !== null) tryPair();
          else render();
        });
      });
    }

    if (arcadeTab === "listen" && listenState) {
      if (!listenState.answered) {
        setTimeout(() => window.AudioEngine.speak(listenState.target.w, activeLang), 200);
      }
      document.querySelectorAll("[data-lopt]").forEach((b) => {
        b.addEventListener("click", () => {
          const opt = listenState.options[Number(b.dataset.lopt)];
          listenState.answered = true;
          if (opt.w === listenState.target.w) {
            listenState.score += 10;
            listenState.streak += 1;
            window.SRS.addXp(8);
            updateChrome();
            window.showToast("🎧 آفرین! گوشت داره تیز می‌شه (+8 XP)");
          } else {
            listenState.streak = 0;
            b.classList.add("wrong");
          }
          render();
        });
      });
      document.getElementById("nextListenBtn")?.addEventListener("click", () => {
        initListeningGame();
        render();
      });
    }

    if (arcadeTab === "tones" && toneState) {
      if (!toneState.answered) {
        setTimeout(() => window.AudioEngine.speak(toneState.target.w, "zh"), 200);
      }
      document.querySelectorAll("[data-tone-pick]").forEach((b) => {
        b.addEventListener("click", () => {
          const picked = Number(b.dataset.tonePick);
          toneState.answered = true;
          if (picked === toneState.target.tone) {
            toneState.score += 10;
            window.SRS.addXp(8);
            updateChrome();
            window.showToast("🎼 دقیقاً درست تشخیص دادی! (+8 XP)");
          } else {
            b.classList.add("wrong");
          }
          render();
        });
      });
      document.getElementById("nextToneBtn")?.addEventListener("click", () => {
        initToneGame();
        render();
      });
    }
  }

  // ==========================================================
  // VIEW 7: GRAMMAR ACADEMY, GRAMMAR EXAM, CYRILLIC & 4 TONES
  // ==========================================================
  function startGrammarExam(lang, level, customQuestions) {
    const pool = customQuestions || (window.GRAMMAR_QUIZ || []).filter((q) => {
      const langOk = lang === "all" || q.lang === lang;
      const lvlOk = level === "all" || q.level === level;
      return langOk && lvlOk;
    });
    const picked = shuffle(pool).slice(0, Math.min(10, pool.length));
    grammarExam = {
      lang,
      level,
      questions: picked,
      idx: 0,
      score: 0,
      answers: {},
      mistakes: [],
      finished: false
    };
  }

  function renderFoundations() {
    const R = window.REFERENCE_DATA;
    let content = "";

    if (foundationsTab === "grammar_lessons" || foundationsTab === "grammar") {
      const allLessons = window.GRAMMAR_LESSONS || [];
      const lessons = allLessons.filter((l) => {
        const langOk = grammarLangFilter === "all" || l.lang === grammarLangFilter;
        const lvlOk = grammarLevelFilter === "all" || l.level === grammarLevelFilter;
        return langOk && lvlOk;
      });

      content = `
        <div class="card" style="margin-bottom:18px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
          <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
            <span style="font-size:0.85rem; font-weight:800; color:var(--text-muted);">زبان:</span>
            <button class="chip-toggle ${grammarLangFilter === "all" ? "on" : ""}" data-glang="all">🌍 هر دو (${allLessons.length})</button>
            <button class="chip-toggle ${grammarLangFilter === "ru" ? "on" : ""}" data-glang="ru">🇷🇺 روسی</button>
            <button class="chip-toggle ${grammarLangFilter === "zh" ? "on" : ""}" data-glang="zh">🇨🇳 چینی</button>
            <span style="font-size:0.85rem; font-weight:800; color:var(--text-muted); margin-right:8px;">سطح:</span>
            <button class="chip-toggle ${grammarLevelFilter === "all" ? "on" : ""}" data-glvl="all">همه</button>
            <button class="chip-toggle ${grammarLevelFilter === "A1" ? "on" : ""}" data-glvl="A1">A1</button>
            <button class="chip-toggle ${grammarLevelFilter === "A2" ? "on" : ""}" data-glvl="A2">A2</button>
            <button class="chip-toggle ${grammarLevelFilter === "B1" ? "on" : ""}" data-glvl="B1">B1</button>
          </div>
          <button class="btn btn-success btn-sm" id="jumpGrammarExamBtn">📝 برو سر امتحان گرامر ←</button>
        </div>

        <div style="display:flex; flex-direction:column; gap:16px; margin-bottom:24px;">
          ${lessons.map((l) => {
            const isZh = l.lang === "zh";
            return `
              <div class="grammar-lesson-card ${l.lang}">
                <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
                  <div style="display:flex; gap:6px; align-items:center;">
                    <span class="badge ${isZh ? "badge-zh" : "badge-ru"}">${isZh ? "🇨🇳 گرامر چینی" : "🇷🇺 گرامر روسی"}</span>
                    <span class="badge badge-b1">${esc(l.level)}</span>
                  </div>
                  <button class="btn btn-secondary btn-sm" data-quick-gexam="${l.lang}_${l.level}">📝 امتحان همین سطح</button>
                </div>

                <h3 style="font-size:1.18rem; font-weight:900;">${esc(l.title)}</h3>
                <p style="color:#e2e8f0; font-size:0.93rem;">${esc(l.summary)}</p>

                <div class="grammar-formula-pill">⚡ فرمول طلایی: ${esc(l.formula)}</div>

                <div style="display:flex; flex-direction:column; gap:7px;">
                  ${l.rules.map((r, i) => `
                    <div class="card-subtle" style="display:flex; gap:8px; align-items:flex-start; font-size:0.88rem;">
                      <span class="badge">${i + 1}</span>
                      <span>${esc(r)}</span>
                    </div>
                  `).join("")}
                </div>

                <div class="grammar-mistake-box">⚠️ ${esc(l.mistake)}</div>

                <div>
                  <div style="font-size:0.82rem; font-weight:800; color:var(--accent); margin-bottom:8px;">🎧 مثال‌های کاربردی (کلیک کن تا تلفظش رو بشنوی):</div>
                  <div style="display:flex; flex-direction:column; gap:8px;">
                    ${l.examples.map((ex) => `
                      <div class="vocab-example">
                        <div>
                          <div class="${isZh ? "zh-font" : "ltr"}" style="font-weight:800; font-size:0.98rem;">${esc(ex.orig)}</div>
                          <div class="ltr" style="font-size:0.78rem; color:var(--accent);">${esc(ex.tr)}</div>
                          <div style="font-size:0.84rem; color:#fde68a;">${esc(ex.fa)}</div>
                        </div>
                        <div style="display:flex; gap:5px; flex-shrink:0;">
                          <button class="audio-btn" data-speak="${esc(ex.orig)}" data-speak-lang="${l.lang}">🔊</button>
                          <button class="audio-btn slow" data-speak="${esc(ex.orig)}" data-speak-lang="${l.lang}" data-speak-slow="1">🐢</button>
                        </div>
                      </div>
                    `).join("")}
                  </div>
                </div>
              </div>
            `;
          }).join("")}
        </div>

        <div class="card" style="margin-bottom:18px;">
          <h3 style="margin-bottom:6px;">🇷🇺 جدول خلاصه یک‌صفحه‌ای ۶ پادژ روسی</h3>
          <div style="overflow-x:auto;">
            <table class="grammar-table">
              <thead><tr><th>پادژ</th><th>سوالش</th><th>کاربرد اصلی</th><th>مثال صوتی</th></tr></thead>
              <tbody>
                ${R.russianCases.map((c) => `
                  <tr>
                    <td><strong>${esc(c.name)}</strong></td>
                    <td>${esc(c.q)}</td>
                    <td>${esc(c.use)}</td>
                    <td><button class="audio-btn" data-speak="${esc(c.ex.split("(")[0].trim())}" data-speak-lang="ru">🔊 ${esc(c.ex)}</button></td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <h3 style="margin-bottom:6px;">🇨🇳 جدول خلاصه یک‌صفحه‌ای گرامر B1 چینی</h3>
          <div style="overflow-x:auto;">
            <table class="grammar-table">
              <thead><tr><th>قانون</th><th>فرمول طلایی</th><th>مثال صوتی</th></tr></thead>
              <tbody>
                ${R.chineseCheatSheet.map((c) => `
                  <tr>
                    <td><strong>${esc(c.rule)}</strong></td>
                    <td style="color:var(--zh-primary); font-weight:700;">${esc(c.formula)}</td>
                    <td><button class="audio-btn" data-speak="${esc(c.ex.split("(")[0].trim())}" data-speak-lang="zh">🔊 <span class="zh-font">${esc(c.ex)}</span></button></td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </div>
      `;
    } else if (foundationsTab === "grammar_exam") {
      if (!grammarExam) startGrammarExam(grammarLangFilter, grammarLevelFilter);
      const ex = grammarExam;
      const total = ex.questions.length;

      let examBody = "";
      if (total === 0) {
        examBody = `
          <div class="card quiz-box" style="text-align:center; padding:30px;">
            <p class="section-sub">سوالی برای این فیلتر پیدا نشد! فیلتر را روی «همه» بگذار.</p>
            <button class="btn btn-primary" style="margin-top:12px;" id="gExamResetAllBtn">شروع امتحان کل گرامر</button>
          </div>
        `;
      } else if (ex.finished) {
        const pct = Math.round((ex.score / total) * 100);
        const grade = pct >= 90 ? "S+" : pct >= 75 ? "A" : pct >= 55 ? "B" : "C";
        examBody = `
          <div class="card quiz-box" style="text-align:center; padding:32px;">
            <div style="font-size:3rem;">${pct >= 75 ? "🏆" : "💪"}</div>
            <h3 style="margin:10px 0;">کارنامه امتحان گرامر محدثه!</h3>
            <div style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap; margin:14px 0;">
              <span class="badge badge-done" style="font-size:1.05rem; padding:6px 16px;">نمره: ${grade} (${pct}%)</span>
              <span class="badge badge-b1" style="font-size:1.05rem; padding:6px 16px;">پاسخ درست: ${ex.score} از ${total}</span>
            </div>
            <p class="section-sub" style="margin-bottom:20px;">
              ${ex.mistakes.length === 0 ? "فوق‌العاده بود محدثه! همه سوالات گرامر رو بدون یک اشتباه زدی!" : `${ex.mistakes.length} تا سوال اشتباه داشتی — می‌تونی همین الان فقط همون اشتباه‌ها رو دوباره بزنی تا کامل تو ذهنت بشینه!`}
            </p>
            <div style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap;">
              ${ex.mistakes.length > 0 ? `<button class="btn btn-primary btn-lg" id="gExamRetryMistakesBtn">🔁 تمرین فقط اشتباه‌ها (${ex.mistakes.length} سوال)</button>` : ""}
              <button class="btn btn-success" id="gExamNewBtn">🎲 امتحان جدید با سوالات تصادفی</button>
              <button class="btn btn-secondary" id="gExamBackLessonsBtn">📚 برگشت به آموزش گرامر</button>
            </div>
          </div>
        `;
      } else {
        const q = ex.questions[ex.idx];
        const chosen = ex.answers[ex.idx];
        const isZh = q.lang === "zh";
        const pct = Math.round((ex.idx / total) * 100);
        examBody = `
          <div class="card quiz-box">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
              <div style="display:flex; gap:6px; align-items:center;">
                <span class="badge ${isZh ? "badge-zh" : "badge-ru"}">${isZh ? "🇨🇳 چینی" : "🇷🇺 روسی"}</span>
                <span class="badge badge-b1">${esc(q.level)} • ${esc(q.topic)}</span>
              </div>
              <span class="badge">سوال ${ex.idx + 1} از ${total} • امتیاز: ${ex.score}</span>
            </div>

            <div class="progress-bar small" style="margin-bottom:18px;"><div class="progress-fill" style="width:${pct}%"></div></div>

            <div class="${isZh ? "zh-font" : "ltr"}" style="font-size:1.35rem; font-weight:900; text-align:center; color:#fff; margin-bottom:8px; line-height:1.5;">${esc(q.prompt)}</div>
            <p style="text-align:center; color:#fde68a; font-size:0.92rem; margin-bottom:16px;">💡 راهنما: ${esc(q.faHint)}</p>

            <div class="quiz-options">
              ${q.options.map((opt) => {
                let cls = "";
                if (chosen) {
                  if (opt === q.answer) cls = "correct";
                  else if (opt === chosen && opt !== q.answer) cls = "wrong";
                }
                return `<button class="quiz-option ${isZh ? "zh-font" : "ltr"} ${cls}" data-gexam-opt="${esc(opt)}" ${chosen ? "disabled" : ""}>${esc(opt)}</button>`;
              }).join("")}
            </div>

            ${chosen ? `
              <div class="grammar-explain-box" style="${chosen === q.answer ? "" : "background:rgba(244,63,94,0.12); border-color:rgba(244,63,94,0.35); color:#fecdd3;"}">
                <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:6px;">
                  <strong>${chosen === q.answer ? "✅ دقیقاً درسته! (+15 XP)" : `❌ جواب درست: ${esc(q.answer)}`}</strong>
                  <button class="audio-btn" data-speak="${esc(q.fullSentence)}" data-speak-lang="${q.lang}">🔊 بشنو جمله کامل</button>
                </div>
                <div>💡 ${esc(q.explain)}</div>
              </div>
              <div style="text-align:center; margin-top:16px;">
                <button class="btn btn-primary btn-lg" id="gExamNextBtn">${ex.idx + 1 < total ? "سوال بعدی ←" : "مشاهده کارنامه و دریافت جایزه 🏆"}</button>
              </div>
            ` : ""}
          </div>
        `;
      }

      content = `
        <div class="card" style="margin-bottom:18px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
            <span style="font-size:0.84rem; font-weight:800; color:var(--text-muted);">امتحان برای:</span>
            <button class="chip-toggle ${ex.lang === "all" ? "on" : ""}" data-gelang="all">🌍 مخلوط روسی + چینی</button>
            <button class="chip-toggle ${ex.lang === "ru" ? "on" : ""}" data-gelang="ru">🇷🇺 فقط روسی</button>
            <button class="chip-toggle ${ex.lang === "zh" ? "on" : ""}" data-gelang="zh">🇨🇳 فقط چینی</button>
            <span style="font-size:0.84rem; font-weight:800; color:var(--text-muted); margin-right:6px;">سطح:</span>
            <button class="chip-toggle ${ex.level === "all" ? "on" : ""}" data-gelvl="all">همه</button>
            <button class="chip-toggle ${ex.level === "A1" ? "on" : ""}" data-gelvl="A1">A1</button>
            <button class="chip-toggle ${ex.level === "A2" ? "on" : ""}" data-gelvl="A2">A2</button>
            <button class="chip-toggle ${ex.level === "B1" ? "on" : ""}" data-gelvl="B1">B1</button>
          </div>
          <button class="btn btn-secondary btn-sm" id="gExamShuffleBtn">🎲 آزمون جدید</button>
        </div>
        ${examBody}
      `;
    } else if (foundationsTab === "cyrillic") {
      const groups = [R.cyrillic.easy, R.cyrillic.traps, R.cyrillic.cool];
      content = groups.map((g) => `
        <div class="card" style="margin-bottom:18px;">
          <h3 style="margin-bottom:4px;">${esc(g.title)}</h3>
          <p class="section-sub" style="margin-bottom:14px; font-size:0.86rem;">${esc(g.desc)}</p>
          <div class="alpha-grid">
            ${g.letters.map((l) => `
              <div class="alpha-tile" data-speak="${esc(l.ex)}" data-speak-lang="ru" title="کلیک کن تا مثال روسیش پخش بشه!">
                <div class="alpha-big ltr">${esc(l.ch)}</div>
                <div class="alpha-sound">${esc(l.sound)}</div>
                <div class="ltr" style="font-size:0.82rem; font-weight:700; margin:3px 0;">🔊 ${esc(l.ex)}</div>
                <div class="alpha-hint">${esc(l.hint)}</div>
              </div>
            `).join("")}
          </div>
        </div>
      `).join("");
    } else if (foundationsTab === "tones") {
      content = `
        <div class="card" style="margin-bottom:18px;">
          <h3 style="margin-bottom:6px;">🎼 ۴ تن صوتی چینی (روی هر کارت کلیک کن تا بشنوی!)</h3>
          <p class="section-sub" style="margin-bottom:14px; font-size:0.86rem;">در چینی لحن صدا معنی کلمه رو عوض می‌کنه — این ۴ تا رو گوش بده، خیلی باحاله!</p>
          <div class="grid-2">
            ${R.chineseTones.map((t) => `
              <div class="tone-card" data-speak="${esc(t.sample)}" data-speak-lang="zh">
                <div style="font-size:1.3rem; color:var(--zh-primary); letter-spacing:2px;">${t.curve}</div>
                <h4 style="margin:6px 0;">${esc(t.name)}</h4>
                <div class="zh-font" style="font-size:2rem; font-weight:900;">${esc(t.sample)} <span style="font-size:1.1rem; color:var(--zh-primary);">(${esc(t.pinyin)})</span></div>
                <div style="color:#fde68a; font-weight:700; margin:4px 0;">معنی: ${esc(t.fa)} 🔊</div>
                <p style="font-size:0.82rem; color:var(--text-muted);">${esc(t.desc)}</p>
              </div>
            `).join("")}
          </div>
        </div>

        <div class="card" style="margin-bottom:18px;">
          <h3 style="margin-bottom:10px;">🎧 مقایسه شنیداری کلمات هم‌آوا (کلیک کن و فرقشونو بشنو)</h3>
          <div style="display:flex; flex-direction:column; gap:12px;">
            ${R.toneMinimalPairs.map((grp) => `
              <div class="card-subtle">
                <strong style="display:block; margin-bottom:8px; color:var(--zh-primary);">${esc(grp.group)}</strong>
                <div style="display:flex; flex-wrap:wrap; gap:8px;">
                  ${grp.items.map((it) => `
                    <button class="btn btn-secondary btn-sm" data-speak="${esc(it.w)}" data-speak-lang="zh">
                      🔊 <span class="zh-font" style="font-size:1.1rem;">${esc(it.w)}</span> (${esc(it.p)}) = ${esc(it.fa)} [تن ${it.tone}]
                    </button>
                  `).join("")}
                </div>
              </div>
            `).join("")}
          </div>
        </div>

        <div class="card">
          <h3 style="margin-bottom:6px;">🧩 ۱۲ رادیکال طلایی کاراکترهای چینی (کدگشایی حروف!)</h3>
          <p class="section-sub" style="margin-bottom:14px; font-size:0.86rem;">کاراکترهای چینی نقاشی‌های منطقی هستن! این ۱۲ تکه رو بشناسی، معنی صدها کلمه رو حدس می‌زنی:</p>
          <div class="grid-3">
            ${R.radicals.map((rad) => `
              <div class="card-subtle">
                <div style="display:flex; justify-content:space-between; align-items:center;">
                  <span class="zh-font" style="font-size:1.5rem; font-weight:900; color:var(--zh-primary);">${esc(rad.ch)}</span>
                  <span class="badge badge-zh">${esc(rad.fa)} (${esc(rad.p)})</span>
                </div>
                <p style="font-size:0.82rem; color:var(--text-muted); margin-top:6px;">${esc(rad.story)}</p>
              </div>
            `).join("")}
          </div>
        </div>
      `;
    }

    return `
      <div class="section-header">
        <div>
          <h2 class="section-title">📚 آکادمی گرامر، امتحان گرامر و الفبا</h2>
          <p class="section-sub">آموزش قدم‌به‌قدم گرامر روسی و چینی تا B1 + امتحان تعاملی با توضیح فارسی + الفبا و ۴ تن صوتی!</p>
        </div>
      </div>

      <div class="tabs-bar">
        <button class="tab-btn ${(foundationsTab === "grammar_lessons" || foundationsTab === "grammar") ? "active" : ""}" data-ftab="grammar_lessons">📚 آموزش کامل گرامر (۱۴ درس)</button>
        <button class="tab-btn ${foundationsTab === "grammar_exam" ? "active" : ""}" data-ftab="grammar_exam">📝 امتحان گرامر (۲۸ سوال)</button>
        <button class="tab-btn ${foundationsTab === "cyrillic" ? "active" : ""}" data-ftab="cyrillic">🇷🇺 الفبای سیریلیک (۳۳ حرف)</button>
        <button class="tab-btn ${foundationsTab === "tones" ? "active" : ""}" data-ftab="tones">🇨🇳 ۴ تن و رادیکال‌ها</button>
      </div>

      ${content}
    `;
  }

  function bindFoundations() {
    document.querySelectorAll("[data-ftab]").forEach((b) => {
      b.addEventListener("click", () => {
        foundationsTab = b.dataset.ftab;
        render();
      });
    });

    // Grammar Lessons filters
    document.querySelectorAll("[data-glang]").forEach((b) => {
      b.addEventListener("click", () => {
        grammarLangFilter = b.dataset.glang;
        render();
      });
    });
    document.querySelectorAll("[data-glvl]").forEach((b) => {
      b.addEventListener("click", () => {
        grammarLevelFilter = b.dataset.glvl;
        render();
      });
    });
    document.getElementById("jumpGrammarExamBtn")?.addEventListener("click", () => {
      foundationsTab = "grammar_exam";
      startGrammarExam(grammarLangFilter, grammarLevelFilter);
      render();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
    document.querySelectorAll("[data-quick-gexam]").forEach((b) => {
      b.addEventListener("click", () => {
        const [lng, lvl] = b.dataset.quickGexam.split("_");
        foundationsTab = "grammar_exam";
        startGrammarExam(lng, lvl);
        render();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    });

    // Grammar Exam bindings
    document.querySelectorAll("[data-gelang]").forEach((b) => {
      b.addEventListener("click", () => {
        const lvl = grammarExam ? grammarExam.level : "all";
        startGrammarExam(b.dataset.gelang, lvl);
        render();
      });
    });
    document.querySelectorAll("[data-gelvl]").forEach((b) => {
      b.addEventListener("click", () => {
        const lng = grammarExam ? grammarExam.lang : "all";
        startGrammarExam(lng, b.dataset.gelvl);
        render();
      });
    });
    document.getElementById("gExamShuffleBtn")?.addEventListener("click", () => {
      startGrammarExam(grammarExam ? grammarExam.lang : "all", grammarExam ? grammarExam.level : "all");
      render();
    });
    document.getElementById("gExamResetAllBtn")?.addEventListener("click", () => {
      startGrammarExam("all", "all");
      render();
    });
    document.getElementById("gExamNewBtn")?.addEventListener("click", () => {
      startGrammarExam(grammarExam.lang, grammarExam.level);
      render();
    });
    document.getElementById("gExamBackLessonsBtn")?.addEventListener("click", () => {
      foundationsTab = "grammar_lessons";
      render();
    });
    document.getElementById("gExamRetryMistakesBtn")?.addEventListener("click", () => {
      if (grammarExam && grammarExam.mistakes.length) {
        startGrammarExam(grammarExam.lang, grammarExam.level, grammarExam.mistakes);
        render();
      }
    });

    document.querySelectorAll("[data-gexam-opt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!grammarExam || grammarExam.answers[grammarExam.idx]) return;
        const val = btn.dataset.gexamOpt;
        const q = grammarExam.questions[grammarExam.idx];
        grammarExam.answers[grammarExam.idx] = val;
        if (val === q.answer) {
          grammarExam.score += 1;
          window.SRS.addXp(15);
          updateChrome();
          window.AudioEngine.speak(q.fullSentence, q.lang);
        } else {
          grammarExam.mistakes.push(q);
        }
        render();
      });
    });

    document.getElementById("gExamNextBtn")?.addEventListener("click", () => {
      if (!grammarExam) return;
      if (grammarExam.idx + 1 < grammarExam.questions.length) {
        grammarExam.idx += 1;
      } else {
        grammarExam.finished = true;
        window.SRS.addXp(50);
        updateChrome();
        launchConfetti();
        window.showToast("🏆 آفرین محدثه! امتحان گرامر تموم شد (+50 XP)!");
      }
      render();
    });
  }

  // ==========================================================
  // VIEW 9: MY VOCABULARY BANK & HARD WORDS VAULT (RU + ZH)
  // ==========================================================
  function getVocabItems(scope, langFilter, query) {
    const items = [];
    const seenIds = new Set();
    const st = window.SRS.getState();

    // Helper to push a normalized item
    const pushItem = (id, lang, day, source, wObj) => {
      if (!wObj || seenIds.has(id)) return;
      seenIds.add(id);
      items.push({
        id,
        lang,
        day,
        source,
        w: wObj.w || "",
        tr: wObj.tr || "",
        pron: wObj.pron || "",
        fa: wObj.fa || "",
        ex: wObj.ex || "",
        exFa: wObj.exFa || "",
        isHard: window.SRS.isHardWord(id),
        enrolled: Boolean(st.cards[id])
      });
    };

    if (scope === "learned") {
      Object.values(st.cards).forEach((c) => {
        const w = lookupCardWord(c);
        if (w) pushItem(c.id, c.lang, c.day, c.source || `روز ${c.day}`, w);
      });
    } else if (scope === "hard") {
      window.SRS.getHardWords("all").forEach((id) => {
        const card = st.cards[id];
        if (card) {
          const w = lookupCardWord(card);
          if (w) pushItem(card.id, card.lang, card.day, card.source || `روز ${card.day}`, w);
        } else {
          const m = id.match(/^(ru|zh)_d(\d+)_w(\d+)$/);
          if (m) {
            const dObj = getDayObj(m[1], Number(m[2]));
            const w = dObj && dObj.words[Number(m[3])];
            if (w) pushItem(id, m[1], Number(m[2]), `روز ${m[2]}`, w);
          }
        }
      });
    } else {
      // all_course: all 30 days RU + all 30 days ZH + any custom song words
      ["ru", "zh"].forEach((lng) => {
        getDays(lng).forEach((d) => {
          d.words.forEach((w, idx) => {
            pushItem(`${lng}_d${d.day}_w${idx}`, lng, d.day, `روز ${d.day}`, w);
          });
        });
      });
      Object.values(st.cards).forEach((c) => {
        if (c.customWord) pushItem(c.id, c.lang, 0, c.source || "موزیک و ترانه", c.customWord);
      });
    }

    const q = (query || "").trim().toLowerCase();
    return items.filter((it) => {
      if (langFilter !== "all" && it.lang !== langFilter) return false;
      if (!q) return true;
      return (
        it.w.toLowerCase().includes(q) ||
        it.tr.toLowerCase().includes(q) ||
        it.pron.toLowerCase().includes(q) ||
        it.fa.toLowerCase().includes(q)
      );
    });
  }

  function renderVocabCardsHTML(items) {
    if (!items.length) {
      if (vocabScope === "learned") {
        return `
          <div class="card" style="text-align:center; padding:32px;">
            <div style="font-size:2.6rem; margin-bottom:8px;">📖</div>
            <h3>هنوز کلمه‌ای وارد لیست یادگرفته‌شده‌ها نشده!</h3>
            <p class="section-sub" style="margin:8px 0 16px;">هر روزی رو باز کنی، کلماتش خودکار اینجا ذخیره می‌شن — یا می‌تونی کل ۴۸۰ کلمه دوره رو الان ببینی و سخت‌ها رو تیک بزنی!</p>
            <div style="display:flex; justify-content:center; gap:8px; flex-wrap:wrap;">
              <button class="btn btn-primary" id="vocabSeedDay1Btn">⚡ وارد کردن کلمات روز ۱ (روسی + چینی)</button>
              <button class="btn btn-secondary" id="vocabJumpAllCourseBtn">🌍 مشاهده کل ۴۸۰ کلمه دوره</button>
            </div>
          </div>
        `;
      }
      if (vocabScope === "hard") {
        return `
          <div class="card" style="text-align:center; padding:32px;">
            <div style="font-size:2.6rem; margin-bottom:8px;">⚠️</div>
            <h3>هنوز هیچ کلمه‌ای رو به عنوان «سخت» تیک نزدی!</h3>
            <p class="section-sub" style="margin:8px 0 16px;">توی درس‌ها، مرور هوشمند یا لیست کلمات، هر کلمه‌ای برات سخت بود روی دکمه <strong>«⬜ سخته»</strong> بزن تا اینجا جداگانه جمع بشه!</p>
            <button class="btn btn-primary" id="vocabJumpAllCourseBtn">🌍 برو توی لیست کلمات و سخت‌ها رو تیک بزن</button>
          </div>
        `;
      }
      return `<div class="card" style="text-align:center; padding:26px;"><p class="section-sub">هیچ کلمه‌ای با این جستجو پیدا نشد.</p></div>`;
    }

    return `
      <div class="grid-2">
        ${items.map((it) => {
          const isZh = it.lang === "zh";
          return `
            <div class="vocab-bank-card ${it.isHard ? "hard-marked" : ""}">
              <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
                  <span class="badge ${isZh ? "badge-zh" : "badge-ru"}">${isZh ? "🇨🇳 چینی" : "🇷🇺 روسی"}</span>
                  <span class="badge">${esc(it.source)}</span>
                </div>
                <button class="hard-check-btn ${it.isHard ? "is-hard" : ""}" data-toggle-hard="${esc(it.id)}" title="تیک بزن تا در لیست کلمات سخت ذخیره شه">
                  ${it.isHard ? "☑️ ذخیره در سخت‌ها" : "⬜ سخته"}
                </button>
              </div>

              <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; margin-top:2px;">
                <div>
                  <div class="${isZh ? "zh-font" : "ltr"}" style="font-size:1.35rem; font-weight:900; color:#fff;">${esc(it.w)}</div>
                  <div class="ltr" style="font-size:0.84rem; color:var(--accent); font-weight:700;">${esc(it.tr)} ${it.pron ? `<span style="color:var(--text-muted);">• ${esc(it.pron)}</span>` : ""}</div>
                </div>
                <div style="display:flex; gap:5px; flex-shrink:0;">
                  <button class="audio-btn" data-speak="${esc(it.w)}" data-speak-lang="${it.lang}">🔊</button>
                  <button class="audio-btn slow" data-speak="${esc(it.w)}" data-speak-lang="${it.lang}" data-speak-slow="1">🐢</button>
                </div>
              </div>

              <div style="font-size:1rem; font-weight:800; color:#fde68a;">✨ ${esc(it.fa)}</div>
              ${it.ex ? `
                <div style="font-size:0.82rem; color:var(--text-muted); border-top:1px solid var(--border); padding-top:6px; display:flex; justify-content:space-between; align-items:center; gap:8px;">
                  <span><strong class="${isZh ? "zh-font" : "ltr"}" style="color:#e2e8f0;">${esc(it.ex)}</strong> — ${esc(it.exFa)}</span>
                  <button class="audio-btn" data-speak="${esc(it.ex)}" data-speak-lang="${it.lang}" style="padding:3px 7px; font-size:0.74rem;">🔊</button>
                </div>
              ` : ""}
            </div>
          `;
        }).join("")}
      </div>
    `;
  }

  function renderVocab() {
    const enrolledAll = window.SRS.getAllEnrolledCards("all");
    const enrolledRu = window.SRS.getAllEnrolledCards("ru").length;
    const enrolledZh = window.SRS.getAllEnrolledCards("zh").length;
    const hardAll = window.SRS.getHardWords("all").length;
    const items = getVocabItems(vocabScope, vocabLang, vocabQuery);

    return `
      <div class="section-header">
        <div>
          <h2 class="section-title">📖 دفترچه کل کلمات من و «کلمات سخت»</h2>
          <p class="section-sub">همه کلمات روسی و چینی که تا الان یاد گرفتی یکجا ببین، روی سخت‌ها تیک بزن تا جدا ذخیره بشن و مرورشون کنی!</p>
        </div>
      </div>

      <div class="grid-3" style="margin-bottom:18px;">
        <div class="card-subtle" style="text-align:center;">
          <div style="font-size:1.5rem; font-weight:900; color:var(--accent);">${enrolledAll.length}</div>
          <div style="font-size:0.82rem; color:var(--text-muted);">کلمه یادگرفته‌شده (🇷🇺 ${enrolledRu} + 🇨🇳 ${enrolledZh})</div>
        </div>
        <div class="card-subtle" style="text-align:center; border-color:rgba(244,63,94,0.35);">
          <div style="font-size:1.5rem; font-weight:900; color:#fda4af;" id="vocabHardCountStat">${hardAll}</div>
          <div style="font-size:0.82rem; color:var(--text-muted);">⚠️ کلمات سخت تیک‌خورده</div>
        </div>
        <div class="card-subtle" style="text-align:center;">
          <div style="font-size:1.5rem; font-weight:900; color:#fde68a;">${window.RUSSIAN_DAYS.length * 8 + window.CHINESE_DAYS.length * 8}</div>
          <div style="font-size:0.82rem; color:var(--text-muted);">کل کلمات دوره ۳۰ روزه</div>
        </div>
      </div>

      <div class="tabs-bar">
        <button class="tab-btn ${vocabScope === "learned" ? "active" : ""}" data-vscope="learned">📚 یادگرفته‌شده تا الان (${enrolledAll.length})</button>
        <button class="tab-btn ${vocabScope === "hard" ? "active" : ""}" data-vscope="hard">⚠️ کلمات سخت من (${hardAll})</button>
        <button class="tab-btn ${vocabScope === "all_course" ? "active" : ""}" data-vscope="all_course">🌍 کل کلمات دوره (480+)</button>
      </div>

      <div class="card" style="margin-bottom:18px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
        <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
          <button class="chip-toggle ${vocabLang === "all" ? "on" : ""}" data-vlang="all">🌍 روسی + چینی</button>
          <button class="chip-toggle ${vocabLang === "ru" ? "on" : ""}" data-vlang="ru">🇷🇺 فقط روسی</button>
          <button class="chip-toggle ${vocabLang === "zh" ? "on" : ""}" data-vlang="zh">🇨🇳 فقط چینی</button>
        </div>

        <input type="text" id="vocabSearchInput" class="yt-paste-input" style="max-width:290px;" placeholder="🔍 جستجو در کلمات (فارسی، روسی، چینی)..." value="${esc(vocabQuery)}" />

        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          ${hardAll > 0 ? `<button class="btn btn-primary btn-sm" id="drillHardSrsBtn">🧠 مرور فلش‌کارتی فقط سخت‌ها (${hardAll})</button>` : ""}
          <button class="btn btn-secondary btn-sm" id="speakVocabListBtn">🔊 پخش صوتی این لیست</button>
        </div>
      </div>

      <div id="vocabListBox">
        ${renderVocabCardsHTML(items)}
      </div>
    `;
  }

  function bindVocab() {
    document.querySelectorAll("[data-vscope]").forEach((b) => {
      b.addEventListener("click", () => {
        vocabScope = b.dataset.vscope;
        render();
      });
    });

    document.querySelectorAll("[data-vlang]").forEach((b) => {
      b.addEventListener("click", () => {
        vocabLang = b.dataset.vlang;
        render();
      });
    });

    document.getElementById("vocabSearchInput")?.addEventListener("input", (e) => {
      vocabQuery = e.target.value;
      const box = document.getElementById("vocabListBox");
      if (box) {
        box.innerHTML = renderVocabCardsHTML(getVocabItems(vocabScope, vocabLang, vocabQuery));
        bindVocabEmptyBtns();
      }
    });

    document.getElementById("drillHardSrsBtn")?.addEventListener("click", () => {
      // Ensure every ticked hard word exists in SRS cards
      window.SRS.getHardWords("all").forEach((id) => {
        const m = id.match(/^(ru|zh)_d(\d+)_w(\d+)$/);
        if (m) window.SRS.ensureCard(id, m[1], Number(m[2]));
      });
      srsRevealed = false;
      navigate("srs", { srsFilter: "hard" });
    });

    document.getElementById("speakVocabListBtn")?.addEventListener("click", () => {
      cleanupRunningTasks();
      const items = getVocabItems(vocabScope, vocabLang, vocabQuery).slice(0, 20);
      if (!items.length) {
        window.showToast("کلمه‌ای در این لیست نیست!");
        return;
      }
      window.showToast(`🔊 پخش صوتی ${items.length} کلمه اول لیست...`);
      let idx = 0;
      let stopped = false;
      stopAudioSeq = () => { stopped = true; window.AudioEngine.stop(); };
      function nextWord() {
        if (stopped || idx >= items.length) return;
        const it = items[idx++];
        window.AudioEngine.speak(it.w, it.lang, {
          onEnd: () => { if (!stopped) setTimeout(nextWord, 450); },
          onError: () => { if (!stopped) setTimeout(nextWord, 450); }
        });
      }
      nextWord();
    });

    function bindVocabEmptyBtns() {
      document.getElementById("vocabSeedDay1Btn")?.addEventListener("click", () => {
        window.SRS.enrollDayWords("ru", getDayObj("ru", 1));
        window.SRS.enrollDayWords("zh", getDayObj("zh", 1));
        updateChrome();
        window.showToast("✅ کلمات روز ۱ روسی و چینی اضافه شد!");
        render();
      });
      document.getElementById("vocabJumpAllCourseBtn")?.addEventListener("click", () => {
        vocabScope = "all_course";
        render();
      });
    }
    bindVocabEmptyBtns();
  }

  // ==========================================================
  // VIEW 10: STREET SLANG & PROFANITY GUIDE (RU + ZH)
  // ==========================================================
  function initSlangQuiz(langFilter) {
    const pool = (window.SLANG_LAB || []).filter((s) => langFilter === "all" || s.lang === langFilter);
    if (pool.length < 4) { slangQuiz = null; return; }
    const target = pool[Math.floor(Math.random() * pool.length)];
    const distractors = shuffle(pool.filter((x) => x.id !== target.id)).slice(0, 3);
    slangQuiz = {
      target,
      options: shuffle([target, ...distractors]),
      answered: false,
      pickedId: null,
      score: slangQuiz ? slangQuiz.score : 0
    };
  }

  function renderSlang() {
    const all = window.SLANG_LAB || [];
    const items = all.filter((s) => {
      const langOk = slangLangFilter === "all" || s.lang === slangLangFilter;
      const lvlOk = slangLevelFilter === "all" || s.level === slangLevelFilter;
      return langOk && lvlOk;
    });

    if (!slangQuiz) initSlangQuiz(slangLangFilter);

    const levelColor = (lvl) =>
      lvl === "heavy"
        ? "background:rgba(244,63,94,0.2); border:1px solid rgba(244,63,94,0.45); color:#fecdd3;"
        : lvl === "medium"
        ? "background:rgba(245,158,11,0.18); border:1px solid rgba(245,158,11,0.4); color:#fde68a;"
        : "background:rgba(34,197,94,0.16); border:1px solid rgba(34,197,94,0.38); color:#bbf7d0;";

    return `
      <div class="section-header">
        <div>
          <h2 class="section-title">🔥 اسلنگ و فحش‌های خیابانی (روسی و چینی)</h2>
          <p class="section-sub">فقط برای یادگیری واقعی و فهمیدن زبان خیابانی، فیلم‌ها و چت‌ها! درجه شدت هر کلمه (🟢 خفیف تا 🔴 سنگین) مشخصه تا بدونی کجا نگی!</p>
        </div>
      </div>

      <div class="card" style="margin-bottom:18px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
        <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
          <span style="font-size:0.84rem; font-weight:800; color:var(--text-muted);">زبان:</span>
          <button class="chip-toggle ${slangLangFilter === "all" ? "on" : ""}" data-slang-lang="all">🌍 هر دو (${all.length})</button>
          <button class="chip-toggle ${slangLangFilter === "ru" ? "on" : ""}" data-slang-lang="ru">🇷🇺 روسی (۱۲)</button>
          <button class="chip-toggle ${slangLangFilter === "zh" ? "on" : ""}" data-slang-lang="zh">🇨🇳 چینی (۱۲)</button>
        </div>

        <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
          <span style="font-size:0.84rem; font-weight:800; color:var(--text-muted);">درجه شدت:</span>
          <button class="chip-toggle ${slangLevelFilter === "all" ? "on" : ""}" data-slang-lvl="all">همه</button>
          <button class="chip-toggle ${slangLevelFilter === "mild" ? "on" : ""}" data-slang-lvl="mild">🟢 خفیف</button>
          <button class="chip-toggle ${slangLevelFilter === "medium" ? "on" : ""}" data-slang-lvl="medium">🟡 متوسط</button>
          <button class="chip-toggle ${slangLevelFilter === "heavy" ? "on" : ""}" data-slang-lvl="heavy">🔴 سنگین (تابو)</button>
        </div>
      </div>

      <div class="grid-2" style="margin-bottom:24px;">
        ${items.map((s) => {
          const isZh = s.lang === "zh";
          return `
            <div class="card" style="display:flex; flex-direction:column; gap:10px; ${s.level === "heavy" ? "border-color:rgba(244,63,94,0.4);" : ""}">
              <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
                <span class="badge ${isZh ? "badge-zh" : "badge-ru"}">${isZh ? "🇨🇳 چینی" : "🇷🇺 روسی"}</span>
                <span class="badge" style="${levelColor(s.level)}">${esc(s.levelLabel)}</span>
              </div>

              <div style="display:flex; justify-content:space-between; align-items:center; gap:10px;">
                <div>
                  <div class="${isZh ? "zh-font" : "ltr"}" style="font-size:1.55rem; font-weight:900; color:#fff;">${esc(s.w)}</div>
                  <div class="ltr" style="font-size:0.88rem; color:var(--accent); font-weight:700;">${esc(s.tr)} <span style="color:var(--text-muted);">• ${esc(s.pron)}</span></div>
                </div>
                <div style="display:flex; gap:5px; flex-shrink:0;">
                  <button class="audio-btn" data-speak="${esc(s.w.replace(/\(.*?\)/g, "").trim())}" data-speak-lang="${s.lang}">🔊 بشنو</button>
                  <button class="audio-btn slow" data-speak="${esc(s.w.replace(/\(.*?\)/g, "").trim())}" data-speak-lang="${s.lang}" data-speak-slow="1">🐢</button>
                </div>
              </div>

              <div style="font-size:1rem; font-weight:800; color:#fde68a;">✨ ${esc(s.fa)}</div>
              <div style="font-size:0.82rem; color:var(--text-muted);">معنی تحت‌اللفظی: <strong>${esc(s.literal)}</strong></div>

              <div class="card-subtle" style="font-size:0.83rem; line-height:1.55;">💡 ${esc(s.tip)}</div>

              <div class="vocab-example">
                <div>
                  <div class="${isZh ? "zh-font" : "ltr"}" style="font-weight:700; font-size:0.9rem;">${esc(s.ex)}</div>
                  <div style="font-size:0.8rem; color:var(--text-muted);">${esc(s.exFa)}</div>
                </div>
                <button class="audio-btn" data-speak="${esc(s.ex)}" data-speak-lang="${s.lang}">🔊</button>
              </div>
            </div>
          `;
        }).join("")}
      </div>

      ${slangQuiz ? `
        <div class="card quiz-box">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:12px;">
            <span class="badge badge-b1">🎯 آزمون سریع تشخیص اسلنگ و فحش‌ها</span>
            <span class="badge badge-done">امتیاز: ${slangQuiz.score}</span>
          </div>
          <div style="text-align:center; padding:8px 0;">
            <div class="${slangQuiz.target.lang === "zh" ? "zh-font" : "ltr"}" style="font-size:1.85rem; font-weight:900; color:#fff; margin-bottom:6px;">${esc(slangQuiz.target.w)}</div>
            <div style="display:flex; justify-content:center; gap:8px; align-items:center; margin-bottom:10px;">
              <span class="ltr" style="color:var(--accent); font-weight:700;">${esc(slangQuiz.target.tr)}</span>
              <button class="audio-btn" data-speak="${esc(slangQuiz.target.w.replace(/\(.*?\)/g, "").trim())}" data-speak-lang="${slangQuiz.target.lang}">🔊 بشنو</button>
            </div>
          </div>
          <div class="quiz-options">
            ${slangQuiz.options.map((opt) => {
              let cls = "";
              if (slangQuiz.answered) {
                if (opt.id === slangQuiz.target.id) cls = "correct";
                else if (opt.id === slangQuiz.pickedId) cls = "wrong";
              }
              return `<button class="quiz-option ${cls}" data-slang-qopt="${opt.id}" ${slangQuiz.answered ? "disabled" : ""}>${esc(opt.fa)}</button>`;
            }).join("")}
          </div>
          ${slangQuiz.answered ? `
            <div style="text-align:center; margin-top:14px;">
              <button class="btn btn-primary" id="nextSlangQuizBtn">سوال بعدی ←</button>
            </div>
          ` : ""}
        </div>
      ` : ""}
    `;
  }

  function bindSlang() {
    document.querySelectorAll("[data-slang-lang]").forEach((b) => {
      b.addEventListener("click", () => {
        slangLangFilter = b.dataset.slangLang;
        initSlangQuiz(slangLangFilter);
        render();
      });
    });
    document.querySelectorAll("[data-slang-lvl]").forEach((b) => {
      b.addEventListener("click", () => {
        slangLevelFilter = b.dataset.slangLvl;
        render();
      });
    });
    document.querySelectorAll("[data-slang-qopt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!slangQuiz || slangQuiz.answered) return;
        slangQuiz.answered = true;
        slangQuiz.pickedId = btn.dataset.slangQopt;
        if (slangQuiz.pickedId === slangQuiz.target.id) {
          slangQuiz.score += 10;
          window.SRS.addXp(10);
          updateChrome();
          window.showToast("🔥 آفرین! دقیقاً درست تشخیص دادی (+10 XP)");
        } else {
          window.showToast("❌ اشتباه بود! جواب درست سبز شد.");
        }
        render();
      });
    });
    document.getElementById("nextSlangQuizBtn")?.addEventListener("click", () => {
      initSlangQuiz(slangLangFilter);
      render();
    });
  }

  // ==========================================================
  // VIEW 8: SETTINGS, AUDIO LAB & BACKUP
  // ==========================================================
  function renderSettings() {
    const status = window.AudioEngine.getStatus();
    const prefs = window.AudioEngine.getPrefs();

    return `
      <div class="section-header">
        <div>
          <h2 class="section-title">⚙️ تنظیمات صدا، تلفظ و بکاپ پیشرفت</h2>
          <p class="section-sub">صدای گوینده روسی و چینی رو انتخاب کن و پیشرفتت رو بین گوشی و کامپیوتر جابه‌جا کن</p>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <h3 style="margin-bottom:12px;">🔊 تنظیمات موتور تلفظ بومی</h3>

          <div class="card-subtle" style="margin-bottom:12px;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
              <strong>🇷🇺 گوینده روسی (${status.ruCount} صدا پیدا شد)</strong>
              <button class="audio-btn" id="testRuVoice">🔊 تست صدای روسی</button>
            </div>
            <select id="ruVoiceSelect" style="width:100%; padding:9px; border-radius:10px; background:var(--bg); border:1px solid var(--border-strong);">
              <option value="">بهترین صدای خودکار (${status.bestRu ? esc(status.bestRu.name) : "پیش‌فرض مرورگر"})</option>
              ${status.ruVoices.map((v) => `<option value="${esc(v.name)}" ${prefs.ruVoiceName === v.name ? "selected" : ""}>${esc(v.name)} (${esc(v.lang)})</option>`).join("")}
            </select>
          </div>

          <div class="card-subtle" style="margin-bottom:12px;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
              <strong>🇨🇳 گوینده چینی (${status.zhCount} صدا پیدا شد)</strong>
              <button class="audio-btn" id="testZhVoice">🔊 تست صدای چینی</button>
            </div>
            <select id="zhVoiceSelect" style="width:100%; padding:9px; border-radius:10px; background:var(--bg); border:1px solid var(--border-strong);">
              <option value="">بهترین صدای خودکار (${status.bestZh ? esc(status.bestZh.name) : "پیش‌فرض مرورگر"})</option>
              ${status.zhVoices.map((v) => `<option value="${esc(v.name)}" ${prefs.zhVoiceName === v.name ? "selected" : ""}>${esc(v.name)} (${esc(v.lang)})</option>`).join("")}
            </select>
          </div>

          <div class="card-subtle" style="margin-bottom:12px;">
            <label style="display:block; margin-bottom:6px;">سرعت پخش عادی: <strong id="normalRateLbl">${prefs.normalRate}x</strong></label>
            <input type="range" id="normalRateRange" min="0.7" max="1.25" step="0.05" value="${prefs.normalRate}" style="width:100%;" />
          </div>

          <div class="card-subtle">
            <label style="display:flex; align-items:center; gap:8px; cursor:pointer;">
              <input type="checkbox" id="autoPlayCheck" ${prefs.autoPlay ? "checked" : ""} />
              <span>پخش خودکار صدا هنگام نمایش فلش‌کارت</span>
            </label>
          </div>

          ${(status.ruCount === 0 || status.zhCount === 0) ? `
            <div class="vocab-mnemonic" style="margin-top:14px;">
              💡 <strong>نکته برای ویندوز/مرورگر:</strong> اگه صدای روسی یا چینی پخش نشد، بهترین کیفیت صدا روی <strong>Microsoft Edge</strong> یا <strong>Google Chrome</strong> هست (Edge صداهای عصبی فوق‌العاده طبیعی Svetlana و Xiaoxiao رو رایگان داره!). همچنین در Windows Settings → Time & Language → Speech می‌تونی در ۱۰ ثانیه زبان Russian و Chinese رو اضافه کنی.
            </div>
          ` : ""}
        </div>

        <div class="card">
          <h3 style="margin-bottom:12px;">💾 بکاپ و انتقال بین کامپیوتر و گوشی</h3>
          <p class="section-sub" style="font-size:0.86rem; margin-bottom:16px;">
            همه پیشرفتت (روزهای تکمیل‌شده، XP، استریک و زمان‌بندی مرور هوشمند) خودکار در مرورگر ذخیره می‌شه. اگه خواستی روی گوشی یا سیستم دیگه ادامه بدی، از دکمه‌های زیر استفاده کن:
          </p>
          <div style="display:flex; flex-direction:column; gap:10px;">
            <button class="btn btn-primary" id="exportBackupBtn">⬇️ دانلود فایل بکاپ پیشرفت (.json)</button>
            <label class="btn btn-secondary" style="cursor:pointer;">
              ⬆️ بازیابی از فایل بکاپ
              <input type="file" id="importBackupInput" accept=".json" style="display:none;" />
            </label>
            <hr style="border:none; border-top:1px solid var(--border); margin:10px 0;" />
            <button class="btn btn-danger" id="resetProgressBtn">🗑️ پاک کردن کل پیشرفت و شروع از صفر</button>
          </div>
        </div>
      </div>

      <div class="card" style="margin-top:18px; border-color:rgba(34,197,94,0.38);">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:10px;">
          <div>
            <h3>✈️ حالت ۱۰۰٪ آفلاین و نصب به عنوان اپلیکیشن (PWA)</h3>
            <p class="section-sub" style="font-size:0.85rem; margin-top:4px;">
              تمام درس‌ها، گرامر، امتحان‌ها، اسلنگ، کلمات سخت و فونت فارسی در حافظه دستگاه ذخیره می‌شن تا حتی موقع قطع کامل اینترنت یا نت ملی بدون مشکل کار کنه!
            </p>
          </div>
          <span class="badge badge-done" id="settingsOfflineBadge">
            ${!navigator.onLine ? "✈️ الان آفلاینی — برنامه فعال است!" : (pwaOfflineReady ? "✅ کش آفلاین کامل آماده است" : "⏳ در حال ذخیره حافظه آفلاین...")}
          </span>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:12px;">
          <button class="btn btn-success btn-sm" id="settingsInstallPwaBtn">📲 نصب اپلیکیشن روی گوشی / کامپیوتر</button>
          <button class="btn btn-secondary btn-sm" id="settingsRefreshCacheBtn">💾 ذخیره و آپدیت دوباره حافظه آفلاین</button>
        </div>
        <div class="card-subtle" style="font-size:0.83rem; color:var(--text-muted); line-height:1.65;">
          💡 <strong>نکته برای کار کردن صداها بدون اینترنت:</strong> در ویندوز برو به <em>Settings → Time &amp; Language → Speech → Add voices</em> و زبان‌های <strong>Russian</strong> و <strong>Chinese (Simplified)</strong> رو نصب کن تا تلفظ هم بدون هیچ اینترنتی کار کنه! روی گوشی آیفون هم تو Safari بزن روی دکمه <strong>Share ↑ ← Add to Home Screen</strong>.
        </div>
      </div>
    `;
  }

  function bindSettings() {
    document.getElementById("testRuVoice")?.addEventListener("click", () => {
      window.AudioEngine.speak("Привет, Мохаддесе! Меня зовут Мохаддесе. У тебя всё получится!", "ru");
    });
    document.getElementById("testZhVoice")?.addEventListener("click", () => {
      window.AudioEngine.speak("你好，莫哈德塞！我叫莫哈德塞，加油！", "zh");
    });
    document.getElementById("ruVoiceSelect")?.addEventListener("change", (e) => {
      window.AudioEngine.setPref("ruVoiceName", e.target.value);
      window.AudioEngine.speak("Привет! Как дела?", "ru");
    });
    document.getElementById("zhVoiceSelect")?.addEventListener("change", (e) => {
      window.AudioEngine.setPref("zhVoiceName", e.target.value);
      window.AudioEngine.speak("你好！很高兴认识你。", "zh");
    });
    document.getElementById("normalRateRange")?.addEventListener("input", (e) => {
      const val = Number(e.target.value);
      document.getElementById("normalRateLbl").textContent = `${val}x`;
      window.AudioEngine.setPref("normalRate", val);
    });
    document.getElementById("autoPlayCheck")?.addEventListener("change", (e) => {
      window.AudioEngine.setPref("autoPlay", e.target.checked);
    });

    document.getElementById("exportBackupBtn")?.addEventListener("click", () => {
      const blob = new Blob([window.SRS.exportJSON()], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ruschi30-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      window.showToast("فایل بکاپ دانلود شد! 💾");
    });

    document.getElementById("importBackupInput")?.addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          window.SRS.importJSON(reader.result);
          updateChrome();
          window.showToast("پیشرفتت با موفقیت بازیابی شد! 🎉");
          render();
        } catch (err) {
          window.showToast("خطا در خواندن فایل بکاپ!");
        }
      };
      reader.readAsText(file);
    });

    document.getElementById("resetProgressBtn")?.addEventListener("click", () => {
      if (confirm("مطمئنی می‌خوای کل پیشرفتت پاک بشه و از روز ۱ شروع کنی؟")) {
        window.SRS.resetAll();
        updateChrome();
        window.showToast("همه چیز ریست شد. موفق باشی!");
        navigate("dashboard");
      }
    });

    document.getElementById("settingsInstallPwaBtn")?.addEventListener("click", triggerPwaInstall);
    document.getElementById("settingsRefreshCacheBtn")?.addEventListener("click", () => {
      if ("serviceWorker" in navigator && navigator.serviceWorker.controller) {
        navigator.serviceWorker.controller.postMessage({ type: "REFRESH_OFFLINE_CACHE" });
        window.showToast("💾 در حال ذخیره مجدد همه فایل‌ها در حافظه آفلاین...");
      } else if (window.location.protocol === "file:") {
        window.showToast("✅ داری از نسخه تک‌فایلی آفلاین استفاده می‌کنی — خودش ۱۰۰٪ آفلاینه!");
      } else {
        window.showToast("یک بار صفحه رو رفرش کن تا Service Worker فعال بشه.");
      }
    });
  }

  function updateOfflineStatusUI() {
    const pill = document.getElementById("pwaStatusPill");
    const badge = document.getElementById("settingsOfflineBadge");
    const offline = typeof navigator !== "undefined" && navigator.onLine === false;
    const isFile = typeof window !== "undefined" && window.location && window.location.protocol === "file:";
    const label = offline
      ? "✈️ حالت آفلاین فعال (بدون اینترنت)"
      : isFile
      ? "🟢 نسخه آفلاین تک‌فایلی"
      : pwaOfflineReady
      ? "🟢 ۱۰۰٪ آماده کار بدون اینترنت"
      : "⏳ در حال آماده‌سازی حالت آفلاین...";
    if (pill) {
      pill.textContent = label;
      pill.style.color = offline ? "#fde68a" : "#86efac";
      pill.style.background = offline ? "rgba(245,158,11,0.16)" : "rgba(34,197,94,0.12)";
      pill.style.borderColor = offline ? "rgba(245,158,11,0.4)" : "rgba(34,197,94,0.28)";
    }
    if (badge) badge.textContent = label;
  }

  function triggerPwaInstall() {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      deferredInstallPrompt.userChoice.then((choice) => {
        if (choice.outcome === "accepted") {
          window.showToast("🎉 اپلیکیشن RusChi 30 نصب شد! از این به بعد بدون اینترنت هم باز می‌شه!");
        }
        deferredInstallPrompt = null;
        const btn = document.getElementById("pwaInstallBtn");
        if (btn) btn.style.display = "none";
      }).catch(() => {});
    } else if (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) {
      window.showToast("✅ اپلیکیشن قبلاً روی دستگاهت نصب شده!");
    } else {
      window.showToast("📲 از منوی مرورگر (⋮) گزینه «Install app / Add to Home Screen» رو بزن تا مثل اپلیکیشن نصب شه!");
    }
  }

  function initOfflinePWA() {
    updateOfflineStatusUI();
    window.addEventListener("online", () => {
      updateOfflineStatusUI();
      window.showToast("🌐 اینترنت وصل شد!");
    });
    window.addEventListener("offline", () => {
      updateOfflineStatusUI();
      window.showToast("✈️ اینترنت قطع شد — نگران نباش، کل برنامه آفلاین کار می‌کنه!");
    });

    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      const btn = document.getElementById("pwaInstallBtn");
      if (btn) btn.style.display = "inline-flex";
    });
    window.addEventListener("appinstalled", () => {
      deferredInstallPrompt = null;
      const btn = document.getElementById("pwaInstallBtn");
      if (btn) btn.style.display = "none";
      window.showToast("🎉 RusChi 30 با موفقیت نصب شد!");
    });

    document.getElementById("pwaInstallBtn")?.addEventListener("click", triggerPwaInstall);

    if ("serviceWorker" in navigator && (window.location.protocol === "https:" || window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")) {
      navigator.serviceWorker.register("./sw.js").then((reg) => {
        if (reg.active || navigator.serviceWorker.controller) {
          pwaOfflineReady = true;
          updateOfflineStatusUI();
        }
        reg.addEventListener("updatefound", () => {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener("statechange", () => {
            if (nw.state === "activated") {
              pwaOfflineReady = true;
              updateOfflineStatusUI();
              window.showToast("🟢 کل درس‌ها در حافظه آفلاین ذخیره شدند!");
            }
          });
        });
      }).catch(() => {});

      navigator.serviceWorker.addEventListener("message", (ev) => {
        if (ev.data && ev.data.type === "OFFLINE_CACHE_READY") {
          pwaOfflineReady = true;
          updateOfflineStatusUI();
          window.showToast(`✅ همه ${ev.data.count} فایل برنامه در حافظه آفلاین ذخیره شد!`);
        }
      });
    } else if (window.location.protocol === "file:") {
      pwaOfflineReady = true;
      updateOfflineStatusUI();
    }
  }

  // ==========================================================
  // MAIN RENDER ROUTER & INIT
  // ==========================================================
  function render() {
    const root = document.getElementById("mainContent");
    if (currentView === "dashboard") {
      root.innerHTML = renderDashboard();
      bindDashboard();
    } else if (currentView === "roadmap") {
      root.innerHTML = renderRoadmap();
      bindRoadmap();
    } else if (currentView === "lesson" && currentLesson) {
      root.innerHTML = renderLesson();
      bindLesson();
    } else if (currentView === "srs") {
      root.innerHTML = renderSrs();
      bindSrs();
    } else if (currentView === "vocab") {
      root.innerHTML = renderVocab();
      bindVocab();
    } else if (currentView === "media") {
      root.innerHTML = renderMedia();
      bindMedia();
    } else if (currentView === "arcade") {
      root.innerHTML = renderArcade();
      bindArcade();
    } else if (currentView === "foundations") {
      root.innerHTML = renderFoundations();
      bindFoundations();
    } else if (currentView === "slang") {
      root.innerHTML = renderSlang();
      bindSlang();
    } else if (currentView === "settings") {
      root.innerHTML = renderSettings();
      bindSettings();
    }
  }

  function init() {
    // Sidebar & Mobile Nav
    document.querySelectorAll("[data-view]").forEach((btn) => {
      btn.addEventListener("click", () => navigate(btn.dataset.view));
    });

    // Language Switcher
    document.querySelectorAll(".lang-pill, .m-lang-btn").forEach((btn) => {
      btn.addEventListener("click", () => setActiveLang(btn.dataset.lang));
    });

    // Quick Audio Test Button
    document.getElementById("quickAudioTestBtn")?.addEventListener("click", () => {
      if (activeLang === "ru") {
        window.AudioEngine.speak("Привет, Мохаддесе! У тебя всё получится!", "ru");
        window.showToast("🔊 تست صدای روسی: Привет, Мохаддесе!");
      } else {
        window.AudioEngine.speak("你好，莫哈德塞！加油，你一定能成功！", "zh");
        window.showToast("🔊 تست صدای چینی: 你好，莫哈德塞！");
      }
    });

    updateChrome();
    render();
    initOfflinePWA();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
