// MingLi — mobile-first chart UI.
// Vanilla JS, no build step. Renders whatever POST /api/chart returns; it does
// not compute or invent any new interpretation — that already happened
// server-side in src/lib/summary.ts, which is itself restricted to labeling
// calculated facts. This file only formats and displays.
//
// Bilingual: window.MingLiI18n (src/web/public/i18n.js, loaded before this
// file) holds the dictionaries. Dynamic strings — the day-master line, the
// archetype note, the zodiac line — are composed here per language from the
// structured payload fields (dayMaster.stem/element/polarity, archetype.tier,
// zodiac.animal), not from the server's pre-composed English label/note.

const ZODIAC_EMOJI = {
  鼠: "🐀",
  牛: "🐂",
  虎: "🐅",
  兔: "🐇",
  龙: "🐉",
  蛇: "🐍",
  马: "🐎",
  羊: "🐐",
  猴: "🐒",
  鸡: "🐓",
  狗: "🐕",
  猪: "🐖",
}

const form = document.getElementById("chart-form")
const submitButton = document.getElementById("submit-button")
const formError = document.getElementById("form-error")
const result = document.getElementById("result")
const toast = document.getElementById("toast")
const langButtonEn = document.getElementById("langButtonEn")
const langButtonZh = document.getElementById("langButtonZh")
const createImageButton = document.getElementById("createImageButton")
const copyInstallButton = document.getElementById("copyInstallButton")
const cardDialog = document.getElementById("cardDialog")
const cardPreviewImg = document.getElementById("cardPreviewImg")
const saveImageButton = document.getElementById("saveImageButton")
const shareImageButton = document.getElementById("shareImageButton")
const closeDialogButton = document.getElementById("closeDialogButton")
const phoneButton = document.getElementById("phoneButton")
const phoneDialog = document.getElementById("phoneDialog")
const phoneQr = document.getElementById("phoneQr")
const phoneUrl = document.getElementById("phoneUrl")
const phoneExpiry = document.getElementById("phoneExpiry")
const stopPhoneButton = document.getElementById("stopPhoneButton")
const closePhoneButton = document.getElementById("closePhoneButton")
const chatForm = document.getElementById("chatForm")
const chatInput = document.getElementById("chatInput")
const chatLog = document.getElementById("chatLog")
const chatEmpty = document.getElementById("chatEmpty")
const chatSendButton = document.getElementById("chatSendButton")
const calculatorDialog = document.getElementById("calculatorDialog")
const resultDialog = document.getElementById("resultDialog")
const chartToolButton = document.getElementById("chartToolButton")
const composerChartButton = document.getElementById("composerChartButton")
const modelPicker = document.getElementById("modelPicker")
const modelTrigger = document.getElementById("modelTrigger")
const modelTriggerProvider = document.getElementById("modelTriggerProvider")
const modelTriggerName = document.getElementById("modelTriggerName")
const modelMenu = document.getElementById("modelMenu")
const modelProviderLayer = document.getElementById("modelProviderLayer")
const modelProviderList = document.getElementById("modelProviderList")
const modelListLayer = document.getElementById("modelListLayer")
const modelList = document.getElementById("modelList")
const modelBackButton = document.getElementById("modelBackButton")
const modelBackLabel = document.getElementById("modelBackLabel")
const closeCalculatorButton = document.getElementById("closeCalculatorButton")
const closeResultButton = document.getElementById("closeResultButton")
const useChartButton = document.getElementById("useChartButton")
const birthplaceInput = document.getElementById("birthplace")
const birthplaceResults = document.getElementById("birthplaceResults")
const birthplaceSpinner = document.getElementById("birthplaceSpinner")
const birthplaceHint = document.getElementById("birthplaceHint")
const selectedPlace = document.getElementById("selectedPlace")
const selectedPlaceLabel = document.getElementById("selectedPlaceLabel")
const clearBirthplaceButton = document.getElementById("clearBirthplaceButton")

// Set once a chart exists, so language switches, Share and image-card actions
// have something to re-render without a new network round trip.
let lastPayload = null
let lastIdentity = null
let lastRequestBody = null
let cardCanvas = null
let chatSessionId = sessionStorage.getItem("mingli-chat-session") || ""
let chatTranscript = readTranscript()
let chatBusy = false
let csrf = ""
let access = "local"
let pairingTimer = null
let birthplace = null
let placeSearchTimer = null
let placeSearchController = null
let placeOptions = []
let activePlaceIndex = -1
let modelProviders = []
let selectedModel = readStoredModel()
let openMenuProvider = ""

// ---------------------------------------------------------------------------
// Language — resolution order: ?lang= URL param, then localStorage, then
// navigator.languages (anything starting "zh" resolves to Chinese), then
// English. Applied synchronously below, before hydrateFromUrl() fires any
// network request, so a `?lang=zh` link never flashes English.
// ---------------------------------------------------------------------------

const LANG_STORAGE_KEY = "mingli-lang"

function resolveInitialLang() {
  try {
    const fromParam = new URLSearchParams(location.search).get("lang")
    if (fromParam === "en" || fromParam === "zh") return fromParam
  } catch {}

  try {
    const stored = localStorage.getItem(LANG_STORAGE_KEY)
    if (stored === "en" || stored === "zh") return stored
  } catch {}

  try {
    const langs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language]
    if (langs.some((l) => typeof l === "string" && l.toLowerCase().startsWith("zh"))) return "zh"
  } catch {}

  return "en"
}

let currentLang = resolveInitialLang()

function setLang(lang) {
  if ((lang !== "en" && lang !== "zh") || lang === currentLang) return
  currentLang = lang
  try {
    localStorage.setItem(LANG_STORAGE_KEY, lang)
  } catch {}
  applyTranslations(currentLang)
  refreshBirthplaceCopy()
  refreshModelPickerCopy()
  if (lastPayload) renderResult(lastPayload) // re-render in place, no re-fetch
}

function refreshBirthplaceCopy() {
  if (birthplace) return
  birthplaceHint.hidden = false
  birthplaceHint.textContent = window.MingLiI18n.t(currentLang, "form.birthplace.hint")
}

function apiHeaders(headers = {}) {
  return access === "lan" ? { ...headers, "x-mingli-csrf": csrf } : headers
}

/** document.title, meta[name=description], og:title and og:description are
 *  not inside the DOM tree app.js otherwise walks (they're in <head>, mostly
 *  outside the data-i18n loop's usual targets) — updated explicitly so a
 *  pasted link or the browser tab never stays English in Chinese mode. */
