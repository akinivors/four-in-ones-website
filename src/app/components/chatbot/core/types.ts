// Modern Chatbot Types - Clean Type Definitions
export interface ChatMessage {
  id: string
  type: 'user' | 'bot' | 'system'
  content: string
  timestamp: Date
  suggestions?: string[]
  ctaButton?: {
    text: string
    // 'internal' = same-tab navigation to a page on this site.
    // 'external' = a genuinely different-origin link, opened in a new tab.
    action: 'contact' | 'booking' | 'internal' | 'external' | 'faq'
    url?: string
  }
  isTyping?: boolean
  metadata?: {
    confidence: number
    source: 'ai' | 'faq' | 'knowledge' | 'fallback'
    intent?: string
    procedure?: string
  }
}

export interface ChatbotResponse {
  content: string
  suggestions: string[]
  ctaButton?: ChatMessage['ctaButton']
  confidence: number
  source: 'ai' | 'faq' | 'knowledge' | 'fallback'
  intent?: string
  requiresHuman?: boolean
}

// Renamed from ChatbotConfig - this is the UI-facing shape (appearance,
// timing, canned copy), consumed only by the widget component. Reserving the
// name `ChatbotConfig` for the bigger, engine-facing contract below: they
// have different consumers and different lifecycles (built once vs.
// potentially per-route), so keeping them as two names avoids conflating
// "how the widget looks" with "how the engine decides what to say."
export interface ChatWidgetConfig {
  appearance: {
    primaryColor: string
    accentColor: string
    position: 'bottom-right' | 'bottom-left'
    size: 'compact' | 'standard' | 'large'
  }
  behavior: {
    greetingDelay: number
    typingDelay: number
    confidenceThreshold: number
    enableAnalytics: boolean
  }
  messages: {
    greeting: string
    fallback: string
    error: string
    offline: string
  }
}

export interface Intent {
  name: string
  patterns: string[]
  response: string | ((query: string, context?: ChatContext) => ChatbotResponse)
  confidence: number
  priority: number // documentation only - matching is by longest-pattern-match, not this field
  suggestions?: string[]                    // falls back to ChatbotConfig.defaultSuggestions
  ctaButton?: ChatbotResponse['ctaButton']  // falls back to ChatbotConfig.defaultCta
}

export interface ConversationHistoryItem {
  query: string
  intent: string
  timestamp: Date
  procedureSlug?: string
}

export interface ChatContext {
  sessionId: string
  userId?: string
  previousMessages: ChatMessage[]
  currentTopic?: string
  userPreferences?: Record<string, string | number | boolean>
  metadata: Record<string, string | number | boolean>
  // Enhanced context tracking
  lastProcedure?: {
    slug: string
    title: string
    timestamp: Date
    // The context.queryCount value at the moment this was set. Used to decide
    // whether it's still "fresh" enough to influence routing for later queries,
    // so a procedure mentioned early in a long conversation doesn't silently
    // keep hijacking unrelated questions asked much later.
    setAtQueryCount: number
  }
  conversationHistory: ConversationHistoryItem[]
  queryCount: number
}

export interface KnowledgeSource {
  search(query: string, context?: ChatContext): Promise<ChatbotResponse | null>
  priority: number
  name: string
}

// --- Engine-facing config contract ---
//
// Everything below this line is the reusable "blueprint" surface: the shape
// a new project fills in to stand up its own chatbot on the same engine.
// Added here in Phase 2 as pure, unused-so-far type definitions - nothing
// imports these yet. One rule applies consistently to every string[] field
// across this contract: a project's values are *additive* to the engine's
// default of the same name, never a replacement - simpler to reason about
// than per-field replace/merge semantics.

// A generic FAQ entry. Deliberately declared fresh here (not imported from
// this project's own src/lib/faqData.ts) so this file has zero project-
// specific imports and stays copy-pasteable as-is into a new project.
export interface FAQItem {
  category: string
  question: string
  answer: string
}

