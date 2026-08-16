import { Database } from "bun:sqlite"
import { statSync } from "node:fs"
import { buildMatchQuery, queryTerms, type MatchMode } from "./segment.ts"
import { DATABASE_PATH } from "./paths.ts"

const SCHEMA_VERSION = "3"

export class KnowledgeDatabaseError extends Error {}

function connect(): Database {
  try {
    if (!statSync(DATABASE_PATH).isFile()) throw new Error()
  } catch {
    throw new KnowledgeDatabaseError(`Knowledge database is missing at ${DATABASE_PATH}. Reinstall the agent.`)
  }

  const db = new Database(DATABASE_PATH, { readonly: true })
  try {
    const version = (db.query(`SELECT value FROM meta WHERE key = 'schema_version'`).get() as
      | { value: string }
      | null)?.value
    if (version !== SCHEMA_VERSION) throw new Error()
    return db
  } catch {
    db.close()
    throw new KnowledgeDatabaseError(`Knowledge database is incompatible. Update or reinstall the agent.`)
  }
}

export interface SearchHit {
  id: number
  text: string
  score: number
}

export interface SearchResult {
  hits: SearchHit[]
  terms: string[]
  total: number
}

export function search(query: string, options: { limit?: number; mode?: MatchMode } = {}): SearchResult {
  const limit = Math.min(Math.max(options.limit ?? 8, 1), 30)
  const terms = queryTerms(query)
  const match = buildMatchQuery(terms, options.mode ?? "any")
  const db = connect()

  try {
    const total = (db.query(`SELECT COUNT(*) AS n FROM chunks`).get() as { n: number }).n
    if (!match) return { hits: [], terms, total }

    const hits = db
      .query(
        `SELECT c.id, c.text, bm25(chunks_fts, 1.0, 3.0, 2.0) AS score
         FROM chunks_fts
         JOIN chunks c ON c.id = chunks_fts.rowid
         WHERE chunks_fts MATCH ?
         ORDER BY score
         LIMIT ?`,
      )
      .all(match, limit) as SearchHit[]

    return { hits, terms, total }
  } finally {
    db.close()
  }
}

export interface PassageContext {
  text: string
  before: string[]
  after: string[]
}

export function readPassage(id: number, before = 1, after = 1): PassageContext | undefined {
  const db = connect()
  try {
    const row = db.query(`SELECT id, book, text FROM chunks WHERE id = ?`).get(id) as
      | { id: number; book: string; text: string }
      | null
    if (!row) return undefined

    const neighbours = (direction: "<" | ">", count: number): string[] => {
      if (count <= 0) return []
      const order = direction === "<" ? "DESC" : "ASC"
      return (db
        .query(`SELECT text FROM chunks WHERE book = ? AND id ${direction} ? ORDER BY id ${order} LIMIT ?`)
        .all(row.book, id, count) as Array<{ text: string }>).map((item) => item.text)
    }

    return {
      text: row.text,
      before: neighbours("<", before).reverse(),
      after: neighbours(">", after),
    }
  } finally {
    db.close()
  }
}

export { DATABASE_PATH }