function updatePageMeta(lang) {
  const i18n = window.MingLiI18n
  const title = i18n.t(lang, "meta.title")
  const description = i18n.t(lang, "meta.description")
  document.getElementById("pageTitle").textContent = title
  document.getElementById("metaDescription").setAttribute("content", description)
  document.getElementById("metaOgTitle").setAttribute("content", title)
  document.getElementById("metaOgDescription").setAttribute("content", description)
}

/** Apply the active language to every data-i18n-* driven element, plus the
 *  few controls (share button label, language toggle state, page metadata)
 *  that depend on more than a static string. */
function applyTranslations(lang) {
  const i18n = window.MingLiI18n
  document.documentElement.lang = lang === "zh" ? "zh-CN" : "en"
  updatePageMeta(lang)

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    el.textContent = i18n.t(lang, el.getAttribute("data-i18n"))
  })
  document.querySelectorAll("[data-i18n-html]").forEach((el) => {
    el.innerHTML = i18n.t(lang, el.getAttribute("data-i18n-html"))
  })
  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    el.setAttribute("placeholder", i18n.t(lang, el.getAttribute("data-i18n-placeholder")))
  })
  document.querySelectorAll("[data-i18n-aria-label]").forEach((el) => {
    el.setAttribute("aria-label", i18n.t(lang, el.getAttribute("data-i18n-aria-label")))
  })
  document.querySelectorAll("[data-i18n-alt]").forEach((el) => {
    el.setAttribute("alt", i18n.t(lang, el.getAttribute("data-i18n-alt")))
  })

  langButtonEn.setAttribute("aria-pressed", String(lang === "en"))
  langButtonZh.setAttribute("aria-pressed", String(lang === "zh"))
}

langButtonEn.addEventListener("click", () => setLang("en"))
langButtonZh.addEventListener("click", () => setLang("zh"))

// ---------------------------------------------------------------------------
// Dynamic-string composition — built client-side per language from the raw
// structured fields (stem/element/polarity, tier, animal), never from the
// server's pre-composed English label/note.
// ---------------------------------------------------------------------------

function composeDayMasterLabel(lang, dayMaster) {
  const i18n = window.MingLiI18n
  const element = (i18n.elementNames[lang] && i18n.elementNames[lang][dayMaster.element]) || dayMaster.element
  const polarity = (i18n.polarityNames[lang] && i18n.polarityNames[lang][dayMaster.polarity]) || dayMaster.polarity
  return lang === "zh" ? `${polarity}${element}（${dayMaster.stem}）` : `${polarity} ${element} (${dayMaster.stem})`
}

function composeZodiacLine(lang, zodiac) {
  const emoji = ZODIAC_EMOJI[zodiac.animal] || ""
  if (lang === "zh") return `${zodiac.animal}${emoji ? ` ${emoji}` : ""}`
  const english = window.MingLiI18n.zodiacNames.en[zodiac.animal] || zodiac.animal
  return `${zodiac.animal} ${english}${emoji ? ` ${emoji}` : ""}`
}

function composeArchetypeNote(lang, archetype) {
  const notes = window.MingLiI18n.starTierNotes[lang] || window.MingLiI18n.starTierNotes.en
  return notes[archetype.tier] || notes.none
}

function formatBaziPhase(lang, phase) {
  if (!phase) return window.MingLiI18n.t(lang, "identity.noBaziPhase")
  if (lang === "zh") return `${phase.ganZhi} · ${phase.startYear}–${phase.endYear}年 · ${phase.startAge}岁起`
  return `${phase.ganZhi} · age ${phase.startAge}+ · ${phase.startYear}–${phase.endYear}`
}

function formatZiweiPhase(lang, phase) {
  if (!phase) return window.MingLiI18n.t(lang, "identity.noZiweiPhase")
  if (lang === "zh") return `${phase.stem}${phase.branch} · ${phase.palaceName} · ${phase.startAge}–${phase.endAge}岁`
  return `${phase.stem}${phase.branch} · ${phase.palaceName} palace · age ${phase.startAge}–${phase.endAge}`
}

// ---------------------------------------------------------------------------
// Form submission
// ---------------------------------------------------------------------------

form.addEventListener("submit", onSubmit)
chartToolButton.addEventListener("click", openCalculator)
composerChartButton.addEventListener("click", openCalculator)
closeCalculatorButton.addEventListener("click", () => calculatorDialog.close())
closeResultButton.addEventListener("click", () => resultDialog.close())
useChartButton.addEventListener("click", async () => {
  if (!lastRequestBody || chatBusy) return
  resultDialog.close()
  const message = chartHandoffMessage(lastRequestBody)
  appendChatMessage("user", message)
  await sendChat(message)
})
birthplaceInput.addEventListener("input", onBirthplaceInput)
birthplaceInput.addEventListener("keydown", onBirthplaceKeydown)
birthplaceInput.addEventListener("blur", () => setTimeout(closePlaceResults, 120))
clearBirthplaceButton.addEventListener("click", clearBirthplace)

function chartHandoffMessage(body) {
  const t = (key) => window.MingLiI18n.t(currentLang, key)
  const lines = [
    t("calculator.followUp"),
    `${t("form.date.label")}: ${body.date}`,
    `${t("form.time.label")}: ${body.time}`,
    `${t("form.gender.legend")}: ${t(`form.gender.${body.gender}`)}`,
  ]
  if (body.birthplaceLabel) lines.push(`${t("form.birthplace.label")}: ${body.birthplaceLabel}`)
  if (body.longitude !== undefined) lines.push(`${t("calculator.handoff.longitude")}: ${body.longitude}°`)
  if (body.utcOffset !== undefined) lines.push(`${t("calculator.handoff.utcOffset")}: UTC${formatOffset(body.utcOffset)}`)
  lines.push(`${t("advanced.ziHourRule.label")}: ${t(`advanced.ziHourRule.${body.ziHourRule === "same-day" ? "sameDay" : "nextDay"}`)}`)
  lines.push(`${t("advanced.ziweiAlgorithm.label")}: ${t(`advanced.ziweiAlgorithm.${body.ziweiAlgorithm === "zhongzhou" ? "zhongzhou" : "default"}`)}`)
  lines.push(`${t("advanced.yearDivide.label")}: ${t(`advanced.yearDivide.${body.yearDivide === "exact" ? "exact" : "normal"}`)}`)
  lines.push(`${t("advanced.fixLeap.label")}: ${t(body.fixLeap ? "calculator.handoff.enabled" : "calculator.handoff.disabled")}`)
  lines.push(`${t("calculator.handoff.targetDate")}: ${body.targetDate}`)
  return lines.join("\n")
}

function formatOffset(offset) {
  return `${offset >= 0 ? "+" : ""}${offset}`
}

function openCalculator() {
  if (!calculatorDialog.open) calculatorDialog.showModal()
}

