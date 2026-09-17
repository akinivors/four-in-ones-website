// Bland, business-agnostic default response builders for the six question-
// type buckets plus the catalog-item intro - used whenever a project doesn't
// supply its own ChatbotConfig.catalogResponses override for that bucket.
// Each one already reads item.content?.{what,process,candidates,recovery}/
// .benefits/.risks when present (so a project that fills those fields in on
// its CatalogItem data gets real, specific answers for free) and otherwise
// falls back to a generic templated sentence with zero business-specific
// wording (no location, no medical framing) - safe to ship as-is in core.
import { CatalogItem, ChatbotConfig, ChatbotResponse, CatalogResponseGenerators } from './types'

function withDefaults(response: Omit<ChatbotResponse, 'suggestions' | 'ctaButton'>, config: ChatbotConfig): ChatbotResponse {
  return { ...response, suggestions: config.defaultSuggestions, ctaButton: config.defaultCta }
}

export const DEFAULT_CATALOG_RESPONSES: CatalogResponseGenerators = {
  cost: (item, config) => withDefaults({
    content: item
      ? `Pricing for **${item.title}** depends on your specific needs. Get in touch for a personalized, no-obligation quote.`
      : "Pricing depends on what you're interested in. Which one would you like a cost estimate for?",
    confidence: item ? 0.8 : 0.7,
    source: 'knowledge',
    intent: item ? 'procedure_cost' : 'procedure_cost_generic'
  }, config),

  process: (item, config) => withDefaults({
    content: item
      ? (item.content?.process ? `**${item.title} Process:**\n\n${item.content.process}` : `**${item.title} Process:** This typically involves an initial consultation, personalized planning, delivery, and follow-up support.`)
      : "The process generally involves an initial consultation, personalized planning, delivery, and follow-up support — but it varies. Which one are you asking about?",
    confidence: item ? 0.9 : 0.8,
    source: 'knowledge',
    intent: item ? 'procedure_process' : 'procedure_process_generic'
  }, config),

  candidates: (item, config) => withDefaults({
    content: item
      ? (item.content?.candidates ? `**${item.title} Candidates:**\n\n${item.content.candidates}` : `**${item.title} Candidates:** Suitability depends on your specific goals and circumstances. Get in touch for a personalized evaluation.`)
      : "Suitability depends on many factors and varies by what you're asking about. Which one would you like to know about?",
    confidence: item ? 0.9 : 0.8,
    source: 'knowledge',
    intent: item ? 'procedure_candidates' : 'procedure_candidates_generic'
  }, config),

  recovery: (item, config) => withDefaults({
    content: item
      ? (item.content?.recovery ? `**${item.title} Recovery:**\n\n${item.content.recovery}` : `**${item.title} Recovery:** Timelines vary - get in touch for specifics.`)
      : "Recovery timelines vary depending on what you're asking about. Which one would you like to know about?",
    confidence: item ? 0.9 : 0.8,
    source: 'knowledge',
    intent: item ? 'procedure_recovery' : 'procedure_recovery_generic'
  }, config),

  benefits: (item, config) => withDefaults({
    content: !item
      ? "Every option has its own specific benefits. Which one are you asking about?"
      : item.benefits && item.benefits.length > 0
        ? `**Benefits of ${item.title}:**\n${item.benefits.map(b => `* **${b.title}:** ${b.description}`).join('\n')}`
        : `**${item.title}** offers benefits tailored to your goals. Get in touch for specifics relevant to your situation.`,
    confidence: item ? 0.9 : 0.8,
    source: 'knowledge',
    intent: 'procedure_benefits'
  }, config),

  risks: (item, config) => withDefaults({
    content: !item
      ? "Risk varies depending on what you're asking about. Which one would you like to know the risks for?"
      : item.risks && item.risks.length > 0
        ? `**Potential Risks of ${item.title}:**\n${item.risks.map(r => `* ${r}`).join('\n')}\n\nPlease note this isn't a complete list - discuss all potential risks thoroughly before proceeding.`
        : `Every option carries some level of risk. For details specific to **${item.title}**, please get in touch.`,
    confidence: item ? 0.9 : 0.8,
    source: 'knowledge',
    intent: 'procedure_risks'
  }, config),

  intro: (item: CatalogItem, config) => withDefaults({
    content: item.content?.what
      ? `**${item.title}**\n\n${item.content.what}\n\nWhat specific aspect would you like to know more about?`
      : `**${item.title}**${item.subtitle ? ` - ${item.subtitle}` : ''}\n\nWhat specific aspect would you like to know more about?`,
    confidence: 0.9,
    source: 'knowledge',
    intent: 'procedure_intro'
  }, config)
}