// A "thing the business offers" - generalizes this project's Service/
// procedure concept. Optional on ChatbotConfig entirely: a project with
// nothing catalog-shaped to explain (e.g. a single-page site) just omits it,
// and every catalog-dependent code path no-ops cleanly on the empty list.
export interface CatalogItem {
  slug: string
  title: string
  subtitle?: string
  searchKeywords?: string[]
  benefits?: { title: string; description: string }[]
  risks?: string[]
  content?: {
    what?: string
    process?: string
    candidates?: string
    recovery?: string
  }
  // Words/phrases that, found in an FAQ's answer, mark that FAQ as relevant
  // to this item - lets a recently-discussed catalog item nudge FAQ matching
  // without every business needing bespoke boost logic in the engine itself.
  faqRelevanceKeywords?: string[]
}

// A custom, business-specific check: "does this query need special handling,
// and if so, what's the answer." Four separate arrays exist on ChatbotConfig
// (concernIntercepts, disambiguationGuards) rather than one flat list,
// because the engine checks them at different, specific points in the
// pipeline for real correctness reasons - collapsing them would change which
// check wins when more than one could plausibly match the same query.
export interface QueryRule {
  name: string
  matches: (query: string, context: ChatContext) => boolean
  respond: (query: string, context: ChatContext) => ChatbotResponse
}

export interface FaqScoreBoost {
  name: string
  // currentScore lets a boost implement its own "only tip an already-plausible
  // match, never manufacture one from nothing" guard (this project's
  // procedure-context boost needs exactly this - without it, a content-free
  // message like "ok thanks" scored 0 on its own merits, but a context boost
  // alone was enough to clear the match threshold into a confidently wrong
  // answer). context is included for the same boost's lastProcedure check.
  test: (normalizedQuery: string, faq: FAQItem, info: { questionLower: string; answerLower: string; context: ChatContext; currentScore: number }) => boolean
  boost: number
}

export interface PatternResponseOverride {
  extraPatterns?: string[]
  response?: Partial<ChatbotResponse>
}

export type QuestionType = 'cost' | 'process' | 'candidates' | 'recovery' | 'benefits' | 'risks' | 'intro'

// Word lists that drive the engine's *default* cost/process/candidates/
// recovery/benefits/risks classification. The six-bucket taxonomy itself is
// fixed (not config-defined) - a bucket with an empty word list simply never
// fires, the same "no-op cleanly" property CatalogItem needs when unused, so
// the cost of this taxonomy not fitting some future business is an unused
// code path, not a broken one.
//
// This default implementation is deliberately simple: plain word-list
// membership, no special-case guards. This project's *actual* classification
// logic has real nuance beyond that - "how much weight will I lose" needs to
// resolve to 'benefits' despite containing "how much", a stay-duration
// question needs to be told apart from a recovery-timeline one, a general
// "is it safe in Turkey" needs to be excluded from the narrower risk bucket -
// and forcing all of that into generic, config-shaped word lists would mean
// building a much bigger rules engine to genericize logic that may not even
// recur in a future project. So: `questionTypeWords` feeds this simple
// default for a project that doesn't need the nuance, and `detectQuestionType`
// below is a full-override escape hatch for one that does (this project uses
// it, porting its current logic verbatim rather than trying to force it
// through the generic word-list shape).
export interface QuestionTypeWordLists {
  costWords: string[]
  candidateWords: string[]
  eligibilityConditionWords: string[]   // engine default: [] (e.g. this project supplies diabetes/pregnant/...)
  eligibilityActivityNouns: string[]    // engine default: [] (e.g. this project supplies surgery/procedure/operation)
  benefitWords: string[]
  riskWords: string[]
  generalSafetyContextWords: string[]   // engine default: [] (e.g. this project supplies turkey/hospital/abroad)
  recoveryWords: string[]
  recoverySymptomWords: string[]        // engine default: [] (e.g. this project supplies swelling/bruising/pain/hurt)
  processWords: string[]
}

// Builds the full reply for one of the six question-type buckets (or the
// catalog-item intro) about a specific catalog item - or, for the five
// buckets that make sense without one, about no item in particular (a
// clarifying "which one are you asking about?" reply). A *function*, not
// config data, because the real answer is dynamic (interpolates the item's
// title/content) - the same reasoning as detectQuestionType's full-override
// escape hatch, applied to the response side instead of the classification
// side. `config` is passed through so an override can read defaultCta/
// defaultSuggestions/catalogCta without needing its own copy of them.
export type CatalogResponseGenerator = (item: CatalogItem | null, config: ChatbotConfig) => ChatbotResponse
// The intro bucket is only ever invoked with a specific item (the engine
// only asks "tell me about this" once something was actually named), so it
// skips the null case entirely rather than forcing every override to guard
// against an intro-with-no-item that can't happen.
export type CatalogIntroGenerator = (item: CatalogItem, config: ChatbotConfig) => ChatbotResponse