async function onSubmit(event) {
  event.preventDefault()
  hideError()
  hideResult()
  if (birthplaceInput.value.trim() && !birthplace) {
    showError(window.MingLiI18n.t(currentLang, "form.birthplace.selectRequired"))
    return
  }

  try {
    const body = buildRequestBody(form)
    setLoading(true)
    const response = await fetch("/api/chart", {
      method: "POST",
      headers: apiHeaders({ "content-type": "application/json" }),
      body: JSON.stringify(body),
    })
    const payload = await response.json()

    if (!response.ok) {
      const fallback = (payload && payload.detail) || window.MingLiI18n.t(currentLang, "error.generic")
      showError(window.MingLiI18n.errorText(currentLang, payload && payload.code, fallback))
      return
    }

    lastRequestBody = {
      ...body,
      birthplaceLabel: birthplace?.label,
    }
    renderResult(payload)
    calculatorDialog.close()
    showResult()
  } catch {
    showError(window.MingLiI18n.t(currentLang, "error.network"))
  } finally {
    setLoading(false)
  }
}

function onBirthplaceInput() {
  if (birthplace && birthplaceInput.value !== birthplace.label) clearSelectedPlace(false)
  clearTimeout(placeSearchTimer)
  placeSearchController?.abort()
  const query = birthplaceInput.value.trim()
  if (query.length < 2) {
    closePlaceResults()
    birthplaceSpinner.hidden = true
    birthplaceHint.textContent = window.MingLiI18n.t(currentLang, "form.birthplace.hint")
    return
  }
  placeSearchTimer = setTimeout(() => searchPlaces(query), 450)
}

async function searchPlaces(query) {
  const controller = new AbortController()
  placeSearchController = controller
  birthplaceSpinner.hidden = false
  birthplaceHint.textContent = window.MingLiI18n.t(currentLang, "form.birthplace.searching")
  try {
    const params = new URLSearchParams({ q: query, lang: currentLang })
    const response = await fetch(`/api/places?${params}`, { signal: controller.signal })
    const payload = await response.json()
    if (!response.ok) throw new Error(payload.detail)
    if (birthplaceInput.value.trim() !== query) return
    renderPlaceResults(payload.results || [])
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return
    birthplaceHint.textContent = window.MingLiI18n.t(currentLang, "form.birthplace.searchError")
    closePlaceResults()
  } finally {
    if (placeSearchController === controller) birthplaceSpinner.hidden = true
  }
}

function renderPlaceResults(results) {
  placeOptions = results
  activePlaceIndex = -1
  birthplaceResults.textContent = ""
  if (results.length === 0) {
    const message = document.createElement("p")
    message.className = "place-results-message"
    message.textContent = window.MingLiI18n.t(currentLang, "form.birthplace.noResults")
    birthplaceResults.appendChild(message)
  } else {
    results.forEach((place, index) => {
      const button = document.createElement("button")
      button.type = "button"
      button.className = "place-option"
      button.id = `birthplace-option-${index}`
      button.setAttribute("role", "option")
      button.setAttribute("aria-selected", "false")
      const name = document.createElement("strong")
      name.textContent = place.name
      const detail = document.createElement("span")
      detail.textContent = [place.admin1, place.country].filter(Boolean).join(", ")
      button.append(name, detail)
      button.addEventListener("mousedown", (event) => event.preventDefault())
      button.addEventListener("click", () => selectBirthplace(place))
      birthplaceResults.appendChild(button)
    })
  }
  birthplaceHint.textContent = window.MingLiI18n.t(currentLang, "form.birthplace.hint")
  birthplaceResults.hidden = false
  birthplaceInput.setAttribute("aria-expanded", "true")
}

function onBirthplaceKeydown(event) {
  if (birthplaceResults.hidden || placeOptions.length === 0) return
  if (event.key === "ArrowDown") {
    event.preventDefault()
    setActivePlace((activePlaceIndex + 1) % placeOptions.length)
  } else if (event.key === "ArrowUp") {
    event.preventDefault()
    setActivePlace((activePlaceIndex - 1 + placeOptions.length) % placeOptions.length)
  } else if (event.key === "Enter" && activePlaceIndex >= 0) {
    event.preventDefault()
    selectBirthplace(placeOptions[activePlaceIndex])
  } else if (event.key === "Escape") {
    closePlaceResults()
  }
}

function setActivePlace(index) {
  activePlaceIndex = index
  birthplaceResults.querySelectorAll(".place-option").forEach((option, optionIndex) => {
    option.setAttribute("aria-selected", String(optionIndex === index))
  })
  const id = `birthplace-option-${index}`
  birthplaceInput.setAttribute("aria-activedescendant", id)
  document.getElementById(id)?.scrollIntoView({ block: "nearest" })
}

function selectBirthplace(place) {
  const detail = [place.name, place.admin1, place.country].filter((value, index, values) => value && values.indexOf(value) === index)
  birthplace = { ...place, label: detail.join(", ") }
  birthplaceInput.value = birthplace.label
  selectedPlaceLabel.textContent = `${birthplace.label} · ${birthplace.timezone}`
  selectedPlace.hidden = false
  birthplaceHint.hidden = true
  closePlaceResults()
}

function clearSelectedPlace(clearInput) {
  birthplace = null
  selectedPlace.hidden = true
  selectedPlaceLabel.textContent = ""
  birthplaceHint.hidden = false
  if (clearInput) birthplaceInput.value = ""
}

function clearBirthplace() {
  clearSelectedPlace(true)
  closePlaceResults()
  birthplaceInput.focus()
}

function closePlaceResults() {
  birthplaceResults.hidden = true
  birthplaceInput.setAttribute("aria-expanded", "false")
  birthplaceInput.removeAttribute("aria-activedescendant")
  placeOptions = []
  activePlaceIndex = -1
}

function historicalUtcOffset(date, time, timeZone) {
  const [year, month, day] = date.split("-").map(Number)
  const [hour, minute] = time.split(":").map(Number)
  const wallTime = Date.UTC(year, month - 1, day, hour, minute)
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  })
  let instant = wallTime
  let offset = 0
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = Object.fromEntries(formatter.formatToParts(new Date(instant)).map((part) => [part.type, part.value]))
    const represented = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute), Number(parts.second))
    offset = (represented - instant) / 3_600_000
    instant = wallTime - offset * 3_600_000
  }
  return offset
}

/** The user's LOCAL calendar date, YYYY-MM-DD — never the server's clock,
 *  which may sit in a different timezone. This is what "today" means for the
 *  Today panel's 流日/流月/流年 and 四化. */
