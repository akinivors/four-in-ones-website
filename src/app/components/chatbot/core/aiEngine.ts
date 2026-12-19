// Generic rule-based chat engine. Everything business-specific (intents, FAQ
// data/boosts, catalog, pipeline rules, copy overrides) arrives via
// ChatbotConfig - this file has no project-specific imports and is meant to
// be copied verbatim into a future project alongside the rest of core.
import {
  ChatbotConfig, ChatbotResponse, ChatContext, KnowledgeSource, Intent, CatalogItem, QuestionTypeWordLists,
  InteractionLogEntry
} from './types'
import { createTypoCorrector, createNonEnglishDetector, STOPWORDS } from './queryAnalysis'
import { scoreFaqMatches } from './faqScorer'
import { detectQuestionType, DEFAULT_QUESTION_TYPE_WORDS } from './questionType'
import { DEFAULT_CATALOG_RESPONSES } from './catalogDefaults'
import {
  DEFAULT_BOT_IDENTITY_PATTERNS, DEFAULT_OFF_TOPIC_PATTERNS, DEFAULT_FRUSTRATED_PATTERNS, DEFAULT_BARE_GREETING_PATTERNS,
  DEFAULT_BOT_IDENTITY_RESPONSE, DEFAULT_OFF_TOPIC_RESPONSE, DEFAULT_FRUSTRATED_RESPONSE, DEFAULT_NON_ENGLISH_RESPONSE,
  DEFAULT_GENERIC_FALLBACK_RESPONSE, DEFAULT_BARE_GREETING_RESPONSE, DEFAULT_REPEATED_QUERY_RESPONSE
} from './defaults'

// Generic continuation-question patterns ("tell me more", "what about
// this"...) used to recognize a follow-up that doesn't re-name whatever
// catalog item is already in context. Deliberately hardcoded here (not a
// config field): every entry is a plain English question pattern with no
// business-specific wording, and this only ever fires once a fresh item is
// already in context (see isFollowUpQuestion), so it can't misfire on an
// unrelated cold-start query.
const FOLLOW_UP_PATTERNS = [
  'how much', 'what is the cost', 'how does it work', 'what is the process',
  'am i suitable', 'can i get', 'am i good', 'am i a good',
  'what are the benefit', 'what are the advantage', 'why choose',
  'what are the risk', 'what are the danger', 'what are the side effect',
  'what is the recovery', 'how long to recover', 'recovery time',
  "what's the recovery", 'recovery like', 'recovery period', 'healing time',
  'how long does it take', 'what happens', 'when can i',
  'tell me more', 'more information', 'more details', 'more',
  'explain', 'describe',
  'how does this', 'how does that', 'what about this', 'what about that',
  'is this', 'is that', 'will this', 'will that',
  'does this', 'does that', 'can this', 'can that',
  // Bare bucket-name follow-ups - found via systematic testing: every
  // compound phrasing above ("how much", "what is the cost") was covered,
  // but the single word a visitor most naturally types back after the bot
  // asks "what would you like to know more about?" - just "cost", just
  // "process" - was not. Without these, EVERY procedure's most common
  // one-word follow-up fell through to a generic non-answer even though the
  // real, procedure-specific content was sitting right there. These are the
  // same six words the engine's own bucket names are built from (procedure_
  // cost/process/candidates/recovery/benefits/risks), so they stay business-
  // agnostic even though this list itself isn't config-driven.
  'cost', 'price', 'pricing', 'process', 'procedure', 'candidates',
  'candidate', 'recovery', 'benefits', 'benefit', 'risks', 'risk'
]

