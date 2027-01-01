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
  let foundationsTab = "cyrillic";
  let arcadeTab = "match";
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
  let ytSyncInterval = null;

  function cleanupRunningTasks() {
    if (activeTimer) {
      clearInterval(activeTimer);
      activeTimer = null;
    }
    if (cinemaTimeout) {
      clearTimeout(cinemaTimeout);
      cinemaTimeout = null;
    }
    if (ytSyncInterval) {
      clearInterval(ytSyncInterval);
      ytSyncInterval = null;
    }
    if (stopAudioSeq) {
      stopAudioSeq();
      stopAudioSeq = null;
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
    const featuredMedia = window.MEDIA_LAB.find((m) => m.id === "ru_full_office_romance") || window.MEDIA_LAB[0];
    const featuredZhMedia = window.MEDIA_LAB.find((m) => m.id === "zh_full_hiddenlove") || window.MEDIA_LAB[0];

    return `
      <section class="hero-banner">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:14px;">
          <div>
            <span class="badge badge-b1" style="margin-bottom:8px;">🎯 برنامه فشرده ۳۰ روزه تا B1</span>
            <h2 class="hero-title">بدون تنبلی! ماموریت امروزت آماده است 🚀</h2>
            <p class="hero-sub">
              لازم نیست فکر کنی چی بخونی؛ هر روز فقط ۱۰ دقیقه <strong>روسی</strong> (تم آبی) + ۱۰ دقیقه <strong>چینی</strong> (تم طلایی) با تلفظ بومی، بازی و موزیک!
            </p>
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
          <p class="section-sub">با موزیک، فیلم و بازی‌های ۶۰ ثانیه‌ای یاد بگیر بدون اینکه بفهمی داری درس می‌خونی</p>
        </div>
      </div>

      <div class="grid-3">
        <div class="card" style="cursor:pointer" id="dashMediaRu">
          <div style="font-size:1.8rem; margin-bottom:6px;">🎬</div>
          <span class="badge badge-ru">فیلم‌های کامل HD و موزیک روسی</span>
          <h4 style="margin:8px 0 4px;">${esc(featuredMedia.title)}</h4>
          <p class="section-sub" style="font-size:0.83rem;">فیلم‌های کامل ۱۵۰ دقیقه‌ای Mosfilm و Star Media + سریال Кухня + آهنگ‌های اصلی Мой рай، JONY و ELMAN!</p>
        </div>

        <div class="card" style="cursor:pointer" id="dashMediaZh">
          <div style="font-size:1.8rem; margin-bottom:6px;">🍿</div>
          <span class="badge badge-zh">سریال‌های کامل چینی (۲۴ تا ۴۰ قسمت!)</span>
          <h4 style="margin:8px 0 4px;">${esc(featuredZhMedia.title)}</h4>
          <p class="section-sub" style="font-size:0.83rem;">کل فصل‌های رسمی Hidden Love، Meet Yourself، When I Fly Towards You، Falling Into Your Smile و You Are My Glory!</p>
        </div>

        <div class="card" style="cursor:pointer" id="dashArcade">
          <div style="font-size:1.8rem; margin-bottom:6px;">🎮</div>
          <span class="badge badge-b1">آرکِید و شنیداری</span>
          <h4 style="margin:8px 0 4px;">بازی ۶۰ ثانیه‌ای + آزمون ۴ تن</h4>
          <p class="section-sub" style="font-size:0.83rem;">رکوردت در تطبیق سریع: <strong>${st.highScores.speedMatch || 0}</strong> امتیاز — بیا بشکنش!</p>
        </div>
      </div>

      <div class="card" style="margin-top:18px; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px;">
        <div>
          <strong>🔤 اولین باره خط روسی یا ۴ تن چینی رو می‌بینی؟</strong>
          <p class="section-sub" style="font-size:0.85rem;">توی ۵ دقیقه با جدول صوتی الفبای سیریلیک و آزمایشگاه ۴ تن چینی ترست کاملاً می‌ریزه!</p>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button class="btn btn-secondary btn-sm" id="dashAlphaBtn">🇷🇺 الفبای سیریلیک صوتی</button>
          <button class="btn btn-secondary btn-sm" id="dashTonesBtn">🇨🇳 آزمایشگاه ۴ تن چینی</button>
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
    document.getElementById("dashMediaRu")?.addEventListener("click", () => navigate("media", { mediaId: "ru_full_office_romance" }));
    document.getElementById("dashMediaZh")?.addEventListener("click", () => navigate("media", { mediaId: "zh_full_hiddenlove" }));
    document.getElementById("dashArcade")?.addEventListener("click", () => navigate("arcade"));
    document.getElementById("dashAlphaBtn")?.addEventListener("click", () => navigate("foundations", { foundationsTab: "cyrillic" }));
    document.getElementById("dashTonesBtn")?.addEventListener("click", () => navigate("foundations", { foundationsTab: "tones" }));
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
          ${dayObj.words.map((w) => `
            <div class="vocab-card">
              <div class="vocab-main-row">
                <div>
                  <div class="vocab-word ${isZh ? "zh-font" : "ltr"}">${esc(w.w)}</div>
                  <div class="vocab-translit ltr">${esc(w.tr)}</div>
                  <div class="vocab-fa-pron">تلفظ فارسی: <strong>${esc(w.pron)}</strong></div>
                </div>
                <div style="display:flex; gap:6px; flex-shrink:0;">
                  <button class="audio-btn" data-speak="${esc(w.w)}" data-speak-lang="${L.lang}">🔊 بشنو</button>
                  <button class="audio-btn slow" data-speak="${esc(w.w)}" data-speak-lang="${L.lang}" data-speak-slow="1" title="سرعت آهسته">🐢</button>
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
            </div>
          `).join("")}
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
      stageHtml = `
        <div class="flashcard-stage">
          <div style="display:flex; justify-content:space-between; margin-bottom:10px;">
            <span class="badge ${isZh ? "badge-zh" : "badge-ru"}">${isZh ? "🇨🇳 چینی" : "🇷🇺 روسی"} • ${current.source ? "🎬 " + esc(current.source) : "روز " + current.day}</span>
            <span class="badge">باقی‌مانده در این راند: ${srsQueue.length}</span>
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
  // VIEW 5: INTERACTIVE CINEMA & MUSIC STUDIO
  // (Synced Live Subtitles, YouTube Embed, Shadowing, SRS Save & Exam!)
  // ==========================================================
  let ytPlayerInstance = null;
  let ytApiLoading = false;
  let ytApiCallbacks = [];

  function ensureYouTubeAPI(cb) {
    if (window.YT && window.YT.Player) {
      cb();
      return;
    }
    ytApiCallbacks.push(cb);
    if (ytApiLoading) return;
    ytApiLoading = true;
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = function () {
      if (typeof prev === "function") prev();
      ytApiCallbacks.forEach((fn) => {
        try { fn(); } catch (e) {}
      });
      ytApiCallbacks = [];
    };
    const tag = document.createElement("script");
    tag.src = "https://www.youtube.com/iframe_api";
    tag.async = true;
    document.head.appendChild(tag);
  }

  function destroyYtPlayer() {
    if (ytSyncInterval) {
      clearInterval(ytSyncInterval);
      ytSyncInterval = null;
    }
    if (ytPlayerInstance) {
      try { ytPlayerInstance.destroy(); } catch (e) {}
      ytPlayerInstance = null;
    }
  }

  function parseSrtTime(str) {
    const m = str.trim().match(/(?:(\d+):)?(\d+):(\d+)[,.](\d+)/);
    if (!m) return 0;
    const h = Number(m[1] || 0);
    const min = Number(m[2] || 0);
    const sec = Number(m[3] || 0);
    const ms = Number(m[4] || 0);
    return h * 3600 + min * 60 + sec + ms / 1000;
  }

  function parseSubtitleFile(rawText) {
    const text = String(rawText || "").replace(/\r\n/g, "\n").replace(/^WEBVTT[^\n]*\n+/, "");
    const blocks = text.split(/\n{2,}/);
    const cues = [];
    blocks.forEach((b) => {
      const lines = b.trim().split("\n");
      const timeIdx = lines.findIndex((l) => l.includes("-->"));
      if (timeIdx === -1) return;
      const parts = lines[timeIdx].split("-->");
      const start = parseSrtTime(parts[0]);
      const end = parseSrtTime(parts[1]);
      const body = lines.slice(timeIdx + 1).join("\n").replace(/<[^>]+>/g, "").trim();
      if (body) cues.push({ start, end, fa: body });
    });
    return cues;
  }

  let cinema = {
    mediaId: null,
    mode: "theater", // "youtube" | "theater" | "local"
    partIdx: 0,
    customYtId: "",
    localVideoUrl: "",
    localVideoName: "",
    localSrtCues: [],
    localSrtName: "",
    videoOverlay: true,
    subOffset: 0,
    playing: false,
    activeIdx: 0,
    passedSet: new Set(),
    slow: false,
    loopLine: false,
    shadowMode: false,
    shadowWaiting: false,
    blindMode: false,
    showOrig: true,
    showPron: true,
    showFa: true,
    examAnswers: {},
    examSubmitted: false
  };

  // Persistent IndexedDB vault for user's full-length MP3 songs (1-time pick, plays full song forever!)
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

  function resetCinemaFor(mediaId) {
    cleanupRunningTasks();
    destroyYtPlayer();
    const m = window.MEDIA_LAB.find((x) => x.id === mediaId);
    const hasAudio = Boolean(m && m.type === "music" && m.audioUrl);
    cinema = {
      mediaId,
      mode: hasAudio ? "audio" : "theater",
      partIdx: 0,
      customYtId: "",
      localAudioUrl: "",
      localAudioName: "",
      localVideoUrl: "",
      localVideoName: "",
      localSrtCues: [],
      localSrtName: "",
      videoOverlay: false,
      ytErrorCode: 0,
      subOffset: 0,
      playing: false,
      activeIdx: 0,
      passedSet: new Set(),
      slow: false,
      loopLine: false,
      shadowMode: false,
      shadowWaiting: false,
      blindMode: false,
      showOrig: true,
      showPron: true,
      showFa: true,
      examAnswers: {},
      examSubmitted: false
    };
    if (m) {
      activeLang = m.lang;
      window.SRS.setActiveLang(m.lang);
      updateChrome();
      if (m.type === "music") {
        SongVault.load(mediaId).then((rec) => {
          if (rec && rec.blob && cinema.mediaId === mediaId) {
            cinema.localAudioUrl = URL.createObjectURL(rec.blob);
            cinema.localAudioName = rec.name || "نسخه کامل MP3";
            if (currentView === "media" && activeMediaId === mediaId) render();
          }
        }).catch(() => {});
      }
    }
  }

  function extractYouTubeId(input) {
    if (!input) return "";
    const s = input.trim();
    if (/^[a-zA-Z0-9_-]{11}$/.test(s)) return s;
    const m = s.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([a-zA-Z0-9_-]{11})/);
    return m ? m[1] : "";
  }

  function updateCinemaDOM(m) {
    const ln = m.lines[cinema.activeIdx] || m.lines[0];
    if (!ln) return;

    // Update Spotify-style Audio Player live lyric pill if active
    const mOrig = document.getElementById("musicLiveOrig");
    const mPron = document.getElementById("musicLivePron");
    const mFa = document.getElementById("musicLiveFa");
    if (mOrig) {
      mOrig.textContent = ln.text;
      mOrig.style.display = cinema.showOrig ? "block" : "none";
      mOrig.classList.toggle("blind-blur", cinema.blindMode);
    }
    if (mPron) {
      mPron.textContent = ln.pron ? `${ln.tr}  •  ${ln.pron}` : ln.tr;
      mPron.style.display = cinema.showPron ? "block" : "none";
      mPron.classList.toggle("blind-blur", cinema.blindMode);
    }
    if (mFa) {
      mFa.textContent = ln.fa;
      mFa.style.display = cinema.showFa ? "block" : "none";
      mFa.classList.toggle("blind-blur", cinema.blindMode);
    }

    // Update floating on-video Persian subtitle overlay (YouTube & Local modes)
    const vOverlay = document.getElementById("videoSubOverlay");
    const vOrig = document.getElementById("videoSubOrig");
    const vPron = document.getElementById("videoSubPron");
    const vFa = document.getElementById("videoSubFa");
    const vBadge = document.getElementById("videoSubBadge");
    if (vOverlay) {
      vOverlay.style.display = cinema.videoOverlay ? "flex" : "none";
    }
    if (vBadge) {
      vBadge.style.display = cinema.videoOverlay ? "block" : "none";
      vBadge.textContent = `🇮🇷 زیرنویس روی فیلم • ${ln.speaker} (${cinema.activeIdx + 1}/${m.lines.length})`;
    }
    if (vOrig) {
      vOrig.textContent = ln.text;
      vOrig.style.display = cinema.showOrig ? "block" : "none";
      vOrig.classList.toggle("blind-blur", cinema.blindMode);
    }
    if (vPron) {
      vPron.textContent = ln.pron ? `${ln.tr}  •  ${ln.pron}` : ln.tr;
      vPron.style.display = cinema.showPron ? "block" : "none";
      vPron.classList.toggle("blind-blur", cinema.blindMode);
    }
    if (vFa) {
      vFa.textContent = ln.fa;
      vFa.style.display = cinema.showFa ? "block" : "none";
      vFa.classList.toggle("blind-blur", cinema.blindMode);
    }

    // Update theater overlay live without full rerender
    const spEl = document.getElementById("theaterSpeaker");
    const origEl = document.getElementById("theaterOrig");
    const trEl = document.getElementById("theaterTr");
    const pronEl = document.getElementById("theaterPron");
    const faEl = document.getElementById("theaterFa");
    const shEl = document.getElementById("shadowBanner");
    const playBtn = document.getElementById("cinemaPlayBtn");
    const timeLbl = document.getElementById("cinemaLineCounter");

    if (spEl) spEl.textContent = `🎙️ ${ln.speaker} • دیالوگ ${cinema.activeIdx + 1} از ${m.lines.length}`;
    if (origEl) {
      origEl.textContent = ln.text;
      origEl.style.display = cinema.showOrig ? "block" : "none";
      origEl.classList.toggle("blind-blur", cinema.blindMode);
    }
    if (trEl) {
      trEl.textContent = ln.tr;
      trEl.style.display = cinema.showPron ? "block" : "none";
      trEl.classList.toggle("blind-blur", cinema.blindMode);
    }
    if (pronEl) {
      pronEl.textContent = ln.pron ? `تلفظ فارسی: ${ln.pron}` : "";
      pronEl.style.display = cinema.showPron && ln.pron ? "block" : "none";
      pronEl.classList.toggle("blind-blur", cinema.blindMode);
    }
    if (faEl) {
      faEl.textContent = ln.fa;
      faEl.style.display = cinema.showFa ? "inline-block" : "none";
      faEl.classList.toggle("blind-blur", cinema.blindMode);
    }
    if (shEl) shEl.style.display = cinema.shadowWaiting ? "block" : "none";
    if (playBtn) playBtn.textContent = cinema.playing ? "⏸️ توقف" : "▶️ پخش سکانس";
    if (timeLbl) timeLbl.textContent = `${cinema.activeIdx + 1} / ${m.lines.length}`;

    // Update layer visibility & blind blur across ALL lyric cards in-place (zero rerender!)
    document.querySelectorAll('[data-layer="orig"]').forEach((el) => {
      el.style.display = cinema.showOrig ? "block" : "none";
      el.classList.toggle("blind-blur", cinema.blindMode);
    });
    document.querySelectorAll('[data-layer="pron"]').forEach((el) => {
      el.style.display = cinema.showPron ? "flex" : "none";
      el.classList.toggle("blind-blur", cinema.blindMode);
    });
    document.querySelectorAll('[data-layer="fa"]').forEach((el) => {
      el.style.display = cinema.showFa ? "block" : "none";
      el.classList.toggle("blind-blur", cinema.blindMode);
    });

    // Sync toggle button visual states in-place
    document.getElementById("toggleSlowBtn")?.classList.toggle("on", cinema.slow);
    document.getElementById("toggleLoopBtn")?.classList.toggle("on", cinema.loopLine);
    document.getElementById("toggleShadowBtn")?.classList.toggle("on", cinema.shadowMode);
    document.getElementById("toggleBlindBtn")?.classList.toggle("on", cinema.blindMode);
    document.getElementById("toggleOrigBtn")?.classList.toggle("on", cinema.showOrig);
    document.getElementById("togglePronBtn")?.classList.toggle("on", cinema.showPron);
    document.getElementById("toggleFaBtn")?.classList.toggle("on", cinema.showFa);

    // Update scrubber segments
    document.querySelectorAll("[data-scrub-idx]").forEach((seg) => {
      const i = Number(seg.dataset.scrubIdx);
      seg.classList.toggle("active", i === cinema.activeIdx);
      seg.classList.toggle("passed", cinema.passedSet.has(i) && i !== cinema.activeIdx);
    });

    // Highlight active line & mark passed lines + smooth auto-scroll!
    document.querySelectorAll("[data-line-idx]").forEach((card) => {
      const i = Number(card.dataset.lineIdx);
      const isAct = i === cinema.activeIdx;
      const isPassed = cinema.passedSet.has(i) && !isAct;
      card.classList.toggle("active-line", isAct);
      card.classList.toggle("passed-line", isPassed);

      const pill = card.querySelector(".line-status-pill");
      if (pill) {
        if (isAct && cinema.playing) {
          pill.className = "line-status-pill live";
          pill.textContent = "🔊 در حال پخش...";
          pill.style.display = "inline-block";
        } else if (isPassed) {
          pill.className = "line-status-pill done";
          pill.textContent = "✓ رد شد";
          pill.style.display = "inline-block";
        } else {
          pill.style.display = "none";
        }
      }
      if (isAct && cinema.playing) {
        card.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    });
  }

  function playCinemaFrom(m, startIdx) {
    cleanupRunningTasks();
    cinema.activeIdx = Math.max(0, Math.min(startIdx, m.lines.length - 1));
    cinema.playing = true;
    cinema.shadowWaiting = false;

    function speakCurrent() {
      if (!cinema.playing) return;
      const i = cinema.activeIdx;
      const ln = m.lines[i];
      if (!ln) {
        cinema.playing = false;
        updateCinemaDOM(m);
        window.showToast("🎬 سکانس تموم شد! حالا پایین صفحه امتحانش رو بده (+80 XP)!");
        return;
      }

      updateCinemaDOM(m);
      const pitch = ln.gender === "f" ? 1.14 : 0.92;
      const spoken = window.AudioEngine.speak(ln.text, m.lang, {
        slow: cinema.slow,
        pitch,
        onEnd: () => {
          if (!cinema.playing) return;
          cinema.passedSet.add(i);
          if (cinema.loopLine) {
            cinemaTimeout = setTimeout(() => speakCurrent(), 650);
            return;
          }
          const advance = () => {
            cinema.shadowWaiting = false;
            if (!cinema.playing) return;
            if (i + 1 < m.lines.length) {
              cinema.activeIdx = i + 1;
              speakCurrent();
            } else {
              cinema.playing = false;
              updateCinemaDOM(m);
              window.showToast("🎬 سکانس تموم شد! نوبت امتحان سکانسه 👇");
            }
          };

          if (cinema.shadowMode) {
            cinema.shadowWaiting = true;
            updateCinemaDOM(m);
            cinemaTimeout = setTimeout(advance, 2600);
          } else {
            cinemaTimeout = setTimeout(advance, 450);
          }
        }
      });

      // Fallback timer if browser has no TTS
      if (!spoken) {
        cinemaTimeout = setTimeout(() => {
          cinema.passedSet.add(i);
          if (i + 1 < m.lines.length && cinema.playing) {
            cinema.activeIdx = i + 1;
            speakCurrent();
          } else {
            cinema.playing = false;
            updateCinemaDOM(m);
          }
        }, 3200);
      }
    }

    speakCurrent();
  }

  // ==========================================================
  // PRIVATE DUAL-SRT SMART CINEMA (Zero Ads, Zero YouTube!)
  // ==========================================================
  const TRENDING_WATCHLIST = [
    { lang: "ru", year: 2024, rating: "⭐ باکس‌آفیس #1", genre: "کمدی رمانتیک 😂❤️", title: "Холоп 2", faTitle: "خولوپ ۲ (رعیت ۲)", level: "A2–B1", desc: "کمدی فوق‌العاده خنده‌دار و عاشقانه درباره سفر ساختگی به سال ۱۸۱۲." },
    { lang: "ru", year: 2024, rating: "⭐ 8.2 KP", genre: "عاشقانه موزیکال ❤️⛸️", title: "Лёд 3", faTitle: "یخ ۳", level: "A2–B1", desc: "جدیدترین قسمت عاشقانه روی یخ با مکالمات احساسی و واضح." },
    { lang: "ru", year: 2023, rating: "⭐ 7.6 KP", genre: "کمدی جاده‌ای ❤️🚲", title: "Поехавшая", faTitle: "سفر با دوچرخه (پایِخاوشایا)", level: "A2–B1", desc: "کمدی-عاشقانه گرم و پرانرژی درباره یک سفر دوچرخه‌ای از مسکو تا ماگادان." },
    { lang: "ru", year: 2020, rating: "⭐ 7.4 KP", genre: "عاشقانه زمستانی ❤️❄️", title: "Серебряные коньки", faTitle: "اسکیت‌های نقره‌ای", level: "A2–B1", desc: "عاشقانه افسانه‌ای روی کانال‌های یخ‌زده سن‌پترزبورگ." },
    { lang: "zh", year: 2025, rating: "⭐ 8.9 MDL", genre: "عاشقانه ترند ۲۰۲۵ ❤️🔥", title: "难哄 The First Frost", faTitle: "نخستین سرما (نان‌هونگ)", level: "A2–B1", desc: "داغ‌ترین سریال عاشقانه ۲۰۲۵ چین؛ دیالوگ‌های شیک و مدرن." },
    { lang: "zh", year: 2024, rating: "⭐ 7.3 IMDb", genre: "کمدی #1 چین 😂🏆", title: "抓娃娃 Successor", faTitle: "جانشین (جوا واوا)", level: "A2–B1", desc: "خنده‌دارترین فیلم ۲۰۲۴ چین با بازی شن تنگ (سبک نمایش ترومن)." },
    { lang: "zh", year: 2023, rating: "⭐ 9.0 MDL", genre: "عاشقانه مدرن ❤️✨", title: "偷偷藏不住 Hidden Love", faTitle: "عشق پنهان", level: "A1–B1", desc: "محبوب‌ترین سریال عاشقانه مدرن چین با دیالوگ‌های روزمره." },
    { lang: "zh", year: 2024, rating: "⭐ 8.6 MDL", genre: "کمدی رمانتیک 😂❤️", title: "热辣滚烫 YOLO", faTitle: "فقط یک بار زندگی می‌کنی", level: "A2–B1", desc: "فیلم کمدی-انگیزشی پرفروش ۲۰۲۴ چین درباره تغییر زندگی." }
  ];

  let priv = {
    lang: "ru",
    videoUrl: "",
    videoName: "",
    directUrlInput: "",
    faCues: [],
    faName: "",
    origCues: [],
    origName: "",
    mergedLines: [],
    activeIdx: -1,
    passedSet: new Set(),
    faOffset: 0,
    origOffset: 0,
    speed: 1,
    autoPause: false,
    loopLine: false,
    blindFa: false,
    searchQuery: "",
    pickedWord: null, // { word, faContext, origContext }
    exam: [],
    examAnswers: {},
    examSubmitted: false
  };

  let privLastPausedIdx = -1;

  function decodeSubtitleBuffer(buf) {
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(buf);
    } catch (e) {
      try {
        return new TextDecoder("windows-1256").decode(buf);
      } catch (e2) {
        return new TextDecoder("utf-8").decode(buf);
      }
    }
  }

  function detectSubtitleLang(text) {
    const sample = text.slice(0, 3000);
    const faHits = (sample.match(/[\u0600-\u06FF]/g) || []).length;
    const ruHits = (sample.match(/[\u0400-\u04FF]/g) || []).length;
    const zhHits = (sample.match(/[\u4E00-\u9FFF]/g) || []).length;
    if (faHits >= ruHits && faHits >= zhHits && faHits > 10) return "fa";
    if (zhHits >= ruHits && zhHits > 5) return "zh";
    if (ruHits > 5) return "ru";
    return "orig";
  }

  function rebuildMergedSrtLines() {
    const base = priv.origCues.length ? priv.origCues : priv.faCues;
    priv.mergedLines = base.map((c, idx) => {
      if (priv.origCues.length) {
        const mid = (c.start + c.end) / 2;
        const faMatch = priv.faCues.find((f) => mid >= f.start - 0.8 && mid <= f.end + 0.8);
        return { idx, start: c.start, end: c.end, orig: c.fa, fa: faMatch ? faMatch.fa : "" };
      }
      return { idx, start: c.start, end: c.end, orig: "", fa: c.fa };
    });
    priv.activeIdx = priv.mergedLines.length ? 0 : -1;
    priv.passedSet = new Set();
  }

  function formatSec(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    return h > 0
      ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`
      : `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  }

  function tokenizeOrigLine(text, lang) {
    if (!text) return [];
    if (lang === "zh") {
      // Split Chinese into 1-2 char clickable chunks while keeping punctuation
      const chunks = [];
      for (let i = 0; i < text.length; ) {
        const ch = text[i];
        if (/[\u4E00-\u9FFF]/.test(ch)) {
          const take = i + 1 < text.length && /[\u4E00-\u9FFF]/.test(text[i + 1]) ? 2 : 1;
          chunks.push({ w: text.slice(i, i + take), clickable: true });
          i += take;
        } else {
          chunks.push({ w: ch, clickable: false });
          i += 1;
        }
      }
      return chunks;
    }
    return text.split(/(\s+)/).map((tok) => ({
      w: tok,
      clickable: /[\u0400-\u04FFa-zA-Z]/.test(tok)
    }));
  }

  function buildPrivateMovieExam() {
    const usable = priv.mergedLines.filter((ln) => (ln.orig && ln.orig.length >= 6) || (ln.fa && ln.fa.length >= 8));
    if (usable.length < 4) {
      window.showToast("برای ساخت امتحان خودکار، حداقل یک فایل زیرنویس .srt (با بیش از ۴ خط) بارگذاری کن!");
      return;
    }
    const picked = shuffle(usable).slice(0, Math.min(6, usable.length));
    const exam = [];

    picked.forEach((ln, idx) => {
      // Type 1: Listening / Scene Meaning Match (if both orig & fa exist)
      if (ln.orig && ln.fa && idx % 2 === 0) {
        const distractors = shuffle(usable.filter((x) => x.fa && x.fa !== ln.fa)).slice(0, 3).map((x) => x.fa);
        if (distractors.length >= 2) {
          exam.push({
            type: "listen",
            start: ln.start,
            end: ln.end,
            orig: ln.orig,
            question: `این دیالوگ در دقیقه ${formatSec(ln.start)} فیلم چه معنی‌ای می‌ده؟`,
            answer: ln.fa,
            options: shuffle([ln.fa, ...distractors])
          });
          return;
        }
      }
      // Type 2: Fill-in-the-blank from original (or Persian if only Persian SRT is loaded)
      const sourceText = ln.orig || ln.fa;
      const isOrig = Boolean(ln.orig);
      const words = isOrig && priv.lang === "zh"
        ? (sourceText.match(/[\u4E00-\u9FFF]{2}/g) || sourceText.match(/[\u4E00-\u9FFF]/g) || [])
        : sourceText.replace(/[.,!?«»"()—:\n]/g, " ").split(/\s+/).filter((w) => w.length >= 3);
      if (!words.length) return;
      const targetWord = words[Math.floor(words.length / 2)];
      const otherWords = [];
      usable.forEach((u) => {
        const st = isOrig ? u.orig : u.fa;
        if (!st) return;
        const ws = isOrig && priv.lang === "zh"
          ? (st.match(/[\u4E00-\u9FFF]{2}/g) || [])
          : st.replace(/[.,!?«»"()—:\n]/g, " ").split(/\s+/).filter((w) => w.length >= 3 && w !== targetWord);
        ws.forEach((w) => otherWords.push(w));
      });
      const uniqDist = [...new Set(shuffle(otherWords))].slice(0, 3);
      if (uniqDist.length < 2) return;
      exam.push({
        type: "blank",
        start: ln.start,
        end: ln.end,
        orig: ln.orig || ln.fa,
        prompt: sourceText.replace(targetWord, "_____"),
        hint: isOrig && ln.fa ? ln.fa : `دقیقه ${formatSec(ln.start)} فیلم`,
        answer: targetWord,
        options: shuffle([targetWord, ...uniqDist])
      });
    });

    priv.exam = exam;
    priv.examAnswers = {};
    priv.examSubmitted = false;
    window.showToast(`📝 امتحان اختصاصی با ${exam.length} سوال از خودِ فیلم ساخته شد!`);
    render();
    setTimeout(() => document.getElementById("privExamBox")?.scrollIntoView({ behavior: "smooth" }), 120);
  }

  function renderPrivateCinema() {
    const isZh = priv.lang === "zh";
    const curLine = priv.mergedLines[priv.activeIdx] || null;
    const q = priv.searchQuery.trim().toLowerCase();
    const visibleLines = q
      ? priv.mergedLines.filter((l) => (l.orig || "").toLowerCase().includes(q) || (l.fa || "").toLowerCase().includes(q)).slice(0, 120)
      : priv.mergedLines.slice(Math.max(0, priv.activeIdx - 12), Math.max(80, priv.activeIdx + 68));

    let examCorrect = 0;
    priv.exam.forEach((ex, i) => { if (priv.examAnswers[i] === ex.answer) examCorrect += 1; });
    const examPct = priv.exam.length ? Math.round((examCorrect / priv.exam.length) * 100) : 0;
    const examGrade = examPct === 100 ? "S+" : examPct >= 75 ? "A" : examPct >= 50 ? "B" : "C";

    return `
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
        <button class="btn btn-secondary btn-sm" id="backFromPrivateBtn">→ برگشت به لیست سینما و موزیک</button>
        <div class="tabs-bar" style="margin:0;">
          <button class="tab-btn ${priv.lang === "ru" ? "active" : ""}" data-priv-lang="ru">🇷🇺 فیلم روسی</button>
          <button class="tab-btn ${priv.lang === "zh" ? "active" : ""}" data-priv-lang="zh">🇨🇳 فیلم چینی</button>
        </div>
      </div>

      <div class="section-header" style="margin-bottom:14px;">
        <div>
          <h2 class="section-title">🍿 سینمای هوشمند اختصاصی من (بدون یوتیوب و صفر تبلیغ!)</h2>
          <p class="section-sub">هر فیلم یا سریال کامل ۲۰۲۵/۲۰۲۶ رو بنداز اینجا (+ زیرنویس فارسی SRT و روسی/چینی) — دو زیرنویس همزمان روی فیلم میفته، رنگی می‌شه، تمام‌صفحه می‌شه و از خودِ فیلم امتحان می‌گیره!</p>
        </div>
      </div>

      <div class="private-layout">
        <!-- Left: Video Theater + Dual Subtitles + Controls -->
        <div class="cinema-stage-card" style="margin-bottom:0;">
          <div class="private-stage" id="privateStageEl">
            ${priv.videoUrl ? `
              <video id="privateVideoEl" class="local-video-el" src="${esc(priv.videoUrl)}" controls playsinline></video>
              <div class="video-sub-top-badge" id="privTopBadge">
                🍿 ${esc(priv.videoName || "فیلم من")} • بدون تبلیغ ${priv.autoPause ? "• 🎙️ سایه‌گویی فعال" : ""}
              </div>
              <div class="video-sub-overlay" id="privSubOverlay">
                <div class="video-sub-pill" id="privSubPill" style="display:${curLine ? "block" : "none"};">
                  <div class="video-sub-orig ${isZh ? "zh-font" : "ltr"}" id="privSubOrig">
                    ${curLine && curLine.orig ? tokenizeOrigLine(curLine.orig, priv.lang).map((tk) =>
                      tk.clickable
                        ? `<button class="sub-word-btn" data-priv-word="${esc(tk.w)}">${esc(tk.w)}</button>`
                        : esc(tk.w)
                    ).join("") : ""}
                  </div>
                  <div class="video-sub-fa ${priv.blindFa ? "blind-blur" : ""}" id="privSubFa">${curLine ? esc(curLine.fa) : ""}</div>
                </div>
              </div>
            ` : `
              <div class="drop-zone-box" id="privDropZone">
                <div style="font-size:2.8rem; margin-bottom:8px;">🎬📁</div>
                <h3 style="margin-bottom:6px;">فیلم و زیرنویس رو بکش و بنداز اینجا (یا انتخاب کن!)</h3>
                <p class="section-sub" style="font-size:0.84rem; margin-bottom:16px;">
                  می‌تونی فایل ویدیو (<code>MP4/MKV/WEBM</code>) و هر دو فایل زیرنویس (<strong>فارسی <code>.srt</code></strong> + <strong>روسی/چینی <code>.srt</code></strong>) رو با هم بندازی — برنامه خودش زبان و انکودینگ فارسی رو تشخیص می‌ده!
                </p>
                <div style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap; margin-bottom:14px;">
                  <label class="btn btn-primary" style="cursor:pointer;">
                    📁 انتخاب فایل فیلم
                    <input type="file" id="privVideoInput" accept="video/*,audio/*" style="display:none;" />
                  </label>
                  <label class="btn btn-success" style="cursor:pointer;">
                    🇮🇷 زیرنویس فارسی (.srt)
                    <input type="file" id="privFaSrtInput" accept=".srt,.vtt,text/plain" style="display:none;" />
                  </label>
                  <label class="btn btn-secondary" style="cursor:pointer;">
                    ${isZh ? "🇨🇳 زیرنویس چینی (.srt)" : "🇷🇺 زیرنویس روسی (.srt)"}
                    <input type="file" id="privOrigSrtInput" accept=".srt,.vtt,text/plain" style="display:none;" />
                  </label>
                </div>
                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                  <input type="text" id="privDirectUrlInput" class="yt-paste-input ltr" placeholder="یا لینک مستقیم فایل ویدیو (https://.../movie.mp4) رو اینجا بچسبون..." value="${esc(priv.directUrlInput)}" />
                  <button class="btn btn-secondary btn-sm" id="privLoadUrlBtn">▶️ پخش لینک مستقیم</button>
                </div>
              </div>
            `}
          </div>

          ${priv.pickedWord ? `
            <div class="word-popup-bar">
              <div>
                <span class="badge badge-b1">کلمه شکارشده از فیلم</span>
                <strong class="${isZh ? "zh-font" : "ltr"}" style="font-size:1.15rem; margin:0 8px;">${esc(priv.pickedWord.word)}</strong>
                ${priv.pickedWord.faContext ? `<span style="font-size:0.84rem; color:#fde68a;">(${esc(priv.pickedWord.faContext)})</span>` : ""}
              </div>
              <div style="display:flex; gap:6px; flex-wrap:wrap;">
                <button class="audio-btn" data-speak="${esc(priv.pickedWord.word)}" data-speak-lang="${priv.lang}">🔊 بشنو</button>
                <button class="audio-btn slow" data-speak="${esc(priv.pickedWord.word)}" data-speak-lang="${priv.lang}" data-speak-slow="1">🐢 آهسته</button>
                <button class="btn btn-primary btn-sm" id="privSavePickedBtn">+🧠 ذخیره در مرور هوشمند</button>
              </div>
            </div>
          ` : ""}

          <!-- Private Theater Super-Controls -->
          <div class="cinema-controls">
            <div class="cinema-btn-row">
              <div style="display:flex; gap:6px; flex-wrap:wrap;">
                <button class="btn btn-primary btn-sm" id="privFullscreenBtn">⛶ تمام‌صفحه با دو زیرنویس</button>
                <button class="btn btn-secondary btn-sm" id="privPrevCueBtn" title="دیالوگ قبلی (←)">⏮️ قبلی</button>
                <button class="btn btn-secondary btn-sm" id="privNextCueBtn" title="دیالوگ بعدی (→)">⏭️ بعدی</button>
                <button class="chip-toggle ${priv.loopLine ? "on" : ""}" id="privLoopBtn" title="تکرار همین جمله (R)">🔁 تکرار جمله</button>
                <button class="chip-toggle ${priv.autoPause ? "on" : ""}" id="privAutoPauseBtn" title="توقف خودکار آخر هر دیالوگ برای تکرار">🎙️ توقف خودکار</button>
                <button class="chip-toggle ${priv.blindFa ? "on" : ""}" id="privBlindBtn">🙈 تار کردن فارسی</button>
                <button class="chip-toggle ${priv.speed < 1 ? "on" : ""}" id="privSpeedBtn">🐢 سرعت: ${priv.speed}x</button>
              </div>
            </div>

            <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center; justify-content:space-between; padding-top:6px; border-top:1px solid var(--border);">
              <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
                <label class="btn btn-secondary btn-sm" style="cursor:pointer;">
                  📁 فیلم: ${priv.videoName ? esc(priv.videoName.slice(0, 18)) : "انتخاب"}
                  <input type="file" id="privVideoInput2" accept="video/*,audio/*" style="display:none;" />
                </label>
                <label class="btn btn-secondary btn-sm" style="cursor:pointer;">
                  🇮🇷 فارسی: ${priv.faCues.length ? `${priv.faCues.length} خط ✓` : "انتخاب SRT"}
                  <input type="file" id="privFaSrtInput2" accept=".srt,.vtt,text/plain" style="display:none;" />
                </label>
                <label class="btn btn-secondary btn-sm" style="cursor:pointer;">
                  ${isZh ? "🇨🇳" : "🇷🇺"} اصلی: ${priv.origCues.length ? `${priv.origCues.length} خط ✓` : "اختیاری SRT"}
                  <input type="file" id="privOrigSrtInput2" accept=".srt,.vtt,text/plain" style="display:none;" />
                </label>
              </div>
              <div style="display:flex; gap:6px; align-items:center;">
                <span style="font-size:0.75rem; color:var(--text-muted);">سینک فارسی:</span>
                <button class="chip-toggle" id="privFaMinus">-0.5s</button>
                <span style="font-size:0.76rem; color:var(--accent); font-weight:700;" id="privFaOffsetLbl">${priv.faOffset >= 0 ? "+" : ""}${priv.faOffset}s</span>
                <button class="chip-toggle" id="privFaPlus">+0.5s</button>
              </div>
            </div>
          </div>
        </div>

        <!-- Right: Live Synced Scrolling Subtitle Transcript Sidebar -->
        <div class="private-transcript-box">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
            <strong>📜 دیالوگ‌های زنده فیلم (${priv.mergedLines.length})</strong>
            <button class="btn btn-primary btn-sm" id="privBuildExamBtn">📝 ساخت امتحان از فیلم</button>
          </div>
          <input type="text" id="privSearchSrt" class="yt-paste-input" style="min-width:0; width:100%;" placeholder="🔍 جستجو در دیالوگ‌های کل فیلم..." value="${esc(priv.searchQuery)}" />
          <div class="private-transcript-scroll" id="privTranscriptScroll">
            ${!priv.mergedLines.length ? `
              <div style="text-align:center; padding:32px 10px; color:var(--text-muted); font-size:0.86rem;">
                فایل زیرنویس <code>.srt</code> فارسی (و اختیاری روسی/چینی) رو انتخاب کن تا تمام دیالوگ‌های کل ۲ ساعت فیلم اینجا ردیف بشن و همزمان با فیلم رنگی بشن و رد بشن!
              </div>
            ` : visibleLines.map((ln) => {
              const isAct = ln.idx === priv.activeIdx;
              const isPassed = priv.passedSet.has(ln.idx) && !isAct;
              return `
                <div class="srt-row ${isAct ? "active-line" : ""} ${isPassed ? "passed-line" : ""}" data-priv-jump="${ln.idx}" id="privRow_${ln.idx}">
                  <div style="display:flex; justify-content:space-between; font-size:0.72rem; color:var(--text-dim); margin-bottom:3px;">
                    <span>⏱️ ${formatSec(ln.start)}</span>
                    ${isAct ? `<span style="color:var(--accent); font-weight:800;">● الان</span>` : isPassed ? `<span style="color:var(--success);">✓</span>` : ""}
                  </div>
                  ${ln.orig ? `<div class="${isZh ? "zh-font" : "ltr"}" style="font-weight:800; font-size:0.92rem; color:#fff;">${esc(ln.orig)}</div>` : ""}
                  ${ln.fa ? `<div class="${priv.blindFa ? "blind-blur" : ""}" style="font-size:0.86rem; color:#fde68a;">${esc(ln.fa)}</div>` : ""}
                </div>
              `;
            }).join("")}
          </div>
        </div>
      </div>

      <!-- Auto-Generated Exam from User's Movie SRT -->
      ${priv.exam.length ? `
        <div class="card" id="privExamBox" style="margin-top:20px;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
            <div>
              <span class="badge badge-b1">🤖 امتحان هوشمند ساخته‌شده از خودِ همین فیلم!</span>
              <h3 style="margin-top:6px;">ببین چقدر از دیالوگ‌های فیلم تو ذهنت مونده (+100 XP)</h3>
            </div>
            ${priv.examSubmitted ? `<span class="badge badge-done" style="font-size:0.95rem; padding:6px 14px;">🏆 نمره: ${examGrade} (${examCorrect}/${priv.exam.length})</span>` : ""}
          </div>
          <div style="display:flex; flex-direction:column; gap:14px;">
            ${priv.exam.map((q, qIdx) => {
              const chosen = priv.examAnswers[qIdx];
              const isListen = q.type === "listen";
              return `
                <div class="card-subtle">
                  <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
                    <span class="badge badge-b1">سوال ${qIdx + 1} • ${isListen ? "🎧 معنی دیالوگ فیلم" : "✍️ جای خالی دیالوگ"}</span>
                    <div style="display:flex; gap:6px;">
                      ${priv.videoUrl ? `<button class="audio-btn" data-priv-clip="${q.start}">🎬 پخش از خودِ فیلم (${formatSec(q.start)})</button>` : ""}
                      <button class="audio-btn slow" data-speak="${esc(q.orig)}" data-speak-lang="${priv.lang}">🔊 تلفظ</button>
                    </div>
                  </div>
                  ${isListen
                    ? `<div style="font-weight:800; color:#fde68a; margin-bottom:8px;">${esc(q.question)}</div><div class="${isZh ? "zh-font" : "ltr"}" style="font-weight:800; margin-bottom:10px;">${esc(q.orig)}</div>`
                    : `<div class="${isZh ? "zh-font" : "ltr"}" style="font-size:1.12rem; font-weight:900; margin-bottom:4px;">${esc(q.prompt)}</div><div style="font-size:0.83rem; color:var(--text-muted); margin-bottom:8px;">راهنما: <strong>${esc(q.hint)}</strong></div>`
                  }
                  <div class="quiz-options">
                    ${q.options.map((opt) => {
                      let cls = "";
                      if (chosen) {
                        if (opt === q.answer) cls = "correct";
                        else if (opt === chosen && opt !== q.answer) cls = "wrong";
                      }
                      return `<button class="quiz-option ${cls}" data-pex-idx="${qIdx}" data-pex-val="${esc(opt)}">${esc(opt)}</button>`;
                    }).join("")}
                  </div>
                </div>
              `;
            }).join("")}
          </div>
          <div style="margin-top:16px; display:flex; justify-content:space-between; flex-wrap:wrap; gap:10px;">
            <button class="btn btn-secondary btn-sm" id="privRegenExamBtn">🔄 ساخت سوالات جدید از فیلم</button>
            <button class="btn btn-success btn-lg" id="privFinishExamBtn">🏆 ثبت نمره امتحان فیلم (+100 XP)</button>
          </div>
        </div>
      ` : ""}

      <!-- Curated Trending 2023-2025 Russian & Chinese Watchlist -->
      <div class="card" style="margin-top:22px;">
        <h3 style="margin-bottom:4px;">🔥 پیشنهاد فیلم‌ها و سریال‌های جدید، ترند و پرریتینگ (۲۰۲۳–۲۰۲۵)</h3>
        <p class="section-sub" style="font-size:0.85rem; margin-bottom:14px;">اسم هر کدوم رو با یک کلیک کپی کن، فیلم و زیرنویس فارسی <code>.srt</code>ش رو بگیر و بنداز تو همین سینمای هوشمند بالا (بدون تبلیغ و دو-زیرنویسه)!</p>
        <div class="grid-2">
          ${TRENDING_WATCHLIST.map((item, idx) => `
            <div class="card-subtle" style="display:flex; flex-direction:column; gap:6px;">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap;">
                <span class="badge ${item.lang === "zh" ? "badge-zh" : "badge-ru"}">${item.lang === "zh" ? "🇨🇳 چینی" : "🇷🇺 روسی"} • ${item.year} • ${item.rating}</span>
                <span class="badge badge-b1">${item.genre}</span>
              </div>
              <strong style="font-size:1rem;">${esc(item.title)} — <span style="color:#fde68a;">${esc(item.faTitle)}</span></strong>
              <p style="font-size:0.82rem; color:var(--text-muted);">${esc(item.desc)}</p>
              <div style="margin-top:auto; padding-top:6px;">
                <button class="btn btn-secondary btn-sm" data-copy-title="${idx}">📋 کپی اسم برای دانلود فیلم و زیرنویس SRT</button>
              </div>
            </div>
          `).join("")}
        </div>
      </div>
    `;
  }

  function bindPrivateCinema() {
    document.getElementById("backFromPrivateBtn")?.addEventListener("click", () => {
      activeMediaId = null;
      render();
    });

    document.querySelectorAll("[data-priv-lang]").forEach((b) => {
      b.addEventListener("click", () => {
        priv.lang = b.dataset.privLang;
        render();
      });
    });

    function loadVideoFile(file) {
      if (priv.videoUrl && priv.videoUrl.startsWith("blob:")) URL.revokeObjectURL(priv.videoUrl);
      priv.videoUrl = URL.createObjectURL(file);
      priv.videoName = file.name;
      window.showToast(`🎬 «${file.name}» آماده پخشه (صفر تبلیغ)!`);
      render();
    }

    function loadSrtFile(file, forcedRole) {
      const reader = new FileReader();
      reader.onload = () => {
        const text = decodeSubtitleBuffer(reader.result);
        const cues = parseSubtitleFile(text);
        const detected = forcedRole || detectSubtitleLang(text);
        if (detected === "fa") {
          priv.faCues = cues;
          priv.faName = file.name;
          window.showToast(`🇮🇷 زیرنویس فارسی «${file.name}» (${cues.length} خط) با موفقیت بارگذاری شد!`);
        } else {
          priv.origCues = cues;
          priv.origName = file.name;
          if (detected === "ru" || detected === "zh") priv.lang = detected;
          window.showToast(`🗣️ زیرنویس زبان اصلی «${file.name}» (${cues.length} خط) بارگذاری شد!`);
        }
        rebuildMergedSrtLines();
        render();
      };
      reader.readAsArrayBuffer(file);
    }

    ["privVideoInput", "privVideoInput2"].forEach((id) => {
      document.getElementById(id)?.addEventListener("change", (e) => { if (e.target.files[0]) loadVideoFile(e.target.files[0]); });
    });
    ["privFaSrtInput", "privFaSrtInput2"].forEach((id) => {
      document.getElementById(id)?.addEventListener("change", (e) => { if (e.target.files[0]) loadSrtFile(e.target.files[0], "fa"); });
    });
    ["privOrigSrtInput", "privOrigSrtInput2"].forEach((id) => {
      document.getElementById(id)?.addEventListener("change", (e) => { if (e.target.files[0]) loadSrtFile(e.target.files[0], "orig"); });
    });

    // Multi-file drag & drop (auto-detects video + Persian SRT + Russian/Chinese SRT!)
    const dz = document.getElementById("privDropZone") || document.getElementById("privateStageEl");
    if (dz) {
      dz.addEventListener("dragover", (e) => { e.preventDefault(); dz.classList.add("drag-over"); });
      dz.addEventListener("dragleave", () => dz.classList.remove("drag-over"));
      dz.addEventListener("drop", (e) => {
        e.preventDefault();
        dz.classList.remove("drag-over");
        Array.from(e.dataTransfer.files || []).forEach((f) => {
          if (/\.(srt|vtt|txt)$/i.test(f.name)) loadSrtFile(f, null);
          else loadVideoFile(f);
        });
      });
    }

    document.getElementById("privLoadUrlBtn")?.addEventListener("click", () => {
      const url = (document.getElementById("privDirectUrlInput")?.value || "").trim();
      if (!url || !/^https?:\/\//i.test(url)) {
        window.showToast("یک لینک مستقیم معتبر (با http/https) وارد کن!");
        return;
      }
      priv.directUrlInput = url;
      priv.videoUrl = url;
      priv.videoName = "پخش از لینک مستقیم";
      render();
    });

    const vid = document.getElementById("privateVideoEl");
    function updatePrivateOverlayForIdx(idx) {
      const ln = priv.mergedLines[idx];
      const pill = document.getElementById("privSubPill");
      const origEl = document.getElementById("privSubOrig");
      const faEl = document.getElementById("privSubFa");
      if (!pill) return;
      if (!ln) { pill.style.display = "none"; return; }
      pill.style.display = "block";
      if (origEl) {
        origEl.innerHTML = ln.orig ? tokenizeOrigLine(ln.orig, priv.lang).map((tk) =>
          tk.clickable
            ? `<button class="sub-word-btn" data-priv-word="${esc(tk.w)}">${esc(tk.w)}</button>`
            : esc(tk.w)
        ).join("") : "";
        bindOverlayWordClicks();
      }
      if (faEl) faEl.textContent = ln.fa || "";
      document.querySelectorAll("[data-priv-jump]").forEach((row) => {
        const i = Number(row.dataset.privJump);
        row.classList.toggle("active-line", i === idx);
        row.classList.toggle("passed-line", priv.passedSet.has(i) && i !== idx);
      });
      document.getElementById(`privRow_${idx}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }

    function bindOverlayWordClicks() {
      document.querySelectorAll("[data-priv-word]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          if (vid && !vid.paused) vid.pause();
          const word = btn.dataset.privWord.replace(/[.,!?«»"()—:]/g, "").trim();
          if (!word) return;
          const cur = priv.mergedLines[priv.activeIdx] || {};
          priv.pickedWord = { word, faContext: cur.fa || "", origContext: cur.orig || word };
          window.AudioEngine.speak(word, priv.lang);
          render();
        });
      });
    }
    bindOverlayWordClicks();

    if (vid) {
      vid.playbackRate = priv.speed;
      vid.addEventListener("timeupdate", () => {
        if (!priv.mergedLines.length) return;
        const curT = vid.currentTime;
        const baseOffset = priv.origCues.length ? priv.origOffset : priv.faOffset;
        const t = curT + baseOffset;

        // Loop current sentence
        const curLn = priv.mergedLines[priv.activeIdx];
        if (priv.loopLine && curLn && t >= curLn.end) {
          vid.currentTime = Math.max(0, curLn.start - baseOffset);
          return;
        }

        // Auto-pause shadowing at end of sentence
        if (priv.autoPause && curLn && t >= curLn.end - 0.15 && privLastPausedIdx !== priv.activeIdx) {
          privLastPausedIdx = priv.activeIdx;
          vid.pause();
          window.showToast("🎙️ نوبت توئه! بلند تکرار کن و بعد Space بزن تا ادامه بده.");
          return;
        }

        // Find active cue
        const found = priv.mergedLines.findIndex((ln) => t >= ln.start && t <= ln.end);
        if (found !== -1 && found !== priv.activeIdx) {
          for (let k = Math.max(0, priv.activeIdx); k < found; k++) priv.passedSet.add(k);
          priv.activeIdx = found;
          // If both tracks exist, also fetch Persian cue with its own faOffset
          if (priv.origCues.length && priv.faCues.length) {
            const ft = curT + priv.faOffset;
            const faCue = priv.faCues.find((f) => ft >= f.start && ft <= f.end);
            priv.mergedLines[found].fa = faCue ? faCue.fa : priv.mergedLines[found].fa;
          }
          updatePrivateOverlayForIdx(found);
        } else if (found === -1 && priv.faCues.length && !priv.origCues.length) {
          const pill = document.getElementById("privSubPill");
          if (pill) pill.style.display = "none";
        }
      });
    }

    function jumpPriv(idx) {
      if (!priv.mergedLines.length) return;
      const clamped = Math.max(0, Math.min(idx, priv.mergedLines.length - 1));
      priv.activeIdx = clamped;
      privLastPausedIdx = -1;
      const baseOffset = priv.origCues.length ? priv.origOffset : priv.faOffset;
      if (vid) {
        vid.currentTime = Math.max(0, priv.mergedLines[clamped].start - baseOffset);
        vid.play().catch(() => {});
      }
      updatePrivateOverlayForIdx(clamped);
    }

    document.getElementById("privFullscreenBtn")?.addEventListener("click", () => {
      const stage = document.getElementById("privateStageEl");
      if (!stage) return;
      if (document.fullscreenElement) document.exitFullscreen();
      else stage.requestFullscreen?.();
    });
    document.getElementById("privPrevCueBtn")?.addEventListener("click", () => jumpPriv(priv.activeIdx - 1));
    document.getElementById("privNextCueBtn")?.addEventListener("click", () => jumpPriv(priv.activeIdx + 1));
    document.getElementById("privLoopBtn")?.addEventListener("click", () => { priv.loopLine = !priv.loopLine; render(); });
    document.getElementById("privAutoPauseBtn")?.addEventListener("click", () => { priv.autoPause = !priv.autoPause; render(); });
    document.getElementById("privBlindBtn")?.addEventListener("click", () => { priv.blindFa = !priv.blindFa; render(); });
    document.getElementById("privSpeedBtn")?.addEventListener("click", () => {
      const speeds = [1, 0.75, 0.6, 1.25];
      priv.speed = speeds[(speeds.indexOf(priv.speed) + 1) % speeds.length];
      if (vid) vid.playbackRate = priv.speed;
      render();
    });
    document.getElementById("privFaMinus")?.addEventListener("click", () => {
      priv.faOffset = Math.round((priv.faOffset - 0.5) * 10) / 10;
      const el = document.getElementById("privFaOffsetLbl");
      if (el) el.textContent = `${priv.faOffset >= 0 ? "+" : ""}${priv.faOffset}s`;
    });
    document.getElementById("privFaPlus")?.addEventListener("click", () => {
      priv.faOffset = Math.round((priv.faOffset + 0.5) * 10) / 10;
      const el = document.getElementById("privFaOffsetLbl");
      if (el) el.textContent = `${priv.faOffset >= 0 ? "+" : ""}${priv.faOffset}s`;
    });

    document.getElementById("privSearchSrt")?.addEventListener("input", (e) => {
      priv.searchQuery = e.target.value;
      render();
      const inp = document.getElementById("privSearchSrt");
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    });

    document.querySelectorAll("[data-priv-jump]").forEach((row) => {
      row.addEventListener("click", () => jumpPriv(Number(row.dataset.privJump)));
    });

    document.getElementById("privSavePickedBtn")?.addEventListener("click", () => {
      if (!priv.pickedWord) return;
      const res = window.SRS.addCustomWord(priv.lang, {
        w: priv.pickedWord.word, tr: "", pron: "",
        fa: priv.pickedWord.faContext || "ذخیره‌شده از فیلم",
        ex: priv.pickedWord.origContext, exFa: priv.pickedWord.faContext
      }, priv.videoName || "سینمای شخصی من");
      updateChrome();
      window.showToast(res.existed ? "این کلمه قبلاً تو مرور هوشمندت هست!" : `🧠 «${priv.pickedWord.word}» به مرور هوشمند اضافه شد (+5 XP)!`);
    });

    // Auto-Exam bindings
    document.getElementById("privBuildExamBtn")?.addEventListener("click", buildPrivateMovieExam);
    document.getElementById("privRegenExamBtn")?.addEventListener("click", buildPrivateMovieExam);
    document.querySelectorAll("[data-priv-clip]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!vid) return;
        vid.currentTime = Number(btn.dataset.privClip);
        vid.play().catch(() => {});
        document.getElementById("privateStageEl")?.scrollIntoView({ behavior: "smooth" });
      });
    });
    document.querySelectorAll("[data-pex-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const i = Number(btn.dataset.pexIdx);
        const val = btn.dataset.pexVal;
        priv.examAnswers[i] = val;
        if (val === priv.exam[i].answer) {
          window.SRS.addXp(15);
          updateChrome();
          window.showToast("🎯 عالی! دقیقاً درسته (+15 XP)");
        } else {
          window.showToast("❌ اشتباه بود، جواب درست سبز شد!");
        }
        render();
      });
    });
    document.getElementById("privFinishExamBtn")?.addEventListener("click", () => {
      priv.examSubmitted = true;
      window.SRS.addXp(100);
      updateChrome();
      launchConfetti();
      window.showToast("🏆 ایول! امتحان فیلمت ثبت شد (+100 XP)!");
      render();
    });

    // Copy trending title button
    document.querySelectorAll("[data-copy-title]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = TRENDING_WATCHLIST[Number(btn.dataset.copyTitle)];
        if (!item) return;
        navigator.clipboard?.writeText(item.title).catch(() => {});
        window.showToast(`📋 «${item.title}» کپی شد! فیلم + زیرنویس فارسی SRTش رو بیار اینجا.`);
      });
    });
  }

  function renderMedia() {
    if (activeMediaId === "__private__") {
      return renderPrivateCinema();
    }
    if (activeMediaId) {
      return renderMediaDetail(activeMediaId);
    }

    const doneIds = window.SRS.getState().mediaCompleted || [];
    const list = window.MEDIA_LAB.filter((item) => {
      if (mediaFilter === "all") return true;
      if (mediaFilter === "ru_movie") return item.lang === "ru" && item.type === "movie";
      if (mediaFilter === "zh_movie") return item.lang === "zh" && item.type === "movie";
      if (mediaFilter === "romance") return item.genre === "romance";
      if (mediaFilter === "comedy") return item.genre === "comedy";
      if (mediaFilter === "music") return item.type === "music";
      return true;
    });

    return `
      <div class="section-header">
        <div>
          <h2 class="section-title">🎬 استودیوی سینما و موزیک تعاملی (زیرنویس زنده ۴ لایه!)</h2>
          <p class="section-sub">فیلم‌ها و سریال‌های جدید و پرریتینگ عاشقانه و کمدی روسی و چینی + موزیک‌های محبوب! دیالوگ‌ها هنگام پخش رنگی می‌شن و رد می‌شن، می‌تونی هر لغت رو بفرستی تو مرور هوشمند و آخرش امتحان بدی!</p>
        </div>
      </div>

      <div class="private-cinema-banner">
        <div>
          <span class="badge badge-b1" style="margin-bottom:6px;">🔥 بدون یوتیوب • بدون تبلیغ • فیلم‌های جدید ۲۰۲۵/۲۰۲۶</span>
          <h3 style="font-size:1.22rem; margin-bottom:4px;">🍿 سینمای هوشمند اختصاصی من (دو زیرنویس <code>.srt</code> همزمان روی فیلم + امتحان خودکار!)</h3>
          <p class="section-sub" style="font-size:0.86rem; max-width:680px;">
            هر فیلم یا سریال کامل روسی/چینی جدید رو از سیستم یا لینک مستقیم <code>MP4</code> بنداز تو این سالن + زیرنویس فارسی <code>.srt</code> (و روسی/چینی) — حتی تو <strong>تمام‌صفحه</strong> دو زیرنویس رو فیلم میفته، دیالوگ‌ها رنگی می‌شن و از خودِ فیلم امتحان می‌گیره!
          </p>
        </div>
        <button class="btn btn-primary btn-lg" id="openPrivateCinemaBtn">🍿 باز کردن سینمای اختصاصی من ←</button>
      </div>

      <div class="tabs-bar">
        <button class="tab-btn ${mediaFilter === "all" ? "active" : ""}" data-mfilter="all">همه (${window.MEDIA_LAB.length})</button>
        <button class="tab-btn ${mediaFilter === "ru_movie" ? "active" : ""}" data-mfilter="ru_movie">🇷🇺🎬 فیلم و سریال روسی</button>
        <button class="tab-btn ${mediaFilter === "zh_movie" ? "active" : ""}" data-mfilter="zh_movie">🇨🇳🎬 فیلم و سریال چینی</button>
        <button class="tab-btn ${mediaFilter === "romance" ? "active" : ""}" data-mfilter="romance">❤️ عاشقانه</button>
        <button class="tab-btn ${mediaFilter === "comedy" ? "active" : ""}" data-mfilter="comedy">😂 کمدی</button>
        <button class="tab-btn ${mediaFilter === "music" ? "active" : ""}" data-mfilter="music">🎵 موزیک‌ها</button>
      </div>

      <div class="grid-2">
        ${list.map((m) => {
          const isDone = doneIds.includes(m.id);
          return `
            <div class="media-card" data-open-media="${m.id}">
              <div class="media-cover ${m.type}-${m.lang}">
                <div>
                  <div style="display:flex; flex-wrap:wrap; gap:5px; margin-bottom:6px;">
                    <span class="badge" style="background:rgba(0,0,0,0.4); color:#fff;">${m.lang === "ru" ? "🇷🇺 روسی" : "🇨🇳 چینی"} • ${m.year || ""}</span>
                    <span class="badge" style="background:rgba(250,204,21,0.25); color:#fef08a;">${esc(m.rating || "")}</span>
                  </div>
                  <h3 style="color:#fff; font-size:1.12rem;">${esc(m.title)}</h3>
                  <div style="color:rgba(255,255,255,0.85); font-size:0.84rem;">${esc(m.artist)}</div>
                </div>
                <div style="font-size:2.2rem;">${m.posterEmoji || (m.type === "music" ? "🎧" : "🍿")}</div>
              </div>
              <div class="media-body">
                <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
                  <div style="display:flex; gap:6px; flex-wrap:wrap;">
                    <span class="badge badge-b1">${esc(m.durationLabel || m.genreLabel || m.level)}</span>
                    <span class="badge">${m.level}</span>
                  </div>
                  ${isDone ? `<span class="badge badge-done">✓ امتحان قبول شد</span>` : `<span style="font-size:0.78rem; color:var(--accent); font-weight:700;">+80 XP</span>`}
                </div>
                <p style="font-size:0.84rem; color:var(--text-muted);">${esc(m.vibe)}</p>
                <p style="font-size:0.85rem;">${esc(m.intro.slice(0, 128))}...</p>
                <div style="margin-top:auto; padding-top:8px; font-weight:800; color:var(--accent); font-size:0.88rem;">
                  🎬 تماشای نسخه کامل + یادگیری همزمان و امتحان ←
                </div>
              </div>
            </div>
          `;
        }).join("")}
      </div>
    `;
  }

  function renderMediaDetail(id) {
    const m = window.MEDIA_LAB.find((x) => x.id === id);
    if (!m) return "";
    if (cinema.mediaId !== id) resetCinemaFor(id);

    const isZh = m.lang === "zh";
    const curLine = m.lines[cinema.activeIdx] || m.lines[0];

    // Build clean YouTube embed URL with origin & referrerpolicy (prevents Error 153/150!)
    let ytEmbedSrc = "";
    const customId = extractYouTubeId(cinema.customYtId);
    const activePart = (m.parts && m.parts[cinema.partIdx]) ? m.parts[cinema.partIdx] : null;
    const activeYtId = customId || (activePart ? activePart.youtubeId : "") || (!activePart ? (m.youtubeId || "") : "");
    const activePlaylist = !customId && !activeYtId ? ((activePart && activePart.youtubePlaylist) || m.youtubePlaylist || "") : "";
    const originParam = (window.location.origin && window.location.origin.startsWith("http"))
      ? `&origin=${encodeURIComponent(window.location.origin)}`
      : "";
    const ytParams = `enablejsapi=1&rel=0&modestbranding=1&hl=fa&cc_lang_pref=fa&cc_load_policy=1${originParam}`;
    if (activeYtId) {
      ytEmbedSrc = `https://www.youtube.com/embed/${activeYtId}?${ytParams}`;
    } else if (activePlaylist) {
      ytEmbedSrc = `https://www.youtube.com/embed/videoseries?list=${activePlaylist}&${ytParams}`;
    }

    // Exam score computation
    let examCorrect = 0;
    m.quiz.forEach((q, idx) => {
      if (cinema.examAnswers[idx] === q.answer) examCorrect += 1;
    });
    const examPct = m.quiz.length ? Math.round((examCorrect / m.quiz.length) * 100) : 100;
    const examGrade = examPct === 100 ? "S+" : examPct >= 75 ? "A" : examPct >= 50 ? "B" : "C";

    return `
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
        <button class="btn btn-secondary btn-sm" id="backMediaBtn">→ برگشت به لیست سینما و موزیک</button>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          <span class="badge">${esc(m.rating || "")}</span>
          <span class="badge badge-b1">${esc(m.genreLabel || m.level)}</span>
          <span class="badge">${m.level}</span>
        </div>
      </div>

      <!-- 16:9 Interactive Synchronized Cinema Theater -->
      <div class="cinema-stage-card">
        <div class="cinema-top-bar">
          <div>
            <h2 style="font-size:1.25rem; font-weight:900;">${m.posterEmoji || "🎬"} ${esc(m.title)}</h2>
            <div style="font-size:0.82rem; color:var(--text-muted);">${esc(m.durationLabel || m.vibe)} • ${esc(m.artist)}</div>
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            ${m.type === "music" ? `
              <button class="btn btn-sm ${cinema.mode === "audio" ? "btn-primary" : "btn-secondary"}" id="modeAudioBtn">🎵 پخش آهنگ اصلی (فقط صدا)</button>
              <button class="btn btn-sm ${cinema.mode === "theater" ? "btn-primary" : "btn-secondary"}" id="modeTheaterBtn">🗣️ تمرین تلفظ آهسته</button>
            ` : `
              <button class="btn btn-sm ${cinema.mode === "theater" ? "btn-primary" : "btn-secondary"}" id="modeTheaterBtn">🎬 زیرنویس فارسی زنده و تعاملی</button>
              <button class="btn btn-sm ${cinema.mode === "youtube" ? "btn-primary" : "btn-secondary"}" id="modeYoutubeBtn">📺 تماشای فیلم کامل (یوتیوب)</button>
              <button class="btn btn-sm ${cinema.mode === "local" ? "btn-success" : "btn-secondary"}" id="modeLocalBtn">📁 فایل از سیستم (بی‌تبلیغ)</button>
              <a class="btn btn-secondary btn-sm" href="${esc(m.youtubeSearch)}" target="_blank" rel="noopener">📺 یوتیوب ↗</a>
            `}
          </div>
        </div>

        ${m.parts && m.parts.length > 1 && cinema.mode === "youtube" ? `
          <div style="display:flex; gap:8px; padding:10px 16px; background:rgba(56,189,248,0.08); border-bottom:1px solid var(--border); flex-wrap:wrap; align-items:center;">
            <span style="font-size:0.8rem; font-weight:800; color:var(--accent);">انتخاب بخش / قسمت کامل:</span>
            ${m.parts.map((pt, pIdx) => `
              <button class="btn btn-sm ${cinema.partIdx === pIdx ? "btn-primary" : "btn-secondary"}" data-pick-part="${pIdx}">${esc(pt.label)}</button>
            `).join("")}
          </div>
        ` : ""}

        ${cinema.mode === "audio" ? `
          <div class="music-audio-stage ${isZh ? "zh-bg" : ""}">
            <div class="music-hero-row">
              ${m.coverArt
                ? `<img class="music-album-art" src="${esc(m.coverArt)}" alt="${esc(m.title)}" />`
                : `<div class="music-album-art">${m.posterEmoji || "🎵"}</div>`}
              <div style="flex:1; min-width:220px;">
                <span class="badge badge-done" style="margin-bottom:8px;">
                  ${cinema.localAudioUrl
                    ? "✅ نسخه کامل ذخیره‌شده در مرورگر (پخش کامل ۳–۴ دقیقه • آفلاین و بدون تبلیغ!)"
                    : "🎧 پیش‌نمایش ۳۰ ثانیه‌ای استودیویی Apple Music (فقط صدا • بدون تبلیغ)"}
                </span>
                <h2 style="font-size:1.45rem; font-weight:900; color:#fff;">${esc(m.title)}</h2>
                <p style="color:var(--accent); font-weight:700; margin:2px 0 8px;">🎤 ${esc(m.artist)}</p>
                <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
                  <label class="btn btn-primary btn-sm" style="cursor:pointer;">
                    📁 ${cinema.localAudioName ? "نسخه کامل: " + esc(cinema.localAudioName.slice(0, 18)) : "ذخیره دائمی فایل MP3 کامل (یک بار انتخاب کن!)"}
                    <input type="file" id="songLocalMp3Input" accept="audio/*" style="display:none;" />
                  </label>
                  <a class="btn btn-secondary btn-sm" href="https://music.youtube.com/search?q=${encodeURIComponent(m.artist + " " + m.title)}" target="_blank" rel="noopener">🎵 نسخه کامل در YouTube Music ↗</a>
                  ${cinema.localAudioUrl ? `<button class="btn btn-secondary btn-sm" id="songResetAudioBtn">↩️ حذف MP3 ذخیره شده</button>` : ""}
                </div>
              </div>
            </div>

            <audio id="songAudioEl" class="music-audio-el" src="${esc(cinema.localAudioUrl || m.audioUrl)}" controls preload="metadata" ${cinema.loopLine ? "loop" : ""}></audio>

            <div class="music-live-lyric-pill">
              <div class="${isZh ? "zh-font" : "ltr"} ${cinema.blindMode ? "blind-blur" : ""}" id="musicLiveOrig" style="font-size:1.25rem; font-weight:900; color:#fff; display:${cinema.showOrig ? "block" : "none"};">${esc(curLine.text)}</div>
              <div class="ltr ${cinema.blindMode ? "blind-blur" : ""}" id="musicLivePron" style="font-size:0.88rem; color:var(--accent); margin-top:4px; display:${cinema.showPron ? "block" : "none"};">${esc(curLine.tr)}${curLine.pron ? "  •  " + esc(curLine.pron) : ""}</div>
              <div class="${cinema.blindMode ? "blind-blur" : ""}" id="musicLiveFa" style="font-size:1.02rem; font-weight:800; color:#fde68a; margin-top:6px; display:${cinema.showFa ? "block" : "none"};">🇮🇷 ${esc(curLine.fa)}</div>
            </div>
          </div>
        ` : `<div class="cinema-screen ${isZh ? "zh-bg" : ""}">` }
          ${cinema.mode === "audio" ? "" : cinema.mode === "youtube" ? (
            ytEmbedSrc ? `
              <iframe id="ytCinemaIframe" class="yt-player-host" src="${esc(ytEmbedSrc)}" title="${esc(m.title)}" referrerpolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>
              <div class="video-sub-overlay" id="videoSubOverlay" style="display:${cinema.videoOverlay ? "flex" : "none"};">
                <div class="video-sub-pill">
                  <div class="video-sub-orig ${isZh ? "zh-font" : "ltr"} ${cinema.blindMode ? "blind-blur" : ""}" id="videoSubOrig" style="display:${cinema.showOrig && !cinema.localSrtCues.length ? "block" : "none"};">${esc(curLine.text)}</div>
                  <div class="video-sub-pron ${cinema.blindMode ? "blind-blur" : ""}" id="videoSubPron" style="display:${cinema.showPron && !cinema.localSrtCues.length ? "block" : "none"};">${esc(curLine.tr)}${curLine.pron ? "  •  " + esc(curLine.pron) : ""}</div>
                  <div class="video-sub-fa ${cinema.blindMode ? "blind-blur" : ""}" id="videoSubFa" style="display:${cinema.showFa ? "block" : "none"};">${esc(curLine.fa)}</div>
                </div>
              </div>
              <div id="ytErrorFallback" style="display:${cinema.ytErrorCode ? "flex" : "none"}; position:absolute; inset:0; background:rgba(7,11,22,0.94); z-index:12; flex-direction:column; align-items:center; justify-content:center; padding:24px; text-align:center; gap:10px;">
                <div style="font-size:2.4rem;">📺⚠️</div>
                <h4>پخش این ویدیو داخل فریم محدود شده (کد ${cinema.ytErrorCode})</h4>
                <p class="section-sub" style="max-width:460px; font-size:0.86rem;">می‌تونی مستقیم تو یوتیوب بازش کنی یا همینجا با <strong>«🗣️ تمرین تلفظ دیالوگ‌ها»</strong> و <strong>«📁 فایل از سیستم»</strong> ادامه بدی!</p>
                <div style="display:flex; gap:8px; flex-wrap:wrap; justify-content:center;">
                  <a class="btn btn-primary btn-sm" href="${esc(m.youtubeSearch)}" target="_blank" rel="noopener">📺 باز کردن مستقیم در یوتیوب ↗</a>
                  <button class="btn btn-secondary btn-sm" id="ytFallbackTheaterBtn">🗣️ تمرین تلفظ بدون یوتیوب</button>
                </div>
              </div>
            ` : `
              <div class="theater-visual">
                <div style="font-size:2.8rem; margin-bottom:8px;">📺</div>
                <h3>لینک مستقیم ویدیوی یوتیوب برای این اثر در دسترسه!</h3>
                <p class="section-sub" style="margin:8px 0 14px; max-width:520px;">
                  می‌تونی دکمه زیر رو بزنی تا تو یوتیوب باز شه، یا لینک هر سکانس یوتیوب رو تو کادر پایین بچسبونی تا همینجا با <strong>زیرنویس فارسی روی ویدیو</strong> پخش بشه؛ یا بری روی <strong>«🗣️ تمرین تلفظ»</strong> / <strong>«📁 فایل از سیستم»</strong>!
                </p>
                <div style="display:flex; gap:8px; flex-wrap:wrap; justify-content:center;">
                  <a class="btn btn-primary" href="${esc(m.youtubeSearch)}" target="_blank" rel="noopener">📺 جستجو و تماشا در یوتیوب ↗</a>
                  <button class="btn btn-secondary" id="switchBackTheaterBtn">🗣️ تمرین تلفظ و زیرنویس زنده</button>
                </div>
              </div>
            `
          ) : cinema.mode === "local" ? (
            cinema.localVideoUrl ? `
              <video id="localCinemaVideo" class="local-video-el" src="${esc(cinema.localVideoUrl)}" controls playsinline></video>
              <div class="video-sub-top-badge" id="videoSubBadge" style="display:${cinema.videoOverlay ? "block" : "none"};">
                🇮🇷 پخش بدون تبلیغ ${cinema.localSrtCues.length ? "• فایل زیرنویس SRT فعال" : "• زیرنویس هوشمند سکانس"}
              </div>
              <div class="video-sub-overlay" id="videoSubOverlay" style="display:${cinema.videoOverlay ? "flex" : "none"};">
                <div class="video-sub-pill">
                  <div class="video-sub-orig ${isZh ? "zh-font" : "ltr"} ${cinema.blindMode ? "blind-blur" : ""}" id="videoSubOrig" style="display:${cinema.showOrig && !cinema.localSrtCues.length ? "block" : "none"};">${esc(curLine.text)}</div>
                  <div class="video-sub-pron ${cinema.blindMode ? "blind-blur" : ""}" id="videoSubPron" style="display:${cinema.showPron && !cinema.localSrtCues.length ? "block" : "none"};">${esc(curLine.tr)}${curLine.pron ? "  •  " + esc(curLine.pron) : ""}</div>
                  <div class="video-sub-fa ${cinema.blindMode ? "blind-blur" : ""}" id="videoSubFa" style="display:${cinema.showFa ? "block" : "none"};">${esc(curLine.fa)}</div>
                </div>
              </div>
            ` : `
              <div class="theater-visual">
                <div style="font-size:2.8rem; margin-bottom:8px;">📁🎬</div>
                <h3>پخش فیلم یا آهنگ از کامپیوتر/گوشی (۱۰۰٪ بدون تبلیغ و فیلترشکن!)</h3>
                <p class="section-sub" style="margin:8px 0 16px; max-width:540px;">
                  فایل ویدیو (<code>.mp4 / .mkv / .webm</code>) یا آهنگ (<code>.mp3</code>) رو انتخاب کن و اگه فایل زیرنویس فارسی (<code>.srt / .vtt</code>) هم داری بنداز روش تا دقیقاً روی خود فیلم بیفته!
                </p>
                <div style="display:flex; gap:10px; flex-wrap:wrap; justify-content:center;">
                  <label class="btn btn-success btn-lg" style="cursor:pointer;">
                    📁 انتخاب فایل فیلم یا آهنگ
                    <input type="file" id="localVideoInput" accept="video/*,audio/*" style="display:none;" />
                  </label>
                  <label class="btn btn-secondary btn-lg" style="cursor:pointer;">
                    💬 انتخاب فایل زیرنویس فارسی (.srt / .vtt)
                    <input type="file" id="localSrtInput" accept=".srt,.vtt,text/plain" style="display:none;" />
                  </label>
                </div>
              </div>
            `
          ) : `
            <div class="theater-visual">
              <div class="shadowing-banner" id="shadowBanner" style="display:${cinema.shadowWaiting ? "block" : "none"};">
                🎙️ نوبت توئه! همین جمله رو با صدای بلند تکرار کن...
              </div>
              <div class="theater-speaker-pill" id="theaterSpeaker">🎙️ ${esc(curLine.speaker)} • دیالوگ ${cinema.activeIdx + 1} از ${m.lines.length}</div>
              <div class="theater-sub-orig ${isZh ? "zh-font" : "ltr"} ${cinema.blindMode ? "blind-blur" : ""}" id="theaterOrig" style="display:${cinema.showOrig ? "block" : "none"};">
                ${esc(curLine.text)}
              </div>
              <div class="theater-sub-tr ltr ${cinema.blindMode ? "blind-blur" : ""}" id="theaterTr" style="display:${cinema.showPron ? "block" : "none"};">
                ${esc(curLine.tr)}
              </div>
              <div class="theater-sub-pron ${cinema.blindMode ? "blind-blur" : ""}" id="theaterPron" style="display:${cinema.showPron && curLine.pron ? "block" : "none"};">
                ${curLine.pron ? "تلفظ فارسی: " + esc(curLine.pron) : ""}
              </div>
              <div class="theater-sub-fa ${cinema.blindMode ? "blind-blur" : ""}" id="theaterFa" style="display:${cinema.showFa ? "inline-block" : "none"};">
                ${esc(curLine.fa)}
              </div>
            </div>
          `}
        ${cinema.mode === "audio" ? "" : "</div>"}

        ${cinema.mode === "youtube" ? `
          <div class="yt-paste-bar">
            <div style="display:flex; justify-content:space-between; align-items:center; width:100%; flex-wrap:wrap; gap:8px;">
              <span style="font-size:0.78rem; color:var(--text-muted);">
                🇮🇷 <strong>زیرنویس فارسیِ کل فیلم کامل:</strong> در پلیر بالا بزن روی <strong>CC ← چرخ‌دنده ⚙️ ← Subtitles ← Auto-translate ← Persian</strong> (یا فایل زیرنویس <code>.srt</code> فارسی رو اینجا بنداز مستقیم روی فیلم!).
              </span>
              <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
                <label class="chip-toggle ${cinema.localSrtCues.length ? "on" : ""}" style="cursor:pointer;">
                  💬 ${cinema.localSrtCues.length ? `SRT فعال (${cinema.localSrtCues.length} خط)` : "بارگذاری زیرنویس SRT فارسی روی فیلم"}
                  <input type="file" id="ytSrtInput" accept=".srt,.vtt,text/plain" style="display:none;" />
                </label>
                <button class="chip-toggle ${cinema.videoOverlay ? "on" : ""}" id="toggleVideoOverlayBtn">🇮🇷 زیرنویس شناور روی فیلم</button>
                <button class="chip-toggle" id="subOffsetMinusBtn" title="زیرنویس ۲ ثانیه زودتر">-2s</button>
                <span style="font-size:0.74rem; color:var(--accent); font-weight:700;" id="subOffsetLabel">${cinema.subOffset >= 0 ? "+" : ""}${cinema.subOffset}s</span>
                <button class="chip-toggle" id="subOffsetPlusBtn" title="زیرنویس ۲ ثانیه دیرتر">+2s</button>
              </div>
            </div>
            <input type="text" class="yt-paste-input ltr" id="customYtInput" placeholder="یا لینک هر فیلم/قسمت یوتیوب دیگه‌ای رو اینجا بچسبون تا همینجا پخش شه..." value="${esc(cinema.customYtId)}" />
            <button class="btn btn-primary btn-sm" id="loadCustomYtBtn">▶️ پخش همین لینک</button>
          </div>
        ` : ""}

        ${cinema.mode === "local" && cinema.localVideoUrl ? `
          <div class="local-drop-bar">
            <span style="font-size:0.8rem; color:#86efac; font-weight:700;">🎬 ${esc(cinema.localVideoName)}</span>
            ${cinema.localSrtName ? `<span class="badge badge-done">💬 ${esc(cinema.localSrtName)} (${cinema.localSrtCues.length} خط)</span>` : ""}
            <label class="btn btn-secondary btn-sm" style="cursor:pointer; margin-right:auto;">
              📁 عوض کردن ویدیو
              <input type="file" id="localVideoInput" accept="video/*,audio/*" style="display:none;" />
            </label>
            <label class="btn btn-secondary btn-sm" style="cursor:pointer;">
              💬 افزودن فایل زیرنویس SRT فارسی
              <input type="file" id="localSrtInput" accept=".srt,.vtt,text/plain" style="display:none;" />
            </label>
            <button class="chip-toggle ${cinema.videoOverlay ? "on" : ""}" id="toggleVideoOverlayBtn">🇮🇷 زیرنویس روی فیلم</button>
          </div>
        ` : ""}

        <!-- Cinema Control Deck (shown for Theater, Audio & Local modes — hidden on YouTube so no broken/mismatched buttons appear!) -->
        ${cinema.mode !== "youtube" ? `
        <div class="cinema-controls">
          <div class="cinema-timeline-bar">
            <span class="badge" id="cinemaLineCounter">${cinema.activeIdx + 1} / ${m.lines.length}</span>
            <div class="cinema-scrubber" title="روی هر تکه کلیک کن تا بپری رو همون دیالوگ!">
              ${m.lines.map((_, i) => `
                <div class="scrub-seg ${i === cinema.activeIdx ? "active" : ""} ${cinema.passedSet.has(i) && i !== cinema.activeIdx ? "passed" : ""}" data-scrub-idx="${i}"></div>
              `).join("")}
            </div>
          </div>

          <div class="cinema-btn-row">
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button class="btn btn-primary btn-sm" id="cinemaPlayBtn">${cinema.playing ? "⏸️ توقف" : (cinema.mode === "audio" ? "▶️ پخش آهنگ" : "▶️ پخش سکانس")}</button>
              <button class="btn btn-secondary btn-sm" id="cinemaPrevBtn" title="دیالوگ قبلی">⏮️</button>
              <button class="btn btn-secondary btn-sm" id="cinemaNextBtn" title="دیالوگ بعدی">⏭️</button>
              <button class="chip-toggle ${cinema.slow ? "on" : ""}" id="toggleSlowBtn">🐢 آهسته (0.7x)</button>
              <button class="chip-toggle ${cinema.loopLine ? "on" : ""}" id="toggleLoopBtn">🔁 ${cinema.mode === "audio" ? "تکرار آهنگ" : "تکرار همین جمله"}</button>
              ${cinema.mode === "theater" ? `<button class="chip-toggle ${cinema.shadowMode ? "on" : ""}" id="toggleShadowBtn" title="بعد هر جمله ۲.۵ ثانیه مکث می‌کنه تا بلند تکرار کنی">🎙️ سایه‌گویی</button>` : ""}
            </div>

            <div class="cinema-toggle-group">
              <button class="chip-toggle ${cinema.blindMode ? "on" : ""}" id="toggleBlindBtn" title="متن رو تار می‌کنه تا فقط با گوش بفهمی">🙈 چالش گوش</button>
              <button class="chip-toggle ${cinema.showOrig ? "on" : ""}" id="toggleOrigBtn">نوشتار اصلی</button>
              <button class="chip-toggle ${cinema.showPron ? "on" : ""}" id="togglePronBtn">تلفظ</button>
              <button class="chip-toggle ${cinema.showFa ? "on" : ""}" id="toggleFaBtn">زیرنویس فارسی</button>
            </div>
          </div>
        </div>
        ` : ""}
      </div>

      <!-- Live Watch-and-Learn Movie Notebook -->
      <div class="card" style="margin-bottom:18px; border-color:rgba(168,85,247,0.35);">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
          <strong>✍️ دفترچه زنده حین تماشای فیلم (هر کلمه‌ای وسط فیلم شنیدی، همینجا شکارش کن!)</strong>
          <span class="badge badge-b1">+5 XP و ورود مستقیم به مرور هوشمند SRS</span>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <input type="text" id="liveNoteWord" class="yt-paste-input ${isZh ? "zh-font" : "ltr"}" placeholder="${isZh ? "کلمه یا جمله چینی که الان تو فیلم شنیدی..." : "کلمه یا جمله روسی که الان تو فیلم شنیدی..."}" />
          <input type="text" id="liveNoteFa" class="yt-paste-input" placeholder="معنی فارسیش..." />
          <button class="btn btn-secondary btn-sm" id="liveNoteSpeakBtn">🔊 بشنو</button>
          <button class="btn btn-primary btn-sm" id="liveNoteSaveBtn">+🧠 ذخیره در مرور هوشمند</button>
        </div>
      </div>

      <div class="card-subtle" style="margin-bottom:18px;">
        <strong>🎬 درباره این اثر:</strong> <span style="color:var(--text-muted); font-size:0.9rem;">${esc(m.intro)}</span>
      </div>

      <!-- Synced 4-Layer Interactive Subtitle Script -->
      <div class="section-header" style="margin-bottom:12px;">
        <div>
          <h3 style="font-size:1.15rem;">📜 فیلمنامه زنده و همگام (روی هر دیالوگ بزنی از همونجا پخش می‌شه و رنگی می‌شه!)</h3>
          <p class="section-sub" style="font-size:0.83rem;">روی هر کلمه کلیک کنی تلفظش پخش می‌شه و با دکمه <strong>+🧠</strong> مستقیم می‌ره تو مرور هوشمندت!</p>
        </div>
      </div>

      <div style="display:flex; flex-direction:column; gap:12px; margin-bottom:26px;">
        ${m.lines.map((ln, idx) => {
          const isAct = idx === cinema.activeIdx;
          const isPassed = cinema.passedSet.has(idx) && !isAct;
          return `
            <div class="lyric-line ${isAct ? "active-line" : ""} ${isPassed ? "passed-line" : ""}" data-line-idx="${idx}" id="mediaLine_${idx}">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
                <div style="display:flex; align-items:center; gap:8px;">
                  <span class="badge ${isZh ? "badge-zh" : "badge-ru"}">${idx + 1} • ${esc(ln.speaker)}</span>
                  <span class="line-status-pill ${isAct && cinema.playing ? "live" : isPassed ? "done" : ""}" style="display:${(isAct && cinema.playing) || isPassed ? "inline-block" : "none"};">
                    ${isAct && cinema.playing ? "🔊 در حال پخش..." : isPassed ? "✓ رد شد" : ""}
                  </span>
                </div>
                <div style="display:flex; gap:6px;">
                  <button class="audio-btn" data-play-from="${idx}">▶️ پخش از اینجا</button>
                  <button class="audio-btn slow" data-speak="${esc(ln.text)}" data-speak-lang="${m.lang}" data-speak-slow="1">🐢 آهسته</button>
                </div>
              </div>

              <div data-layer="orig" class="${isZh ? "zh-font" : "ltr"} ${cinema.blindMode ? "blind-blur" : ""}" style="font-size:1.2rem; font-weight:900; color:#fff; margin-top:4px; display:${cinema.showOrig ? "block" : "none"};">${esc(ln.text)}</div>

              <div data-layer="pron" class="${cinema.blindMode ? "blind-blur" : ""}" style="display:${cinema.showPron ? "flex" : "none"}; flex-wrap:wrap; gap:10px; align-items:center;">
                <span class="ltr" style="font-size:0.86rem; color:var(--accent); font-weight:700;">${esc(ln.tr)}</span>
                ${ln.pron ? `<span style="font-size:0.84rem; color:#cbd5e1;">🗣️ تلفظ: <strong>${esc(ln.pron)}</strong></span>` : ""}
              </div>

              <div data-layer="fa" class="${cinema.blindMode ? "blind-blur" : ""}" style="color:#fde68a; font-weight:800; font-size:0.98rem; display:${cinema.showFa ? "block" : "none"};">🇮🇷 ${esc(ln.fa)}</div>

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

      <!-- Interactive Multi-Part Cinema Exam -->
      <div class="card" id="cinemaExamBox">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
          <div>
            <span class="badge badge-b1">📝 امتحان نهایی این فیلم / سکانس</span>
            <h3 style="margin-top:6px;">دیالوگ‌ها رو دیدی و شنیدی؟ الان خودت رو محک بزن! (+80 XP)</h3>
          </div>
          ${cinema.examSubmitted ? `
            <span class="badge badge-done" style="font-size:0.95rem; padding:6px 14px;">🏆 نمره: ${examGrade} (${examCorrect}/${m.quiz.length})</span>
          ` : ""}
        </div>

        <div style="display:flex; flex-direction:column; gap:16px;">
          ${m.quiz.map((q, qIdx) => {
            const refLine = typeof q.lineIdx === "number" ? m.lines[q.lineIdx] : null;
            const chosen = cinema.examAnswers[qIdx];
            const isListenQ = q.type === "listen";
            return `
              <div class="card-subtle">
                <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
                  <span class="badge ${isListenQ ? "badge-b1" : ""}">سوال ${qIdx + 1} • ${isListenQ ? "🎧 درک شنیداری سکانس" : "✍️ جای خالی دیالوگ"}</span>
                  ${refLine ? `<button class="audio-btn" data-speak="${esc(refLine.text)}" data-speak-lang="${m.lang}">🔊 بشنو همین دیالوگ رو</button>` : ""}
                </div>

                ${isListenQ ? `
                  <div style="font-size:1.02rem; font-weight:800; color:#fde68a; margin-bottom:10px;">${esc(q.question)}</div>
                ` : `
                  <div class="${isZh ? "zh-font" : "ltr"}" style="font-size:1.18rem; font-weight:900; margin-bottom:6px;">${esc(q.prompt)}</div>
                  <div style="font-size:0.84rem; color:var(--text-muted); margin-bottom:10px;">راهنما: <strong>${esc(q.hint)}</strong></div>
                `}

                <div class="quiz-options" style="margin-top:8px;">
                  ${q.options.map((opt) => {
                    let cls = "";
                    if (chosen) {
                      if (opt === q.answer) cls = "correct";
                      else if (opt === chosen && opt !== q.answer) cls = "wrong";
                    }
                    return `<button class="quiz-option ${!isListenQ && isZh ? "zh-font" : ""} ${!isListenQ && !isZh ? "ltr" : ""} ${cls}" data-mq-idx="${qIdx}" data-mq-val="${esc(opt)}">${esc(opt)}</button>`;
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
    if (activeMediaId === "__private__") {
      bindPrivateCinema();
      return;
    }
    if (!activeMediaId) {
      document.getElementById("openPrivateCinemaBtn")?.addEventListener("click", () => {
        activeMediaId = "__private__";
        render();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
      document.querySelectorAll("[data-mfilter]").forEach((b) => {
        b.addEventListener("click", () => {
          mediaFilter = b.dataset.mfilter;
          render();
        });
      });
      document.querySelectorAll("[data-open-media]").forEach((card) => {
        card.addEventListener("click", () => {
          activeMediaId = card.dataset.openMedia;
          resetCinemaFor(activeMediaId);
          render();
          window.scrollTo({ top: 0, behavior: "smooth" });
        });
      });
      return;
    }

    const m = window.MEDIA_LAB.find((x) => x.id === activeMediaId);
    if (!m) return;

    document.getElementById("backMediaBtn")?.addEventListener("click", () => {
      cleanupRunningTasks();
      cinema.playing = false;
      activeMediaId = null;
      render();
    });

    // Mode switchers
    document.getElementById("modeAudioBtn")?.addEventListener("click", () => {
      cleanupRunningTasks();
      destroyYtPlayer();
      cinema.playing = false;
      cinema.mode = "audio";
      render();
    });
    document.getElementById("modeTheaterBtn")?.addEventListener("click", () => {
      cleanupRunningTasks();
      destroyYtPlayer();
      cinema.playing = false;
      cinema.mode = "theater";
      render();
    });
    document.getElementById("switchBackTheaterBtn")?.addEventListener("click", () => {
      destroyYtPlayer();
      cinema.mode = "theater";
      render();
    });
    document.getElementById("ytFallbackTheaterBtn")?.addEventListener("click", () => {
      destroyYtPlayer();
      cinema.ytErrorCode = 0;
      cinema.mode = "theater";
      render();
    });
    document.getElementById("modeYoutubeBtn")?.addEventListener("click", () => {
      cleanupRunningTasks();
      destroyYtPlayer();
      cinema.playing = false;
      cinema.mode = "youtube";
      render();
    });
    document.getElementById("modeLocalBtn")?.addEventListener("click", () => {
      cleanupRunningTasks();
      destroyYtPlayer();
      cinema.playing = false;
      cinema.mode = "local";
      render();
    });
    document.getElementById("loadCustomYtBtn")?.addEventListener("click", () => {
      const val = document.getElementById("customYtInput")?.value || "";
      if (!extractYouTubeId(val)) {
        window.showToast("لطفاً یک لینک معتبر یوتیوب وارد کن!");
        return;
      }
      destroyYtPlayer();
      cinema.customYtId = val;
      render();
    });

    // Floating on-video subtitle toggle & timing offset
    document.getElementById("toggleVideoOverlayBtn")?.addEventListener("click", () => {
      cinema.videoOverlay = !cinema.videoOverlay;
      updateCinemaDOM(m);
      document.getElementById("toggleVideoOverlayBtn")?.classList.toggle("on", cinema.videoOverlay);
    });
    document.getElementById("subOffsetMinusBtn")?.addEventListener("click", () => {
      cinema.subOffset -= 2;
      const lbl = document.getElementById("subOffsetLabel");
      if (lbl) lbl.textContent = `${cinema.subOffset >= 0 ? "+" : ""}${cinema.subOffset}s`;
    });
    document.getElementById("subOffsetPlusBtn")?.addEventListener("click", () => {
      cinema.subOffset += 2;
      const lbl = document.getElementById("subOffsetLabel");
      if (lbl) lbl.textContent = `${cinema.subOffset >= 0 ? "+" : ""}${cinema.subOffset}s`;
    });

    // Part / Episode switcher
    document.querySelectorAll("[data-pick-part]").forEach((b) => {
      b.addEventListener("click", () => {
        destroyYtPlayer();
        cinema.partIdx = Number(b.dataset.pickPart);
        cinema.customYtId = "";
        render();
      });
    });

    // Load SRT directly onto YouTube video (auto-detects UTF-8 & Windows-1256 Persian)!
    document.getElementById("ytSrtInput")?.addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const cues = parseSubtitleFile(decodeSubtitleBuffer(reader.result));
        cinema.localSrtCues = cues;
        cinema.localSrtName = file.name;
        cinema.videoOverlay = true;
        window.showToast(`💬 زیرنویس «${file.name}» (${cues.length} خط) روی ویدیو فعال شد!`);
        render();
      };
      reader.readAsArrayBuffer(file);
    });

    // Live Movie Notebook (instant speak + save to SRS while watching!)
    document.getElementById("liveNoteSpeakBtn")?.addEventListener("click", () => {
      const w = (document.getElementById("liveNoteWord")?.value || "").trim();
      if (!w) { window.showToast("اول یک کلمه یا جمله بنویس!"); return; }
      window.AudioEngine.speak(w, m.lang);
    });
    document.getElementById("liveNoteSaveBtn")?.addEventListener("click", () => {
      const w = (document.getElementById("liveNoteWord")?.value || "").trim();
      const fa = (document.getElementById("liveNoteFa")?.value || "").trim();
      if (!w || !fa) { window.showToast("هم کلمه و هم معنی فارسیش رو بنویس!"); return; }
      window.SRS.addCustomWord(m.lang, { w, tr: "", pron: "", fa, ex: w, exFa: fa }, m.title);
      document.getElementById("liveNoteWord").value = "";
      document.getElementById("liveNoteFa").value = "";
      updateChrome();
      window.showToast(`🧠 «${w}» مستقیم رفت تو مرور هوشمندت (+5 XP)!`);
    });

    // Attach YouTube IFrame API live sync when in YouTube mode!
    if (cinema.mode === "youtube" && document.getElementById("ytCinemaIframe")) {
      destroyYtPlayer();
      ensureYouTubeAPI(() => {
        if (currentView !== "media" || activeMediaId !== m.id || cinema.mode !== "youtube") return;
        const iframeEl = document.getElementById("ytCinemaIframe");
        if (!iframeEl) return;
        try {
          ytPlayerInstance = new window.YT.Player("ytCinemaIframe", {
            events: {
              onReady: () => {
                if (cinema.slow && ytPlayerInstance.setPlaybackRate) {
                  ytPlayerInstance.setPlaybackRate(0.75);
                }
              },
              onError: (ev) => {
                cinema.ytErrorCode = ev && ev.data ? ev.data : 150;
                const fb = document.getElementById("ytErrorFallback");
                if (fb) fb.style.display = "flex";
              },
              onStateChange: (ev) => {
                if (ev.data === window.YT.PlayerState.PLAYING) {
                  cinema.playing = true;
                  if (ytSyncInterval) clearInterval(ytSyncInterval);
                  ytSyncInterval = setInterval(() => {
                    if (!ytPlayerInstance || typeof ytPlayerInstance.getCurrentTime !== "function") return;
                    const t = ytPlayerInstance.getCurrentTime() + cinema.subOffset;
                    if (cinema.localSrtCues.length) {
                      const cue = cinema.localSrtCues.find((c) => t >= c.start && t <= c.end);
                      const vOverlay = document.getElementById("videoSubOverlay");
                      const vOrig = document.getElementById("videoSubOrig");
                      const vPron = document.getElementById("videoSubPron");
                      const vFa = document.getElementById("videoSubFa");
                      if (vOverlay) vOverlay.style.display = cinema.videoOverlay && cue ? "flex" : "none";
                      if (vOrig) vOrig.style.display = "none";
                      if (vPron) vPron.style.display = "none";
                      if (vFa && cue) { vFa.style.display = "block"; vFa.textContent = cue.fa; }
                      return;
                    }
                    const foundIdx = m.lines.findIndex((ln) => t >= ln.start && t < ln.end);
                    if (foundIdx !== -1 && foundIdx !== cinema.activeIdx) {
                      for (let k = 0; k < foundIdx; k++) cinema.passedSet.add(k);
                      cinema.activeIdx = foundIdx;
                      updateCinemaDOM(m);
                    }
                  }, 250);
                } else {
                  cinema.playing = false;
                  if (ytSyncInterval) {
                    clearInterval(ytSyncInterval);
                    ytSyncInterval = null;
                  }
                }
              }
            }
          });
        } catch (e) {}
      });
    }

    // Attach Local Video/Audio & SRT Persian Subtitle Sync!
    document.getElementById("localVideoInput")?.addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;
      if (cinema.localVideoUrl) URL.revokeObjectURL(cinema.localVideoUrl);
      cinema.localVideoUrl = URL.createObjectURL(file);
      cinema.localVideoName = file.name;
      window.showToast(`🎬 «${file.name}» آماده پخشه (صفر تبلیغ)!`);
      render();
    });

    document.getElementById("localSrtInput")?.addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const cues = parseSubtitleFile(decodeSubtitleBuffer(reader.result));
        cinema.localSrtCues = cues;
        cinema.localSrtName = file.name;
        cinema.videoOverlay = true;
        window.showToast(`💬 زیرنویس «${file.name}» بارگذاری شد (${cues.length} خط)!`);
        render();
      };
      reader.readAsArrayBuffer(file);
    });

    const localVid = document.getElementById("localCinemaVideo");
    if (localVid) {
      localVid.playbackRate = cinema.slow ? 0.75 : 1.0;
      localVid.addEventListener("timeupdate", () => {
        const t = localVid.currentTime + cinema.subOffset;
        if (cinema.localSrtCues.length) {
          const cue = cinema.localSrtCues.find((c) => t >= c.start && t <= c.end);
          const vFa = document.getElementById("videoSubFa");
          const vOverlay = document.getElementById("videoSubOverlay");
          if (vOverlay) vOverlay.style.display = cinema.videoOverlay && cue ? "flex" : "none";
          if (vFa && cue) vFa.textContent = cue.fa;
        } else {
          const foundIdx = m.lines.findIndex((ln) => t >= ln.start && t < ln.end);
          if (foundIdx !== -1 && foundIdx !== cinema.activeIdx) {
            for (let k = 0; k < foundIdx; k++) cinema.passedSet.add(k);
            cinema.activeIdx = foundIdx;
            updateCinemaDOM(m);
          }
        }
      });
    }

    // Spotify-style Audio-Only Music Player bindings!
    const songAudio = document.getElementById("songAudioEl");
    if (songAudio) {
      songAudio.playbackRate = cinema.slow ? 0.75 : 1.0;
      songAudio.loop = cinema.loopLine;
      songAudio.addEventListener("timeupdate", () => {
        const dur = songAudio.duration || 30;
        const pct = Math.min(0.999, songAudio.currentTime / dur);
        const idx = Math.floor(pct * m.lines.length);
        if (idx !== cinema.activeIdx && m.lines[idx]) {
          for (let k = 0; k < idx; k++) cinema.passedSet.add(k);
          cinema.activeIdx = idx;
          cinema.playing = !songAudio.paused;
          updateCinemaDOM(m);
        }
      });
      songAudio.addEventListener("play", () => { cinema.playing = true; updateCinemaDOM(m); });
      songAudio.addEventListener("pause", () => { cinema.playing = false; updateCinemaDOM(m); });
    }
    document.getElementById("songLocalMp3Input")?.addEventListener("change", (e) => {
      const f = e.target.files[0];
      if (!f) return;
      if (cinema.localAudioUrl) URL.revokeObjectURL(cinema.localAudioUrl);
      cinema.localAudioUrl = URL.createObjectURL(f);
      cinema.localAudioName = f.name;
      SongVault.save(m.id, f).then(() => {
        window.showToast(`🎵 فایل کامل «${f.name}» برای همیشه در مرورگرت ذخیره شد!`);
      }).catch(() => {
        window.showToast(`🎵 فایل کامل «${f.name}» روی پلیر بارگذاری شد!`);
      });
      render();
    });
    document.getElementById("songResetAudioBtn")?.addEventListener("click", () => {
      if (cinema.localAudioUrl) URL.revokeObjectURL(cinema.localAudioUrl);
      cinema.localAudioUrl = "";
      cinema.localAudioName = "";
      SongVault.remove(m.id).catch(() => {});
      window.showToast("فایل MP3 ذخیره‌شده پاک شد و به پیش‌نمایش آنلاین برگشت.");
      render();
    });

    // Play / Pause / Next / Prev (clean, zero broken references!)
    document.getElementById("cinemaPlayBtn")?.addEventListener("click", () => {
      if (cinema.mode === "audio" && songAudio) {
        if (songAudio.paused) songAudio.play().catch(() => {});
        else songAudio.pause();
        return;
      }
      if (cinema.mode === "local" && localVid) {
        if (localVid.paused) localVid.play().catch(() => {});
        else localVid.pause();
        return;
      }
      if (cinema.playing) {
        cleanupRunningTasks();
        cinema.playing = false;
        cinema.shadowWaiting = false;
        updateCinemaDOM(m);
      } else {
        playCinemaFrom(m, cinema.activeIdx);
      }
    });

    function jumpToLine(idx) {
      const clamped = Math.max(0, Math.min(idx, m.lines.length - 1));
      for (let k = 0; k < clamped; k++) cinema.passedSet.add(k);
      cinema.activeIdx = clamped;
      if (cinema.mode === "audio" && songAudio) {
        const dur = songAudio.duration || 30;
        songAudio.currentTime = (clamped / m.lines.length) * dur;
        songAudio.play().catch(() => {});
        updateCinemaDOM(m);
      } else if (cinema.mode === "local" && localVid) {
        localVid.currentTime = Math.max(0, m.lines[clamped].start - cinema.subOffset);
        updateCinemaDOM(m);
      } else if (cinema.mode === "youtube") {
        // Speak the clicked line clearly without destroying YouTube!
        updateCinemaDOM(m);
        window.AudioEngine.speak(m.lines[clamped].text, m.lang, { slow: cinema.slow });
      } else {
        playCinemaFrom(m, clamped);
      }
    }

    document.getElementById("cinemaPrevBtn")?.addEventListener("click", () => jumpToLine(cinema.activeIdx - 1));
    document.getElementById("cinemaNextBtn")?.addEventListener("click", () => jumpToLine(cinema.activeIdx + 1));

    // Scrubber segments & direct line click
    document.querySelectorAll("[data-scrub-idx]").forEach((seg) => {
      seg.addEventListener("click", () => jumpToLine(Number(seg.dataset.scrubIdx)));
    });
    document.querySelectorAll("[data-play-from]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const idx = Number(btn.dataset.playFrom);
        if (cinema.mode === "theater") {
          playCinemaFrom(m, idx);
        } else {
          jumpToLine(idx);
        }
      });
    });
    document.querySelectorAll("[data-line-idx]").forEach((card) => {
      card.addEventListener("click", (e) => {
        if (e.target.closest("button")) return;
        const idx = Number(card.dataset.lineIdx);
        if (cinema.blindMode) card.classList.toggle("revealed-blind");
        jumpToLine(idx);
      });
    });

    // Study superpower toggles (ALL update in-place WITHOUT restarting video/audio!)
    document.getElementById("toggleSlowBtn")?.addEventListener("click", () => {
      cinema.slow = !cinema.slow;
      if (songAudio) songAudio.playbackRate = cinema.slow ? 0.75 : 1;
      if (localVid) localVid.playbackRate = cinema.slow ? 0.75 : 1;
      updateCinemaDOM(m);
      window.showToast(cinema.slow ? "🐢 سرعت آهسته (0.75x) فعال شد" : "⚡ سرعت عادی (1.0x)");
    });
    document.getElementById("toggleLoopBtn")?.addEventListener("click", () => {
      cinema.loopLine = !cinema.loopLine;
      if (songAudio) songAudio.loop = cinema.loopLine;
      updateCinemaDOM(m);
      window.showToast(cinema.loopLine ? "🔁 حالت تکرار روشن شد!" : "حالت تکرار خاموش شد.");
    });
    document.getElementById("toggleShadowBtn")?.addEventListener("click", () => {
      cinema.shadowMode = !cinema.shadowMode;
      updateCinemaDOM(m);
      window.showToast(cinema.shadowMode ? "🎙️ سایه‌گویی روشن شد! بعد هر جمله مکث می‌کنه تا بلند تکرار کنی." : "سایه‌گویی خاموش شد.");
    });
    document.getElementById("toggleBlindBtn")?.addEventListener("click", () => {
      cinema.blindMode = !cinema.blindMode;
      updateCinemaDOM(m);
    });
    document.getElementById("toggleOrigBtn")?.addEventListener("click", () => {
      cinema.showOrig = !cinema.showOrig;
      updateCinemaDOM(m);
    });
    document.getElementById("togglePronBtn")?.addEventListener("click", () => {
      cinema.showPron = !cinema.showPron;
      updateCinemaDOM(m);
    });
    document.getElementById("toggleFaBtn")?.addEventListener("click", () => {
      cinema.showFa = !cinema.showFa;
      updateCinemaDOM(m);
    });

    // Save word from movie directly to SRS deck!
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

    // Exam handlers — update ONLY #cinemaExamBox in-place so video/audio NEVER resets!
    function bindExamButtons() {
      const box = document.getElementById("cinemaExamBox");
      if (!box) return;
      box.querySelectorAll("[data-mq-idx]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const qIdx = Number(btn.dataset.mqIdx);
          const val = btn.dataset.mqVal;
          const q = m.quiz[qIdx];
          cinema.examAnswers[qIdx] = val;
          if (val === q.answer) {
            if (q.type !== "listen") window.AudioEngine.speak(val, m.lang);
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
        cinema.examAnswers = {};
        cinema.examSubmitted = false;
        refreshExamBox();
      });

      box.querySelector("#completeMediaBtn")?.addEventListener("click", () => {
        cinema.examSubmitted = true;
        window.SRS.markMediaCompleted(m.id);
        window.SRS.addXp(20);
        updateChrome();
        launchConfetti();
        window.showToast("🏆 ایول! امتحان این سکانس ثبت شد (+80 XP)!");
        refreshExamBox();
      });
    }

    function refreshExamBox() {
      const box = document.getElementById("cinemaExamBox");
      if (!box) return;
      const isZh = m.lang === "zh";
      let examCorrect = 0;
      m.quiz.forEach((q, idx) => { if (cinema.examAnswers[idx] === q.answer) examCorrect += 1; });
      const examPct = m.quiz.length ? Math.round((examCorrect / m.quiz.length) * 100) : 100;
      const examGrade = examPct === 100 ? "S+" : examPct >= 75 ? "A" : examPct >= 50 ? "B" : "C";
      box.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
          <div>
            <span class="badge badge-b1">📝 امتحان نهایی این فیلم / سکانس</span>
            <h3 style="margin-top:6px;">دیالوگ‌ها رو دیدی و شنیدی؟ الان خودت رو محک بزن! (+80 XP)</h3>
          </div>
          ${cinema.examSubmitted ? `<span class="badge badge-done" style="font-size:0.95rem; padding:6px 14px;">🏆 نمره: ${examGrade} (${examCorrect}/${m.quiz.length})</span>` : ""}
        </div>
        <div style="display:flex; flex-direction:column; gap:16px;">
          ${m.quiz.map((q, qIdx) => {
            const refLine = typeof q.lineIdx === "number" ? m.lines[q.lineIdx] : null;
            const chosen = cinema.examAnswers[qIdx];
            const isListenQ = q.type === "listen";
            return `
              <div class="card-subtle">
                <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
                  <span class="badge ${isListenQ ? "badge-b1" : ""}">سوال ${qIdx + 1} • ${isListenQ ? "🎧 درک شنیداری سکانس" : "✍️ جای خالی دیالوگ"}</span>
                  ${refLine ? `<button class="audio-btn" data-speak="${esc(refLine.text)}" data-speak-lang="${m.lang}">🔊 بشنو همین دیالوگ رو</button>` : ""}
                </div>
                ${isListenQ
                  ? `<div style="font-size:1.02rem; font-weight:800; color:#fde68a; margin-bottom:10px;">${esc(q.question)}</div>`
                  : `<div class="${isZh ? "zh-font" : "ltr"}" style="font-size:1.18rem; font-weight:900; margin-bottom:6px;">${esc(q.prompt)}</div><div style="font-size:0.84rem; color:var(--text-muted); margin-bottom:10px;">راهنما: <strong>${esc(q.hint)}</strong></div>`
                }
                <div class="quiz-options" style="margin-top:8px;">
                  ${q.options.map((opt) => {
                    let cls = "";
                    if (chosen) {
                      if (opt === q.answer) cls = "correct";
                      else if (opt === chosen && opt !== q.answer) cls = "wrong";
                    }
                    return `<button class="quiz-option ${!isListenQ && isZh ? "zh-font" : ""} ${!isListenQ && !isZh ? "ltr" : ""} ${cls}" data-mq-idx="${qIdx}" data-mq-val="${esc(opt)}">${esc(opt)}</button>`;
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
  // VIEW 7: FOUNDATIONS (Cyrillic Soundboard, 4 Tones, Cheat-Sheets)
  // ==========================================================
  function renderFoundations() {
    const R = window.REFERENCE_DATA;
    let content = "";

    if (foundationsTab === "cyrillic") {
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
    } else if (foundationsTab === "grammar") {
      content = `
        <div class="card" style="margin-bottom:18px;">
          <h3 style="margin-bottom:6px;">🇷🇺 تقلب‌نامه یک‌صفحه‌ای ۶ پادژ (حالت) روسی</h3>
          <p class="section-sub" style="font-size:0.85rem; margin-bottom:10px;">کل کابوس گرامر روسی رو تو همین یک جدول ساده خلاصه کردیم!</p>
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
          <h3 style="margin-bottom:6px;">🇨🇳 تقلب‌نامه یک‌صفحه‌ای گرامر B1 چینی</h3>
          <p class="section-sub" style="font-size:0.85rem; margin-bottom:10px;">کل ساختارهای HSK 1 تا B1 بدون هیچ صرف فعلی!</p>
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
    }

    return `
      <div class="section-header">
        <div>
          <h2 class="section-title">🔤 آزمایشگاه الفبا، تن‌ها و مرجع سریع B1</h2>
          <p class="section-sub">هر وقت کلمه‌ای برات گنگ بود یا خواستی الفبا و گرامر رو تو ۲ دقیقه مرور کنی، بیا اینجا!</p>
        </div>
      </div>

      <div class="tabs-bar">
        <button class="tab-btn ${foundationsTab === "cyrillic" ? "active" : ""}" data-ftab="cyrillic">🇷🇺 الفبای سیریلیک صوتی (۳۳ حرف)</button>
        <button class="tab-btn ${foundationsTab === "tones" ? "active" : ""}" data-ftab="tones">🇨🇳 آزمایشگاه ۴ تن و رادیکال‌ها</button>
        <button class="tab-btn ${foundationsTab === "grammar" ? "active" : ""}" data-ftab="grammar">⚡ تقلب‌نامه گرامر B1</button>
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
    `;
  }

  function bindSettings() {
    document.getElementById("testRuVoice")?.addEventListener("click", () => {
      window.AudioEngine.speak("Привет! Это мой рай. У тебя всё получится!", "ru");
    });
    document.getElementById("testZhVoice")?.addEventListener("click", () => {
      window.AudioEngine.speak("你好！月亮代表我的心，加油！", "zh");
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
    } else if (currentView === "media") {
      root.innerHTML = renderMedia();
      bindMedia();
    } else if (currentView === "arcade") {
      root.innerHTML = renderArcade();
      bindArcade();
    } else if (currentView === "foundations") {
      root.innerHTML = renderFoundations();
      bindFoundations();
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
        window.AudioEngine.speak("Привет! У тебя всё получится!", "ru");
        window.showToast("🔊 تست صدای روسی: Привет! У тебя всё получится!");
      } else {
        window.AudioEngine.speak("你好！加油，你一定能成功！", "zh");
        window.showToast("🔊 تست صدای چینی: 你好！加油，你一定能成功！");
      }
    });

    // Keyboard shortcuts inside Private Dual-SRT Cinema
    document.addEventListener("keydown", (e) => {
      if (currentView !== "media" || activeMediaId !== "__private__") return;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) return;
      const vid = document.getElementById("privateVideoEl");
      if (e.code === "Space" && vid) {
        e.preventDefault();
        if (vid.paused) vid.play().catch(() => {});
        else vid.pause();
      } else if (e.key === "r" || e.key === "R") {
        document.getElementById("privLoopBtn")?.click();
      } else if (e.key === "ArrowRight") {
        document.getElementById("privNextCueBtn")?.click();
      } else if (e.key === "ArrowLeft") {
        document.getElementById("privPrevCueBtn")?.click();
      }
    });

    updateChrome();
    render();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