function localDateStamp(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

function buildRequestBody(formEl) {
  const data = new FormData(formEl)
  const body = {
    date: data.get("date"),
    time: data.get("time"),
    gender: data.get("gender"),
    fixLeap: data.get("fixLeap") === "on",
    targetDate: localDateStamp(),
  }

  const longitude = data.get("longitude")
  const utcOffset = data.get("utcOffset")
  if (longitude || utcOffset) {
    if (longitude) body.longitude = Number(longitude)
    if (utcOffset) body.utcOffset = Number(utcOffset)
  } else if (birthplace) {
    body.longitude = birthplace.longitude
    body.utcOffset = historicalUtcOffset(body.date, body.time, birthplace.timezone)
  }

  const ziHourRule = data.get("ziHourRule")
  if (ziHourRule) body.ziHourRule = ziHourRule

  const ziweiAlgorithm = data.get("ziweiAlgorithm")
  if (ziweiAlgorithm) body.ziweiAlgorithm = ziweiAlgorithm

  const yearDivide = data.get("yearDivide")
  if (yearDivide) body.yearDivide = yearDivide

  return body
}

function setLoading(isLoading) {
  submitButton.disabled = isLoading
  submitButton.classList.toggle("is-loading", isLoading)
  submitButton.setAttribute("aria-busy", String(isLoading))
}

function showError(detail) {
  formError.textContent = detail
  formError.hidden = false
}

function hideError() {
  formError.hidden = true
  formError.textContent = ""
}

function showResult() {
  result.hidden = false
  result.classList.remove("is-visible")
  requestAnimationFrame(() => {
    result.classList.add("is-visible")
  })
  if (!resultDialog.open) resultDialog.showModal()
}

function hideResult() {
  result.hidden = true
  result.classList.remove("is-visible")
}

function renderResult(payload) {
  lastPayload = payload
  const { bazi, ziwei, identity, today } = payload
  renderIdentity(identity)
  renderToday(today)
  renderPillarsTable(bazi.pillars)
  renderPalacesTable(ziwei.palaces)
}

function chartContextPrompt(question) {
  if (!lastRequestBody) return question
  const chartInput = {
    date: lastRequestBody.date,
    time: lastRequestBody.time,
    gender: lastRequestBody.gender,
    ziHourRule: lastRequestBody.ziHourRule,
    longitude: lastRequestBody.longitude,
    utcOffset: lastRequestBody.utcOffset,
    ziweiAlgorithm: lastRequestBody.ziweiAlgorithm,
    yearDivide: lastRequestBody.yearDivide,
    fixLeap: lastRequestBody.fixLeap,
    targetDate: lastRequestBody.targetDate,
  }
  return `Run mingli_chart with this exact input before answering:\n${JSON.stringify(chartInput)}\n\nUser question:\n${question}`
}

chatForm.addEventListener("submit", async (event) => {
  event.preventDefault()
  const message = chatInput.value.trim()
  if (!message || chatBusy) return
  appendChatMessage("user", message)
  chatInput.value = ""
  resizeComposer()
  await sendChat(message)
})

chatInput.addEventListener("input", resizeComposer)
chatInput.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || event.shiftKey || event.isComposing) return
  event.preventDefault()
  chatForm.requestSubmit()
})

function resizeComposer() {
  chatInput.style.height = "auto"
  chatInput.style.height = `${Math.min(chatInput.scrollHeight, 180)}px`
}

document.getElementById("chatSuggestions").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-prompt-key]")
  if (!button) return
  chatInput.value = window.MingLiI18n.t(currentLang, button.dataset.promptKey)
  chatInput.focus()
})

async function sendChat(message) {
  setChatBusy(true)
  const userMessage = { role: "user", text: message }
  chatTranscript.push(userMessage)
  writeTranscript()
  const assistant = appendChatMessage("assistant", window.MingLiI18n.t(currentLang, "chat.thinking"), true)
  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: apiHeaders({ "content-type": "application/json" }),
      body: JSON.stringify({
        message: chartContextPrompt(message),
        sessionId: chatSessionId || undefined,
        model: selectedModel || undefined,
      }),
    })
    if (!response.ok || !response.body) throw new Error("Chat request failed")
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffered = ""
    let text = ""
    let completed = false
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffered += decoder.decode(value, { stream: true })
      const lines = buffered.split("\n")
      buffered = lines.pop() || ""
      for (const line of lines) {
        if (!line) continue
        const event = JSON.parse(line)
        if (event.type === "text") {
          text += event.text
          renderAssistantMarkdown(assistant, text)
          assistant.classList.remove("is-thinking")
          window.scrollTo({ top: document.documentElement.scrollHeight })
        } else if (event.type === "done" && event.sessionId) {
          completed = true
          chatSessionId = event.sessionId
          sessionStorage.setItem("mingli-chat-session", chatSessionId)
          chatTranscript.push({ role: "assistant", text })
          writeTranscript()
        } else if (event.type === "error") {
          throw new Error(event.detail)
        }
      }
    }
    if (!completed) throw new Error("Chat stream ended before completion")
  } catch {
    const detail = window.MingLiI18n.t(currentLang, "chat.error")
    assistant.textContent = detail
    assistant.classList.remove("is-thinking")
    assistant.classList.add("is-error")
    chatTranscript.push({ role: "assistant", text: detail, error: true })
    writeTranscript()
  } finally {
    setChatBusy(false)
  }
}

function appendChatMessage(role, text, thinking = false) {
  chatEmpty.hidden = true
  const message = document.createElement("div")
  message.className = `chat-message chat-message-${role}${thinking ? " is-thinking" : ""}`
  if (role === "assistant" && !thinking) renderAssistantMarkdown(message, text)
  else message.textContent = text
  chatLog.appendChild(message)
  window.scrollTo({ top: document.documentElement.scrollHeight })
  return message
}

function renderAssistantMarkdown(element, markdown) {
  const html = window.marked.parse(markdown, { gfm: true, breaks: true })
  element.innerHTML = window.DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ["style"],
    FORBID_ATTR: ["style"],
  })
  for (const link of element.querySelectorAll("a")) {
    link.target = "_blank"
    link.rel = "noopener noreferrer"
  }
}

function readTranscript() {
  try {
    const value = JSON.parse(sessionStorage.getItem("mingli-chat-transcript") || "[]")
    return Array.isArray(value) ? value.filter((item) => item && (item.role === "user" || item.role === "assistant") && typeof item.text === "string") : []
  } catch {
    return []
  }
}

function writeTranscript() {
  sessionStorage.setItem("mingli-chat-transcript", JSON.stringify(chatTranscript.slice(-100)))
}

function restoreTranscript() {
  if (chatTranscript.length === 0) return
  for (const item of chatTranscript) {
    const message = appendChatMessage(item.role, item.text)
    if (item.error) message.classList.add("is-error")
  }
}

function setChatBusy(busy) {
  chatBusy = busy
  chatInput.disabled = busy
  chatSendButton.disabled = busy
  chatForm.setAttribute("aria-busy", String(busy))
}

