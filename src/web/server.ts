import { buildChart } from "../lib/chart.ts"
import { buildZiweiChart } from "../lib/ziwei.ts"
import { parseChartRequest, type ChartRequestInput } from "../lib/request.ts"
import { buildIdentityCard, buildTodayCard } from "../lib/summary.ts"
import { runMingliChat } from "./chat.ts"
import { isKnownModel, listProviders } from "./models.ts"
import { firstLanAddress, MobileAccess } from "./mobile.ts"

const PORT = Number(process.env.PORT ?? 4173)
const mobile = new MobileAccess()
let lanServer: ReturnType<typeof Bun.serve> | undefined
let lanOrigin = ""
const placeCache = new Map<string, { expiresAt: number; results: PlaceResult[] }>()
const PLACE_CACHE_MS = 24 * 60 * 60 * 1_000
const PLACE_CACHE_LIMIT = 500

interface PlaceResult {
  id: number
  name: string
  admin1?: string
  country: string
  countryCode: string
  latitude: number
  longitude: number
  timezone: string
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  })
}

function badRequest(code: string, detail: string): Response {
  return json({ code, detail }, 400)
}

/**
 * Validate the raw JSON body's shape before handing it to `parseChartRequest`,
 * which assumes well-typed fields. Semantic validation (real dates, paired
 * longitude/utcOffset, supported Zi Wei range) all happens in `parseChartRequest`.
 */
function readChartInput(body: unknown): ChartRequestInput | Response {
  if (typeof body !== "object" || body === null) return badRequest("invalid_body", "Expected a JSON object.")
  const b = body as Record<string, unknown>

  if (typeof b.date !== "string") return badRequest("invalid_body", "`date` must be a string, YYYY-MM-DD.")
  if (typeof b.time !== "string") return badRequest("invalid_body", "`time` must be a string, HH:MM.")
  if (b.gender !== "male" && b.gender !== "female") return badRequest("invalid_body", '`gender` must be "male" or "female".')
  if (b.ziHourRule !== undefined && b.ziHourRule !== "next-day" && b.ziHourRule !== "same-day")
    return badRequest("invalid_body", '`ziHourRule` must be "next-day" or "same-day".')
  if (b.longitude !== undefined && typeof b.longitude !== "number")
    return badRequest("invalid_body", "`longitude` must be a number.")
  if (b.utcOffset !== undefined && typeof b.utcOffset !== "number")
    return badRequest("invalid_body", "`utcOffset` must be a number.")
  if (b.ziweiAlgorithm !== undefined && b.ziweiAlgorithm !== "default" && b.ziweiAlgorithm !== "zhongzhou")
    return badRequest("invalid_body", '`ziweiAlgorithm` must be "default" or "zhongzhou".')
  if (b.yearDivide !== undefined && b.yearDivide !== "normal" && b.yearDivide !== "exact")
    return badRequest("invalid_body", '`yearDivide` must be "normal" or "exact".')
  if (b.fixLeap !== undefined && typeof b.fixLeap !== "boolean") return badRequest("invalid_body", "`fixLeap` must be a boolean.")
  if (b.targetDate !== undefined && typeof b.targetDate !== "string")
    return badRequest("invalid_body", "`targetDate` must be a string, YYYY-MM-DD.")

  return {
    date: b.date,
    time: b.time,
    gender: b.gender,
    ziHourRule: b.ziHourRule as ChartRequestInput["ziHourRule"],
    longitude: b.longitude as number | undefined,
    utcOffset: b.utcOffset as number | undefined,
    ziweiAlgorithm: b.ziweiAlgorithm as ChartRequestInput["ziweiAlgorithm"],
    yearDivide: b.yearDivide as ChartRequestInput["yearDivide"],
    fixLeap: b.fixLeap as boolean | undefined,
    targetDate: b.targetDate as string | undefined,
  }
}

async function handleChart(req: Request): Promise<Response> {
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return badRequest("invalid_json", "Request body must be valid JSON.")
  }

  const input = readChartInput(body)
  if (input instanceof Response) return input

  const parsed = parseChartRequest(input)
  if (!parsed.ok) return badRequest(parsed.code, parsed.detail)

  const bazi = buildChart(parsed.request)
  const ziwei = buildZiweiChart(parsed.request, parsed.ziweiOptions)
  const identity = buildIdentityCard(bazi, ziwei)
  const today = buildTodayCard(ziwei) // undefined (and omitted from the JSON) unless targetDate was sent
  return json({ bazi, ziwei, identity, today })
}

