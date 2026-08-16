import * as OpenCC from "opencc-js"

/**
 * Text normalization + tokenization for Chinese full-text search.
 *
 * SQLite FTS5 has no Chinese word segmenter. Its `unicode61` tokenizer treats a
 * whole run of Han characters as ONE token, so `伤官` would never match inside
 * `忌伤官见官`. The `trigram` tokenizer fixes that but silently refuses queries
 * shorter than 3 characters - and most BaZi terms are exactly 2 characters.
 *
 * So we tokenize ourselves: every Han character becomes its own token. A search
 * for `伤官` then becomes the FTS5 phrase query `"伤 官"`, which matches the
 * indexed text `忌 伤 官 见 官` at the right position. This gives correct
 * substring semantics AND working BM25 ranking, with zero native dependencies.
 */

/**
 * Character-level Traditional -> Simplified conversion.
 *
 * `from: "t"` is deliberate. The `tw`/`hk` presets also apply *vocabulary*
 * substitution (e.g. regional word choices), which corrupts classical text.
 * We only want the character mapping: 傷 -> 伤, 財 -> 财, 氣 -> 气.
 */
const toSimplified: (text: string) => string = OpenCC.Converter({ from: "t", to: "cn" })

/** Han ideographs incl. Extension A and compatibility forms. */
const HAN = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/u

/** Latin letters, digits and underscore survive as whole words. */
const WORDISH = /[\p{L}\p{N}_]/u

function isHan(ch: string): boolean {
  return HAN.test(ch)
}

/**
 * Fold a string into its canonical search form.
 *
 * Traditional and Simplified editions of the same classic become byte-identical
 * here, so a reader who types 傷官 finds a Simplified edition and vice versa.
 */
export function normalize(input: string): string {
  return toSimplified(input).toLowerCase()
}

/**
 * Split into FTS5 tokens: one token per Han character, Latin words kept whole.
 *
 * Punctuation is dropped rather than preserved as a boundary. Classical texts
 * are dense with 、，。；, and keeping them as barriers would cause a search for
 * 财官 to miss the extremely common `财，官` construction. Dropping them favours
 * recall, which is correct for a retrieve-then-read system: the agent always
 * reads the surrounding passage before quoting it.
 */
export function segment(input: string): string {
  let out = ""
  for (const ch of normalize(input)) {
    if (isHan(ch)) out += ` ${ch} `
    else if (WORDISH.test(ch)) out += ch
    else out += " "
  }
  return out.replace(/\s+/g, " ").trim()
}

/**
 * Wrap a term as a single FTS5 phrase, e.g. `伤官` -> `"伤 官"`.
 * Returns undefined for terms that tokenize to nothing (pure punctuation).
 */
export function phrase(term: string): string | undefined {
  const tokens = segment(term)
  if (!tokens) return undefined
  return `"${tokens}"`
}

const HAN_RUN = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]+/gu
const LATIN_WORD = /[a-z][a-z'-]{2,}/g

/**
 * Turn a question into search terms.
 *
 * Chinese has no spaces, so each run of Han is emitted whole (when short enough
 * to be a real phrase) and then as overlapping 3- and 2-grams. BM25 ranks a
 * passage higher the more of them it contains, which recovers the intended
 * phrase without needing a segmenter or a synonym table.
 */
export function queryTerms(query: string, maxTerms = 16): string[] {
  const normalized = normalize(query)
  const terms: string[] = []
  const seen = new Set<string>()
  const push = (term: string) => {
    if (!term || seen.has(term) || terms.length >= maxTerms) return
    seen.add(term)
    terms.push(term)
  }

  for (const run of normalized.match(HAN_RUN) ?? []) {
    if (run.length >= 2 && run.length <= 4) push(run)
  }
  for (const run of normalized.match(HAN_RUN) ?? []) {
    for (const size of [3, 2]) {
      for (let i = 0; i + size <= run.length; i++) push(run.slice(i, i + size))
    }
  }
  for (const word of normalized.match(LATIN_WORD) ?? []) push(word)

  return terms
}

export type MatchMode = "any" | "all"

/**
 * Compose an FTS5 MATCH expression from a list of human terms.
 *
 * `any` (default) ORs the terms so BM25 ranks documents containing more of them
 * higher; `all` ANDs them for precision when the caller knows exactly what it
 * wants.
 */
export function buildMatchQuery(terms: string[], mode: MatchMode = "any"): string {
  const phrases: string[] = []
  const seen = new Set<string>()
  for (const term of terms) {
    const p = phrase(term)
    if (!p || seen.has(p)) continue
    seen.add(p)
    phrases.push(p)
  }
  if (phrases.length === 0) return ""
  return phrases.join(mode === "all" ? " AND " : " OR ")
}