// ---------------------------------------------------------------------------
// Model picker — embedded in the composer. Two layers: providers, then that
// provider's models. The catalogue is whatever the local OpenCode install
// reports (GET /api/models); an empty selection means the agent's own default.
// ---------------------------------------------------------------------------

const MODEL_STORAGE_KEY = "mingli-model"

const PROVIDER_LABELS = {
  anthropic: "Anthropic",
  openai: "OpenAI",
  opencode: "OpenCode",
  deepseek: "DeepSeek",
  google: "Google",
  "google-vertex": "Google Vertex",
  xai: "xAI",
  groq: "Groq",
  mistral: "Mistral",
  openrouter: "OpenRouter",
  "github-copilot": "GitHub Copilot",
  azure: "Azure",
  ollama: "Ollama",
  amazon: "Amazon",
  "amazon-bedrock": "Amazon Bedrock",
}

function readStoredModel() {
  try {
    return localStorage.getItem(MODEL_STORAGE_KEY) || ""
  } catch {
    return ""
  }
}

function providerLabel(provider) {
  if (PROVIDER_LABELS[provider]) return PROVIDER_LABELS[provider]
  return provider.split("-").map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" ")
}

function modelShortName(id) {
  const slash = id.indexOf("/")
  return slash === -1 ? id : id.slice(slash + 1)
}

function providerOf(id) {
  const slash = id.indexOf("/")
  return slash === -1 ? "" : id.slice(0, slash)
}

async function loadModelCatalogue() {
  try {
    const response = await fetch("/api/models")
    if (!response.ok) return
    const payload = await response.json()
    modelProviders = Array.isArray(payload.providers) ? payload.providers : []
  } catch {
    modelProviders = []
  }
  // A stored model the local install no longer offers would be rejected server-side.
  if (selectedModel && !modelProviders.some((entry) => entry.models.includes(selectedModel))) selectModel("")
  updateModelTrigger()
}

function selectModel(id) {
  selectedModel = id
  try {
    if (id) localStorage.setItem(MODEL_STORAGE_KEY, id)
    else localStorage.removeItem(MODEL_STORAGE_KEY)
  } catch {}
  updateModelTrigger()
}

function updateModelTrigger() {
  const i18n = window.MingLiI18n
  if (selectedModel) {
    modelTriggerProvider.hidden = false
    modelTriggerProvider.textContent = providerLabel(providerOf(selectedModel))
    modelTriggerName.textContent = modelShortName(selectedModel)
    modelTrigger.title = selectedModel
  } else {
    modelTriggerProvider.hidden = true
    modelTriggerProvider.textContent = ""
    modelTriggerName.textContent = i18n.t(currentLang, "model.defaultShort")
    modelTrigger.title = i18n.t(currentLang, "model.default")
  }
}

function modelOptionButton(label, note, active) {
  const button = document.createElement("button")
  button.type = "button"
  button.className = `model-option${active ? " is-active" : ""}`

  const text = document.createElement("span")
  text.className = "model-option-label"
  text.textContent = label
  button.appendChild(text)

  const hint = document.createElement("span")
  hint.className = "model-option-note"
  hint.textContent = note
  button.appendChild(hint)

  return button
}

function renderProviderLayer() {
  const i18n = window.MingLiI18n
  modelProviderList.textContent = ""

  const fallback = modelOptionButton(i18n.t(currentLang, "model.default"), selectedModel ? i18n.t(currentLang, "model.defaultNote") : "✓", !selectedModel)
  fallback.addEventListener("click", () => {
    selectModel("")
    closeModelMenu()
  })
  modelProviderList.appendChild(fallback)

  if (modelProviders.length === 0) {
    const empty = document.createElement("p")
    empty.className = "model-menu-empty"
    empty.textContent = i18n.t(currentLang, "model.unavailable")
    modelProviderList.appendChild(empty)
    return
  }

  for (const entry of modelProviders) {
    const active = providerOf(selectedModel) === entry.provider
    const option = modelOptionButton(providerLabel(entry.provider), `${entry.models.length} ›`, active)
    option.addEventListener("click", () => showModelLayer(entry.provider))
    modelProviderList.appendChild(option)
  }
}

function showModelLayer(provider) {
  const entry = modelProviders.find((item) => item.provider === provider)
  if (!entry) return
  openMenuProvider = provider
  modelBackLabel.textContent = providerLabel(provider)
  modelList.textContent = ""

  for (const id of entry.models) {
    const option = modelOptionButton(modelShortName(id), id === selectedModel ? "✓" : "", id === selectedModel)
    option.addEventListener("click", () => {
      selectModel(id)
      closeModelMenu()
    })
    modelList.appendChild(option)
  }

  modelProviderLayer.hidden = true
  modelListLayer.hidden = false
  modelList.scrollTop = 0
  const active = modelList.querySelector(".model-option.is-active") || modelList.firstElementChild
  if (active) active.focus()
}

function showProviderLayer() {
  openMenuProvider = ""
  renderProviderLayer()
  modelListLayer.hidden = true
  modelProviderLayer.hidden = false
  modelProviderList.scrollTop = 0
}

function openModelMenu() {
  showProviderLayer()
  modelMenu.hidden = false
  modelTrigger.setAttribute("aria-expanded", "true")
}

function closeModelMenu() {
  if (modelMenu.hidden) return
  modelMenu.hidden = true
  openMenuProvider = ""
  modelTrigger.setAttribute("aria-expanded", "false")
  modelTrigger.focus()
}

modelTrigger.addEventListener("click", () => {
  if (modelMenu.hidden) openModelMenu()
  else closeModelMenu()
})

modelBackButton.addEventListener("click", showProviderLayer)

document.addEventListener("click", (event) => {
  if (!modelMenu.hidden && !modelPicker.contains(event.target)) {
    modelMenu.hidden = true
    openMenuProvider = ""
    modelTrigger.setAttribute("aria-expanded", "false")
  }
})

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || modelMenu.hidden) return
  event.preventDefault()
  if (openMenuProvider) showProviderLayer()
  else closeModelMenu()
})

function refreshModelPickerCopy() {
  updateModelTrigger()
  if (modelMenu.hidden) return
  if (openMenuProvider) showModelLayer(openMenuProvider)
  else showProviderLayer()
}

phoneButton.addEventListener("click", async () => {
  phoneButton.disabled = true
  try {
    const response = await fetch("/api/mobile/start", { method: "POST", headers: apiHeaders() })
    const pairing = await response.json()
    if (!response.ok) throw new Error(pairing.detail)
    phoneQr.src = pairing.qrDataUrl
    phoneUrl.href = pairing.pairingUrl
    phoneUrl.textContent = pairing.pairingUrl
    showPairingExpiry(pairing.expiresAt)
    phoneDialog.showModal()
  } catch (error) {
    showToast(error instanceof Error ? error.message : String(error))
  } finally {
    phoneButton.disabled = false
  }
})