async function handleChat(req: Request): Promise<Response> {
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return badRequest("invalid_json", "Request body must be valid JSON.")
  }
  if (typeof body !== "object" || body === null) return badRequest("invalid_body", "Expected a JSON object.")
  const input = body as Record<string, unknown>
  if (typeof input.message !== "string" || !input.message.trim() || input.message.length > 20_000) {
    return badRequest("bad_message", "`message` must contain between 1 and 20,000 characters.")
  }
  if (input.sessionId !== undefined && (typeof input.sessionId !== "string" || !/^ses_[A-Za-z0-9]+$/.test(input.sessionId))) {
    return badRequest("bad_session", "`sessionId` is not a valid OpenCode session ID.")
  }
  // The model reaches an `opencode run` argv, so only an identifier the local
  // OpenCode install itself reported is ever forwarded.
  if (input.model !== undefined && (typeof input.model !== "string" || !(await isKnownModel(input.model)))) {
    return badRequest("bad_model", "`model` is not an available provider/model identifier.")
  }
  return runMingliChat({
    message: input.message.trim(),
    sessionId: input.sessionId as string | undefined,
    model: input.model as string | undefined,
  })
}

async function handleModels(): Promise<Response> {
  return json({ providers: await listProviders() })
}

async function handlePlaceSearch(url: URL): Promise<Response> {
  const query = (url.searchParams.get("q") ?? "").trim()
  const language = url.searchParams.get("lang") === "zh" ? "zh" : "en"
  if (query.length < 2 || query.length > 120) {
    return badRequest("bad_place_query", "Place search must contain between 2 and 120 characters.")
  }

  const cacheKey = `${language}:${query.toLowerCase()}`
  const cached = placeCache.get(cacheKey)
  if (cached && cached.expiresAt > Date.now()) return json({ results: cached.results })

  const endpoint = new URL("https://geocoding-api.open-meteo.com/v1/search")
  endpoint.searchParams.set("name", query)
  endpoint.searchParams.set("count", "5")
  endpoint.searchParams.set("language", language)
  endpoint.searchParams.set("format", "json")

  try {
    const response = await fetch(endpoint, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(5_000) })
    if (!response.ok) return json({ code: "place_search_unavailable", detail: "Place search is temporarily unavailable." }, 502)
    const payload = (await response.json()) as { results?: Array<Record<string, unknown>> }
    const results: PlaceResult[] = (payload.results ?? []).flatMap((place) => {
      if (
        typeof place.id !== "number" ||
        typeof place.name !== "string" ||
        typeof place.country !== "string" ||
        typeof place.country_code !== "string" ||
        typeof place.latitude !== "number" ||
        typeof place.longitude !== "number" ||
        typeof place.timezone !== "string"
      ) {
        return []
      }
      return [{
        id: place.id,
        name: place.name,
        admin1: typeof place.admin1 === "string" ? place.admin1 : undefined,
        country: place.country,
        countryCode: place.country_code,
        latitude: place.latitude,
        longitude: place.longitude,
        timezone: place.timezone,
      }]
    })
    if (placeCache.size >= PLACE_CACHE_LIMIT) {
      const oldestKey = placeCache.keys().next().value
      if (oldestKey) placeCache.delete(oldestKey)
    }
    placeCache.set(cacheKey, { expiresAt: Date.now() + PLACE_CACHE_MS, results })
    return json({ results })
  } catch {
    return json({ code: "place_search_unavailable", detail: "Place search is temporarily unavailable." }, 502)
  }
}

const PUBLIC_DIR = new URL("./public/", import.meta.url)
const VENDOR_FILES: Record<string, URL> = {
  "/vendor/marked.js": new URL("../../node_modules/marked/lib/marked.umd.js", import.meta.url),
  "/vendor/purify.js": new URL("../../node_modules/dompurify/dist/purify.min.js", import.meta.url),
}

const CONTENT_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
}

/**
 * Serve a static asset from `src/web/public/`. Vanilla HTML/CSS/JS, no build
 * step — the file on disk is exactly what's sent over the wire.
 */
