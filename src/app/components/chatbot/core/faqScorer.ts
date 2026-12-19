// Generic FAQ word-overlap scorer, extracted from the engine's original
// inline implementation. The base scoring loop and the score-boost mechanism
// are fully generic; what used to be ~14 hardcoded, business-specific
// special-case if-blocks (JCI accreditation, companion/family travel,
// anesthesia, surgeon assignment, payment/installments, airport pickup...)
// are now supplied by a project as FaqScoreBoost[] data instead of being
// baked into this function - see config/faq.ts for this project's set.
import { FAQItem, FaqScoreBoost, ChatContext } from './types'

export interface FaqMatch {
  faq: FAQItem
  score: number
  // How many of the query's content words appear in the matched FAQ's
  // *question* (not its answer), and how many content words the query had
  // in total. The raw score above can't tell a bare topic mention ("ivf"
  // matches many FAQs weakly) from a question that genuinely restates one
  // FAQ - coverage (matched / total) can, which is what faq.preempt uses.
  matchedQuestionWords: number
  queryWordCount: number
}

export function scoreFaqMatches(
  normalizedQuery: string,
  faqItems: FAQItem[],
  context: ChatContext,
  options: { stopwords: Set<string>; shortAbbreviations?: string[]; scoreBoosts?: FaqScoreBoost[]; foldCase?: (s: string) => string }
): FaqMatch | null {
  // foldCase lets a caller (ChatEngine, when config.locale is set) supply
  // locale-aware lowercasing for faq.question/answer - normalizedQuery
  // itself doesn't need it here, since it already went through the same
  // fold once upstream (in normalizeQuery) and re-folding an already-
  // lowercase string is a harmless no-op regardless of locale rules.
  const { stopwords, shortAbbreviations = [], scoreBoosts = [], foldCase = (s: string) => s.toLowerCase() } = options

  // Stopwords excluded, not just length>=3: common words like "when"/"can"/
  // "after" appear across many FAQs and can out-score the FAQ that's
  // actually relevant, since they contribute matches wherever they happen to
  // appear rather than wherever the query's real content is.
  const queryWords = normalizedQuery.toLowerCase().split(' ').filter(w => w.length >= 3 && !stopwords.has(w))

  // Short, meaningful abbreviations (e.g. "jci", "ivf") are below the
  // length>=3 filter's floor in spirit but not literally - this project's
  // 3-letter ones happen to clear it already; the option exists for a future
  // project whose meaningful abbreviations are shorter or need special
  // handling beyond plain length filtering.
  for (const abbr of shortAbbreviations) {
    if (normalizedQuery.includes(abbr) && !queryWords.includes(abbr)) queryWords.push(abbr)
  }

  if (queryWords.length === 0) return null

  let bestMatch: FaqMatch | null = null

  for (const faq of faqItems) {
    const questionLower = foldCase(faq.question)
    const answerLower = foldCase(faq.answer)
    let score = 0
    let matchedQuestionWords = 0

    for (const word of queryWords) {
      if (questionLower.includes(word)) {
        score++
        matchedQuestionWords++
      }
      if (answerLower.includes(word)) score += 0.5
    }

    for (const boost of scoreBoosts) {
      if (boost.test(normalizedQuery, faq, { questionLower, answerLower, context, currentScore: score })) {
        score += boost.boost
      }
    }

    if (score > (bestMatch?.score ?? 0)) {
      bestMatch = { faq, score, matchedQuestionWords, queryWordCount: queryWords.length }
    }
  }

  return bestMatch
}
