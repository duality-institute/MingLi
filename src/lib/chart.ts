import { LunarUtil, Solar } from "lunar-typescript"

/**
 * Deterministic BaZi chart construction.
 *
 * This module computes only what is *calculable*: calendar and astronomy. It
 * deliberately refuses to output 身强/身弱, 格局 or 用神, because those are
 * doctrine, not arithmetic — different schools reach different verdicts from the
 * same four pillars. Those judgments belong to the knowledge layer.
 *
 * Where a genuine doctrinal fork exists inside the calculation itself (the
 * late-子时 day boundary), it is exposed as a parameter and echoed back in the
 * output so a reading can never rest on a hidden default.
 */

export type Gender = "male" | "female"

/**
 * 晚子时 (23:00–23:59) handling.
 *
 * `next-day` follows 子平 convention: the day pillar rolls over at 23:00.
 * `same-day` keeps the civil date. Charts differ by an entire day pillar.
 */
export type ZiHourRule = "next-day" | "same-day"

export interface ChartRequest {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  gender: Gender
  ziHourRule?: ZiHourRule
  longitude?: number
  utcOffset?: number
}

const STEMS = "甲乙丙丁戊己庚辛壬癸"
const ELEMENTS = ["木", "火", "土", "金", "水"] as const
export type Element = (typeof ELEMENTS)[number]

export const ELEMENT_EN: Record<Element, string> = {
  木: "Wood",
  火: "Fire",
  土: "Earth",
  金: "Metal",
  水: "Water",
}

function stemElement(stem: string): Element | undefined {
  return LunarUtil.WU_XING_GAN[stem] as Element | undefined
}

function branchElement(branch: string): Element | undefined {
  return LunarUtil.WU_XING_ZHI[branch] as Element | undefined
}

function polarity(stem: string): "阳" | "阴" {
  return STEMS.indexOf(stem) % 2 === 0 ? "阳" : "阴"
}

/**
 * Equation of time, in minutes.
 *
 * True solar noon drifts up to ~16 minutes from clock noon across the year. Hour
 * pillars change on two-hour boundaries, so this only ever matters for births
 * near a boundary — but there it decides the entire hour pillar, so it is worth
 * the twelve lines. Standard NOAA approximation.
 */
function equationOfTime(dayOfYear: number): number {
  const b = ((2 * Math.PI) / 364) * (dayOfYear - 81)
  return 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b)
}

function dayOfYear(year: number, month: number, day: number): number {
  const start = Date.UTC(year, 0, 1)
  const current = Date.UTC(year, month - 1, day)
  return Math.floor((current - start) / 86_400_000) + 1
}

export interface SolarTimeCorrection {
  appliedMinutes: number
  longitudeMinutes: number
  equationMinutes: number
  standardMeridian: number
}

export interface PillarView {
  label: string
  stem: string
  branch: string
  stemGod: string
  branchGods: string[]
  hidden: string[]
  naYin: string
  stage: string
  voided: string
}

export interface LuckPillar {
  startYear: number
  endYear: number
  startAge: number
  ganZhi: string
}

export interface ElementTally {
  scheme: string
  note: string
  counts: Record<Element, number>
}

export interface ResolvedBirthTime {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  correction?: SolarTimeCorrection
}

export interface Chart {
  request: ChartRequest
  resolved: ResolvedBirthTime
  ziHourRule: ZiHourRule
  correction?: SolarTimeCorrection
  solarText: string
  lunarText: string
  dayMaster: string
  dayMasterElement: string
  dayMasterPolarity: string
  pillars: PillarView[]
  tallies: ElementTally[]
  luck: LuckPillar[]
  luckStartsIn: string
  taiYuan: string
  mingGong: string
  shenGong: string
}

export function resolveBirthTime(request: ChartRequest): ResolvedBirthTime {
  let { year, month, day, hour, minute } = request
  let correction: SolarTimeCorrection | undefined

  if (request.longitude !== undefined && request.utcOffset !== undefined) {
    const standardMeridian = request.utcOffset * 15
    const longitudeMinutes = (request.longitude - standardMeridian) * 4
    const equationMinutes = equationOfTime(dayOfYear(year, month, day))
    const appliedMinutes = longitudeMinutes + equationMinutes
    correction = { appliedMinutes, longitudeMinutes, equationMinutes, standardMeridian }

    const shifted = new Date(Date.UTC(year, month - 1, day, hour, minute))
    shifted.setUTCMinutes(shifted.getUTCMinutes() + Math.round(appliedMinutes))
    year = shifted.getUTCFullYear()
    month = shifted.getUTCMonth() + 1
    day = shifted.getUTCDate()
    hour = shifted.getUTCHours()
    minute = shifted.getUTCMinutes()
  }

  return { year, month, day, hour, minute, correction }
}