async function serveStatic(pathname: string): Promise<Response> {
  const vendor = VENDOR_FILES[pathname]
  if (vendor) return new Response(Bun.file(vendor), { headers: { "content-type": "text/javascript; charset=utf-8" } })
  const relative = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "")
  const url = new URL(relative, PUBLIC_DIR)

  // Refuse to serve anything outside public/ (e.g. `..` path traversal).
  if (!url.pathname.startsWith(new URL(".", PUBLIC_DIR).pathname)) {
    return json({ code: "not_found", detail: "No such route." }, 404)
  }

  const file = Bun.file(url)
  if (!(await file.exists())) return json({ code: "not_found", detail: "No such route." }, 404)

  const ext = relative.slice(relative.lastIndexOf("."))
  const contentType = CONTENT_TYPES[ext]
  return new Response(file, { headers: contentType ? { "content-type": contentType } : {} })
}

interface RequestServer {
  timeout(request: Request, seconds: number): void
}

async function handleRequest(req: Request, access: "local" | "lan", origin: string, requestServer: RequestServer): Promise<Response> {
    const url = new URL(req.url)
    if (url.pathname === "/pair" && access === "lan") {
      const token = url.searchParams.get("token") ?? ""
      const destination = `/pair/complete?token=${encodeURIComponent(token)}`
      return new Response(pairingPage(destination), {
        headers: {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "no-store",
          "referrer-policy": "no-referrer",
        },
      })
    }
    if (url.pathname === "/pair/complete" && access === "lan") {
      const session = mobile.consumePairing(url.searchParams.get("token") ?? "")
      if (!session) return json({ code: "pairing_required", detail: "Pairing link is invalid or expired." }, 401)
      return new Response(null, { status: 303, headers: { location: "/", "set-cookie": mobile.cookie(session.id), "referrer-policy": "no-referrer" } })
    }
    if (access === "lan" && !mobile.authenticate(req)) return json({ code: "pairing_required", detail: "Pairing required." }, 401)
    if (access === "local" && req.method === "POST" && !isLocalMutation(req)) {
      return json({ code: "forbidden", detail: "Cross-origin local requests are not allowed." }, 403)
    }
    if (req.method === "GET" && url.pathname === "/api/session") {
      return json({ access, csrf: access === "lan" ? mobile.authenticate(req)?.csrf : "" })
    }
    if (req.method === "GET" && url.pathname === "/api/places") return handlePlaceSearch(url)
    if (req.method === "GET" && url.pathname === "/api/models") return handleModels()
    if (req.method === "POST" && url.pathname === "/api/mobile/start" && access === "local") {
      if (!lanServer) {
        const address = firstLanAddress()
        if (!address) return json({ code: "lan_unavailable", detail: "No LAN IPv4 address is available." }, 400)
        lanServer = Bun.serve({ hostname: "0.0.0.0", port: 0, fetch: (request, server) => handleRequest(request, "lan", lanOrigin, server) })
        lanOrigin = `http://${address}:${lanServer.port}`
      }
      return json({ url: lanOrigin, ...(await mobile.createPairing(lanOrigin)) })
    }
    if (req.method === "POST" && url.pathname === "/api/mobile/stop" && access === "local") {
      lanServer?.stop(true)
      lanServer = undefined
      lanOrigin = ""
      return json({ ok: true })
    }
    if (access === "lan" && req.method === "POST" && !mobile.authorizeMutation(req, origin)) {
      return json({ code: "forbidden", detail: "Request origin or CSRF token is invalid." }, 403)
    }
    if (req.method === "POST" && url.pathname === "/api/chart") return handleChart(req)
    if (req.method === "POST" && url.pathname === "/api/chat") {
      requestServer.timeout(req, 0)
      return handleChat(req)
    }
    if (req.method === "GET" || req.method === "HEAD") {
      const isAsset = url.pathname === "/" || /\.(html|css|js|json|svg|png|ico)$/.test(url.pathname)
      if (isAsset) return serveStatic(url.pathname)
    }
    return json({ code: "not_found", detail: "No such route." }, 404)
}

function pairingPage(destination: string): string {
  const escaped = destination.replaceAll("&", "&amp;").replaceAll('"', "&quot;")
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="0;url=${escaped}"><title>Opening MingLi</title></head><body><p>Opening MingLi…</p><p><a href="${escaped}">Continue</a></p></body></html>`
}

function isLocalMutation(request: Request): boolean {
  const origin = request.headers.get("origin")
  if (!origin) return true
  const url = new URL(origin)
  return (url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "[::1]") && url.port === String(server.port)
}

const server = Bun.serve({
  port: PORT,
  hostname: "127.0.0.1",
  fetch: (req, requestServer) => handleRequest(req, "local", `http://127.0.0.1:${PORT}`, requestServer),
})

console.log(`MingLi web server listening on http://localhost:${server.port}`)