export class ChatEngine {
  private knowledgeSources: KnowledgeSource[] = []
  private foldCase: (s: string) => string
  private correctTypos: (query: string) => string
  private isLikelyNonEnglish: (query: string) => boolean
  private faqStopwords: Set<string>
  private botIdentityPatterns: string[]
  private offTopicPatterns: string[]
  private frustratedPatterns: string[]
  private bareGreetingPatterns: string[]
  private followUpPatterns: string[]
  private botIdentityResponse: ChatbotResponse
  private offTopicResponse: ChatbotResponse
  private frustratedResponse: ChatbotResponse
  private nonEnglishResponse: ChatbotResponse
  private genericFallbackResponse: ChatbotResponse
  private bareGreetingResponse: ChatbotResponse
  private repeatedQueryResponse: ChatbotResponse
  private questionTypeWords: QuestionTypeWordLists
  private minFaqScore: number
  private faqPreempt: { minMatchedWords: number; minCoverage: number } | null
  private freshnessWindow: number
  private clarifyingExampleLabels: string[]

  constructor(private config: ChatbotConfig) {
    const catalog = config.catalog ?? []

    // Locale-aware only when a project explicitly opts in (config.locale) -
    // defaults to today's exact plain toLowerCase. See the comment on
    // ChatbotConfig.locale in types.ts for why this can't default to any
    // particular non-English locale's rules unconditionally.
    this.foldCase = config.locale ? (s: string) => s.toLocaleLowerCase(config.locale) : (s: string) => s.toLowerCase()

    this.correctTypos = createTypoCorrector({
      vocabularyPhrases: [
        ...catalog.map(item => item.title),
        ...catalog.flatMap(item => item.searchKeywords ?? [])
      ],
      extraWords: config.vocabulary?.extraWords,
      protectedWords: config.vocabulary?.protectedWords,
      foldCase: this.foldCase
    })

    this.isLikelyNonEnglish = createNonEnglishDetector({ exemptCharacters: config.nonEnglish?.exemptCharacters })
    this.faqStopwords = new Set([...STOPWORDS, ...(config.faq.stopwords ?? []).map(this.foldCase)])

    this.botIdentityPatterns = [...DEFAULT_BOT_IDENTITY_PATTERNS, ...(config.botIdentity?.extraPatterns ?? [])]
    this.offTopicPatterns = [...DEFAULT_OFF_TOPIC_PATTERNS, ...(config.offTopic?.extraPatterns ?? [])]
    this.frustratedPatterns = [...DEFAULT_FRUSTRATED_PATTERNS, ...(config.frustrated?.extraPatterns ?? [])]
    this.bareGreetingPatterns = [...DEFAULT_BARE_GREETING_PATTERNS, ...(config.bareGreeting?.extraPatterns ?? [])]
    this.followUpPatterns = [...FOLLOW_UP_PATTERNS, ...(config.followUp?.extraPatterns ?? [])]

    this.botIdentityResponse = { ...DEFAULT_BOT_IDENTITY_RESPONSE, ...config.botIdentity?.response }
    this.offTopicResponse = { ...DEFAULT_OFF_TOPIC_RESPONSE, ...config.offTopic?.response }
    this.frustratedResponse = { ...DEFAULT_FRUSTRATED_RESPONSE, ...config.frustrated?.response }
    this.nonEnglishResponse = { ...DEFAULT_NON_ENGLISH_RESPONSE, ...config.nonEnglish?.response }
    this.genericFallbackResponse = { ...DEFAULT_GENERIC_FALLBACK_RESPONSE, ...config.genericFallback?.response }
    this.bareGreetingResponse = { ...DEFAULT_BARE_GREETING_RESPONSE, ...config.bareGreeting?.response }
    this.repeatedQueryResponse = { ...DEFAULT_REPEATED_QUERY_RESPONSE, ...config.repeatedQuery?.response }

    this.questionTypeWords = { ...DEFAULT_QUESTION_TYPE_WORDS, ...config.questionTypeWords }
    this.minFaqScore = config.faq.minScore ?? 2
    this.faqPreempt = config.faq.preempt
      ? { minMatchedWords: config.faq.preempt.minMatchedWords ?? 3, minCoverage: config.faq.preempt.minCoverage ?? 0.7 }
      : null
    this.freshnessWindow = config.procedureContextFreshnessWindow ?? 2
    this.clarifyingExampleLabels = config.clarifyingExampleLabels ?? catalog.slice(0, 4).map(item => item.title)
  }

