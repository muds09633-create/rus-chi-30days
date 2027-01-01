/* ==========================================================
   Music & Lyrics Lab — 7 Russian & Chinese Songs
   Audio-Only Spotify-Style Studio Player + 4-Layer Lyrics + Quiz
   ========================================================== */

window.MEDIA_LAB = [
  {
    id: "ru_song_moyray",
    lang: "ru",
    type: "music",
    genre: "music",
    genreLabel: "پاپ احساسی روسی 🎵❤️",
    durationLabel: "🎵 نسخه صوتی استودیویی (МакSим)",
    year: 2007,
    rating: "⭐ کلاسیک محبوب روسی",
    title: "Мой рай (بهشت من)",
    artist: "МакSим (ماکسیم)",
    vibe: "پاپ احساسی نوستالژیک • فوق‌العاده برای تلفظ و پادژها",
    level: "A1–A2",
    audioUrl: "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/91/e4/71/91e471be-d5f7-af6c-4e93-69876b4c2b59/mzaf_5212805838561695284.plus.aac.p.m4a",
    coverArt: "https://is1-ssl.mzstatic.com/image/thumb/Music124/v4/e5/6e/6f/e56e6f77-d51e-9e00-a9a2-163b0750a212/825646520312.jpg/300x300bb.jpg",
    posterEmoji: "🎵✨",
    intro: "یکی از ماندگارترین آهنگ‌های پاپ روسی! تلفظ ماکسیم خیلی شفاف و شمره‌ست؛ لغت‌های «рай» (بهشت)، «голос» (صدا) و «сердце» (قلب) رو تو ۵ دقیقه تو ذهنت قفل می‌کنه.",
    lines: [
      { start: 0, end: 5, speaker: "МакSим", gender: "f", text: "Ночь укроет город тишиной, я бегу туда, где ты со мной.", tr: "Noch ukróyet górod tishinóy, ya begú tudá, gde ty so mnoy.", pron: "نوچ اوکرویِت گوراد تیشینوی، یا بِگو تودا، گده تی سا منوی.", fa: "شب شهر را با سکوت می‌پوشاند، به جایی می‌دوم که تو کنار منی.", note: "со мной = همراهِ من / کنارِ من (حالت ابزاری).", vocab: [{ w: "тишиной", tr: "tishinóy", pron: "تیشینوی", fa: "با سکوت" }, { w: "со мной", tr: "so mnoy", pron: "سا منوی", fa: "کنار من" }] },
      { start: 5, end: 10, speaker: "МакSим", gender: "f", text: "Это мой рай, и я не боюсь летать.", tr: "Éto moy ray, i ya ne boyús letát.", pron: "اِتا موی رای، ای یا نِ بایوس لِتات.", fa: "این بهشت من است، و از پرواز کردن نمی‌ترسم.", note: "Я не боюсь + مصدر = از ... نمی‌ترسم.", vocab: [{ w: "рай", tr: "ray", pron: "رای", fa: "بهشت" }, { w: "летать", tr: "letát", pron: "لِتات", fa: "پرواز کردن" }] },
      { start: 10, end: 16, speaker: "МакSим", gender: "f", text: "Я слышу твой голос сквозь тишину и дождь.", tr: "Ya slýshu tvoy gólos skvoz tishinú i dozhd.", pron: "یا اسلیشو توی گولاس اسکوُز تیشینو ای دوژد.", fa: "صدایت را از میان سکوت و باران می‌شنوم.", note: "сквозь = از میانِ / از دلِ.", vocab: [{ w: "голос", tr: "gólos", pron: "گولاس", fa: "صدا" }, { w: "тишина", tr: "tishiná", pron: "تیشینا", fa: "سکوت" }] },
      { start: 16, end: 22, speaker: "МакSим", gender: "f", text: "Сохрани в сердце этот тёплый свет.", tr: "Sokhraní v sérdtse étot tyóplyy svet.", pron: "ساخرانی و سِرتسه اِتُت تیوپلی سوِت.", fa: "این نورِ گرم را در قلبت نگه دار.", note: "в сердце = در قلب.", vocab: [{ w: "сердце", tr: "sérdtse", pron: "سِرتسه", fa: "قلب" }, { w: "свет", tr: "svet", pron: "سوِت", fa: "نور" }] }
    ],
    quiz: [
      { type: "blank", prompt: "Это мой _____, и я не боюсь летать.", hint: "بهشت", answer: "рай", options: ["рай", "дождь", "голос", "свет"], lineIdx: 1 },
      { type: "blank", prompt: "Я слышу твой _____ сквозь тишину.", hint: "صدا", answer: "голос", options: ["сердце", "голос", "рай", "дорога"], lineIdx: 2 }
    ]
  },

  {
    id: "ru_song_jony",
    lang: "ru",
    type: "music",
    genre: "music",
    genreLabel: "پاپ مدرن احساسی 🎵☄️",
    durationLabel: "🎵 نسخه صوتی استودیویی (JONY)",
    year: 2019,
    rating: "⭐ +200M استریم",
    title: "Комета (ستاره دنباله‌دار)",
    artist: "JONY (جانی)",
    vibe: "پاپ مدرن احساسی • بیت گیرا و روسی امروزی",
    level: "A2–B1",
    audioUrl: "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/52/61/6f/52616fad-48e1-a117-3948-6c38fb3a1fab/mzaf_9574998313104933286.plus.aac.p.m4a",
    coverArt: "https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/cc/53/5b/cc535bca-c53a-8607-dd16-6f9fa3d4ae55/3616401130894.jpg/300x300bb.jpg",
    posterEmoji: "☄️🎧",
    intro: "جانی پادشاه پاپ احساسی روسیه است! تو این آهنگ، افعال حرکت و لغات عاشقانه واقعی رو با صدای خود جانی یاد می‌گیری.",
    lines: [
      { start: 0, end: 5, speaker: "JONY", gender: "m", text: "Ты — моя комета, ты летишь сквозь ночь.", tr: "Ty — moyá kométa, ty letísh skvoz noch.", pron: "تی — مایا کامِتا، تی لِتیش اسکوُز نوچ.", fa: "تو ستاره دنباله‌دار منی، از دل شب پرواز می‌کنی.", note: "خط تیره (—) جای «هستی/است» رو بین دو اسم می‌گیره!", vocab: [{ w: "комета", tr: "kométa", pron: "کامِتا", fa: "ستاره دنباله‌دار" }, { w: "ночь", tr: "noch", pron: "نوچ", fa: "شب" }] },
      { start: 5, end: 11, speaker: "JONY", gender: "m", text: "Я готов идти за тобой на край света.", tr: "Ya gotóv idtí za tobóy na kray svéta.", pron: "یا گاتوُف ایتی زا تابوی نا کرای سوِتا.", fa: "حاضرم دنبال تو تا آخر دنیا بیام.", note: "на край света = تا آخر دنیا!", vocab: [{ w: "готов", tr: "gotóv", pron: "گاتوُف", fa: "آماده / حاضر" }, { w: "край света", tr: "kray svéta", pron: "کرای سوِتا", fa: "آخر دنیا" }] },
      { start: 11, end: 17, speaker: "JONY", gender: "m", text: "Без тебя весь этот мир теряет цвет.", tr: "Bez tebyá ves étot mir teryáyet tsvet.", pron: "بِز تِبیا وِس اِتُت میر تِریایِت تسوِت.", fa: "بدون تو تمام این دنیا رنگش را از دست می‌دهد.", note: "без тебя = بدون تو.", vocab: [{ w: "без тебя", tr: "bez tebyá", pron: "بِز تِبیا", fa: "بدون تو" }, { w: "теряет", tr: "teryáyet", pron: "تِریایِت", fa: "از دست می‌دهد" }] }
    ],
    quiz: [
      { type: "blank", prompt: "Я готов идти за тобой на _____ света.", hint: "لبه / آخر", answer: "край", options: ["край", "цвет", "ночь", "мир"], lineIdx: 1 },
      { type: "blank", prompt: "_____ тебя весь этот мир теряет цвет.", hint: "بدونِ", answer: "Без", options: ["Без", "Для", "После", "Про"], lineIdx: 2 }
    ]
  },

  {
    id: "ru_song_elman",
    lang: "ru",
    type: "music",
    genre: "music",
    genreLabel: "پاپ دارک و مدرن 🎵🌙",
    durationLabel: "🎵 نسخه صوتی استودیویی (ELMAN)",
    year: 2020,
    rating: "⭐ هیت مدرن مسکو",
    title: "Антигерой (آنتی‌قهرمان)",
    artist: "ELMAN (ال‌من)",
    vibe: "پاپ دارک و مدرن • واژگان B1 و لحن گفتاری واقعی",
    level: "A2–B1",
    audioUrl: "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/7c/d3/35/7cd335e0-c46b-c939-4df2-28d44178ecd6/mzaf_13633551127326120918.plus.aac.p.m4a",
    coverArt: "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/e6/07/16/e60716d8-512b-c9c9-d2e2-acfc61b4202b/3615939175803.jpg/300x300bb.jpg",
    posterEmoji: "🌙🎤",
    intro: "سبک ELMAN دقیقاً روسیِ واقعی و مدرن نسل جدید مسکوئه! اینجا با کلمات پرکاربردی مثل «правда»، «отпустить» و «душа» آشنا می‌شی.",
    lines: [
      { start: 0, end: 6, speaker: "ELMAN", gender: "m", text: "Я не герой из сказки, просто скажи мне правду.", tr: "Ya ne geróy iz skázki, prósto skazhí mne právdu.", pron: "یا نِ گِروی ایز اسکیزکی، پراستا اسکاژی مِنه پراودو.", fa: "من قهرمان قصه‌ها نیستم، فقط حقیقت را بهم بگو.", note: "сказка = افسانه / قصه.", vocab: [{ w: "герой", tr: "geróy", pron: "گِروی", fa: "قهرمان" }, { w: "правда", tr: "právda", pron: "پراودا", fa: "حقیقت" }] },
      { start: 6, end: 12, speaker: "ELMAN", gender: "m", text: "Сложно отпустить то, что так дорого душе.", tr: "Slózhno otpustít to, chto tak dórogo dushé.", pron: "اسلوژنا آتپوستیت تو، شتو تاک دوراگا دوشِ.", fa: "سخته رها کردن چیزی که اینقدر برای روح عزیز است.", note: "отпустить = رها کردن.", vocab: [{ w: "отпустить", tr: "otpustít", pron: "آتپوستیت", fa: "رها کردن" }, { w: "душа", tr: "dushá", pron: "دوشا", fa: "روح / دل" }] }
    ],
    quiz: [
      { type: "blank", prompt: "Просто скажи мне _____.", hint: "حقیقت", answer: "правду", options: ["правду", "сказку", "огни", "душу"], lineIdx: 0 }
    ]
  },

  {
    id: "ru_song_lazarev",
    lang: "ru",
    type: "music",
    genre: "music",
    genreLabel: "پاپ پرانرژی 🎵❤️‍🔥",
    durationLabel: "🎵 نسخه صوتی استودیویی (Сергей Лазарев)",
    year: 2014,
    rating: "⭐ سوپرهیت روسیه",
    title: "В самое сердце (مستقیم توی قلب)",
    artist: "Сергей Лазарев (سرگی لازارف)",
    vibe: "پاپ پرانرژی و دراماتیک • تلفظ فوق‌العاده شفاف",
    level: "A2–B1",
    audioUrl: "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/32/2a/da/322adab7-fd98-3ed1-904c-2a72f4e24605/mzaf_3475844493202252477.plus.aac.p.m4a",
    coverArt: "https://is1-ssl.mzstatic.com/image/thumb/Music122/v4/c6/6c/fd/c66cfd38-42df-86c4-a01b-ca89e817deba/cover.jpg/300x300bb.jpg",
    posterEmoji: "❤️‍🔥🎶",
    intro: "سرگی لازارف یکی از شفاف‌ترین صداهای پاپ روسیه است و برای تقویت شنیداری و کلمات احساسی B1 عالیه!",
    lines: [
      { start: 0, end: 5, speaker: "Сергей", gender: "m", text: "Твои слова попали в самое сердце.", tr: "Tvoí slová popáli v sámoye sérdtse.", pron: "توایی اسلاوا پاپالی و سامایه سِرتسه.", fa: "حرف‌هایت مستقیم خورد به وسط قلبم.", note: "в самое... = دقیقاً وسطِ...", vocab: [{ w: "попали", tr: "popáli", pron: "پاپالی", fa: "اصابت کردند" }, { w: "сердце", tr: "sérdtse", pron: "سِرتسه", fa: "قلب" }] },
      { start: 5, end: 11, speaker: "Сергей", gender: "m", text: "Не сдавайся, даже если вокруг темно.", tr: "Ne sdaváysya, dázhe yésli vokrúg temnó.", pron: "نِ سداوایسا، داژِ یِسلی واکروگ تِمنو.", fa: "تسلیم نشو، حتی اگر اطرافت تاریک باشد.", note: "даже если = حتی اگر.", vocab: [{ w: "не сдавайся", tr: "ne sdaváysya", pron: "نِ سداوایسا", fa: "تسلیم نشو" }, { w: "даже если", tr: "dázhe yésli", pron: "داژِ یِسلی", fa: "حتی اگر" }] }
    ],
    quiz: [
      { type: "blank", prompt: "Твои слова попали в самое _____.", hint: "قلب", answer: "сердце", options: ["сердце", "время", "утро", "окно"], lineIdx: 0 }
    ]
  },

  {
    id: "zh_song_moon",
    lang: "zh",
    type: "music",
    genre: "music",
    genreLabel: "کلاسیک عاشقانه چینی 🎵🌕",
    durationLabel: "🎵 نسخه صوتی استودیویی (邓丽君)",
    year: 1977,
    rating: "⭐ آهنگ #1 یادگیری چینی",
    title: "月亮代表我的心 (ماه نماینده قلب من است)",
    artist: "邓丽君 (ترزا تنگ)",
    vibe: "آرام، شفاف و ماندگار • بهترین آهنگ برای یادگیری تن‌ها",
    level: "A1–A2",
    audioUrl: "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/49/5c/c1/495cc1ec-9838-6edf-66d7-f38638646a85/mzaf_14093067573616253341.plus.aac.p.m4a",
    coverArt: "https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/30/cb/bd/30cbbd78-a16e-bc0b-ca8b-5f8bf70f7801/cover.jpg/300x300bb.jpg",
    posterEmoji: "🌕🎶",
    intro: "اجرای اصلی ترزا تنگ! بهترین و شفاف‌ترین آهنگ برای یادگیری تلفظ و تن‌های چینی.",
    lines: [
      { start: 0, end: 6, speaker: "邓丽君", gender: "f", text: "你问我爱你有多深，我爱你有几分。", tr: "Nǐ wèn wǒ ài nǐ yǒu duō shēn, wǒ ài nǐ yǒu jǐ fēn.", pron: "نی وِن وو آی نی یو دوئو شِن، وو آی نی یو جی فِن.", fa: "از من می‌پرسی چقدر عمیق دوستت دارم، عشقم چند نمره است.", note: "有多 + صفت = چقدر ... است؟", vocab: [{ w: "问", tr: "wèn", pron: "وِن", fa: "پرسیدن" }, { w: "深", tr: "shēn", pron: "شِن", fa: "عمیق" }] },
      { start: 6, end: 13, speaker: "邓丽君", gender: "f", text: "我的情也真，我的爱也真，月亮代表我的心。", tr: "Wǒ de qíng yě zhēn, wǒ de ài yě zhēn, yuèliang dàibiǎo wǒ de xīn.", pron: "وو ده چینگ یه جِن، وو ده آی یه جِن، یوئه‌لیانگ دای‌بیائو وو ده شین.", fa: "احساسم واقعی است، عشقم هم واقعی است، ماه نماینده قلب من است.", note: "代表 = نماینده بودن.", vocab: [{ w: "月亮", tr: "yuèliang", pron: "یوئه‌لیانگ", fa: "ماه" }, { w: "代表", tr: "dàibiǎo", pron: "دای‌بیائو", fa: "نماینده بودن" }] }
    ],
    quiz: [
      { type: "blank", prompt: "_____ 代表我的心。", hint: "ماه", answer: "月亮", options: ["月亮", "太阳", "天气", "电影"], lineIdx: 1 }
    ]
  },

  {
    id: "zh_song_actor",
    lang: "zh",
    type: "music",
    genre: "music",
    genreLabel: "پاپ مدرن احساسی 🎵🎭",
    durationLabel: "🎵 نسخه صوتی استودیویی (薛之谦)",
    year: 2015,
    rating: "⭐ +500M استریم",
    title: "演员 (بازیگر)",
    artist: "薛之谦 (شوئه جی‌چیان)",
    vibe: "هم‌حس‌وحال JONY و ELMAN به زبان چینی! • عالی برای B1",
    level: "A2–B1",
    audioUrl: "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/5c/1d/bc/5c1dbc23-bde6-7276-a97b-78f5c325fa59/mzaf_1879729394428684960.plus.aac.p.m4a",
    coverArt: "https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/b0/09/04/b009043f-f576-54ce-5b1f-d7896d6933c0/9555150772273.jpg/300x300bb.jpg",
    posterEmoji: "🎭🎧",
    intro: "اگه سبک احساسی JONY و ELMAN رو دوست داری، عاشق شوئه جی‌چیان می‌شی! پر از ساختارهای کاربردی B1.",
    lines: [
      { start: 0, end: 6, speaker: "薛之谦", gender: "m", text: "简单点，说话的方式简单点。", tr: "Jiǎndān diǎn, shuōhuà de fāngshì jiǎndān diǎn.", pron: "جیِن‌دان دیِن، شووُهوا ده فانگ‌شِه جیِن‌دان دیِن.", fa: "ساده‌تر بگیر، طرز حرف زدنت رو ساده‌تر کن.", note: "صفت + 点 = یکم ...تر!", vocab: [{ w: "简单", tr: "jiǎndān", pron: "جیِن‌دان", fa: "ساده" }, { w: "方式", tr: "fāngshì", pron: "فانگ‌شِه", fa: "روش / شیوه" }] },
      { start: 6, end: 12, speaker: "薛之谦", gender: "m", text: "其实台下的观众就我一个。", tr: "Qíshí táixià de guānzhòng jiù wǒ yígè.", pron: "چیشِه تای‌شیا ده گوان‌جونگ جیو وو یی‌گه.", fa: "در واقع تماشاگرِ پایین صحنه فقط خودِ منم.", note: "其实 = در واقع.", vocab: [{ w: "其实", tr: "qíshí", pron: "چیشِه", fa: "در واقع" }, { w: "观众", tr: "guānzhòng", pron: "گوان‌جونگ", fa: "تماشاگر" }] }
    ],
    quiz: [
      { type: "blank", prompt: "_____ 点，说话的方式简单点。", hint: "ساده", answer: "简单", options: ["简单", "便宜", "高兴", "舒服"], lineIdx: 0 }
    ]
  },

  {
    id: "zh_song_jaychou",
    lang: "zh",
    type: "music",
    genre: "music",
    genreLabel: "پاپ نوستالژیک 🎵☀️",
    durationLabel: "🎵 نسخه صوتی استودیویی (周杰伦)",
    year: 2003,
    rating: "⭐ اسطوره پاپ چین",
    title: "晴天 (روز آفتابی)",
    artist: "周杰伦 (جی چو — Jay Chou)",
    vibe: "محبوب‌ترین آهنگ تاریخ پاپ مدرن چین • سرشار از خاطره",
    level: "A2–B1",
    audioUrl: "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/20/d0/e7/20d0e7db-9c12-795a-d738-2fc3dde4ac9a/mzaf_10317517925583301645.plus.aac.p.m4a",
    coverArt: "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/45/8a/e4/458ae484-dc8b-5683-ce04-8d2948346462/JAY.jpg/300x300bb.jpg",
    posterEmoji: "☀️🎸",
    intro: "جی چو افسانه‌ی موسیقی چینه! «晴天» (روز آفتابی) سرشار از ساختارهای کلیدی 过، 把 و 得 هست.",
    lines: [
      { start: 0, end: 6, speaker: "周杰伦", gender: "m", text: "刮风这天我试过握着你手。", tr: "Guāfēng zhè tiān wǒ shìguo wòzhe nǐ shǒu.", pron: "گوافِنگ جِ تیِن وو شِه‌گوئو ووجِـ نی شو.", fa: "در آن روزِ بادی امتحان کردم که دستت را بگیرم.", note: "试过 = قبلاً امتحان کردم.", vocab: [{ w: "刮风", tr: "guāfēng", pron: "گوافِنگ", fa: "باد وزیدن" }, { w: "试过", tr: "shìguo", pron: "شِه‌گوئو", fa: "امتحان کرده" }] },
      { start: 6, end: 12, speaker: "周杰伦", gender: "m", text: "但偏偏风渐渐把距离吹得好远。", tr: "Dàn piānpiān fēng jiànjiàn bǎ jùlí chuī de hǎo yuǎn.", pron: "دان پیِن‌پیِن فِنگ جیِن‌جیِن با جولی چوئی ده هائو یوآن.", fa: "اما درست همان وقت، باد کم‌کم فاصله را خیلی دورتر کرد.", note: "ساختار 把 + توصیف 得!", vocab: [{ w: "渐渐", tr: "jiànjiàn", pron: "جیِن‌جیِن", fa: "کم‌کم" }, { w: "距离", tr: "jùlí", pron: "جولی", fa: "فاصله" }] }
    ],
    quiz: [
      { type: "blank", prompt: "刮风这天我 _____ 握着你手。", hint: "امتحان کردم", answer: "试过", options: ["试过", "吃过", "买过", "喝过"], lineIdx: 0 }
    ]
  }
];
