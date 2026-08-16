import { astro } from "iztro"
import { resolveBirthTime, type ChartRequest, type ZiHourRule } from "./chart.ts"

export type ZiweiAlgorithm = "default" | "zhongzhou"
export type YearDivide = "normal" | "exact"

export interface ZiweiOptions {
  algorithm?: ZiweiAlgorithm
  yearDivide?: YearDivide
  fixLeap?: boolean
  targetDate?: string
}

export interface ZiweiStar {
  name: string
  brightness?: string
  mutagen?: string
}

export interface ZiweiPalace {
  name: string
  marks: string[]
  stem: string
  branch: string
  majorStars: ZiweiStar[]
  minorStars: ZiweiStar[]
  adjectiveStars: ZiweiStar[]
  changsheng12: string
  decadal?: { start: number; end: number }
}

export interface ZiweiFlowItem {
  heavenlyStem: string
  earthlyBranch: string
  mutagen: string[]
}

export interface ZiweiFlow {
  solarDate: string
  decadal: ZiweiFlowItem
  age: ZiweiFlowItem & { nominalAge: number }
  yearly: ZiweiFlowItem
  monthly: ZiweiFlowItem
  daily: ZiweiFlowItem
}

export interface ZiweiMeta {
  solarDate: string
  lunarDate: string
  time: string
  timeRange: string
  chineseDate: string
  zodiac: string
  soulPalaceBranch: string
  bodyPalaceBranch: string
  soul: string
  body: string
  fiveElementsClass: string
  algorithm: ZiweiAlgorithm
  yearDivide: YearDivide
  ziHourRule: ZiHourRule
}

export interface ZiweiChartPayload {
  meta: ZiweiMeta
  palaces: ZiweiPalace[]
  flow?: ZiweiFlow
}

function timeIndex(hour: number): number {
  if (hour === 0) return 0
  if (hour === 23) return 12
  return Math.floor((hour + 1) / 2)
}

function toStar(star: { name: string; brightness?: string; mutagen?: string }): ZiweiStar {
  return { name: star.name, brightness: star.brightness, mutagen: star.mutagen }
}

function toFlowItem(item: { heavenlyStem: string; earthlyBranch: string; mutagen: string[] }): ZiweiFlowItem {
  return { heavenlyStem: item.heavenlyStem, earthlyBranch: item.earthlyBranch, mutagen: item.mutagen }
}

/**
 * Compute the Zi Wei astrolabe and shape it into a plain, serializable payload.
 *
 * All iztro interaction — global `astro.config`, star placement, the optional
 * dated 运限 lookup — lives here. `renderZiweiChart` below is a pure formatter
 * over the result, so any future consumer (the HTTP API, a future UI) can use
 * the structured data without depending on markdown.
 */
export function buildZiweiChart(request: ChartRequest, options: ZiweiOptions = {}): ZiweiChartPayload {
  const resolved = resolveBirthTime(request)
  const ziHourRule: ZiHourRule = request.ziHourRule ?? "next-day"
  const algorithm = options.algorithm ?? "default"
  const yearDivide = options.yearDivide ?? "normal"

  astro.config({
    algorithm,
    yearDivide,
    horoscopeDivide: "normal",
    ageDivide: "normal",
    dayDivide: ziHourRule === "next-day" ? "forward" : "current",
  })

  const date = `${resolved.year}-${resolved.month}-${resolved.day}`
  const astrolabe = astro.bySolar(
    date,
    timeIndex(resolved.hour),
    request.gender === "male" ? "男" : "女",
    options.fixLeap ?? true,
    "zh-CN",
  )

  const palaces: ZiweiPalace[] = astrolabe.palaces.map((palace) => ({
    name: palace.name,
    marks: [palace.isBodyPalace ? "身宫" : "", palace.isOriginalPalace ? "来因" : ""].filter(Boolean),
    stem: palace.heavenlyStem,
    branch: palace.earthlyBranch,
    majorStars: palace.majorStars.map(toStar),
    minorStars: palace.minorStars.map(toStar),
    adjectiveStars: palace.adjectiveStars.map(toStar),
    changsheng12: palace.changsheng12,
    decadal: palace.decadal ? { start: palace.decadal.range[0], end: palace.decadal.range[1] } : undefined,
  }))

  const meta: ZiweiMeta = {
    solarDate: astrolabe.solarDate,
    lunarDate: astrolabe.lunarDate,
    time: astrolabe.time,
    timeRange: astrolabe.timeRange,
    chineseDate: astrolabe.chineseDate,
    zodiac: astrolabe.zodiac,
    soulPalaceBranch: astrolabe.earthlyBranchOfSoulPalace,
    bodyPalaceBranch: astrolabe.earthlyBranchOfBodyPalace,
    soul: astrolabe.soul,
    body: astrolabe.body,
    fiveElementsClass: astrolabe.fiveElementsClass,
    algorithm,
    yearDivide,
    ziHourRule,
  }

  let flow: ZiweiFlow | undefined
  if (options.targetDate) {
    const horoscope = astrolabe.horoscope(options.targetDate)
    flow = {
      solarDate: horoscope.solarDate,
      decadal: toFlowItem(horoscope.decadal),
      age: { ...toFlowItem(horoscope.age), nominalAge: horoscope.age.nominalAge },
      yearly: toFlowItem(horoscope.yearly),
      monthly: toFlowItem(horoscope.monthly),
      daily: toFlowItem(horoscope.daily),
    }
  }

  return { meta, palaces, flow }
}

