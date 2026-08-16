import { ELEMENT_EN, type Chart, type Element } from "./chart.ts"
import type { ZiweiChartPayload, ZiweiPalace } from "./ziwei.ts"

/**
 * Plain-language labeling for the consumer-facing identity card.
 *
 * This module translates calculable facts already produced by `chart.ts` and
 * `ziwei.ts` into friendly words — English glosses, percentages, "which decade
 * is active right now" lookups. It never introduces a new judgment: no
 * 身强/身弱, no 格局, no 用神, no personality claims, no compatibility scores,
 * no fortune text. Anything that requires doctrine belongs to the knowledge
 * layer and OpenCode's interpretation, not here. See `chart.ts`'s module
 * comment for the principle this preserves.
 */

const POLARITY_EN: Record<"阳" | "阴", "Yang" | "Yin"> = { 阳: "Yang", 阴: "Yin" }

const ZODIAC_EN: Record<string, string> = {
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
}

export interface DayMasterCard {
  stem: string
  element: Element
  elementEnglish: string
  polarity: "阳" | "阴"
  polarityEnglish: "Yang" | "Yin"
  label: string
}

export interface ZodiacCard {
  animal: string
  english: string
}

export interface ArchetypeCard {
  palaceName: string
  tier: "majorStars" | "minorStars" | "adjectiveStars" | "none"
  stars: string[]
  note: string
}

export interface ElementBalanceSlice {
  element: Element
  english: string
  count: number
  percent: number
}

export interface ElementBalance {
  scheme: string
  slices: ElementBalanceSlice[]
  leading: Element
}

export interface BaziPhase {
  ganZhi: string
  startYear: number
  endYear: number
  startAge: number
}

export interface ZiweiPhase {
  palaceName: string
  stem: string
  branch: string
  startAge: number
  endAge: number
}

export interface CurrentPhase {
  year: number
  bazi?: BaziPhase
  ziwei?: ZiweiPhase
}

export interface IdentityCard {
  dayMaster: DayMasterCard
  zodiac: ZodiacCard
  archetype: ArchetypeCard
  elementBalance: ElementBalance
  currentPhase: CurrentPhase
}

function dayMasterCard(chart: Chart): DayMasterCard {
  const element = chart.dayMasterElement as Element
  const polarity = chart.dayMasterPolarity as "阳" | "阴"
  const elementEnglish = ELEMENT_EN[element] ?? chart.dayMasterElement
  const polarityEnglish = POLARITY_EN[polarity] ?? "Yang"
  return {
    stem: chart.dayMaster,
    element,
    elementEnglish,
    polarity,
    polarityEnglish,
    label: `${polarityEnglish} ${elementEnglish} (${chart.dayMaster})`,
  }
}

function zodiacCard(ziwei: ZiweiChartPayload): ZodiacCard {
  const animal = ziwei.meta.zodiac
  return { animal, english: ZODIAC_EN[animal] ?? animal }
}

const STAR_TIERS: Array<{ key: "majorStars" | "minorStars" | "adjectiveStars"; note: string }> = [
  { key: "majorStars", note: "主星 major stars — the palace's own headline stars." },
  { key: "minorStars", note: "辅星 minor stars — this palace has no major star, so its supporting stars lead." },
  { key: "adjectiveStars", note: "杂耀 auxiliary stars — this palace carries only lighter auxiliary stars." },
]

function archetypeCard(ziwei: ZiweiChartPayload): ArchetypeCard {
  const mingGong = ziwei.palaces.find((palace) => palace.name === "命宫")
  if (!mingGong) {
    return { palaceName: "命宫", tier: "none", stars: [], note: "命宫 data unavailable." }
  }
  for (const tier of STAR_TIERS) {
    const stars = mingGong[tier.key]
    if (stars.length > 0) {
      return { palaceName: mingGong.name, tier: tier.key, stars: stars.map((s) => s.name), note: tier.note }
    }
  }
  return {
    palaceName: mingGong.name,
    tier: "none",
    stars: [],
    note: "This palace holds no star of any tier in the natal chart.",
  }
}

