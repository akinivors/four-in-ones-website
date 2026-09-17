// This project's actual catalog-item response copy for the six question-type
// buckets plus the intro, ported verbatim from the engine's original
// generateCostResponse/generateProcessResponse/generateCandidatesResponse/
// generateRecoveryResponse/generateBenefitsResponse/generateRisksResponse/
// generateProcedureIntro methods into ChatbotConfig.catalogResponses
// overrides. See core/catalogDefaults.ts for the bland generic version this
// replaces.
import { CatalogItem, CatalogResponseGenerators, ChatbotConfig } from '../core/types'

function clarifyingSuggestions(config: ChatbotConfig, categoryWord: string): string[] {
  const labels = config.clarifyingExampleLabels ?? (config.catalog ?? []).slice(0, 4).map(i => i.title)
  return labels.map(label => `${label} ${categoryWord}`)
}

export const catalogResponses: CatalogResponseGenerators = {
  cost: (item: CatalogItem | null, config) => {
    if (!item) {
      return {
        content: "Pricing depends on the procedure and your specific needs — our packages are all-inclusive with no hidden costs. Which procedure would you like a cost estimate for?",
        suggestions: clarifyingSuggestions(config, 'cost'),
        ctaButton: config.defaultCta,
        confidence: 0.8,
        source: 'knowledge',
        intent: 'procedure_cost_generic'
      }
    }

    return {
      content: `For **${item.title}**, pricing is tailored to your specific needs. Our all-inclusive packages offer excellent value. To get a personalized, detailed quote with no obligation, please schedule a free consultation with our medical advisors.`,
      suggestions: [
        "What's included?",
        "Payment options?",
        "Get free quote",
        "See success stories"
      ],
      ctaButton: config.defaultCta,
      confidence: 0.9,
      source: 'knowledge',
      intent: 'procedure_cost'
    }
  },

  process: (item: CatalogItem | null, config) => {
    if (!item) {
      return {
        content: "The treatment process generally involves an initial consultation, personalized planning, the procedure itself, and comprehensive aftercare — but it varies by procedure. Which one are you asking about?",
        suggestions: clarifyingSuggestions(config, 'process'),
        ctaButton: config.catalogCta ?? config.defaultCta,
        confidence: 0.8,
        source: 'knowledge',
        intent: 'procedure_process_generic'
      }
    }

    const responseContent = item.content?.process
      ? `**${item.title} Process:**\n\n${item.content.process}`
      : `**${item.title} Process:** The journey typically involves an initial consultation, personalized planning, travel arrangements (if needed), the procedure performed by expert surgeons, and comprehensive recovery support. We ensure a smooth process from start to finish.`

    return {
      content: responseContent,
      suggestions: [
        `${item.title} recovery time`,
        "What are the risks?",
        "How long in Turkey?",
        "Book consultation"
      ],
      ctaButton: config.defaultCta,
      confidence: 0.9,
      source: 'knowledge',
      intent: 'procedure_process'
    }
  },

  candidates: (item: CatalogItem | null, config) => {
    if (!item) {
      return {
        content: "Suitability depends on many factors, including your health, goals, and medical history — and it varies by procedure. Which one are you asking about?",
        suggestions: clarifyingSuggestions(config, 'candidates'),
        ctaButton: config.defaultCta,
        confidence: 0.8,
        source: 'knowledge',
        intent: 'procedure_candidates_generic'
      }
    }

    const responseContent = item.content?.candidates
      ? `**${item.title} Candidates:**\n\n${item.content.candidates}`
      : `**${item.title} Candidates:** Suitability depends on various factors including your health, specific goals, and medical history. Ideal candidates generally have realistic expectations. A personalized evaluation during a free consultation is the best way to determine if this procedure is right for you.`

    return {
      content: responseContent,
      suggestions: [
        `${item.title} process`,
        "Success rates",
        "Recovery time",
        "Get evaluated now"
      ],
      ctaButton: config.defaultCta,
      confidence: 0.9,
      source: 'knowledge',
      intent: 'procedure_candidates'
    }
  },

  recovery: (item: CatalogItem | null, config) => {
    if (!item) {
      return {
        content: "Recovery times vary by procedure, but generally involve a period of rest, managing discomfort, and a gradual return to activities, with full aftercare support throughout. Which procedure are you asking about?",
        suggestions: clarifyingSuggestions(config, 'recovery'),
        ctaButton: config.defaultCta,
        confidence: 0.8,
        source: 'knowledge',
        intent: 'procedure_recovery_generic'
      }
    }

    const responseContent = item.content?.recovery
      ? `**${item.title} Recovery:**\n\n${item.content.recovery}`
      : `**${item.title} Recovery:** After your procedure, our team provides comprehensive aftercare instructions and support. Recovery times vary, but typically involve a period of rest, managing discomfort, and gradual return to activities. A consultation will provide a more specific timeline for you.`

    return {
      content: responseContent,
      suggestions: [
        "Aftercare support",
        "Travel & hotel details",
        `${item.title} cost`,
        "Book consultation"
      ],
      ctaButton: config.defaultCta,
      confidence: 0.9,
      source: 'knowledge',
      intent: 'procedure_recovery'
    }
  },

  benefits: (item: CatalogItem | null, config) => {
    let responseContent: string
    let responseSuggestions: string[]

    if (!item) {
      responseContent = "Every procedure has its own specific benefits tailored to patient goals. Which one are you asking about?"
      responseSuggestions = clarifyingSuggestions(config, 'benefits')
    } else if (item.benefits && item.benefits.length > 0) {
      const benefitsList = item.benefits.map(b => `* **${b.title}:** ${b.description}`).join('\n')
      responseContent = `**Benefits of ${item.title}:**\n${benefitsList}`
      responseSuggestions = [
        "What are the risks?",
        "See before & after",
        `${item.title} recovery`,
        "Book consultation"
      ]
    } else {
      responseContent = `**${item.title}** offers significant advantages tailored to patient goals. For specific benefits relevant to your situation, please schedule a consultation with our specialists.`
      responseSuggestions = ["What are the risks?", "View procedures", "See before & after", "Get consultation"]
    }

    return {
      content: responseContent,
      suggestions: responseSuggestions,
      ctaButton: config.defaultCta,
      confidence: 0.9,
      source: 'knowledge',
      intent: 'procedure_benefits'
    }
  },

  risks: (item: CatalogItem | null, config) => {
    let responseContent: string
    let responseSuggestions: string[]

    if (!item) {
      responseContent = "Every medical procedure carries some level of risk, and the specifics depend on which one. Which procedure would you like to know the risks for?"
      responseSuggestions = clarifyingSuggestions(config, 'risks')
    } else if (item.risks && item.risks.length > 0) {
      const risksList = item.risks.map(risk => `* ${risk}`).join('\n')
      responseContent = `**Potential Risks of ${item.title}:**\nLike any surgical procedure, there are potential risks. Common ones include:\n${risksList}\n\nPlease note this is not a complete list. It's crucial to discuss all potential risks thoroughly with your surgeon during a consultation.`
      responseSuggestions = [
        "How is safety ensured?",
        "Success rates",
        `${item.title} benefits`,
        "Talk to a surgeon"
      ]
    } else {
      responseContent = `Every medical procedure carries some level of risk. For detailed information specific to **${item.title}** and your health profile, please schedule a consultation with our medical team.`
      responseSuggestions = ["What are the benefits?", "Safety measures", "Success rates", "Talk to surgeon"]
    }

    return {
      content: responseContent,
      suggestions: responseSuggestions,
      ctaButton: config.defaultCta,
      confidence: 0.9,
      source: 'knowledge',
      intent: 'procedure_risks'
    }
  },

  intro: (item: CatalogItem, config) => {
    const introContent = item.content?.what
      ? `**${item.title}**\n\n${item.content.what}\n\nWhat specific aspect would you like to know more about?`
      : `**${item.title}** - ${item.subtitle ?? ''} Our experienced specialists use the latest techniques to ensure optimal outcomes with comprehensive care and support. What specific aspect would you like to know more about?`

    return {
      content: introContent,
      suggestions: [
        `How does ${item.title} work?`,
        "What are the benefits?",
        "Am I a good candidate?",
        "Get cost estimate"
      ],
      ctaButton: config.defaultCta,
      confidence: 0.9,
      source: 'knowledge',
      intent: 'procedure_intro'
    }
  }
}
