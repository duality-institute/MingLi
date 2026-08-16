import { buildChart, renderChart, resolveBirthTime } from "../src/lib/chart.ts"
import { readPassage, search } from "../src/lib/db.ts"
import { parseChartRequest } from "../src/lib/request.ts"
import { normalize, queryTerms, segment } from "../src/lib/segment.ts"
import { buildIdentityCard, buildTodayCard } from "../src/lib/summary.ts"
import { buildZiweiChart, renderZiweiChart } from "../src/lib/ziwei.ts"
import { mingli_chart, mingli_read, mingli_search } from "../src/tools.ts"
import { astro } from "iztro"

let failures = 0

function check(label: string, actual: unknown, expected: unknown) {
  const pass = JSON.stringify(actual) === JSON.stringify(expected)
  if (!pass) failures++
  console.log(`${pass ? "  ok  " : "FAIL  "}${label}${pass ? "" : `
        expected ${JSON.stringify(expected)}
        actual   ${JSON.stringify(actual)}`}`)
}

function assert(label: string, condition: boolean, detail = "") {
  if (!condition) failures++
  console.log(`${condition ? "  ok  " : "FAIL  "}${label}${condition ? "" : `  ${detail}`}`)
}

console.log("\nsearch normalization")
check("traditional folds to simplified", normalize("傷官"), "伤官")
check("han characters become separate tokens", segment("伤官"), "伤 官")
check("a short term stays whole", queryTerms("伤官")[0], "伤官")
assert("longer Chinese becomes n-grams", queryTerms("伤官见官").includes("见官"))

console.log("\nknowledge database")
const ziwei = search("紫微 左辅右弼", { limit: 3 })
assert("Zi Wei query finds relevant knowledge", ziwei.hits.some((h) => h.text.includes("紫微") && /左辅|左輔/.test(h.text)))
check("search hit contains no source metadata", Object.keys(ziwei.hits[0] ?? {}).sort(), ["id", "score", "text"])

const first = ziwei.hits[0]!
const context = readPassage(first.id, 1, 1)
assert("passage reads back by internal id", context?.text === first.text)
assert("surrounding knowledge is available", (context?.before.length ?? 0) + (context?.after.length ?? 0) > 0)

const searchResult = await mingli_search.execute({ query: "紫微 左辅右弼", limit: 2, mode: "any" }, {} as never)
const searchOutput = typeof searchResult === "string" ? searchResult : searchResult.output
assert("search tool hides book references", !/[《》]|lines|Source file/.test(searchOutput), searchOutput.slice(0, 120))
const readResult = await mingli_read.execute({ id: first.id, before: 1, after: 1 }, {} as never)
const readOutput = typeof readResult === "string" ? readResult : readResult.output
assert("read tool hides book references", !/[《》]|lines|Source file/.test(readOutput), readOutput.slice(0, 120))

console.log("\nchart")
const chart = buildChart({ year: 1984, month: 2, day: 4, hour: 13, minute: 30, gender: "male" })
check("known four pillars", chart.pillars.map((p) => p.stem + p.branch), ["癸亥", "乙丑", "戊辰", "己未"])
check("day master", chart.dayMaster, "戊")
assert("luck pillars are produced", chart.luck.length >= 8)
assert("chart leaves doctrine to knowledge", renderChart(chart).includes("internal 命理 knowledge base"))

const nextDay = buildChart({ year: 2000, month: 5, day: 10, hour: 23, minute: 30, gender: "female", ziHourRule: "next-day" })
const sameDay = buildChart({ year: 2000, month: 5, day: 10, hour: 23, minute: 30, gender: "female", ziHourRule: "same-day" })
assert("晚子时 rule changes the day pillar", nextDay.pillars[2]!.stem !== sameDay.pillars[2]!.stem)

const correctedRequest = {
  year: 2000,
  month: 8,
  day: 16,
  hour: 1,
  minute: 0,
  gender: "female" as const,
  longitude: 73.5,
  utcOffset: 8,
}
const corrected = resolveBirthTime(correctedRequest)
check("true-solar correction crosses to the previous civil date", [corrected.year, corrected.month, corrected.day], [2000, 8, 15])
assert("BaZi uses the corrected civil date", buildChart(correctedRequest).solarText.startsWith("2000-08-15"))