export interface CatalogResponseGenerators {
  cost: CatalogResponseGenerator
  process: CatalogResponseGenerator
  candidates: CatalogResponseGenerator
  recovery: CatalogResponseGenerator
  benefits: CatalogResponseGenerator
  risks: CatalogResponseGenerator
  intro: CatalogIntroGenerator
}

export interface InteractionLogEntry {
  sessionId: string
  query: string
  response: string
  intent?: string
  source?: ChatbotResponse['source']
  confidence?: number
  procedureContext: string | null
}

// The engine-facing contract. A new project's minimal config needs only
// priorityIntents, faq.items, defaultCta, and defaultSuggestions - everything
// else is optional and covered by the engine's own defaults (see
// defaults.ts), which is what keeps a from-scratch, catalog-less project
// genuinely minimal rather than "minimal but you still fill in 15 optional-
// but-implied fields."
export interface ChatbotConfig {
  priorityIntents: Intent[]

  // BCP-47 language tag (e.g. 'tr') for locale-aware lowercasing wherever
  // the engine compares two independently-cased strings (a query against a
  // catalog title, an FAQ question/answer, a vocabulary word). Unset (the
  // default) means today's exact plain .toLowerCase() everywhere - this
  // matters because a blanket switch to Turkish rules is NOT safe to apply
  // unconditionally: Turkish locale rules fold capital 'I' to dotless 'ı',
  // not 'i' ("IVF Treatment" -> "ıvf treatment"), which would break matching
  // for perfectly ordinary English text. Only set this when the project's
  // catalog/FAQ/query text is genuinely in that language - found necessary
  // when porting core to a Turkish-primary project: plain .toLowerCase()
  // turns 'İ' into a dotted-i *combining sequence*, not plain 'i'
  // ('İnfertilite'.toLowerCase() !== 'infertilite'), so a plainly-typed
  // Turkish query silently failed to match its own catalog item's title.
  locale?: string

  faq: {
    items: FAQItem[]
    scoreBoosts?: FaqScoreBoost[]
    shortAbbreviations?: string[]
    categorySuggestions?: Record<string, string[]>
    ctaButton?: ChatbotResponse['ctaButton'] // falls back to defaultCta; a project's FAQ answers may want their own CTA (e.g. "View full FAQ") distinct from the general one
    minScore?: number // default 2
    // Opt-in: let a *strong* FAQ match beat a catalog-item answer. By
    // default a query that names a catalog item is answered from the
    // catalog (its generic intro, or a "which one?" prompt for a bare bucket
    // word) before FAQs are ever consulted - fine when FAQ questions rarely
    // contain catalog names, wrong when they routinely do: found via a real
    // IVF-clinic port where nearly every FAQ question contains the catalog
    // item's own name ("...tüp bebek..."), so the clinic's real, doctor-
    // written FAQ answers were being replaced by a generic catalog
    // paragraph. "Strong" = at least minMatchedWords of the query's content
    // words appear in that FAQ's *question* AND they make up at least
    // minCoverage of the query's content words - a bare topic mention
    // ("ivf", "tüp bebek") fails both, a question that restates the FAQ
    // passes. When NO item is named (only a bucket word like "after"/"cost"
    // fired), the FAQ merely has to clear minScore - the only thing it beats
    // there is a "which one did you mean?" prompt. Unset (the default)
    // leaves today's catalog-first order byte-for-byte unchanged; setting it
    // to {} uses 3 words / 0.7 coverage.
    preempt?: { minMatchedWords?: number; minCoverage?: number }
    // Additive to core's own (English) stopword list. core/faqScorer.ts
    // filters these out of the query before scoring - without a project's
    // own function words here, none of a non-English FAQ set's own common
    // words get filtered, which inflates false-positive matches (acute with
    // a small FAQ set, where one unfiltered word can cross the match
    // threshold against an unrelated FAQ on its own). Found via a real
    // second-project port attempt: a from-scratch, non-English project has
    // no way to add its own stopwords today.
    stopwords?: string[]
  }

