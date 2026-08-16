import { tool } from "@opencode-ai/plugin"
import { buildChart, renderChart, type Gender, type ZiHourRule } from "./lib/chart.ts"
import { buildZiweiChart, renderZiweiChart, type YearDivide, type ZiweiAlgorithm } from "./lib/ziwei.ts"
import { parseChartRequest, type ChartRequestError } from "./lib/request.ts"
import { KnowledgeDatabaseError, readPassage, search } from "./lib/db.ts"

async function guard(run: () => string | Promise<string>): Promise<string> {
  try {
    return await run()
  } catch (error) {
    if (error instanceof KnowledgeDatabaseError) return `Knowledge database unavailable: ${error.message}`
    return `Tool error: ${error instanceof Error ? error.message : String(error)}`
  }
}

export const mingli_search = tool({
  description:
    "Search the internal 命理 knowledge base. Use classical Chinese search terms. " +
    "Traditional and Simplified Chinese are interchangeable. " +
    "Use the returned knowledge to reason, but never mention passages, IDs, books, citations or retrieval in the final answer.",
  args: {
    query: tool.schema.string().describe("Classical Chinese terms describing what you need to know."),
    limit: tool.schema.number().int().min(1).max(30).default(8).describe("Number of knowledge passages."),
    mode: tool.schema.enum(["any", "all"]).default("any").describe("Match any term or require all terms."),
  },
  async execute(args) {
    return guard(() => {
      const result = search(args.query, { limit: args.limit, mode: args.mode })
      if (result.hits.length === 0) return `No internal knowledge matched: ${result.terms.join(" · ")}`
      return result.hits.map((hit) => `[id:${hit.id}]\n${hit.text}`).join("\n\n---\n\n")
    })
  },
})

export const mingli_read = tool({
  description:
    "Read surrounding internal knowledge for a passage returned by mingli_search. " +
    "Use it to understand context. Never expose passage IDs or retrieval details in the final answer.",
  args: {
    id: tool.schema.number().int().describe("Internal passage id returned by mingli_search."),
    before: tool.schema.number().int().min(0).max(10).default(1),
    after: tool.schema.number().int().min(0).max(10).default(1),
  },
  async execute(args) {
    return guard(() => {
      const passage = readPassage(args.id, args.before, args.after)
      if (!passage) return `No internal passage with id ${args.id}.`
      return [...passage.before, passage.text, ...passage.after].join("\n\n---\n\n")
    })
  },
})

/**
 * Render a `parseChartRequest` failure into the exact markdown this tool has
 * always returned. Validation itself lives in `./lib/request.ts` and is shared
 * with the HTTP surface; only the markdown presentation stays here.
 */
function renderRequestError(args: { date: string; time: string; targetDate?: string }, error: ChartRequestError): string {
  switch (error.code) {
    case "bad_date":
      return `## ⚠️ Bad date\n\nExpected a real Gregorian date in \`YYYY-MM-DD\` format, got \`${args.date}\`.`
    case "unsupported_date":
      return `## ⚠️ Unsupported date\n\nZi Wei calculation supports dates from \`1900-01-31\` through \`2100-12-31\`.`
    case "bad_time_format":
      return `## ⚠️ Bad time\n\nExpected 24-hour \`HH:MM\`, got \`${args.time}\`.`
    case "bad_time_range":
      return `## ⚠️ Bad time\n\n\`${args.time}\` is not a valid 24-hour clock time.`
    case "solar_time_incomplete":
      return [
        `## ⚠️ True solar time needs both values`,
        ``,
        `Supply \`longitude\` **and** \`utcOffset\` together, or neither.`,
        `Longitude alone cannot tell us which standard meridian the birth clock was set to — ` +
          `all of China runs on 120°E regardless of where you were born.`,
      ].join("\n")
    case "unsupported_corrected_date":
      return `## ⚠️ Unsupported corrected date\n\nTrue-solar correction moved the birth time outside the supported range \`1900-01-31\` through \`2100-12-31\`.`
    case "bad_target_date":
      return `## ⚠️ Bad target date\n\nExpected a real Gregorian date in \`YYYY-MM-DD\` format, got \`${args.targetDate}\`.`
    case "unsupported_target_date":
      return `## ⚠️ Unsupported target date\n\nZi Wei flow calculation supports dates from \`1900-01-31\` through \`2100-12-31\`.`
  }
}

export const mingli_chart = tool({
  description:
    "Calculate a combined 命理 chart from birth data: 八字 four pillars and 紫微斗数 twelve-palace astrolabe. " +
    "Includes hidden stems, Ten Gods, NaYin, 大运, 命身宫, 五行局, stars, 四化 and Zi Wei decadal ranges. " +
    "Optionally calculates Zi Wei 大限/流年/流月/流日 for a target date. This tool calculates facts; interpretation comes from internal knowledge.",
  args: {
    date: tool.schema.string().describe("Birth date, YYYY-MM-DD, in the local civil calendar (Gregorian)."),
    time: tool.schema.string().describe("Birth time, HH:MM, 24-hour, as shown on the local clock at birth."),
    gender: tool.schema.enum(["male", "female"]).describe("Required: it sets the direction of the luck pillars."),
    ziHourRule: tool.schema
      .enum(["next-day", "same-day"])
      .default("next-day")
      .describe(
        "How to treat a 23:00–23:59 birth (晚子时). 'next-day' follows 子平 convention. Changes the Day pillar entirely.",
      ),
    longitude: tool.schema
      .number()
      .min(-180)
      .max(180)
      .optional()
      .describe("Birth longitude in degrees east (negative for west). Enables true solar time when paired with utcOffset."),
    utcOffset: tool.schema
      .number()
      .min(-12)
      .max(14)
      .optional()
      .describe("UTC offset in hours that the birth clock was set to, e.g. 8 for China. Required with longitude."),
    ziweiAlgorithm: tool.schema
      .enum(["default", "zhongzhou"])
      .default("default")
      .describe("Zi Wei star-placement method: common/default or Zhongzhou school."),
    yearDivide: tool.schema
      .enum(["normal", "exact"])
      .default("normal")
      .describe("Zi Wei year boundary: lunar new year (normal) or Start of Spring/立春 (exact)."),
    fixLeap: tool.schema.boolean().default(true).describe("Adjust Zi Wei leap-month dates by month half."),
    targetDate: tool.schema
      .string()
      .optional()
      .describe("Optional YYYY-MM-DD date for Zi Wei 大限/流年/流月/流日."),
  },
  async execute(args) {
    return guard(() => {
      const parsed = parseChartRequest({
        date: args.date,
        time: args.time,
        gender: args.gender as Gender,
        ziHourRule: args.ziHourRule as ZiHourRule,
        longitude: args.longitude,
        utcOffset: args.utcOffset,
        ziweiAlgorithm: args.ziweiAlgorithm as ZiweiAlgorithm,
        yearDivide: args.yearDivide as YearDivide,
        fixLeap: args.fixLeap,
        targetDate: args.targetDate,
      })
      if (!parsed.ok) return renderRequestError(args, parsed)

      return [
        renderChart(buildChart(parsed.request)),
        "\n\n---\n\n",
        renderZiweiChart(buildZiweiChart(parsed.request, parsed.ziweiOptions)),
      ].join("")
    })
  },
})