export function buildChart(request: ChartRequest): Chart {
  const ziHourRule = request.ziHourRule ?? "next-day"
  const resolved = resolveBirthTime(request)
  const { year, month, day, hour, minute, correction } = resolved

  const solar = Solar.fromYmdHms(year, month, day, hour, minute, 0)
  const lunar = solar.getLunar()
  const eightChar = lunar.getEightChar()
  eightChar.setSect(ziHourRule === "next-day" ? 1 : 2)

  const pillars: PillarView[] = [
    {
      label: "年 Year",
      stem: eightChar.getYearGan(),
      branch: eightChar.getYearZhi(),
      stemGod: eightChar.getYearShiShenGan(),
      branchGods: eightChar.getYearShiShenZhi(),
      hidden: eightChar.getYearHideGan(),
      naYin: eightChar.getYearNaYin(),
      stage: eightChar.getYearDiShi(),
      voided: eightChar.getYearXunKong(),
    },
    {
      label: "月 Month",
      stem: eightChar.getMonthGan(),
      branch: eightChar.getMonthZhi(),
      stemGod: eightChar.getMonthShiShenGan(),
      branchGods: eightChar.getMonthShiShenZhi(),
      hidden: eightChar.getMonthHideGan(),
      naYin: eightChar.getMonthNaYin(),
      stage: eightChar.getMonthDiShi(),
      voided: eightChar.getMonthXunKong(),
    },
    {
      label: "日 Day",
      stem: eightChar.getDayGan(),
      branch: eightChar.getDayZhi(),
      stemGod: "日主 Day Master",
      branchGods: eightChar.getDayShiShenZhi(),
      hidden: eightChar.getDayHideGan(),
      naYin: eightChar.getDayNaYin(),
      stage: eightChar.getDayDiShi(),
      voided: eightChar.getDayXunKong(),
    },
    {
      label: "时 Hour",
      stem: eightChar.getTimeGan(),
      branch: eightChar.getTimeZhi(),
      stemGod: eightChar.getTimeShiShenGan(),
      branchGods: eightChar.getTimeShiShenZhi(),
      hidden: eightChar.getTimeHideGan(),
      naYin: eightChar.getTimeNaYin(),
      stage: eightChar.getTimeDiShi(),
      voided: eightChar.getTimeXunKong(),
    },
  ]

  const yun = eightChar.getYun(request.gender === "male" ? 1 : 0)
  const luck: LuckPillar[] = yun
    .getDaYun()
    .filter((entry) => entry.getGanZhi())
    .slice(0, 9)
    .map((entry) => ({
      startYear: entry.getStartYear(),
      endYear: entry.getEndYear(),
      startAge: entry.getStartAge(),
      ganZhi: entry.getGanZhi(),
    }))

  return {
    request,
    resolved,
    ziHourRule,
    correction,
    solarText: `${solar.toYmdHms()}`,
    lunarText: lunar.toString(),
    dayMaster: eightChar.getDayGan(),
    dayMasterElement: stemElement(eightChar.getDayGan()) ?? "?",
    dayMasterPolarity: polarity(eightChar.getDayGan()),
    pillars,
    tallies: tally(pillars),
    luck,
    luckStartsIn: `${yun.getStartYear()}y ${yun.getStartMonth()}m ${yun.getStartDay()}d`,
    taiYuan: eightChar.getTaiYuan(),
    mingGong: eightChar.getMingGong(),
    shenGong: eightChar.getShenGong(),
  }
}

const HIDDEN_WEIGHTS = [1, 0.5, 0.3]

/**
 * Count elements under three different conventions instead of one.
 *
 * Any single tally is already a school's opinion: whether 藏干 count at all, and
 * how much 中气/余气 are worth, are exactly the assumptions that decide 身强/身弱.
 * Presenting all three side by side keeps the tool honest and forces the verdict
 * back into the knowledge layer.
 */
function tally(pillars: PillarView[]): ElementTally[] {
  const blank = (): Record<Element, number> => ({ 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 })

  const stemsOnly = blank()
  const withBranches = blank()
  const weighted = blank()

  for (const pillar of pillars) {
    const se = stemElement(pillar.stem)
    if (se) {
      stemsOnly[se] += 1
      withBranches[se] += 1
      weighted[se] += 1
    }
    const be = branchElement(pillar.branch)
    if (be) withBranches[be] += 1

    pillar.hidden.forEach((stem, i) => {
      const he = stemElement(stem)
      if (he) weighted[he] += HIDDEN_WEIGHTS[i] ?? 0.3
    })
  }

  const round = (counts: Record<Element, number>) => {
    for (const key of ELEMENTS) counts[key] = Math.round(counts[key] * 100) / 100
    return counts
  }

  return [
    {
      scheme: "A · 天干 Stems only",
      note: "The four Heavenly Stems, nothing else.",
      counts: round(stemsOnly),
    },
    {
      scheme: "B · 干支 Stems + branch element",
      note: "Four stems plus each branch's own element. Hidden stems ignored.",
      counts: round(withBranches),
    },
    {
      scheme: "C · 含藏干 Stems + weighted hidden stems",
      note: `Stems at 1.0; hidden stems weighted 本气 ${HIDDEN_WEIGHTS[0]} / 中气 ${HIDDEN_WEIGHTS[1]} / 余气 ${HIDDEN_WEIGHTS[2]}.`,
      counts: round(weighted),
    },
  ]
}