  catalog?: CatalogItem[]
  // Per-bucket response builders for a specific (or absent) catalog item.
  // Falls back to core's own bland, catalog-content-driven default per
  // bucket (see catalogDefaults.ts) when a bucket isn't overridden - a
  // brand-new project gets sane behavior before writing any of its own copy,
  // same as botIdentity/offTopic/frustrated.
  catalogResponses?: Partial<CatalogResponseGenerators>
  // Plain display labels for clarifying-question suggestion chips (e.g.
  // "Rhinoplasty cost") when a query names a category but no specific catalog
  // item - deliberately NOT slug-based: a project's real catalog titles can
  // be longer/more formal than what reads well in a short suggestion chip
  // ("Rhinoplasty (Nose Job)" vs "Rhinoplasty"), so this is independent
  // decorative text, not a lookup key. Defaults to catalog?.slice(0,4).map(i
  // => i.title) ?? [] for a project that doesn't bother customizing it.
  clarifyingExampleLabels?: string[]

  vocabulary?: { extraWords?: string[]; protectedWords?: string[] }
  // Additive to core's own (English) FOLLOW_UP_PATTERNS - the phrases that
  // let a bare/short follow-up ("cost?", "what about recovery") reuse
  // whatever catalog item context.lastProcedure is already tracking,
  // instead of falling through to a generic "which treatment?" prompt.
  // Unlike botIdentity/offTopic/frustrated/bareGreeting, this list had no
  // extraPatterns hook at all until found missing via a real non-English
  // port: every one of THOSE lists could already be extended per-project,
  // but this one couldn't, so a Turkish-primary project's most natural
  // follow-up phrasing ("maliyeti nedir", "süreç nasıl işler") silently
  // never matched, and every follow-up lost the previously-named item.
  followUp?: { extraPatterns?: string[] }
  questionTypeWords?: Partial<QuestionTypeWordLists>
  // Full-override escape hatch: if supplied, the engine calls this instead of
  // its own generic, word-list-driven classifier. See the comment on
  // QuestionTypeWordLists for why this exists alongside it rather than
  // trying to force every business's classification nuance through config data.
  detectQuestionType?: (query: string, context: ChatContext) => QuestionType

  pipeline?: {
    concernIntercepts?: QueryRule[]
    disambiguationGuards?: QueryRule[]
  }

  botIdentity?: PatternResponseOverride
  offTopic?: PatternResponseOverride
  frustrated?: PatternResponseOverride
  nonEnglish?: {
    response?: Partial<ChatbotResponse>
    // Diacritic characters to exclude from the "this probably isn't
    // English" heuristic - e.g. a project whose PRIMARY market speaks
    // Turkish should exempt 'çşğıü' (and friends), since routine, expected
    // messages would otherwise constantly misfire as "foreign" (found via a
    // real second-project port attempt where nearly every real message
    // contained a diacritic). Core's own default diacritic set is tuned for
    // a project whose primary visitors are English-speaking with Turkish/
    // German/etc. as secondary languages - a project where one of those
    // languages instead IS primary needs to exempt its own diacritics here.
    exemptCharacters?: string
  }
  repeatedQuery?: { response?: Partial<ChatbotResponse> }
  bareGreeting?: { extraPatterns?: string[]; response?: Partial<ChatbotResponse> }
  genericFallback?: { response?: Partial<ChatbotResponse> }

  defaultCta: ChatbotResponse['ctaButton']
  defaultSuggestions: string[]
  // Falls back to defaultCta. A second, distinct "browse everything we offer"
  // CTA - separate from defaultCta because a project may reasonably want the
  // generic "which one are you asking about?" clarifying reply (asked when no
  // catalog item was named) to point at a catalog-browsing page rather than
  // straight at booking/contact.
  catalogCta?: ChatbotResponse['ctaButton']
  procedureContextFreshnessWindow?: number // default 2

  onInteraction?: (entry: InteractionLogEntry) => void | Promise<void>
}
