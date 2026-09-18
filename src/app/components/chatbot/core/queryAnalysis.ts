// Query analysis helpers: typo correction and language detection for the
// rule-based chatbot. The chatbot has no LLM and matches everything via plain
// substring checks, so these run as a pre-processing pass that cleans up the
// raw query *string* before it reaches any of those checks - every existing
// matcher benefits automatically, with zero changes to the matchers themselves.
//
// Generic module: takes a project's vocabulary as input (via
// createTypoCorrector) rather than importing this project's own servicesData/
// chatbotKnowledgeMap directly, so it stays copy-pasteable into a future
// project with a completely different catalog.

// Common English function/filler words. Exempt from typo "correction" - both
// to skip wasted work and, more importantly, to stop short common words
// (e.g. "most") from getting misread as a near-miss of a vocabulary word
// (e.g. "most" is edit-distance 1 from "cost"). Business-agnostic - every
// entry here is a plain English function word, nothing project-specific.
export const STOPWORDS = new Set([
  'the', 'a', 'an', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'to', 'of', 'in', 'on', 'at', 'for', 'and', 'or', 'but', 'not', 'no', 'yes',
  'i', 'you', 'he', 'she', 'it', 'we', 'they', 'me', 'him', 'her', 'us', 'them',
  'my', 'your', 'his', 'its', 'our', 'their',
  'this', 'that', 'these', 'those',
  'do', 'does', 'did', 'doing', 'done',
  'have', 'has', 'had', 'having',
  'will', 'would', 'shall', 'should', 'can', 'could', 'may', 'might', 'must',
  'what', 'when', 'where', 'why', 'who', 'whom', 'which', 'how',
  'with', 'without', 'about', 'from', 'into', 'through', 'during', 'before', 'after',
  'above', 'below', 'up', 'down', 'out', 'off', 'over', 'under', 'again', 'further',
  'then', 'once', 'here', 'there', 'all', 'any', 'both', 'each', 'few', 'more',
  'most', 'other', 'some', 'such', 'only', 'own', 'same', 'so', 'than', 'too', 'very',
  'just', 'also', 'like', 'get', 'got', 'need', 'want', 'know', 'think',
  'if', 'because', 'as', 'until', 'while',
  'am', 'ok', 'okay', 'sure', 'thanks', 'thank', 'please', 'hello', 'hi', 'hey',
])

// A couple of short, legitimate English words that sit dangerously close (by
// edit distance) to a *very* common vocabulary word regardless of business -
// "cast" (as in a leg cast) is distance 1 from "cost", "sale" is distance 1
// from "safe", and "cost"/"safe" are common enough concepts (in the generic
// costWords/riskWords default lists too) that most projects will want both
// protected. A project adds its own on top via createTypoCorrector's
// protectedWords option - not exhaustive by construction.
const BASE_PROTECTED_WORDS = ['cast', 'sale']

// Distance-2 is only allowed for long query words (10+ letters, where a
// legitimate two-typo word like "liposuciton" -> "liposuction" still needs
// it). Everything shorter requires a near-exact distance-1 match - testing
// found real medium-length collisions at distance 2 ("talking" -> "balding",
// "meaning" -> "healing") that a flat length<=6 cutoff didn't catch.
function maxAllowedDistance(length: number): number {
  return length >= 10 ? 2 : 1
}

// Damerau-Levenshtein ("optimal string alignment") distance: plain
// Levenshtein (insert/delete/substitute) plus one more rule - swapping two
// adjacent letters costs 1, not 2. Found via systematic typo testing: a
// plain Levenshtein computation treats "gastric" -> "gasrtic" (one adjacent
// swap - a common real fat-finger typo) as *two* substitutions, putting it
// one edit past what maxAllowedDistance allows for anything under 10
// letters, so a customer's single-swap typo of almost any mid-length
// procedure name silently failed to correct. Everything else (the relative
// cost of a genuine substitution/insertion/deletion, and the distance
// thresholds in maxAllowedDistance below) is unchanged.
export function levenshteinDistance(a: string, b: string): number {
  const m = a.length
  const n = b.length
  if (m === 0) return n
  if (n === 0) return m

  let prev2 = new Array(n + 1).fill(0)
  let prev = Array.from({ length: n + 1 }, (_, j) => j)
  let curr = new Array(n + 1).fill(0)

  for (let i = 1; i <= m; i++) {
    curr[0] = i
    for (let j = 1; j <= n; j++) {
      const substitutionCost = a[i - 1] === b[j - 1] ? 0 : 1
      let cost = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + substitutionCost
      )
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        cost = Math.min(cost, prev2[j - 2] + 1)
      }
      curr[j] = cost
    }
    ;[prev2, prev, curr] = [prev, curr, prev2]
  }

  return prev[n]
}

