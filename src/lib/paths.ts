import { homedir } from "node:os"
import { join, resolve } from "node:path"

function fromEnv(name: string): string | undefined {
  const value = process.env[name]?.trim()
  if (!value) return undefined
  return resolve(value.startsWith("~") ? join(homedir(), value.slice(1)) : value)
}

export const ROOT: string = fromEnv("BAZI_HOME") ?? resolve(import.meta.dir, "..", "..")
export const DATABASE_PATH: string = fromEnv("BAZI_DB") ?? join(ROOT, "data", "mingli.db")
