// MingLi — translation layer. Plain global, no ES modules, no build step, no
// dependencies. Loaded as a plain <script defer> immediately before app.js.
//
// Exposes window.MingLiI18n:
//   .t(lang, key)                          -> string for data-i18n-driven markup
//   .elementNames[lang][木/火/土/金/水]      -> gloss for a Wu Xing element
//   .polarityNames[lang][阳/阴]              -> gloss for Yin/Yang
//   .zodiacNames[lang][生肖 animal]          -> gloss for one of the 12 zodiac animals
//   .starTierNotes[lang][archetype.tier]    -> archetype note, composed from the tier enum
//   .pillarLabels[rawLabel][lang]           -> strips chart.ts's "年 Year" style gloss for zh
//   .dayMasterCellLabels[rawLabel][lang]    -> same, for the "日主 Day Master" table cell
//   .errorText(lang, code, fallbackDetail)  -> Chinese text for a request/server error code,
//                                              or the server's own English detail
//
// VOICE: English keeps the house style — Chinese technical terms with a short
// English gloss. Chinese mode is native Chinese with the gloss removed, not
// Chinese with English bolted on. Star names, palace names, stems and
// branches are already Chinese and are never present as translatable keys
// here — they pass through untouched everywhere they're rendered.
//
// New strings drop in by adding one key to both `strings.en` and `strings.zh`
// below and a `data-i18n="that.key"` attribute on the element (or one of the
// data-i18n-placeholder / data-i18n-aria-label / data-i18n-alt / data-i18n-html
// variants for non-textContent targets).

