// Model catalogue for the web composer's model picker.
//
// The list is whatever the local OpenCode install reports through
// `opencode models` — one `provider/model` identifier per line. It is read
// lazily, cached in memory, and used for two things:
//
//   1. GET /api/models, which the composer renders as provider → model.
//   2. Allow-listing the `model` field on POST /api/chat. Only an identifier
//      OpenCode itself reported can reach the `opencode run --model` argv.

export interface ProviderModels {
  provider: string
  models: string[]
}

/** Guards against anything shell/flag-shaped before it is ever compared or spawned. */
const MODEL_ID = /^[A-Za-z0-9._-]+\/[A-Za-z0-9._:-]+$/

const CACHE_MS = 5 * 60_000
const LIST_TIMEOUT_MS = 15_000

let cache: { expiresAt: number; providers: ProviderModels[] } | undefined
let inFlight: Promise<ProviderModels[]> | undefined

/** Providers with their models, sorted, cached for five minutes. */
export function listProviders(): Promise<ProviderModels[]> {
  if (cache && cache.expiresAt > Date.now()) return Promise.resolve(cache.providers)
  inFlight ??= readModels()
    .then((providers) => {
      cache = { expiresAt: Date.now() + CACHE_MS, providers }
      return providers
    })
    .finally(() => {
      inFlight = undefined
    })
  return inFlight
}

/** True when `id` is a well-formed identifier the local OpenCode install reported. */
export async function isKnownModel(id: string): Promise<boolean> {
  if (!MODEL_ID.test(id)) return false
  const providers = await listProviders()
  return providers.some((entry) => entry.models.includes(id))
}

async function readModels(): Promise<ProviderModels[]> {
  const process = Bun.spawn(["opencode", "models"], {
    cwd: new URL("../../", import.meta.url).pathname,
    stdout: "pipe",
    stderr: "ignore",
    env: processEnv(),
  })
  const timeout = setTimeout(() => process.kill(), LIST_TIMEOUT_MS)

  try {
    const stdout = await new Response(process.stdout).text()
    if ((await process.exited) !== 0) return []
    return groupByProvider(stdout)
  } catch {
    return []
  } finally {
    clearTimeout(timeout)
  }
}

function groupByProvider(stdout: string): ProviderModels[] {
  const byProvider = new Map<string, string[]>()
  for (const rawLine of stdout.split("\n")) {
    const id = rawLine.trim()
    if (!MODEL_ID.test(id)) continue
    const provider = id.slice(0, id.indexOf("/"))
    const models = byProvider.get(provider)
    if (models) models.push(id)
    else byProvider.set(provider, [id])
  }

  return [...byProvider.entries()]
    .map(([provider, models]) => ({ provider, models: models.sort((a, b) => a.localeCompare(b)) }))
    .sort((a, b) => a.provider.localeCompare(b.provider))
}

function processEnv(): Record<string, string> {
  return Object.fromEntries(Object.entries(Bun.env).filter((entry): entry is [string, string] => entry[1] !== undefined))
}