function formatStars(stars: ZiweiStar[]): string {
  if (stars.length === 0) return "—"
  return stars
    .map((star) => `${star.name}${star.brightness ? `(${star.brightness})` : ""}${star.mutagen ? `化${star.mutagen}` : ""}`)
    .join(" ")
}

function table(rows: string[][]): string {
  const divider = rows[0]!.map(() => "---")
  return [rows[0]!, divider, ...rows.slice(1)].map((row) => `| ${row.join(" | ")} |`).join("\n")
}

function formatMutagens(stars: string[]): string {
  const labels = ["禄", "权", "科", "忌"]
  return stars.map((star, index) => `${labels[index] ?? index + 1}:${star}`).join(" · ")
}

export function renderZiweiChart(payload: ZiweiChartPayload): string {
  const { meta, palaces, flow } = payload

  const rows = palaces.map((palace) => {
    const marks = palace.marks.join("/")
    const decadal = palace.decadal ? `${palace.decadal.start}–${palace.decadal.end}岁` : "—"
    return [
      `${palace.name}${marks ? `(${marks})` : ""}`,
      `${palace.stem}${palace.branch}`,
      formatStars(palace.majorStars),
      formatStars(palace.minorStars),
      formatStars(palace.adjectiveStars),
      palace.changsheng12,
      decadal,
    ]
  })

  const output = [
    `# 紫微斗数命盘`,
    ``,
    `**阳历** ${meta.solarDate} · **农历** ${meta.lunarDate} · **时辰** ${meta.time} (${meta.timeRange})`,
    `**干支** ${meta.chineseDate} · **生肖** ${meta.zodiac}`,
    `**命宫** ${meta.soulPalaceBranch} · **身宫** ${meta.bodyPalaceBranch} · **命主** ${meta.soul} · **身主** ${meta.body} · **五行局** ${meta.fiveElementsClass}`,
    `**排盘口径** ${meta.algorithm === "default" ? "通行安星法" : "中州派安星法"} · 年界 ${meta.yearDivide === "normal" ? "正月初一" : "立春"} · 晚子时 ${meta.ziHourRule}`,
    ``,
    table([["宫位", "干支", "主星", "辅星", "杂耀", "长生", "大限"], ...rows]),
  ]

  if (flow) {
    output.push(
      ``,
      `## 运限 ${flow.solarDate}`,
      ``,
      `**大限** ${flow.decadal.heavenlyStem}${flow.decadal.earthlyBranch} · ${formatMutagens(flow.decadal.mutagen)}`,
      `**小限** ${flow.age.heavenlyStem}${flow.age.earthlyBranch} (${flow.age.nominalAge}岁) · ${formatMutagens(flow.age.mutagen)}`,
      `**流年** ${flow.yearly.heavenlyStem}${flow.yearly.earthlyBranch} · ${formatMutagens(flow.yearly.mutagen)}`,
      `**流月** ${flow.monthly.heavenlyStem}${flow.monthly.earthlyBranch} · ${formatMutagens(flow.monthly.mutagen)}`,
      `**流日** ${flow.daily.heavenlyStem}${flow.daily.earthlyBranch} · ${formatMutagens(flow.daily.mutagen)}`,
    )
  }

  return output.join("\n")
}