console.log("\nidentity card")
const now = new Date("2026-08-11")
const card1984 = buildIdentityCard(chart, buildZiweiChart({ year: 1984, month: 2, day: 4, hour: 13, minute: 30, gender: "male" }), now)
check("Day Master card is a plain-language gloss of stem/element/polarity", card1984.dayMaster, {
  stem: "戊",
  element: "土",
  elementEnglish: "Earth",
  polarity: "阳",
  polarityEnglish: "Yang",
  label: "Yang Earth (戊)",
})
assert("Element balance percentages derive from tally scheme C", card1984.elementBalance.scheme.startsWith("C ·"))
check("Element balance leading element and a sample slice", {
  leading: card1984.elementBalance.leading,
  wood: card1984.elementBalance.slices.find((s) => s.element === "木"),
}, { leading: "土", wood: { element: "木", english: "Wood", count: 2.3, percent: 21 } })
check("BaZi 大运 phase for a fixed 'today'", card1984.currentPhase.bazi, {
  ganZhi: "辛酉",
  startYear: 2023,
  endYear: 2032,
  startAge: 40,
})
check("Zi Wei 大限 phase for a fixed 'today'", card1984.currentPhase.ziwei, {
  palaceName: "田宅",
  stem: "甲",
  branch: "戌",
  startAge: 35,
  endAge: 44,
})

const req2000 = { year: 2000, month: 8, day: 16, hour: 3, minute: 30, gender: "female" as const }
const card2000 = buildIdentityCard(buildChart(req2000), buildZiweiChart(req2000), now)
check("Zodiac card glosses the animal in English", card2000.zodiac, { animal: "龙", english: "Dragon" })
check("Archetype card reads the 命宫 palace's own stars", card2000.archetype, {
  palaceName: "命宫",
  tier: "majorStars",
  stars: ["紫微"],
  note: "主星 major stars — the palace's own headline stars.",
})
assert(
  "Identity card never mentions doctrine verdicts",
  !/身强|身弱|格局|用神/.test(JSON.stringify(card1984)) && !/身强|身弱|格局|用神/.test(JSON.stringify(card2000)),
)

console.log("\ntoday card")
// FIXED target date — never new Date() — so the assertion is deterministic.
const todayZiwei = buildZiweiChart(req2000, { targetDate: "2025-03-26" })
const todayCard = buildTodayCard(todayZiwei)
check("Today card reads today's stem-branches from the dated flow", {
  date: todayCard?.date,
  yearly: todayCard?.yearly,
  monthly: todayCard?.monthly,
  daily: todayCard?.daily,
}, {
  date: "2025-3-26",
  yearly: { stem: "乙", branch: "巳" },
  monthly: { stem: "己", branch: "卯" },
  daily: { stem: "甲", branch: "午" },
})
check("Today card resolves each 流日 四化 to its star and palace", todayCard?.mutagens, [
  { label: "禄", star: "廉贞", palaceName: "官禄" },
  { label: "权", star: "破军", palaceName: "福德" },
  { label: "科", star: "武曲", palaceName: "财帛" },
  { label: "忌", star: "太阳", palaceName: "子女" },
])
assert("Today card is undefined without a dated flow", buildTodayCard(buildZiweiChart(req2000)) === undefined)
assert(
  "Today card never mentions doctrine verdicts or fortune claims",
  !/身强|身弱|格局|用神|吉|凶|宜|忌讳|运势好|运势不好/.test(JSON.stringify(todayCard)),
)

console.log("\nrequest validation")
const parsedBadDate = parseChartRequest({ date: "2024-02-30", time: "03:30", gender: "female" })
assert("parseChartRequest rejects impossible calendar dates", !parsedBadDate.ok && parsedBadDate.code === "bad_date")

const parsedLoneLongitude = parseChartRequest({ date: "2000-08-16", time: "03:30", gender: "female", longitude: 73.5 })
assert(
  "parseChartRequest rejects longitude without utcOffset",
  !parsedLoneLongitude.ok && parsedLoneLongitude.code === "solar_time_incomplete",
)

const parsedCorrected = parseChartRequest({
  date: "2000-08-16",
  time: "01:00",
  gender: "female",
  longitude: correctedRequest.longitude,
  utcOffset: correctedRequest.utcOffset,
})
assert(
  "parseChartRequest accepts the corrected-date case",
  parsedCorrected.ok && parsedCorrected.request.year === 2000 && parsedCorrected.request.month === 8 && parsedCorrected.request.day === 16,
)

console.log("\nzi wei chart")
const ziweiPayload = buildZiweiChart(
  { year: 2000, month: 8, day: 16, hour: 3, minute: 30, gender: "female" },
  { targetDate: "2025-03-26" },
)
assert("Zi Wei payload has exactly 12 palaces", ziweiPayload.palaces.length === 12)
check("Zi Wei payload 命宫/身宫/五行局", {
  soul: ziweiPayload.meta.soulPalaceBranch,
  body: ziweiPayload.meta.bodyPalaceBranch,
  fiveElementsClass: ziweiPayload.meta.fiveElementsClass,
}, { soul: "午", body: "戌", fiveElementsClass: "木三局" })