  async generateResponse(query: string, context: ChatContext): Promise<ChatbotResponse> {
    // Typo correction runs once, here, on the string itself - every matcher
    // below (priority intents, findProcedure, detectQuestionType, the FAQ
    // scorer) operates on plain substrings of normalizedQuery, so a corrected
    // word (e.g. "rhinoplasy" -> "rhinoplasty") is picked up automatically by
    // all of them with no changes needed to the matchers themselves.
    const normalizedQuery = this.correctTypos(this.normalizeQuery(query))

    let finalResponse: ChatbotResponse

    if (process.env.NODE_ENV === 'development') {
      console.log('🚀 Processing query:', query)
      console.log('🔧 Normalized query:', normalizedQuery)
      console.log('📝 Context:', context)
    }

    context.queryCount = (context.queryCount || 0) + 1

    const recentQueries = context.conversationHistory
      .slice(-5)
      .filter(h => h.query.toLowerCase() === normalizedQuery.toLowerCase())

    if (recentQueries.length >= 2) {
      if (process.env.NODE_ENV === 'development') {
        console.log('🔁 Repeated query detected:', normalizedQuery)
      }
      finalResponse = this.repeatedQueryResponse
      this.logInteraction(normalizedQuery, finalResponse, context)
      return finalResponse
    }

    if (this.isBareGreeting(normalizedQuery)) {
      finalResponse = this.bareGreetingResponse
      this.logInteraction(normalizedQuery, finalResponse, context)
      return finalResponse
    }

    // Checked before priority intents specifically because 'robot'/'robotic'
    // can also be bare patterns in a project's own priority intents (e.g. a
    // da-Vinci robotic-surgery intent) - without this ordering, "I don't want
    // to talk to a robot" could be swallowed into that intent's info-dump.
    if (this.isBotIdentityQuestion(normalizedQuery)) {
      finalResponse = this.botIdentityResponse
      this.logInteraction(normalizedQuery, finalResponse, context)
      return finalResponse
    }

    const priorityResponse = this.checkPriorityIntents(normalizedQuery, context)
    if (priorityResponse) {
      context.conversationHistory.push({
        query: normalizedQuery,
        intent: priorityResponse.intent || 'priority',
        timestamp: new Date()
      })
      this.logInteraction(normalizedQuery, priorityResponse, context)
      return priorityResponse
    }

    let item = this.findCatalogItem(normalizedQuery)

    if (!item && context.lastProcedure && this.isProcedureContextFresh(context)) {
      const hasFollowUpPattern = this.isFollowUpQuestion(normalizedQuery)
      if (hasFollowUpPattern) {
        item = (this.config.catalog ?? []).find(p => p.slug === context.lastProcedure!.slug) || null
        if (process.env.NODE_ENV === 'development' && item) {
          console.log('🔗 Using context item:', item.title)
        }
      }
    }

    const questionType = this.config.detectQuestionType
      ? this.config.detectQuestionType(normalizedQuery, context)
      : detectQuestionType(normalizedQuery, this.questionTypeWords)

    if (item) {
      context.lastProcedure = {
        slug: item.slug,
        title: item.title,
        timestamp: new Date(),
        setAtQueryCount: context.queryCount
      }
      if (process.env.NODE_ENV === 'development') {
        console.log('💾 Stored item in context:', item.title)
      }
    }

    // Opt-in (config.faq.preempt): an FAQ match beats a catalog answer -
    // only reached when the catalog is about to answer (an item was named,
    // or a bucket word fired), so a query the catalog wouldn't have touched
    // keeps flowing to the ordinary FAQ step below unchanged. With an item
    // named the match must be *strong* (a bare "ivf" must still reach the
    // catalog); with none named, the only thing it would beat is a "which
    // one did you mean?" clarifying prompt, so an ordinary FAQ match is
    // enough - a question like "is rest needed after the transfer?" has a
    // bucket word ("after") but no item, and its FAQ is the better answer.
    if (this.faqPreempt && (item || questionType !== 'intro')) {
      const strongFaq = this.checkFaqKnowledge(normalizedQuery, context, item ? this.faqPreempt : undefined)
      if (strongFaq) {
        context.conversationHistory.push({
          query: normalizedQuery,
          intent: strongFaq.intent || 'faq',
          timestamp: new Date(),
          procedureSlug: context.lastProcedure?.slug
        })
        this.logInteraction(normalizedQuery, strongFaq, context)
        return strongFaq
      }
    }

    if (questionType !== 'intro') {
      switch (questionType) {
        case 'cost':
          finalResponse = this.buildCatalogResponse('cost', item)
          break
        case 'process':
          finalResponse = this.buildCatalogResponse('process', item)
          break
        case 'candidates':
          finalResponse = this.buildCatalogResponse('candidates', item)
          break
        case 'recovery':
          finalResponse = this.buildCatalogResponse('recovery', item)
          break
        case 'benefits':
          finalResponse = this.buildCatalogResponse('benefits', item)
          break
        case 'risks':
          finalResponse = this.buildCatalogResponse('risks', item)
          break
        default:
          finalResponse = this.generateIntelligentFallback(normalizedQuery, context)
      }

      context.conversationHistory.push({
        query: normalizedQuery,
        intent: finalResponse.intent || questionType,
        timestamp: new Date(),
        procedureSlug: item?.slug
      })

      this.logInteraction(normalizedQuery, finalResponse, context)
      return finalResponse
    }

    if (item && questionType === 'intro') {
      const introGen = this.config.catalogResponses?.intro ?? DEFAULT_CATALOG_RESPONSES.intro
      finalResponse = introGen(item, this.config)

      context.conversationHistory.push({
        query: normalizedQuery,
        intent: 'procedure_intro',
        timestamp: new Date(),
        procedureSlug: item.slug
      })

      this.logInteraction(normalizedQuery, finalResponse, context)
      return finalResponse
    }

    for (const rule of this.config.pipeline?.concernIntercepts ?? []) {
      if (rule.matches(normalizedQuery, context)) {
        finalResponse = rule.respond(normalizedQuery, context)
        this.logInteraction(normalizedQuery, finalResponse, context)
        return finalResponse
      }
    }

    const faqResponse = this.checkFaqKnowledge(normalizedQuery, context)
    if (faqResponse) {
      context.conversationHistory.push({
        query: normalizedQuery,
        intent: faqResponse.intent || 'faq',
        timestamp: new Date(),
        procedureSlug: context.lastProcedure?.slug
      })
      this.logInteraction(normalizedQuery, faqResponse, context)
      return faqResponse
    }

    for (const rule of this.config.pipeline?.disambiguationGuards ?? []) {
      if (rule.matches(normalizedQuery, context)) {
        finalResponse = rule.respond(normalizedQuery, context)
        this.logInteraction(normalizedQuery, finalResponse, context)
        return finalResponse
      }
    }

    for (const source of this.knowledgeSources.sort((a, b) => b.priority - a.priority)) {
      const response = await source.search(normalizedQuery, context)
      if (response && response.confidence >= 0.7) {
        this.logInteraction(normalizedQuery, response, context)
        return response
      }
    }

    finalResponse = this.generateIntelligentFallback(normalizedQuery, context)
    this.logInteraction(normalizedQuery, finalResponse, context)
    return finalResponse
  }