function elementBalance(chart: Chart): ElementBalance {
  const scheme = chart.tallies.find((t) => t.scheme.startsWith("C")) ?? chart.tallies[chart.tallies.length - 1]!
  const total = Object.values(scheme.counts).reduce((sum, n) => sum + n, 0)
  const elements = Object.keys(scheme.counts) as Element[]
  const slices: ElementBalanceSlice[] = elements.map((element) => ({
    element,
    english: ELEMENT_EN[element],
    count: scheme.counts[element],
    percent: total > 0 ? Math.round((scheme.counts[element] / total) * 100) : 0,
  }))
  const leading = slices.reduce((a, b) => (b.count > a.count ? b : a), slices[0]!).element
  return { scheme: scheme.scheme, slices, leading }
}

function baziPhase(chart: Chart, year: number): BaziPhase | undefined {
  const entry = chart.luck.find((l) => l.startYear <= year && year <= l.endYear)
  if (!entry) return undefined
  return { ganZhi: entry.ganZhi, startYear: entry.startYear, endYear: entry.endYear, startAge: entry.startAge }
}

function ziweiPhase(ziwei: ZiweiChartPayload, birthYear: number, year: number): ZiweiPhase | undefined {
  const nominalAge = year - birthYear + 1
  const palace: ZiweiPalace | undefined = ziwei.palaces.find(
    (p) => p.decadal && nominalAge >= p.decadal.start && nominalAge <= p.decadal.end,
  )
  if (!palace || !palace.decadal) return undefined
  return {
    palaceName: palace.name,
    stem: palace.stem,
    branch: palace.branch,
    startAge: palace.decadal.start,
    endAge: palace.decadal.end,
  }
}

/**
 * Build the plain-language identity card for a chart pair, using `now` (defaults
 * to the real current date) to locate today's active 大运/大限 phase.
 */
export function buildIdentityCard(chart: Chart, ziwei: ZiweiChartPayload, now: Date = new Date()): IdentityCard {
  const year = now.getFullYear()
  return {
    dayMaster: dayMasterCard(chart),
    zodiac: zodiacCard(ziwei),
    archetype: archetypeCard(ziwei),
    elementBalance: elementBalance(chart),
    currentPhase: {
      year,
      bazi: baziPhase(chart, year),
      ziwei: ziweiPhase(ziwei, chart.resolved.year, year),
    },
  }
}

export interface TodayStemBranch {
  stem: string
  branch: string
}

export interface TodayMutagen {
  label: "禄" | "权" | "科" | "忌"
  star: string
  palaceName?: string
}

export interface TodayCard {
  date: string
  yearly: TodayStemBranch
  monthly: TodayStemBranch
  daily: TodayStemBranch
  mutagens: TodayMutagen[]
}

const MUTAGEN_LABELS = ["禄", "权", "科", "忌"] as const

function findPalaceForStar(palaces: ZiweiPalace[], starName: string): string | undefined {
  for (const palace of palaces) {
    if (palace.majorStars.some((s) => s.name === starName)) return palace.name
    if (palace.minorStars.some((s) => s.name === starName)) return palace.name
    if (palace.adjectiveStars.some((s) => s.name === starName)) return palace.name
  }
  return undefined
}

/**
 * Build the "Today" card from a Zi Wei payload that already includes a dated
 * `flow` (i.e. `buildZiweiChart` was called with a `targetDate`). Reports only
 * which star each of the four 四化 (禄/权/科/忌) activates *today* (the 流日
 * scope) and which palace that star occupies — the same restraint as the rest
 * of this module: no lucky/unlucky, no ratings, no "good day for X", no advice.
 * Returns undefined when the payload has no dated flow.
 */
export function buildTodayCard(ziwei: ZiweiChartPayload): TodayCard | undefined {
  const flow = ziwei.flow
  if (!flow) return undefined

  const mutagens: TodayMutagen[] = flow.daily.mutagen.map((star, index) => ({
    label: MUTAGEN_LABELS[index] ?? MUTAGEN_LABELS[MUTAGEN_LABELS.length - 1],
    star,
    palaceName: findPalaceForStar(ziwei.palaces, star),
  }))

  return {
    date: flow.solarDate,
    yearly: { stem: flow.yearly.heavenlyStem, branch: flow.yearly.earthlyBranch },
    monthly: { stem: flow.monthly.heavenlyStem, branch: flow.monthly.earthlyBranch },
    daily: { stem: flow.daily.heavenlyStem, branch: flow.daily.earthlyBranch },
    mutagens,
  }
}