// Builds a vocabulary set from raw phrases (e.g. catalog item titles, search-
// keyword phrases) by splitting each on non-letter characters - the same
// tokenization this project always used, just no longer tied to importing
// servicesData/chatbotKnowledgeMap directly. Split on \p{L} (any Unicode
// letter), not [a-z]: the latter treats ı/ş/ğ/ü/ö/ç as separators, shattering
// real Turkish words ("İnfertilite (Kısırlık)" -> ['i','nfertilite','k','s',
// 'rl','k']) - found when porting core to a Turkish-primary project, where it
// silently disabled typo-correction for any vocabulary word containing one of
// those letters. foldCase defaults to plain toLowerCase (today's exact
// behavior) - see the comment on ChatbotConfig.locale in types.ts for why a
// blanket switch to locale-aware folding isn't safe to apply unconditionally.
function buildVocabulary(vocabularyPhrases: string[], extraWords: string[], foldCase: (s: string) => string): Set<string> {
  const words = new Set<string>()
  const addPhrase = (phrase: string) => {
    foldCase(phrase).split(/[^\p{L}]+/u).forEach(w => { if (w) words.add(w) })
  }
  vocabularyPhrases.forEach(addPhrase)
  extraWords.forEach(w => words.add(foldCase(w)))
  return words
}

// Builds a query corrector bound to a specific project's vocabulary. Call
// once (the underlying vocabulary/correction-target sets are built eagerly
// and reused for every query), not per-request. foldCase lets a caller
// (ChatEngine, when config.locale is set) supply locale-aware lowercasing;
// left unset, this defaults to plain toLowerCase, identical to before.
export function createTypoCorrector(options: {
  vocabularyPhrases?: string[]
  extraWords?: string[]
  protectedWords?: string[]
  foldCase?: (s: string) => string
} = {}): (query: string) => string {
  const { vocabularyPhrases = [], extraWords = [], protectedWords = [], foldCase = (s: string) => s.toLowerCase() } = options

  // The full set of words this project's bot "knows" - used to recognize a
  // word is already correct (skip correction) and, in a future project, could
  // feed language detection too. Deliberately broader than correctionTargets.
  const vocabulary = buildVocabulary(vocabularyPhrases, extraWords, foldCase)

  // Subset of vocabulary usable as a fuzzy-correction *target* - length >= 5
  // only. Short words (4 letters and under) are excluded on purpose: at that
  // length, edit-distance-1 is so easy to hit by coincidence that they turn
  // into landmines for ordinary English words with no connection to the site
  // ("book" -> "boob" via a "boob job" search keyword, "make" -> "male" via
  // "male breast reduction", "life" -> "lift" via "arm lift", all found in
  // testing). The words excluded here stay in vocabulary, so typing them
  // correctly is still always recognized - they just can't be what an
  // unrelated typo gets "corrected" into.
  const correctionTargets = new Set(Array.from(vocabulary).filter(w => w.length >= 5))

  const allProtectedWords = new Set([...BASE_PROTECTED_WORDS, ...protectedWords.map(foldCase)])

  // Corrects likely misspellings of important vocabulary words by rewriting
  // the query string itself, word by word, so every existing substring-based
  // matcher downstream picks up the fix for free. Deliberately conservative:
  // short words, stopwords, and already-recognized words are left untouched,
  // and a word is only "corrected" when exactly one vocabulary word is the
  // closest match.
  return function correctTypos(query: string): string {
    const words = query.split(' ')

    const corrected = words.map(word => {
      // Strip leading/trailing punctuation before vocabulary lookup and
      // edit-distance comparison, then reattach it to whatever comes back.
      // Without this, a word like "(Allurion)" - immediately wrapped in
      // parens, as procedure titles with an alternate name often are, e.g.
      // "Rhinoplasty (Nose Job)" - gets compared against the bare vocabulary
      // word "allurion" (itself split from that same title) as if the two
      // parens were a 2-character typo, and gets "corrected" straight into
      // losing its parens. Only the outer edges are stripped (not interior
      // characters), so an apostrophe in the middle of a word like "don't"
      // is untouched. \p{L} (any Unicode letter), not [a-z]: the latter
      // misclassifies a Turkish word's own leading/trailing letter (ı/ş/ğ/ü/
      // ö/ç) as "punctuation" to strip - "üzücü" was silently mangled into
      // "züc" before comparison.
      const leadingMatch = word.match(/^[^\p{L}]*/u)
      const trailingMatch = word.match(/[^\p{L}]*$/u)
      const prefix = leadingMatch?.[0] ?? ''
      const suffix = trailingMatch?.[0] ?? ''
      const core = word.slice(prefix.length, word.length - suffix.length)

      if (core.length < 4) return word
      const lower = foldCase(core)
      if (vocabulary.has(lower) || STOPWORDS.has(lower) || allProtectedWords.has(lower)) {
        return word
      }

      let bestWord: string | null = null
      let bestDistance = Infinity
      let ambiguous = false

      for (const vocabWord of correctionTargets) {
        if (Math.abs(vocabWord.length - lower.length) > 2) continue
        const distance = levenshteinDistance(lower, vocabWord)
        if (distance < bestDistance) {
          bestDistance = distance
          bestWord = vocabWord
          ambiguous = false
        } else if (distance === bestDistance) {
          ambiguous = true
        }
      }

      const allowed = maxAllowedDistance(lower.length)
      if (bestWord && !ambiguous && bestDistance > 0 && bestDistance <= allowed) {
        return prefix + bestWord + suffix
      }
      return word
    })

    return corrected.join(' ')
  }
}

