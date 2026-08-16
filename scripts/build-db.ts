import { Database } from "bun:sqlite"
import { createHash } from "node:crypto"
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { tmpdir } from "node:os"
import { segment } from "../src/lib/segment.ts"

const ROOT = resolve(import.meta.dir, "..")
const BOOKS_DIR = join(ROOT, "books")
const DATA_DIR = join(ROOT, "data")
const TARGET = join(DATA_DIR, "mingli.db")
const MANIFEST = join(BOOKS_DIR, "manifest.json")
const SCHEMA_VERSION = "3"

interface ManifestBook {
  file: string
  sha256: string
  bytes: number
  pages: number
  duplicateOf?: string
  extraction: "embedded-text" | "ocr-required"
  hanCharacters: number
  system: "ziwei" | "bazi" | "mixed" | "unknown"
  included: boolean
}

interface Chunk {
  source: string
  page: number
  text: string
}

async function run(command: string[], timeout = 120_000): Promise<string> {
  const process = Bun.spawn(command, { stdout: "pipe", stderr: "pipe" })
  const timer = setTimeout(() => process.kill(), timeout)
  const [stdout, stderr, code] = await Promise.all([
    new Response(process.stdout).text(),
    new Response(process.stderr).text(),
    process.exited,
  ])
  clearTimeout(timer)
  if (code !== 0) throw new Error(`${command[0]} failed (${code}): ${stderr.trim()}`)
  return stdout
}

async function sha256(path: string): Promise<string> {
  const hash = createHash("sha256")
  hash.update(Buffer.from(await Bun.file(path).arrayBuffer()))
  return hash.digest("hex")
}

async function pageCount(path: string): Promise<number> {
  const output = await run(["mdls", "-raw", "-name", "kMDItemNumberOfPages", path])
  const pages = Number(output.trim())
  if (!Number.isInteger(pages) || pages < 1) throw new Error(`Cannot determine page count: ${path}`)
  return pages
}

function collapseDoubledCharacters(line: string): string {
  const chars = [...line]
  if (chars.length < 8 || chars.length % 2 !== 0) return line
  let matchingPairs = 0
  for (let i = 0; i < chars.length; i += 2) if (chars[i] === chars[i + 1]) matchingPairs++
  if (matchingPairs / (chars.length / 2) < 0.82) return line
  return chars.filter((_, index) => index % 2 === 0).join("")
}

function cleanText(raw: string): string {
  const lines: string[] = []
  for (const sourceLine of raw.normalize("NFKC").replaceAll("\u0000", "").split(/\r?\n/)) {
    const line = collapseDoubledCharacters(sourceLine.replace(/[\t ]+/g, " ").trim())
    if (!line || line === lines[lines.length - 1]) continue
    if (/^[\d\s/—–-]{1,15}$/.test(line)) continue
    if (/[.·…_]{5,}/.test(line)) continue
    lines.push(line)
  }
  return lines.join("\n").trim()
}

function chunkPage(source: string, page: number, text: string): Chunk[] {
  const units = text.split(/\n+/).map((line) => line.trim()).filter(Boolean)
  const output: Chunk[] = []
  let buffer = ""

  const flush = () => {
    if (buffer.length >= 60) output.push({ source, page, text: buffer })
    else if (buffer && output.length > 0) output[output.length - 1]!.text += `\n${buffer}`
    buffer = ""
  }

  for (const unit of units) {
    if (unit.length > 900) {
      flush()
      for (let at = 0; at < unit.length; at += 850) {
        const part = unit.slice(at, at + 850)
        if (part.length >= 60) output.push({ source, page, text: part })
      }
      continue
    }
    if (buffer && buffer.length + unit.length + 1 > 900) flush()
    buffer += `${buffer ? "\n" : ""}${unit}`
  }
  flush()
  return output
}

function inferSystem(text: string): ManifestBook["system"] {
  const ziwei = (text.match(/紫微|斗数|斗數|命宫|命宮|星曜/g) ?? []).length
  const bazi = (text.match(/八字|四柱|日主|月令|十神/g) ?? []).length
  if (ziwei >= 5 && bazi >= 5) return "mixed"
  if (ziwei >= 5) return "ziwei"
  if (bazi >= 5) return "bazi"
  return "unknown"
}

async function extractPdf(path: string, ordinal: number, workDir: string): Promise<{ pages: string[]; han: number }> {
  const prefix = `book-${String(ordinal).padStart(3, "0")}`
  const pattern = join(workDir, `${prefix}-%06d.txt`)
  await run([
    "gs", "-q", "-dNOPAUSE", "-dBATCH", "-sDEVICE=txtwrite",
    `-sOutputFile=${pattern}`, path,
  ], 600_000)

  const pageFiles = readdirSync(workDir)
    .filter((file) => file.startsWith(`${prefix}-`) && file.endsWith(".txt"))
    .sort()
  const pages = pageFiles.map((file) => cleanText(readFileSync(join(workDir, file), "utf8")))
  const han = pages.reduce((sum, page) => sum + (page.match(/[\u3400-\u9fff]/gu)?.length ?? 0), 0)
  return { pages, han }
}