  private normalizeQuery(query: string): string {
    return this.foldCase(query).replace(/[?,!.]/g, '')
  }

  // Exact match only (not .includes()) - short words like 'hi' are substrings
  // of lots of unrelated words ("this", "hi-tech"), so a bare greeting is
  // only recognized when the *entire* message is just the greeting itself.
  private isBareGreeting(query: string): boolean {
    return this.bareGreetingPatterns.includes(query.trim())
  }

  private isBotIdentityQuestion(query: string): boolean {
    return this.botIdentityPatterns.some(pattern => query.includes(pattern))
  }

  private isOffTopicQuestion(query: string): boolean {
    return this.offTopicPatterns.some(pattern => query.includes(pattern))
  }

  private isFrustratedQuestion(query: string): boolean {
    return this.frustratedPatterns.some(pattern => query.includes(pattern))
  }

  // Finds the best match across ALL priority intents rather than returning on
  // the first array match. Patterns are matched by plain substring, so a
  // short, generic pattern in an earlier intent would otherwise always beat a
  // longer, more specific pattern in a later intent, making the later one
  // permanently unreachable. The longest matching pattern wins; ties keep the
  // config array's own order as the tiebreaker.
  private checkPriorityIntents(query: string, context: ChatContext): ChatbotResponse | null {
    let bestIntent: Intent | null = null
    let bestMatchLength = -1

    for (const intent of this.config.priorityIntents) {
      // The *longest* matching pattern within this intent, not the first one
      // listed: .find() returned whichever matching pattern came first in the
      // list, so an intent listing "email" before "email address" only ever
      // scored 5 characters for a query containing both - and lost to another
      // intent's shorter-but-first-listed 7-character pattern, contradicting
      // "longest pattern match wins" as documented.
      let matchedPattern: string | undefined
      for (const pattern of intent.patterns) {
        if (query.includes(pattern) && (!matchedPattern || pattern.length > matchedPattern.length)) {
          matchedPattern = pattern
        }
      }
      if (matchedPattern && matchedPattern.length > bestMatchLength) {
        bestIntent = intent
        bestMatchLength = matchedPattern.length
      }
    }

    if (!bestIntent) return null

    if (typeof bestIntent.response === 'function') {
      return bestIntent.response(query, context)
    }

    return {
      content: bestIntent.response,
      suggestions: bestIntent.suggestions ?? this.config.defaultSuggestions,
      ctaButton: bestIntent.ctaButton ?? this.config.defaultCta,
      confidence: 0.95,
      source: 'ai',
      intent: bestIntent.name
    }
  }

