import { createHash, randomBytes, timingSafeEqual } from "node:crypto"
import { networkInterfaces } from "node:os"
import QRCode from "qrcode"

interface PairingRecord {
  hash: Buffer
  expiresAt: number
}

interface SessionRecord {
  csrf: string
  expiresAt: number
}

export interface PairedSession {
  csrf: string
}

const pairingTtlMs = 5 * 60_000
const sessionTtlMs = 30 * 24 * 60 * 60_000

export class MobileAccess {
  private readonly pairings = new Map<string, PairingRecord>()
  private readonly sessions = new Map<string, SessionRecord>()

  async createPairing(origin: string): Promise<{ pairingUrl: string; qrDataUrl: string; expiresAt: number }> {
    this.prune()
    const token = randomToken()
    const expiresAt = Date.now() + pairingTtlMs
    this.pairings.set(crypto.randomUUID(), { hash: digest(token), expiresAt })
    const pairingUrl = `${origin}/pair?token=${encodeURIComponent(token)}`
    const qrDataUrl = await QRCode.toDataURL(pairingUrl, { margin: 1, width: 320 })
    return { pairingUrl, qrDataUrl, expiresAt }
  }

  consumePairing(value: string): { id: string; csrf: string } | undefined {
    this.prune()
    const supplied = digest(value)
    for (const [id, pairing] of this.pairings) {
      if (pairing.hash.length !== supplied.length || !timingSafeEqual(pairing.hash, supplied)) continue
      this.pairings.delete(id)
      const session = { id: randomToken(), csrf: randomToken(24) }
      this.sessions.set(digest(session.id).toString("hex"), { csrf: session.csrf, expiresAt: Date.now() + sessionTtlMs })
      return session
    }
    return undefined
  }

  authenticate(request: Request): PairedSession | undefined {
    this.prune()
    const id = request.headers.get("cookie")?.split(";").map((part) => part.trim().split("=", 2)).find(([name]) => name === "mingli_session")?.[1]
    if (!id) return undefined
    const record = this.sessions.get(digest(id).toString("hex"))
    return record ? { csrf: record.csrf } : undefined
  }

  authorizeMutation(request: Request, expectedOrigin: string): PairedSession | undefined {
    const session = this.authenticate(request)
    return session && request.headers.get("origin") === expectedOrigin && request.headers.get("x-mingli-csrf") === session.csrf
      ? session
      : undefined
  }

  cookie(sessionId: string): string {
    return `mingli_session=${sessionId}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${Math.floor(sessionTtlMs / 1000)}`
  }

  private prune(): void {
    const now = Date.now()
    for (const [id, record] of this.pairings) if (record.expiresAt <= now) this.pairings.delete(id)
    for (const [id, record] of this.sessions) if (record.expiresAt <= now) this.sessions.delete(id)
  }
}

export function firstLanAddress(): string | undefined {
  const candidates = Object.entries(networkInterfaces()).flatMap(([name, entries]) =>
    (entries ?? [])
      .filter((entry) => entry.family === "IPv4" && !entry.internal && !entry.address.startsWith("169.254."))
      .map((entry) => ({ name, address: entry.address, priority: interfacePriority(name, entry.address) })),
  )
  candidates.sort((left, right) => right.priority - left.priority || left.name.localeCompare(right.name))
  return candidates[0]?.address
}

function interfacePriority(name: string, address: string): number {
  if (name === "en0") return 500
  if (/^(wl|wlan|wifi)/i.test(name)) return 400
  if (/^en\d+$/i.test(name)) return 350
  if (/^(enp|eno|eth)/i.test(name)) return 300
  if (/^(awdl|bridge|docker|llw|tap|tailscale|tun|utun|veth|virbr|vmnet)/i.test(name)) return 0
  return /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(address) ? 200 : 100
}

function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url")
}

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest()
}