function buildDatabase(chunks: Chunk[], corpusHash: string): void {
  mkdirSync(DATA_DIR, { recursive: true })
  const temporary = `${TARGET}.tmp`
  rmSync(temporary, { force: true })
  const db = new Database(temporary, { create: true, readwrite: true })
  try {
    db.run(`PRAGMA journal_mode = DELETE`)
    db.run(`
      CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE chunks (
        id INTEGER PRIMARY KEY,
        book TEXT NOT NULL,
        heading TEXT NOT NULL,
        text TEXT NOT NULL,
        start_line INTEGER NOT NULL,
        end_line INTEGER NOT NULL
      );
      CREATE INDEX chunks_book ON chunks(book);
      CREATE VIRTUAL TABLE chunks_fts USING fts5(
        seg_text,
        seg_heading,
        seg_book,
        tokenize = 'unicode61 remove_diacritics 2'
      );
    `)

    const insertChunk = db.prepare(
      `INSERT INTO chunks (book, heading, text, start_line, end_line) VALUES (?, '', ?, ?, ?)`,
    )
    const insertFts = db.prepare(
      `INSERT INTO chunks_fts (rowid, seg_text, seg_heading, seg_book) VALUES (?, ?, '', '')`,
    )

    db.transaction(() => {
      for (const chunk of chunks) {
        const result = insertChunk.run(chunk.source, chunk.text, chunk.page, chunk.page)
        insertFts.run(Number(result.lastInsertRowid), segment(chunk.text))
      }
      db.run(`INSERT INTO meta VALUES ('schema_version', ?)`, [SCHEMA_VERSION])
      db.run(`INSERT INTO meta VALUES ('corpus_hash', ?)`, [corpusHash])
      db.run(`INSERT INTO meta VALUES ('chunk_count', ?)`, [String(chunks.length)])
    })()
    db.run(`INSERT INTO chunks_fts(chunks_fts) VALUES('optimize')`)
    db.run(`VACUUM`)
  } finally {
    db.close()
  }
  rmSync(TARGET, { force: true })
  renameSync(temporary, TARGET)
}

async function main(): Promise<void> {
  mkdirSync(BOOKS_DIR, { recursive: true })
  const files = [...new Bun.Glob("*.pdf").scanSync({ cwd: BOOKS_DIR })].sort()
  if (files.length === 0) throw new Error(`No PDFs found in ${BOOKS_DIR}`)

  const workDir = mkdtempSync(join(tmpdir(), "mingli-build-"))
  const seen = new Map<string, string>()
  const manifest: ManifestBook[] = []
  const chunks: Chunk[] = []

  try {
    for (let index = 0; index < files.length; index++) {
      const file = files[index]!
      const path = join(BOOKS_DIR, file)
      const hash = await sha256(path)
      const pages = await pageCount(path)
      const duplicateOf = seen.get(hash)
      if (duplicateOf) {
        manifest.push({
          file, sha256: hash, bytes: statSync(path).size, pages, duplicateOf,
          extraction: "embedded-text", hanCharacters: 0, system: "unknown", included: false,
        })
        console.log(`skip duplicate  ${file} = ${duplicateOf}`)
        continue
      }
      seen.set(hash, file)

      process.stdout.write(`[${index + 1}/${files.length}] ${file} ... `)
      const extracted = await extractPdf(path, index, workDir)
      const enoughText = extracted.han >= Math.max(200, pages * 20)
      const sample = extracted.pages.slice(0, 20).join("\n")
      const system = inferSystem(sample)
      manifest.push({
        file, sha256: hash, bytes: statSync(path).size, pages,
        extraction: enoughText ? "embedded-text" : "ocr-required",
        hanCharacters: extracted.han, system, included: enoughText,
      })

      if (enoughText) {
        const source = hash.slice(0, 16)
        for (let page = 0; page < extracted.pages.length; page++) {
          chunks.push(...chunkPage(source, page + 1, extracted.pages[page]!))
        }
        console.log(`${extracted.han.toLocaleString()} Han, ${system}`)
      } else {
        console.log(`OCR required, skipped`)
      }
    }

    writeFileSync(MANIFEST, JSON.stringify({ generatedAt: new Date().toISOString(), books: manifest }, null, 2) + "\n")
    if (chunks.length === 0) throw new Error("No usable text was extracted")
    const corpusHash = createHash("sha256")
      .update(manifest.filter((book) => book.included).map((book) => book.sha256).sort().join("\n"))
      .digest("hex")
    buildDatabase(chunks, corpusHash)

    const db = new Database(TARGET, { readonly: true })
    try {
      const chunkCount = (db.query(`SELECT COUNT(*) AS n FROM chunks`).get() as { n: number }).n
      const ftsCount = (db.query(`SELECT COUNT(*) AS n FROM chunks_fts`).get() as { n: number }).n
      if (chunkCount !== ftsCount || chunkCount !== chunks.length) throw new Error("Database validation failed")
      console.log(`\nBuilt ${TARGET}`)
      console.log(`${manifest.filter((book) => book.included).length} books · ${chunkCount.toLocaleString()} chunks · ${(statSync(TARGET).size / 1_048_576).toFixed(1)} MB`)
      const skipped = manifest.filter((book) => !book.included && !book.duplicateOf)
      if (skipped.length) console.log(`OCR still required: ${skipped.map((book) => book.file).join(", ")}`)
    } finally {
      db.close()
    }
  } finally {
    rmSync(workDir, { recursive: true, force: true })
  }
}

await main()