  // Is context.lastProcedure recent enough to still be trusted for routing?
  private isProcedureContextFresh(context: ChatContext): boolean {
    if (!context.lastProcedure) return false
    return context.queryCount - context.lastProcedure.setAtQueryCount <= this.freshnessWindow
  }

  // Is this a follow-up question that doesn't name a catalog item (so context
  // should fill in which one it's about)?
  private isFollowUpQuestion(query: string): boolean {
    const matchesFollowUp = this.followUpPatterns.some(pattern => query.includes(pattern))
    const catalog = this.config.catalog ?? []
    const hasItemName = catalog.some(item => query.includes(this.foldCase(item.title)) || query.includes(item.slug))
    return matchesFollowUp && !hasItemName
  }

  // Longest matching title/slug/keyword wins, across ALL of them together in
  // one comparison - the same reasoning as checkPriorityIntents' longest-
  // pattern-wins. This has to be one combined comparison, not "check title/
  // slug first, only fall back to keywords if that tier found nothing at
  // all": an earlier version did exactly that and still got this wrong - a
  // *short* title match (e.g. "Gastric Balloon", 15 chars) would win and
  // return immediately even when a *longer*, more specific keyword match for
  // a different item ("swallowable gastric balloon", 27 chars) was sitting
  // unexamined in the tier that never got reached. Without a single unified
  // comparison, a shorter item's title/keyword that happens to be a
  // substring of a longer item's own title/keyword would always win
  // regardless of catalog array order, making the longer/more specific
  // item's own name unable to ever resolve to itself.
  private findCatalogItem(query: string): CatalogItem | null {
    const lowerQuery = this.foldCase(query)
    const catalog = this.config.catalog ?? []

    let bestItem: CatalogItem | null = null
    let bestMatchLength = -1

    for (const item of catalog) {
      const title = this.foldCase(item.title)
      if (lowerQuery.includes(title) && title.length > bestMatchLength) {
        bestItem = item
        bestMatchLength = title.length
      }
      if (lowerQuery.includes(item.slug) && item.slug.length > bestMatchLength) {
        bestItem = item
        bestMatchLength = item.slug.length
      }
      for (const keyword of item.searchKeywords ?? []) {
        if (lowerQuery.includes(keyword) && keyword.length > bestMatchLength) {
          bestItem = item
          bestMatchLength = keyword.length
        }
      }
    }

    return bestItem
  }