const ziweiChart = renderZiweiChart(ziweiPayload)
assert("known Zi Wei 命身宫 and 五行局", ziweiChart.includes("**命宫** 午 · **身宫** 戌") && ziweiChart.includes("**五行局** 木三局"))
assert("known Zi Wei palace stars and natal 四化", ziweiChart.includes("武曲(得)化权 天相(庙)"))
assert("Zi Wei decadal ranges are rendered", ziweiChart.includes("43–52岁"))
assert("Zi Wei dated flow is rendered", ziweiChart.includes("## 运限 2025-3-26") && ziweiChart.includes("**流年** 乙巳"))
assert(
  "Zi Wei uses the same corrected civil date",
  renderZiweiChart(buildZiweiChart(correctedRequest)).includes("**阳历** 2000-8-15"),
)

astro.config({ algorithm: "zhongzhou", yearDivide: "exact", horoscopeDivide: "exact", ageDivide: "birthday", dayDivide: "current" })
const resetZiweiChart = renderZiweiChart(buildZiweiChart({ year: 2000, month: 8, day: 16, hour: 3, minute: 30, gender: "female" }))
check(
  "Zi Wei rendering resets inherited configuration",
  {
    algorithm: astro.getConfig().algorithm,
    yearDivide: astro.getConfig().yearDivide,
    horoscopeDivide: astro.getConfig().horoscopeDivide,
    ageDivide: astro.getConfig().ageDivide,
    dayDivide: astro.getConfig().dayDivide,
  },
  { algorithm: "default", yearDivide: "normal", horoscopeDivide: "normal", ageDivide: "normal", dayDivide: "forward" },
)
assert("Zi Wei default output survives a prior alternate configuration", resetZiweiChart.includes("通行安星法") && resetZiweiChart.includes("正月初一"))

const unifiedResult = await mingli_chart.execute(
  {
    date: "2000-08-16",
    time: "03:30",
    gender: "female",
    ziHourRule: "next-day",
    ziweiAlgorithm: "default",
    yearDivide: "normal",
    fixLeap: true,
    targetDate: "2025-03-26",
  },
  {} as never,
)
const unifiedOutput = typeof unifiedResult === "string" ? unifiedResult : unifiedResult.output
assert(
  "unified chart tool returns BaZi, Zi Wei and dated flow",
  unifiedOutput.includes("# 八字 BaZi Chart") &&
    unifiedOutput.includes("# 紫微斗数命盘") &&
    unifiedOutput.includes("## 运限 2025-3-26"),
)

const invalidDateResult = await mingli_chart.execute(
  {
    date: "2024-02-30",
    time: "03:30",
    gender: "female",
    ziHourRule: "next-day",
    ziweiAlgorithm: "default",
    yearDivide: "normal",
    fixLeap: true,
  },
  {} as never,
)
const invalidDateOutput = typeof invalidDateResult === "string" ? invalidDateResult : invalidDateResult.output
assert("unified chart rejects impossible birth dates", invalidDateOutput.includes("Bad date"))

const invalidTargetResult = await mingli_chart.execute(
  {
    date: "2000-08-16",
    time: "03:30",
    gender: "female",
    ziHourRule: "next-day",
    ziweiAlgorithm: "default",
    yearDivide: "normal",
    fixLeap: true,
    targetDate: "2025-02-29",
  },
  {} as never,
)
const invalidTargetOutput = typeof invalidTargetResult === "string" ? invalidTargetResult : invalidTargetResult.output
assert("unified chart rejects impossible target dates", invalidTargetOutput.includes("Bad target date"))

const unsupportedDateResult = await mingli_chart.execute(
  {
    date: "1899-12-31",
    time: "03:30",
    gender: "female",
    ziHourRule: "next-day",
    ziweiAlgorithm: "default",
    yearDivide: "normal",
    fixLeap: true,
  },
  {} as never,
)
const unsupportedDateOutput = typeof unsupportedDateResult === "string" ? unsupportedDateResult : unsupportedDateResult.output
assert("unified chart enforces the Zi Wei calendar range", unsupportedDateOutput.includes("Unsupported date"))

console.log(failures === 0 ? "\nAll checks passed.\n" : `\n${failures} check(s) failed.\n`)
process.exit(failures === 0 ? 0 : 1)
