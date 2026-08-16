import { resolveBirthTime, type ChartRequest, type Gender, type ZiHourRule } from "./chart.ts"
import type { YearDivide, ZiweiAlgorithm, ZiweiOptions } from "./ziwei.ts"

/**
 * Shared birth-input validation.
 *
 * Both the OpenCode tool (`mingli_chart`) and the HTTP surface (`src/web/server.ts`)
 * accept the same raw shape — Gregorian date, HH:MM time, gender, and optional
 * true-solar-time and Zi Wei knobs — and need identical rules for what counts as a
 * valid birth. This module is the single source of truth for that validation so the
 * two surfaces cannot silently drift.
 *
 * It returns a machine-readable error code plus a plain-language detail string, not
 * markdown. Presentation stays with each caller: the OpenCode tool renders these into
 * the exact markdown its consumers already depend on, and the HTTP surface renders
 * them into a JSON error body.
 */

const DATE = /^(\d{4})-(\d{1,2})-(\d{1,2})$/
const TIME = /^(\d{1,2}):(\d{2})$/

interface CivilDate {
  year: number
  month: number
  day: number
}

function parseCivilDate(value: string): CivilDate | undefined {
  const match = value.trim().match(DATE)
  if (!match) return undefined
  const date = { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) }
  const leap = date.year % 4 === 0 && (date.year % 100 !== 0 || date.year % 400 === 0)
  const monthDays = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  if (date.month < 1 || date.month > 12 || date.day < 1 || date.day > monthDays[date.month - 1]!) return undefined
  return date
}

function supportsZiweiDate(date: CivilDate): boolean {
  const key = date.year * 10_000 + date.month * 100 + date.day
  return key >= 19_000_131 && key <= 21_001_231
}

export type ChartRequestErrorCode =
  | "bad_date"
  | "unsupported_date"
  | "bad_time_format"
  | "bad_time_range"
  | "solar_time_incomplete"
  | "unsupported_corrected_date"
  | "bad_target_date"
  | "unsupported_target_date"

export interface ChartRequestError {
  ok: false
  code: ChartRequestErrorCode
  detail: string
}

export interface ChartRequestInput {
  date: string
  time: string
  gender: Gender
  ziHourRule?: ZiHourRule
  longitude?: number
  utcOffset?: number
  ziweiAlgorithm?: ZiweiAlgorithm
  yearDivide?: YearDivide
  fixLeap?: boolean
  targetDate?: string
}

export interface ParsedChartRequest {
  ok: true
  request: ChartRequest
  ziweiOptions: ZiweiOptions
  targetDate?: string
}

export type ChartRequestResult = ParsedChartRequest | ChartRequestError

const ZIWEI_RANGE = "1900-01-31 through 2100-12-31"

export function parseChartRequest(input: ChartRequestInput): ChartRequestResult {
  const date = parseCivilDate(input.date)
  if (!date) {
    return { ok: false, code: "bad_date", detail: `Expected a real Gregorian date in YYYY-MM-DD format, got "${input.date}".` }
  }
  if (!supportsZiweiDate(date)) {
    return { ok: false, code: "unsupported_date", detail: `Zi Wei calculation supports dates from ${ZIWEI_RANGE}.` }
  }

  const time = input.time.trim().match(TIME)
  if (!time) {
    return { ok: false, code: "bad_time_format", detail: `Expected 24-hour HH:MM, got "${input.time}".` }
  }

  const hour = Number(time[1])
  const minute = Number(time[2])
  if (hour > 23 || minute > 59) {
    return { ok: false, code: "bad_time_range", detail: `"${input.time}" is not a valid 24-hour clock time.` }
  }

  if ((input.longitude === undefined) !== (input.utcOffset === undefined)) {
    return {
      ok: false,
      code: "solar_time_incomplete",
      detail:
        "Supply longitude and utcOffset together, or neither. Longitude alone cannot tell us which standard " +
        "meridian the birth clock was set to — all of China runs on 120°E regardless of where you were born.",
    }
  }

  const request: ChartRequest = {
    year: date.year,
    month: date.month,
    day: date.day,
    hour,
    minute,
    gender: input.gender,
    ziHourRule: input.ziHourRule ?? "next-day",
    longitude: input.longitude,
    utcOffset: input.utcOffset,
  }

  const resolved = resolveBirthTime(request)
  if (!supportsZiweiDate(resolved)) {
    return {
      ok: false,
      code: "unsupported_corrected_date",
      detail: `True-solar correction moved the birth time outside the supported range ${ZIWEI_RANGE}.`,
    }
  }

  let targetDate: string | undefined
  if (input.targetDate !== undefined) {
    const parsedTarget = parseCivilDate(input.targetDate)
    if (!parsedTarget) {
      return {
        ok: false,
        code: "bad_target_date",
        detail: `Expected a real Gregorian date in YYYY-MM-DD format, got "${input.targetDate}".`,
      }
    }
    if (!supportsZiweiDate(parsedTarget)) {
      return {
        ok: false,
        code: "unsupported_target_date",
        detail: `Zi Wei flow calculation supports dates from ${ZIWEI_RANGE}.`,
      }
    }
    targetDate = `${parsedTarget.year}-${parsedTarget.month}-${parsedTarget.day}`
  }

  return {
    ok: true,
    request,
    ziweiOptions: {
      algorithm: input.ziweiAlgorithm ?? "default",
      yearDivide: input.yearDivide ?? "normal",
      fixLeap: input.fixLeap ?? true,
      targetDate,
    },
    targetDate,
  }
}