stopPhoneButton.addEventListener("click", async () => {
  await fetch("/api/mobile/stop", { method: "POST", headers: apiHeaders() })
  phoneDialog.close()
  showToast(window.MingLiI18n.t(currentLang, "mobile.stopped"))
})

closePhoneButton.addEventListener("click", () => phoneDialog.close())

function showPairingExpiry(expiresAt) {
  clearInterval(pairingTimer)
  const render = () => {
    const remaining = Math.max(0, expiresAt - Date.now())
    if (!remaining) {
      phoneExpiry.textContent = window.MingLiI18n.t(currentLang, "mobile.expired")
      clearInterval(pairingTimer)
      return
    }
    const minutes = Math.floor(remaining / 60_000)
    const seconds = Math.floor((remaining % 60_000) / 1_000)
    phoneExpiry.textContent = `${window.MingLiI18n.t(currentLang, "mobile.expires")} ${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
  }
  render()
  pairingTimer = setInterval(render, 1_000)
}

async function loadAccessSession() {
  const response = await fetch("/api/session")
  if (!response.ok) return
  const session = await response.json()
  access = session.access
  csrf = session.csrf || ""
  phoneButton.hidden = access !== "local"
}

/** Today panel — 流日/流月/流年 stem-branches plus which star each of the
 *  four 四化 activates today and which palace that star occupies. Purely
 *  factual: no ratings, no "good day for X", no advice — see the guardrail
 *  note rendered alongside it and src/lib/summary.ts's buildTodayCard. */
function renderToday(today) {
  const section = document.getElementById("todaySection")
  if (!today) {
    section.hidden = true
    return
  }
  section.hidden = false

  document.getElementById("todayDate").textContent = formatTodayDate(currentLang, today.date)
  document.getElementById("todayDaily").textContent = `${today.daily.stem}${today.daily.branch}`
  document.getElementById("todayMonthly").textContent = `${today.monthly.stem}${today.monthly.branch}`
  document.getElementById("todayYearly").textContent = `${today.yearly.stem}${today.yearly.branch}`

  renderTodayMutagens(today.mutagens)
}

function renderTodayMutagens(mutagens) {
  const i18n = window.MingLiI18n
  const grid = document.getElementById("todayMutagenGrid")
  grid.textContent = ""
  for (const m of mutagens) {
    const card = document.createElement("div")
    card.className = "today-cell"

    const kicker = document.createElement("p")
    kicker.className = "phase-kicker"
    kicker.textContent = (i18n.mutagenNames[currentLang] && i18n.mutagenNames[currentLang][m.label]) || m.label
    card.appendChild(kicker)

    const value = document.createElement("p")
    value.className = "phase-value"
    value.textContent = m.palaceName ? `${m.star} · ${m.palaceName}` : m.star
    card.appendChild(value)

    grid.appendChild(card)
  }
}

function formatTodayDate(lang, dateStr) {
  const parts = dateStr.split("-").map(Number)
  const year = parts[0]
  const month = parts[1]
  const day = parts[2]
  if (lang === "zh") return `${year}年${month}月${day}日`
  const date = new Date(year, month - 1, day)
  return date.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })
}

function renderIdentity(identity) {
  lastIdentity = identity
  const i18n = window.MingLiI18n
  const { dayMaster, zodiac, archetype, elementBalance, currentPhase } = identity

  document.getElementById("dayMasterGlyph").textContent = dayMaster.stem
  document.getElementById("dayMasterLabel").textContent = composeDayMasterLabel(currentLang, dayMaster)

  document.getElementById("zodiacFact").textContent = composeZodiacLine(currentLang, zodiac)

  const archetypeTitle = document.getElementById("archetypeTitle")
  const suffix = i18n.t(currentLang, "identity.archetypeLabelSuffix")
  archetypeTitle.textContent = currentLang === "zh" ? `${archetype.palaceName}${suffix}` : `${archetype.palaceName} ${suffix}`

  const archetypeFact = document.getElementById("archetypeFact")
  archetypeFact.textContent = archetype.stars.length > 0 ? archetype.stars.join("、") : i18n.t(currentLang, "identity.noStars")
  document.getElementById("archetypeNote").textContent = composeArchetypeNote(currentLang, archetype)

  renderElementBalance(elementBalance)

  document.getElementById("baziPhase").textContent = formatBaziPhase(currentLang, currentPhase.bazi)
  document.getElementById("ziweiPhase").textContent = formatZiweiPhase(currentLang, currentPhase.ziwei)
}

function renderElementBalance(balance) {
  const i18n = window.MingLiI18n
  const bar = document.getElementById("elementBar")
  const legend = document.getElementById("elementLegend")
  bar.textContent = ""
  legend.textContent = ""

  const summaryParts = []
  for (const slice of balance.slices) {
    const chip = document.createElement("div")
    chip.className = "slice"
    chip.dataset.element = slice.element
    chip.style.width = `${Math.max(slice.percent, slice.percent > 0 ? 2 : 0)}%`
    bar.appendChild(chip)

    const elementName = (i18n.elementNames[currentLang] && i18n.elementNames[currentLang][slice.element]) || slice.element

    const item = document.createElement("li")
    item.dataset.element = slice.element
    const swatch = document.createElement("span")
    swatch.className = "swatch"
    item.appendChild(swatch)
    const label = document.createElement("span")
    label.innerHTML =
      currentLang === "zh"
        ? `${slice.element} <strong>${slice.percent}%</strong>`
        : `${slice.element} ${elementName} <strong>${slice.percent}%</strong>`
    item.appendChild(label)
    legend.appendChild(item)

    summaryParts.push(currentLang === "zh" ? `${slice.element} ${slice.percent}%` : `${elementName} ${slice.percent}%`)
  }
  const barLabel = currentLang === "zh" ? `五行占比 — ${summaryParts.join("，")}` : `Element balance — ${summaryParts.join(", ")}`
  bar.setAttribute("aria-label", barLabel)
}

function renderPillarsTable(pillars) {
  const i18n = window.MingLiI18n
  const table = document.getElementById("pillarsTable")
  table.textContent = ""
  const headers = [
    i18n.t(currentLang, "table.pillars.pillar"),
    i18n.t(currentLang, "table.pillars.stem"),
    i18n.t(currentLang, "table.pillars.branch"),
    i18n.t(currentLang, "table.pillars.god"),
    i18n.t(currentLang, "table.pillars.hidden"),
    i18n.t(currentLang, "table.pillars.naYin"),
    i18n.t(currentLang, "table.pillars.stage"),
  ]
  table.appendChild(buildTableHead(headers))

  const tbody = document.createElement("tbody")
  for (const pillar of pillars) {
    const label = (i18n.pillarLabels[pillar.label] && i18n.pillarLabels[pillar.label][currentLang]) || pillar.label
    const stemGod = (i18n.dayMasterCellLabels[pillar.stemGod] && i18n.dayMasterCellLabels[pillar.stemGod][currentLang]) || pillar.stemGod
    const cells = [label, pillar.stem, pillar.branch, stemGod, pillar.hidden.join(" "), pillar.naYin, pillar.stage]
    tbody.appendChild(buildRow(cells))
  }
  table.appendChild(tbody)
}

function renderPalacesTable(palaces) {
  const i18n = window.MingLiI18n
  const table = document.getElementById("palacesTable")
  table.textContent = ""
  const headers = [
    i18n.t(currentLang, "table.palaces.palace"),
    i18n.t(currentLang, "table.palaces.ganzhi"),
    i18n.t(currentLang, "table.palaces.major"),
    i18n.t(currentLang, "table.palaces.minor"),
    i18n.t(currentLang, "table.palaces.aux"),
    i18n.t(currentLang, "table.palaces.stage"),
    i18n.t(currentLang, "table.palaces.decadal"),
  ]
  table.appendChild(buildTableHead(headers))

  const tbody = document.createElement("tbody")
  for (const palace of palaces) {
    const name = palace.marks.length > 0 ? `${palace.name} (${palace.marks.join("/")})` : palace.name
    const cells = [
      name,
      `${palace.stem}${palace.branch}`,
      formatStars(palace.majorStars),
      formatStars(palace.minorStars),
      formatStars(palace.adjectiveStars),
      palace.changsheng12,
      palace.decadal ? `${palace.decadal.start}–${palace.decadal.end}岁` : "—",
    ]
    tbody.appendChild(buildRow(cells))
  }
  table.appendChild(tbody)
}

function formatStars(stars) {
  if (!stars || stars.length === 0) return "—"
  return stars.map((s) => `${s.name}${s.brightness ? `(${s.brightness})` : ""}${s.mutagen ? `化${s.mutagen}` : ""}`).join(" ")
}

function buildTableHead(headers) {
  const thead = document.createElement("thead")
  const row = document.createElement("tr")
  for (const text of headers) {
    const th = document.createElement("th")
    th.textContent = text
    row.appendChild(th)
  }
  thead.appendChild(row)
  return thead
}

function buildRow(cells) {
  const row = document.createElement("tr")
  for (const text of cells) {
    const td = document.createElement("td")
    td.textContent = text
    row.appendChild(td)
  }
  return row
}

// ---------------------------------------------------------------------------
// Toast — brief, non-blocking confirmation for clipboard-style actions.
// ---------------------------------------------------------------------------

let toastTimer = null

function showToast(message) {
  toast.textContent = message
  toast.classList.add("is-visible")
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 2600)
}

// ---------------------------------------------------------------------------
// Conversion CTA — copy the install line straight from the README.
// ---------------------------------------------------------------------------

copyInstallButton.addEventListener("click", async () => {
  const text = document.getElementById("installCommand").textContent
  try {
    await navigator.clipboard.writeText(text)
    showToast(window.MingLiI18n.t(currentLang, "toast.installCopied"))
  } catch {
    showToast(window.MingLiI18n.t(currentLang, "toast.installCopyFailed"))
  }
})

// ---------------------------------------------------------------------------
// Shareable image card — drawn client-side on <canvas>, no server round trip
// and no image library. Fonts are awaited so the Chinese glyph doesn't fall
// back to a system face. Renders in the active language via the same
// dictionary as the DOM.
// ---------------------------------------------------------------------------

const CARD_WIDTH = 1080
const CARD_HEIGHT = 1350

createImageButton.addEventListener("click", onCreateImage)
saveImageButton.addEventListener("click", onSaveImage)
shareImageButton.addEventListener("click", onShareImage)
closeDialogButton.addEventListener("click", () => cardDialog.close())

async function onCreateImage() {
  if (!lastIdentity) return
  createImageButton.disabled = true
  try {
    cardCanvas = await buildCardCanvas(lastIdentity, currentLang)
    cardPreviewImg.src = cardCanvas.toDataURL("image/png")

    const blob = await canvasToBlob(cardCanvas)
    const file = new File([blob], "mingli-chart.png", { type: "image/png" })
    shareImageButton.hidden = !(typeof navigator.canShare === "function" && navigator.canShare({ files: [file] }))

    cardDialog.showModal()
  } catch (err) {
    showToast(window.MingLiI18n.t(currentLang, "toast.imageFailed"))
  } finally {
    createImageButton.disabled = false
  }
}

function canvasToBlob(canvas) {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"))
}

async function onSaveImage() {
  if (!cardCanvas) return
  const blob = await canvasToBlob(cardCanvas)
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = "mingli-chart.png"
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

async function onShareImage() {
  if (!cardCanvas) return
  const blob = await canvasToBlob(cardCanvas)
  const file = new File([blob], "mingli-chart.png", { type: "image/png" })
  if (!(typeof navigator.canShare === "function" && navigator.canShare({ files: [file] }))) return
  try {
    await navigator.share({ files: [file], title: window.MingLiI18n.t(currentLang, "share.title") })
  } catch (err) {
    if (err && err.name !== "AbortError") showToast(window.MingLiI18n.t(currentLang, "toast.shareImageFailed"))
  }
}

function roundedRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

async function buildCardCanvas(identity, lang) {
  const i18n = window.MingLiI18n

  // Wait for the exact faces/weights the card uses. document.fonts.ready alone
  // covers fonts already requested by page text; explicit loads cover the
  // larger glyph size the card draws that page text never triggers.
  await document.fonts.ready
  await Promise.all([
    document.fonts.load("700 300px 'Noto Serif SC'"),
    document.fonts.load("600 56px 'Fraunces'"),
    document.fonts.load("700 32px 'Fraunces'"),
    document.fonts.load("400 42px 'IBM Plex Sans'"),
    document.fonts.load("600 42px 'IBM Plex Sans'"),
    document.fonts.load("700 30px 'IBM Plex Sans'"),
  ]).catch(() => {})

  const canvas = document.createElement("canvas")
  canvas.width = CARD_WIDTH
  canvas.height = CARD_HEIGHT
  const ctx = canvas.getContext("2d")

  const style = getComputedStyle(document.documentElement)
  const c = (name) => style.getPropertyValue(name).trim()
  const colors = {
    bg: c("--color-bg"),
    bgDeep: c("--color-bg-deep"),
    ink: c("--color-ink"),
    inkMuted: c("--color-ink-muted"),
    inkFaint: c("--color-ink-faint"),
    accent: c("--color-accent"),
    accentDeep: c("--color-accent-deep"),
    surface: c("--color-surface"),
    border: "rgba(42, 32, 25, 0.16)",
    wood: c("--el-wood"),
    fire: c("--el-fire"),
    earth: c("--el-earth"),
    metal: c("--el-metal"),
    water: c("--el-water"),
  }
  const elementColor = { 木: colors.wood, 火: colors.fire, 土: colors.earth, 金: colors.metal, 水: colors.water }

  // Background
  const bgGrad = ctx.createLinearGradient(0, 0, 0, CARD_HEIGHT)
  bgGrad.addColorStop(0, colors.bg)
  bgGrad.addColorStop(1, colors.bgDeep)
  ctx.fillStyle = bgGrad
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT)

  // Faint watermark glyph
  ctx.save()
  ctx.globalAlpha = 0.07
  ctx.fillStyle = colors.accent
  ctx.font = "700 760px 'Noto Serif SC'"
  ctx.textAlign = "center"
  ctx.textBaseline = "middle"
  ctx.fillText("命", CARD_WIDTH / 2, CARD_HEIGHT * 0.6)
  ctx.restore()

  ctx.textAlign = "center"
  ctx.textBaseline = "alphabetic"

  // Eyebrow
  ctx.fillStyle = colors.accentDeep
  ctx.font = "700 30px 'IBM Plex Sans'"
  ctx.fillText(i18n.t(lang, "card.eyebrow"), CARD_WIDTH / 2, 120)

  // Day Master glyph
  ctx.fillStyle = colors.accentDeep
  ctx.font = "700 300px 'Noto Serif SC'"
  ctx.fillText(identity.dayMaster.stem, CARD_WIDTH / 2, 460)

  // Gloss
  ctx.fillStyle = colors.ink
  ctx.font = "600 56px 'Fraunces'"
  ctx.fillText(composeDayMasterLabel(lang, identity.dayMaster), CARD_WIDTH / 2, 545)

  ctx.fillStyle = colors.inkFaint
  ctx.font = "700 26px 'IBM Plex Sans'"
  ctx.fillText(i18n.t(lang, "card.dayMasterCaption"), CARD_WIDTH / 2, 588)

  // Divider
  ctx.strokeStyle = colors.border
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(CARD_WIDTH / 2 - 140, 638)
  ctx.lineTo(CARD_WIDTH / 2 + 140, 638)
  ctx.stroke()

  // Zodiac
  ctx.fillStyle = colors.inkFaint
  ctx.font = "700 24px 'IBM Plex Sans'"
  ctx.fillText(i18n.t(lang, "card.zodiacLabel"), CARD_WIDTH / 2, 700)
  ctx.fillStyle = colors.ink
  ctx.font = "600 42px 'IBM Plex Sans'"
  ctx.fillText(composeZodiacLine(lang, identity.zodiac), CARD_WIDTH / 2, 748)

  // Archetype
  ctx.fillStyle = colors.inkFaint
  ctx.font = "700 24px 'IBM Plex Sans'"
  const archetypeSuffix = i18n.t(lang, "card.archetypeLabelSuffix")
  const archetypeHeading =
    lang === "zh" ? `${identity.archetype.palaceName}${archetypeSuffix}` : `${identity.archetype.palaceName} ${archetypeSuffix}`
  ctx.fillText(archetypeHeading, CARD_WIDTH / 2, 810)
  ctx.fillStyle = colors.ink
  ctx.font = "600 42px 'IBM Plex Sans'"
  const archetypeText = identity.archetype.stars.length > 0 ? identity.archetype.stars.join("、") : i18n.t(lang, "identity.noStars")
  ctx.fillText(archetypeText, CARD_WIDTH / 2, 858)

  // Element balance bar
  const barX = 140
  const barY = 950
  const barW = CARD_WIDTH - barX * 2
  const barH = 36

  ctx.textAlign = "left"
  ctx.fillStyle = colors.inkFaint
  ctx.font = "700 26px 'IBM Plex Sans'"
  ctx.fillText(i18n.t(lang, "card.elementBalanceLabel"), barX, barY - 24)

  roundedRectPath(ctx, barX, barY, barW, barH, barH / 2)
  ctx.fillStyle = colors.surface
  ctx.fill()

  ctx.save()
  roundedRectPath(ctx, barX, barY, barW, barH, barH / 2)
  ctx.clip()
  let sliceX = barX
  for (const slice of identity.elementBalance.slices) {
    const w = (slice.percent / 100) * barW
    ctx.fillStyle = elementColor[slice.element] || colors.ink
    ctx.fillRect(sliceX, barY, Math.max(w, 0), barH)
    sliceX += w
  }
  ctx.restore()

  // Legend, wrapping onto a second line if needed
  ctx.font = "600 24px 'IBM Plex Sans'"
  let lx = barX
  let ly = barY + barH + 50
  for (const slice of identity.elementBalance.slices) {
    const elementName = (i18n.elementNames[lang] && i18n.elementNames[lang][slice.element]) || slice.element
    const label = lang === "zh" ? `${slice.element} ${slice.percent}%` : `${slice.element} ${elementName} ${slice.percent}%`
    const labelWidth = ctx.measureText(label).width
    if (lx !== barX && lx + 28 + labelWidth > CARD_WIDTH - barX) {
      lx = barX
      ly += 46
    }
    ctx.fillStyle = elementColor[slice.element] || colors.ink
    ctx.beginPath()
    ctx.arc(lx + 9, ly - 8, 9, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = colors.inkMuted
    ctx.fillText(label, lx + 26, ly)
    lx += 26 + labelWidth + 36
  }

  // Footer wordmark + tagline + a quiet signature handle, so a posted card
  // can find its way back to the project.
  ctx.textAlign = "center"
  ctx.fillStyle = colors.accentDeep
  ctx.font = "700 32px 'Fraunces'"
  ctx.fillText("命理 · MingLi", CARD_WIDTH / 2, CARD_HEIGHT - 118)
  ctx.fillStyle = colors.inkFaint
  ctx.font = "500 22px 'IBM Plex Sans'"
  ctx.fillText(i18n.t(lang, "card.tagline"), CARD_WIDTH / 2, CARD_HEIGHT - 78)
  ctx.font = "600 22px 'IBM Plex Sans'"
  ctx.fillText("github.com/zchu13/MingLi", CARD_WIDTH / 2, CARD_HEIGHT - 42)

  return canvas
}

applyTranslations(currentLang)
updateModelTrigger()
restoreTranscript()
loadAccessSession()
loadModelCatalogue()