function table(rows: string[][]): string {
  const header = rows[0]!
  const divider = header.map(() => "---")
  return [header, divider, ...rows.slice(1)].map((row) => `| ${row.join(" | ")} |`).join("\n")
}

export function renderChart(chart: Chart): string {
  const { request } = chart
  const out: string[] = []

  out.push(`# 八字 BaZi Chart`)
  out.push("")
  out.push(
    `**Birth input** ${request.year}-${String(request.month).padStart(2, "0")}-${String(request.day).padStart(2, "0")} ` +
      `${String(request.hour).padStart(2, "0")}:${String(request.minute).padStart(2, "0")} · ${request.gender}`,
  )
  out.push(`**Solar used** ${chart.solarText}`)
  out.push(`**Lunar** ${chart.lunarText}`)

  if (chart.correction) {
    const c = chart.correction
    out.push(
      `**真太阳时 True solar time** applied ${c.appliedMinutes >= 0 ? "+" : ""}${c.appliedMinutes.toFixed(1)} min ` +
        `(longitude ${c.longitudeMinutes >= 0 ? "+" : ""}${c.longitudeMinutes.toFixed(1)}, ` +
        `equation of time ${c.equationMinutes >= 0 ? "+" : ""}${c.equationMinutes.toFixed(1)}; ` +
        `standard meridian ${c.standardMeridian}°)`,
    )
  } else {
    out.push(`**真太阳时 True solar time** not applied — supply \`longitude\` and \`utcOffset\` to enable.`)
  }
  out.push(
    `**晚子时 rule** \`${chart.ziHourRule}\` — ` +
      (chart.ziHourRule === "next-day"
        ? "births 23:00–23:59 roll the Day pillar to the next day (子平 convention)."
        : "births 23:00–23:59 keep the civil date's Day pillar."),
  )
  out.push("")

  out.push(`## 四柱 Four Pillars`)
  out.push("")
  out.push(
    table([
      ["", ...chart.pillars.map((p) => p.label)],
      ["天干 Stem", ...chart.pillars.map((p) => `**${p.stem}**`)],
      ["十神 (stem)", ...chart.pillars.map((p) => p.stemGod)],
      ["地支 Branch", ...chart.pillars.map((p) => `**${p.branch}**`)],
      ["藏干 Hidden", ...chart.pillars.map((p) => p.hidden.join(" "))],
      ["十神 (hidden)", ...chart.pillars.map((p) => p.branchGods.join(" ") || "—")],
      ["五行", ...chart.pillars.map((p) => `${stemElement(p.stem) ?? "?"} · ${branchElement(p.branch) ?? "?"}`)],
      ["纳音 NaYin", ...chart.pillars.map((p) => p.naYin)],
      ["十二长生", ...chart.pillars.map((p) => p.stage)],
      ["空亡 Void", ...chart.pillars.map((p) => p.voided)],
    ]),
  )
  out.push("")
  out.push(
    `**日主 Day Master** ${chart.dayMaster} — ${chart.dayMasterPolarity}${chart.dayMasterElement} ` +
      `(${ELEMENT_EN[chart.dayMasterElement as Element] ?? chart.dayMasterElement})`,
  )
  out.push("")
  out.push(`**胎元 TaiYuan** ${chart.taiYuan} · **命宫 MingGong** ${chart.mingGong} · **身宫 ShenGong** ${chart.shenGong}`)
  out.push("")

  out.push(`## 五行分布 Element Distribution`)
  out.push("")
  out.push(
    table([
      ["Scheme", ...ELEMENTS.map((e) => `${e} ${ELEMENT_EN[e]}`)],
      ...chart.tallies.map((t) => [t.scheme, ...ELEMENTS.map((e) => String(t.counts[e]))]),
    ]),
  )
  out.push("")
  for (const t of chart.tallies) out.push(`- **${t.scheme}** — ${t.note}`)
  out.push("")

  out.push(`## 大运 Luck Pillars`)
  out.push("")
  out.push(`Luck begins **${chart.luckStartsIn}** after birth.`)
  out.push("")
  out.push(
    table([
      ["运 #", "干支", "起始年 From", "至 To", "起始虚岁 Age"],
      ...chart.luck.map((l, i) => [
        String(i + 1),
        `**${l.ganZhi}**`,
        String(l.startYear),
        String(l.endYear),
        String(l.startAge),
      ]),
    ]),
  )
  out.push("")

  out.push(`---`)
  out.push("")
  out.push(
    `> **This tool does not judge the chart.** It reports only what is calculable from the calendar. ` +
      `身强/身弱, 格局 and 用神 are doctrine, not arithmetic — schools disagree on the same four pillars. ` +
      `Interpret them through the internal 命理 knowledge base.`,
  )

  return out.join("\n")
}