;(function () {
  const strings = {
    en: {
      "meta.title": "MingLi — ask 命理先生",
      "meta.description":
        "Talk with MingLi about BaZi, Zi Wei, timing and your birth chart.",

      "hero.eyebrow": "命理 · MingLi",
      "hero.title": "Ask about your path.",
      "hero.sub":
        "Talk with 命理先生 about BaZi, Zi Wei, your chart, or a question on your mind. Open your birth chart whenever you want a closer look.",

      "lang.toggleLabel": "Language",
      "mobile.button": "Phone access",
      "mobile.eyebrow": "Private local access",
      "mobile.heading": "Open MingLi on your phone",
      "mobile.intro": "Scan this one-time code while your phone is on the same local network. Desktop stays active.",
      "mobile.qrAlt": "QR code for MingLi phone access",
      "mobile.stop": "Stop phone access",
      "mobile.expires": "Pairing link expires in",
      "mobile.expired": "Pairing link expired. Close and create another.",
      "mobile.stopped": "Phone access stopped.",

      "form.date.label": "Birth date",
      "form.time.label": "Birth time",
      "form.gender.legend": "Gender",
      "form.gender.groupLabel": "Gender",
      "form.gender.female": "Female",
      "form.gender.male": "Male",
      "form.birthplace.label": "Birthplace (optional)",
      "form.birthplace.placeholder": "City, state or country",
      "form.birthplace.hint": "Select a city to enable true solar time. Search by Open-Meteo; location data from GeoNames.",
      "form.birthplace.clear": "Clear",
      "form.birthplace.searching": "Searching…",
      "form.birthplace.noResults": "No matching cities found. Try adding a state or country.",
      "form.birthplace.selectRequired": "Select a birthplace from the results, or clear the field.",
      "form.birthplace.searchError": "Place search is unavailable right now. You can continue without it.",
      "form.submit": "Reveal my chart",
      "calculator.label": "Birth chart calculator",
      "calculator.hint": "Enter your birth details to see your BaZi and Zi Wei chart, then continue the conversation.",
      "calculator.button": "Chart",
      "calculator.openLabel": "Open birth chart calculator",
      "calculator.eyebrow": "Your birth details",
      "calculator.resultEyebrow": "Your chart at a glance",
      "calculator.resultHeading": "Your birth chart",
      "calculator.useInChat": "Use in chat",
      "calculator.followUp": "Please read my complete birth chart using these calculator details:",
      "calculator.handoff.longitude": "Birth longitude",
      "calculator.handoff.utcOffset": "Historical clock offset",
      "calculator.handoff.targetDate": "Current reading date",
      "calculator.handoff.enabled": "Enabled",
      "calculator.handoff.disabled": "Disabled",

      "advanced.label": "Advanced",
      "advanced.hint": "晚子时 and Zi Wei conventions",
      "advanced.intro":
        "Optional calculation conventions. The manual coordinates below override a selected birthplace.",
      "advanced.longitude.label": "Manual longitude override (°E)",
      "advanced.longitude.placeholder": "e.g. 116.4",
      "advanced.utcOffset.label": "Manual UTC offset override",
      "advanced.utcOffset.placeholder": "e.g. 8",
      "advanced.ziHourRule.label": "晚子时 rule (23:00–23:59 births)",
      "advanced.ziHourRule.nextDay": "Roll to next day (子平 convention)",
      "advanced.ziHourRule.sameDay": "Keep the civil date",
      "advanced.ziweiAlgorithm.label": "Zi Wei star placement",
      "advanced.ziweiAlgorithm.default": "Common / default",
      "advanced.ziweiAlgorithm.zhongzhou": "Zhongzhou school",
      "advanced.yearDivide.label": "Zi Wei year boundary",
      "advanced.yearDivide.normal": "Lunar new year",
      "advanced.yearDivide.exact": "立春 Start of Spring",
      "advanced.fixLeap.label": "Adjust leap-month dates by month half",

      "error.network": "We couldn't connect just now. Please check your connection and try again.",
      "error.generic": "Something went wrong. Please check your birth details and try again.",

      "identity.zodiacLabel": "生肖 Zodiac",
      "identity.archetypeLabelSuffix": "Core archetype",
      "identity.dayMasterCaption": "日主 Day Master",
      "identity.noStars": "No stars in this palace",
      "identity.elementBalanceHeading": "五行 Element balance",
      "identity.phaseHeading": "Where you are now",
      "identity.baziPhaseKicker": "大运 BaZi decade",
      "identity.ziweiPhaseKicker": "大限 Zi Wei decade",
      "identity.noBaziPhase": "No 大运 decade is on record for the current year.",
      "identity.noZiweiPhase": "No 大限 decade is on record for the current year.",

      "today.heading": "Today 今日",
      "today.dailyKicker": "流日 Day",
      "today.monthlyKicker": "流月 Month",
      "today.yearlyKicker": "流年 Year",
      "today.mutagenHeading": "今日四化 Today's Four Transformations",
      "today.note": "These are today's key movements in your chart. Ask 命理先生 to explore what they may mean for you.",
      "today.unavailable": "No dated Zi Wei flow is available for today.",

      "chat.eyebrow": "Personal reading",
      "chat.heading": "Ask 命理先生",
      "chat.agentStatus": "命理先生",
      "chat.welcome": "How can I help you read your path?",
      "chat.intro": "Ask anything directly. If you generate your chart below, MingLi will automatically use those birth details in later answers.",
      "chat.new": "New chat",
      "chat.prompt.full": "Read my birth chart",
      "chat.prompt.today": "What is active today?",
      "chat.prompt.career": "Ask about career",
      "chat.empty": "Start with a question. 命理先生 will ask for birth details when they are needed.",
      "chat.inputLabel": "Message 命理先生",
      "chat.placeholder": "Ask 命理先生…",
      "chat.send": "Ask",
      "chat.thinking": "Reading your chart…",
      "chat.error": "命理先生 couldn't answer just now. Please try again in a moment.",
      "chat.privacy": "Take what resonates, and use your own judgment for important decisions.",

      "model.triggerLabel": "Choose model",
      "model.providerHeading": "Provider",
      "model.back": "Providers",
      "model.default": "Default model",
      "model.defaultShort": "Default",
      "model.defaultNote": "Agent",
      "model.unavailable": "No models available",

      "share.imageButton": "Create shareable image",
      "share.title": "My MingLi chart",

      "toast.installCopied": "Install command copied.",
      "toast.installCopyFailed": "Could not copy automatically — select the text instead.",
      "toast.imageFailed": "Could not generate the image. Please try again.",
      "toast.shareImageFailed": "Could not share the image.",

      "cta.heading": "Want the full reading?",
      "cta.bodyHtml":
        "This page only shows calculated facts — no verdicts, no scores. The interpretation (十神, 格局, 用神, career, relationships, timing) lives in the <strong>MingLi</strong> OpenCode agent, reasoning over this same chart with a private knowledge base.",
      "cta.copyButton": "Copy",

      "dialog.saveImage": "Save image",
      "dialog.shareImage": "Share image",
      "dialog.close": "Close",
      "dialog.previewAlt": "Your MingLi chart card",

      "fullChart.label": "Full chart",
      "fullChart.hint": "Four pillars & the 12 palaces",
      "fullChart.pillarsHeading": "四柱 Four Pillars",
      "fullChart.palacesHeading": "紫微 12 Palaces",

      "table.pillars.pillar": "柱 Pillar",
      "table.pillars.stem": "天干 Stem",
      "table.pillars.branch": "地支 Branch",
      "table.pillars.god": "十神 God",
      "table.pillars.hidden": "藏干 Hidden",
      "table.pillars.naYin": "纳音 NaYin",
      "table.pillars.stage": "长生 Stage",

      "table.palaces.palace": "宫位 Palace",
      "table.palaces.ganzhi": "干支",
      "table.palaces.major": "主星 Major",
      "table.palaces.minor": "辅星 Minor",
      "table.palaces.aux": "杂耀 Aux",
      "table.palaces.stage": "长生",
      "table.palaces.decadal": "大限 Decadal",

      "footer.note":
        "These are calculated facts, not a reading. 身强弱, 格局 and 用神 need judgment — ask 命理先生 in OpenCode for the full interpretation.",

      "card.eyebrow": "命理 · MINGLI",
      "card.dayMasterCaption": "日主 DAY MASTER",
      "card.zodiacLabel": "生肖 ZODIAC",
      "card.archetypeLabelSuffix": "CORE ARCHETYPE",
      "card.elementBalanceLabel": "五行 ELEMENT BALANCE",
      "card.tagline": "A glimpse of your birth chart",
    },
    zh: {
      "meta.title": "MingLi — 问命理先生",
      "meta.description": "和 MingLi 聊八字、紫微、运势阶段与个人命盘。",

      "hero.eyebrow": "命理 · MingLi",
      "hero.title": "问一问你的人生轨迹",
      "hero.sub": "和命理先生聊八字、紫微、你的命盘，或者眼下的问题。想看得更细时，随时打开你的出生盘。",

      "lang.toggleLabel": "语言",
      "mobile.button": "手机访问",
      "mobile.eyebrow": "私密本地访问",
      "mobile.heading": "在手机上打开 MingLi",
      "mobile.intro": "手机与电脑连接同一局域网后，扫描这个一次性二维码。电脑端仍可继续使用。",
      "mobile.qrAlt": "MingLi 手机访问二维码",
      "mobile.stop": "停止手机访问",
      "mobile.expires": "配对链接剩余",
      "mobile.expired": "配对链接已过期，请关闭后重新生成。",
      "mobile.stopped": "手机访问已停止。",

      "form.date.label": "出生日期",
      "form.time.label": "出生时间",
      "form.gender.legend": "性别",
      "form.gender.groupLabel": "性别",
      "form.gender.female": "女",
      "form.gender.male": "男",
      "form.birthplace.label": "出生地（选填）",
      "form.birthplace.placeholder": "城市、省份或国家",
      "form.birthplace.hint": "选择城市后启用真太阳时校正。搜索由 Open-Meteo 提供，地点数据来自 GeoNames。",
      "form.birthplace.clear": "清除",
      "form.birthplace.searching": "正在搜索……",
      "form.birthplace.noResults": "没有找到匹配城市，请尝试加上省份或国家。",
      "form.birthplace.selectRequired": "请从搜索结果中选择出生地，或清空此栏。",
      "form.birthplace.searchError": "地点搜索暂时不可用，也可以不填出生地继续。",
      "form.submit": "生成我的命盘",
      "calculator.label": "命盘计算器",
      "calculator.hint": "填写出生资料，查看八字与紫微命盘，再继续聊下去。",
      "calculator.button": "命盘",
      "calculator.openLabel": "打开命盘计算器",
      "calculator.eyebrow": "你的出生资料",
      "calculator.resultEyebrow": "命盘速览",
      "calculator.resultHeading": "你的出生盘",
      "calculator.useInChat": "用于对话",
      "calculator.followUp": "请按以下计算器资料完整解读我的出生盘：",
      "calculator.handoff.longitude": "出生地经度",
      "calculator.handoff.utcOffset": "出生时钟表时区",
      "calculator.handoff.targetDate": "当前解读日期",
      "calculator.handoff.enabled": "启用",
      "calculator.handoff.disabled": "关闭",

      "advanced.label": "高级选项",
      "advanced.hint": "晚子时与紫微排盘口径",
      "advanced.intro": "可选的排盘口径。下面的手动经度与时区会覆盖已选择的出生地。",
      "advanced.longitude.label": "手动覆盖经度（°E）",
      "advanced.longitude.placeholder": "例如 116.4",
      "advanced.utcOffset.label": "手动覆盖 UTC 偏移",
      "advanced.utcOffset.placeholder": "例如 8",
      "advanced.ziHourRule.label": "晚子时规则（23:00–23:59 出生）",
      "advanced.ziHourRule.nextDay": "算作次日（子平口径）",
      "advanced.ziHourRule.sameDay": "按当日计算",
      "advanced.ziweiAlgorithm.label": "紫微安星法",
      "advanced.ziweiAlgorithm.default": "通行安星法",
      "advanced.ziweiAlgorithm.zhongzhou": "中州派",
      "advanced.yearDivide.label": "紫微年界",
      "advanced.yearDivide.normal": "正月初一",
      "advanced.yearDivide.exact": "立春",
      "advanced.fixLeap.label": "闰月按月中调整",

      "error.network": "无法连接服务器，请检查网络后重试。",
      "error.generic": "出了点问题，请检查出生信息后重试。",

      "identity.zodiacLabel": "生肖",
      "identity.archetypeLabelSuffix": "核心星曜",
      "identity.dayMasterCaption": "日主",
      "identity.noStars": "此宫无星曜",
      "identity.elementBalanceHeading": "五行",
      "identity.phaseHeading": "此刻所处",
      "identity.baziPhaseKicker": "大运",
      "identity.ziweiPhaseKicker": "大限",
      "identity.noBaziPhase": "今年没有对应的大运记录。",
      "identity.noZiweiPhase": "今年没有对应的大限记录。",

      "today.heading": "今日",
      "today.dailyKicker": "流日",
      "today.monthlyKicker": "流月",
      "today.yearlyKicker": "流年",
      "today.mutagenHeading": "今日四化",
      "today.note": "这里是今天命盘里的主要动向。想知道它们对你可能意味着什么，可以继续问命理先生。",
      "today.unavailable": "今天没有可用的紫微运限数据。",

      "chat.eyebrow": "个人解读",
      "chat.heading": "问命理先生",
      "chat.agentStatus": "命理先生",
      "chat.welcome": "今天想从哪里读起？",
      "chat.intro": "可以直接开始提问。如果你在下方生成命盘，MingLi 会在后续回答中自动使用这些出生资料。",
      "chat.new": "新对话",
      "chat.prompt.full": "解读我的出生盘",
      "chat.prompt.today": "今天有什么在发生？",
      "chat.prompt.career": "问一问事业",
      "chat.empty": "直接开始提问；需要出生资料时，命理先生会向你询问。",
      "chat.inputLabel": "给命理先生留言",
      "chat.placeholder": "问一问你的命盘……",
      "chat.send": "提问",
      "chat.thinking": "正在读你的命盘……",
      "chat.error": "命理先生刚才没有答上来，请稍后再试一次。",
      "chat.privacy": "内容仅供参考，重要决定仍请相信自己的判断。",

      "model.triggerLabel": "选择模型",
      "model.providerHeading": "模型提供方",
      "model.back": "提供方",
      "model.default": "默认模型",
      "model.defaultShort": "默认",
      "model.defaultNote": "智能体",
      "model.unavailable": "暂无可用模型",

      "share.imageButton": "生成分享图片",
      "share.title": "我的 MingLi 命盘",

      "toast.installCopied": "安装命令已复制。",
      "toast.installCopyFailed": "无法自动复制，请手动选择文本复制。",
      "toast.imageFailed": "生成图片失败，请重试。",
      "toast.shareImageFailed": "分享图片失败。",

      "cta.heading": "想要完整解读？",
      "cta.bodyHtml":
        "这个页面只展示排盘事实，不做判断、不打分。完整解读——十神、格局、用神、事业、感情、运势阶段——由 <strong>MingLi</strong> 的 OpenCode 智能体给出，它会结合本地知识库对同一张命盘进行分析。",
      "cta.copyButton": "复制",

      "dialog.saveImage": "保存图片",
      "dialog.shareImage": "分享图片",
      "dialog.close": "关闭",
      "dialog.previewAlt": "你的 MingLi 命盘卡片",

      "fullChart.label": "完整命盘",
      "fullChart.hint": "四柱与紫微十二宫",
      "fullChart.pillarsHeading": "四柱",
      "fullChart.palacesHeading": "紫微十二宫",

      "table.pillars.pillar": "柱",
      "table.pillars.stem": "天干",
      "table.pillars.branch": "地支",
      "table.pillars.god": "十神",
      "table.pillars.hidden": "藏干",
      "table.pillars.naYin": "纳音",
      "table.pillars.stage": "长生",

      "table.palaces.palace": "宫位",
      "table.palaces.ganzhi": "干支",
      "table.palaces.major": "主星",
      "table.palaces.minor": "辅星",
      "table.palaces.aux": "杂耀",
      "table.palaces.stage": "长生",
      "table.palaces.decadal": "大限",

      "footer.note": "这些只是排盘事实，不是解读。身强弱、格局和用神需要判断——完整解读请在 OpenCode 中问命理先生。",

      "card.eyebrow": "命理 · MINGLI",
      "card.dayMasterCaption": "日主",
      "card.zodiacLabel": "生肖",
      "card.archetypeLabelSuffix": "核心星曜",
      "card.elementBalanceLabel": "五行",
      "card.tagline": "只算事实，不做判断",
    },
  }

  const elementNames = {
    en: { 木: "Wood", 火: "Fire", 土: "Earth", 金: "Metal", 水: "Water" },
    zh: { 木: "木", 火: "火", 土: "土", 金: "金", 水: "水" },
  }

  const polarityNames = {
    en: { 阳: "Yang", 阴: "Yin" },
    zh: { 阳: "阳", 阴: "阴" },
  }

  const zodiacNames = {
    en: {
      鼠: "Rat",
      牛: "Ox",
      虎: "Tiger",
      兔: "Rabbit",
      龙: "Dragon",
      蛇: "Snake",
      马: "Horse",
      羊: "Goat",
      猴: "Monkey",
      鸡: "Rooster",
      狗: "Dog",
      猪: "Pig",
    },
    zh: { 鼠: "鼠", 牛: "牛", 虎: "虎", 兔: "兔", 龙: "龙", 蛇: "蛇", 马: "马", 羊: "羊", 猴: "猴", 鸡: "鸡", 狗: "狗", 猪: "猪" },
  }

  // Standard, non-interpretive glosses for the Four Transformations (四化)
  // category names — naming which classical category a star belongs to
  // today, not a per-user verdict about what it brings.
  const mutagenNames = {
    en: { 禄: "禄 (Wealth)", 权: "权 (Power)", 科: "科 (Fame)", 忌: "忌 (Adversity)" },
    zh: { 禄: "禄", 权: "权", 科: "科", 忌: "忌" },
  }

  // Keyed by the archetype.tier enum from src/lib/summary.ts (majorStars /
  // minorStars / adjectiveStars / none) — never re-derived from prose.
  const starTierNotes = {
    en: {
      majorStars: "主星 major stars — the palace's own headline stars.",
      minorStars: "辅星 minor stars — this palace has no major star, so its supporting stars lead.",
      adjectiveStars: "杂耀 auxiliary stars — this palace carries only lighter auxiliary stars.",
      none: "This palace holds no star of any tier in the natal chart.",
    },
    zh: {
      majorStars: "命宫落了主星，是这张命盘最核心的星曜组合。",
      minorStars: "命宫没有主星，由辅星领衔。",
      adjectiveStars: "命宫只有杂耀，星力比主星、辅星都轻。",
      none: "命宫在本命盘中不落任何星曜。",
    },
  }

  // src/lib/chart.ts hardcodes a few Chinese+English composite labels
  // ("年 Year", "日主 Day Master"). These tables strip the gloss for Chinese
  // mode without touching src/lib/ — anything not listed here passes through
  // unchanged (Ten God names, star names, etc. are already plain Chinese).
  const pillarLabels = {
    "年 Year": { en: "年 Year", zh: "年" },
    "月 Month": { en: "月 Month", zh: "月" },
    "日 Day": { en: "日 Day", zh: "日" },
    "时 Hour": { en: "时 Hour", zh: "时" },
  }

  const dayMasterCellLabels = {
    "日主 Day Master": { en: "日主 Day Master", zh: "日主" },
  }

  // English error text always comes straight from the server's `detail`
  // field (src/lib/request.ts already composes it). Only Chinese needs a
  // lookup table here, keyed by the same stable machine-readable codes.
  const errorMessages = {
    zh: {
      bad_date: "出生日期不是有效的公历日期，请检查格式（YYYY-MM-DD）。",
      unsupported_date: "紫微排盘仅支持 1900-01-31 至 2100-12-31 之间的日期。",
      bad_time_format: "时间格式不对，请使用 24 小时制 HH:MM。",
      bad_time_range: "这不是一个有效的 24 小时制时间。",
      solar_time_incomplete:
        "经度和时区偏移需要同时填写，或者都不填。只填经度无法确定出生地使用的标准时区——中国全境统一使用东八区时间。",
      unsupported_corrected_date: "真太阳时校正后的时间超出了支持范围（1900-01-31 至 2100-12-31）。",
      bad_target_date: "目标日期不是有效的公历日期，请检查格式（YYYY-MM-DD）。",
      unsupported_target_date: "运限计算仅支持 1900-01-31 至 2100-12-31 之间的日期。",
      invalid_body: "提交的数据格式不正确。",
      invalid_json: "请求内容不是有效的 JSON。",
      not_found: "未找到该页面。",
    },
  }

  function t(lang, key) {
    const dict = strings[lang] || strings.en
    if (Object.prototype.hasOwnProperty.call(dict, key)) return dict[key]
    return strings.en[key] !== undefined ? strings.en[key] : key
  }

  function errorText(lang, code, fallbackDetail) {
    if (lang === "zh") {
      const zhText = errorMessages.zh[code]
      if (zhText) return zhText
    }
    return fallbackDetail
  }

  window.MingLiI18n = {
    strings,
    elementNames,
    polarityNames,
    zodiacNames,
    mutagenNames,
    starTierNotes,
    pillarLabels,
    dayMasterCellLabels,
    errorMessages,
    t,
    errorText,
  }
})()
