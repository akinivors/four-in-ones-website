// Assembles this project's ChatbotConfig from its own config files and
// creates the one chatEngine instance the widget uses. A module-scope const
// gives the same one-instance-per-process guarantee the old
// ModernAIEngine.getInstance() singleton did, for free, via normal ES module
// caching - and unlike a hardcoded static field, makes it trivial to build a
// second, differently-configured engine (e.g. for a from-scratch minimal-
// config smoke test) alongside this one.
import { ChatbotConfig } from '../core/types'
import { createChatEngine } from '../core/aiEngine'
import { PRIORITY_INTENTS, CTA_BUTTONS, SUGGESTIONS } from './siteConfig'
import { faqData, faqScoreBoosts, faqShortAbbreviations, faqCategorySuggestions } from './faqConfig'
import { catalog } from './catalogAdapter'
import { concernIntercepts, disambiguationGuards } from './pipelineConfig'
import { catalogResponses } from './catalogResponses'
import { detectQuestionType } from './questionTypeOverride'
import { extraVocabularyWords } from './vocabularyConfig'

export const chatbotConfig: ChatbotConfig = {
  priorityIntents: PRIORITY_INTENTS,

  faq: {
    items: faqData,
    scoreBoosts: faqScoreBoosts,
    shortAbbreviations: faqShortAbbreviations,
    categorySuggestions: faqCategorySuggestions,
    ctaButton: CTA_BUTTONS.faq
  },

  catalog,
  catalogResponses,
  vocabulary: { extraWords: extraVocabularyWords },
  // Verbatim original REPRESENTATIVE_PROCEDURES display strings - deliberately
  // not derived from catalog titles (which are more formal, e.g. "Rhinoplasty
  // (Nose Job)") to keep these suggestion chips reading exactly as before.
  clarifyingExampleLabels: ['Rhinoplasty', 'Hair Transplant', 'Gastric Sleeve', 'Dental'],

  detectQuestionType,

  pipeline: {
    concernIntercepts,
    disambiguationGuards
  },

  // The seven fallback-stage overrides below are this project's actual, real
  // copy, ported verbatim from the engine's original hardcoded responses -
  // without these, the engine would silently fall back to core's bland
  // defaults.ts placeholders (caught immediately by the regression harness:
  // every bare-greeting/off-topic/frustrated/fallback-general profile turned
  // up with generic text and no suggestions/CTA).
  botIdentity: {
    response: {
      content: "I'm an AI-powered assistant, not a human - but I'm well-equipped to help with detailed questions about our procedures, packages, and the patient journey! If you'd rather speak with a real person on our team, I can connect you with a patient coordinator.",
      suggestions: ["What procedures do you offer?", "Tell me about packages", "Book a consultation"],
      ctaButton: CTA_BUTTONS.consultation,
      confidence: 0.9,
      source: 'ai',
      intent: 'bot_identity'
    }
  },

  bareGreeting: {
    response: {
      content: "Hi there! How can I help you today? Feel free to ask about procedures, costs, recovery times, or anything else about your medical journey.",
      suggestions: SUGGESTIONS.initial,
      ctaButton: CTA_BUTTONS.consultation,
      confidence: 0.9,
      source: 'ai',
      intent: 'bare_greeting'
    }
  },

  repeatedQuery: {
    response: {
      content: "I notice you've asked this question before. Would you like to speak with a specialist who can provide more detailed, personalized information? They can address your specific concerns in depth.",
      suggestions: ["Schedule consultation", "Ask different question", "Speak to coordinator", "View all FAQs"],
      ctaButton: CTA_BUTTONS.consultation,
      confidence: 0.95,
      source: 'ai',
      intent: 'repeated_query_escalation'
    }
  },

  nonEnglish: {
    response: {
      content: "It looks like you might be writing in a different language. I understand English best, but our patient care team can help you in multiple languages! Feel free to reach out on WhatsApp, or continue chatting here in English.",
      suggestions: ["What procedures do you offer?", "Tell me about packages"],
      ctaButton: CTA_BUTTONS.whatsapp,
      confidence: 0.3,
      source: 'fallback',
      intent: 'non_english_redirect'
    }
  },

  frustrated: {
    response: {
      content: "I'm sorry this hasn't been helpful. Let me connect you directly with a member of our patient care team who can give you personal, one-on-one help.",
      suggestions: ["Book a consultation", "What procedures do you offer?"],
      ctaButton: CTA_BUTTONS.consultation,
      confidence: 0.9,
      source: 'ai',
      intent: 'frustrated_visitor'
    }
  },

  offTopic: {
    response: {
      content: "That's a bit outside what I can help with! I'm specifically here for questions about our medical tourism services - procedures, costs, travel, and recovery. Is there something about your medical journey I can help you with?",
      suggestions: SUGGESTIONS.initial,
      ctaButton: CTA_BUTTONS.consultation,
      confidence: 0.3,
      source: 'fallback',
      intent: 'off_topic'
    }
  },

  genericFallback: {
    response: {
      content: "I can help you with detailed information about our medical procedures, package inclusions, costs, recovery times, or any aspect of medical tourism in Turkey. What would you like to know?",
      suggestions: SUGGESTIONS.initial,
      ctaButton: CTA_BUTTONS.procedures,
      confidence: 0.1,
      source: 'fallback',
      intent: 'fallback_general'
    }
  },

  defaultCta: CTA_BUTTONS.consultation,
  defaultSuggestions: SUGGESTIONS.initial,
  catalogCta: CTA_BUTTONS.procedures,
  procedureContextFreshnessWindow: 2,

  onInteraction: async entry => {
    await fetch('/api/log-chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(entry)
    })
  }
}

export const chatEngine = createChatEngine(chatbotConfig)