  private buildCatalogResponse(
    bucket: 'cost' | 'process' | 'candidates' | 'recovery' | 'benefits' | 'risks',
    item: CatalogItem | null
  ): ChatbotResponse {
    const generator = this.config.catalogResponses?.[bucket] ?? DEFAULT_CATALOG_RESPONSES[bucket]
    return generator(item, this.config)
  }

  private checkFaqKnowledge(
    normalizedQuery: string,
    context: ChatContext,
    preempt?: { minMatchedWords: number; minCoverage: number }
  ): ChatbotResponse | null {
    const match = scoreFaqMatches(normalizedQuery, this.config.faq.items, context, {
      stopwords: this.faqStopwords,
      shortAbbreviations: this.config.faq.shortAbbreviations,
      scoreBoosts: this.config.faq.scoreBoosts,
      foldCase: this.foldCase
    })

    if (!match || match.score < this.minFaqScore) return null
    if (preempt && (
      match.matchedQuestionWords < preempt.minMatchedWords ||
      match.matchedQuestionWords / match.queryWordCount < preempt.minCoverage
    )) return null

    const category = this.foldCase(match.faq.category)
    const contextualSuggestions = this.config.faq.categorySuggestions?.[category] ?? this.config.defaultSuggestions

    return {
      content: match.faq.answer,
      suggestions: contextualSuggestions,
      ctaButton: this.config.faq.ctaButton ?? this.config.defaultCta,
      confidence: 0.85,
      source: 'faq',
      intent: `faq_${category}`
    }
  }

  private generateIntelligentFallback(query: string, _context: ChatContext): ChatbotResponse {
    if (this.isLikelyNonEnglish(query)) {
      return this.nonEnglishResponse
    }

    if (this.isFrustratedQuestion(query)) {
      return this.frustratedResponse
    }

    if (this.isOffTopicQuestion(query)) {
      return this.offTopicResponse
    }

    return this.genericFallbackResponse
  }

  public addKnowledgeSource(source: KnowledgeSource): void {
    this.knowledgeSources.push(source)
  }

  public removeKnowledgeSource(sourceName: string): void {
    this.knowledgeSources = this.knowledgeSources.filter(s => s.name !== sourceName)
  }

  private logInteraction(query: string, response: ChatbotResponse, context: ChatContext): void {
    if (!this.config.onInteraction) return

    const entry: InteractionLogEntry = {
      sessionId: context.sessionId,
      query,
      response: response.content,
      intent: response.intent,
      source: response.source,
      confidence: response.confidence,
      procedureContext: context.lastProcedure?.slug ?? null
    }

    // Fire-and-forget, defensively: a project's onInteraction might throw
    // synchronously or return a rejected promise - either way, a logging
    // failure must never affect the visitor's response.
    try {
      Promise.resolve(this.config.onInteraction(entry)).catch(error => {
        console.error('Chat logging failed:', error)
      })
    } catch (error) {
      console.error('Chat logging failed:', error)
    }
  }
}

export function createChatEngine(config: ChatbotConfig): ChatEngine {
  return new ChatEngine(config)
}