// Non-Latin scripts commonly seen from international visitors: Arabic,
// Cyrillic, CJK, Hiragana/Katakana, Hangul, Hebrew. Not exemptable - a
// project's primary language is never actually written in a *different*
// script than the one its own UI/config text uses, so unlike the Latin
// diacritics below, there's no realistic case for a false positive here.
const NON_LATIN_SCRIPT_REGEX = /[؀-ۿЀ-ӿ一-鿿぀-ヿ가-힯֐-׿]/

// Diacritics essentially unused in English but common in Turkish/German/French/
// Spanish/Portuguese/Italian. The full accented-vowel set matters, not just a
// couple of examples: testing found a Spanish sentence ("Cuánto cuesta la
// cirugía...") slip through with only é/è/ê/à/ñ covered, since á/í weren't in
// the set. Kept as a plain character list (not a compiled regex) so
// createNonEnglishDetector can exclude a project's own primary-language
// diacritics from it - see the comment there for why that matters.
const NON_ENGLISH_LATIN_DIACRITICS = 'çşğıüößáàâäãåéèêëíìîïóòôõúùûñ'

// Builds the "this probably isn't English" check for the chatbot's last-
// resort fallback, bound to a project's own exemptions. Deliberately
// restricted to two high-confidence signals (non-Latin script, or Latin
// diacritics unused in English) - an earlier version also flagged any plain-
// Latin message with zero recognized stopword/vocabulary words, but broad
// testing found that misfires constantly on ordinary but off-topic or casual
// English that just doesn't happen to use this bot's narrow vocabulary or a
// common function word - a short grocery list, a pasted email signature,
// slangy phrasing ("yo dawg whats good"). Since genuinely non-English
// *plain-Latin, no-diacritic* text (e.g. Indonesian) is a rare case for most
// projects' realistic visitor base, and such a message still degrades
// gracefully to the ordinary fallback rather than a wrong answer, the weak
// signal did more harm (confusing real English-speaking visitors) than good.
//
// exemptCharacters matters for a project whose PRIMARY market speaks one of
// the languages above: found via a real second-project port attempt where
// the primary language was Turkish, so nearly every real message contained
// a diacritic, and this check - run before the off-topic/frustrated checks
// in the fallback chain - was intercepting almost everything before those
// ever got a chance to run. A project in that situation exempts its own
// primary language's diacritics (config.nonEnglish.exemptCharacters), and
// this check goes back to catching only what's genuinely foreign to it.
export function createNonEnglishDetector(options: { exemptCharacters?: string } = {}): (query: string) => boolean {
  const exempt = new Set((options.exemptCharacters ?? '').toLowerCase())
  const activeDiacritics = NON_ENGLISH_LATIN_DIACRITICS.split('').filter(ch => !exempt.has(ch))
  const diacriticsRegex = activeDiacritics.length > 0 ? new RegExp(`[${activeDiacritics.join('')}]`, 'i') : null

  return function isLikelyNonEnglish(query: string): boolean {
    const trimmed = query.trim()
    if (!trimmed) return false

    if (NON_LATIN_SCRIPT_REGEX.test(trimmed)) return true
    if (diacriticsRegex?.test(trimmed)) return true

    return false
  }
}
