// This project's FAQ scoring config: every special-case boost that used to
// be an inline if-block inside checkFaqKnowledge, ported verbatim (same
// conditions, same boost amounts) as data instead of code. See
// core/faqScorer.ts for the generic algorithm this data plugs into.
import { faqData } from '@/lib/faqData'
import { servicesData, Service } from '@/lib/servicesData'
import { FaqScoreBoost, ChatContext } from '../core/types'

// Matches ChatbotConfig.procedureContextFreshnessWindow set in index.ts -
// duplicated here (rather than imported) because this is project-level
// config, not core: this project's own FAQ boosts are inherently coupled to
// its own definition of "still fresh," the same way they always were.
const PROCEDURE_CONTEXT_FRESHNESS_WINDOW = 2

function isProcedureContextFresh(context: ChatContext): boolean {
  if (!context.lastProcedure) return false
  return context.queryCount - context.lastProcedure.setAtQueryCount <= PROCEDURE_CONTEXT_FRESHNESS_WINDOW
}

export const faqScoreBoosts: FaqScoreBoost[] = [
  {
    name: 'jci',
    test: (q, _f, { questionLower, answerLower }) =>
      q.includes('jci') && (questionLower.includes('jci') || answerLower.includes('jci-accredited')),
    boost: 5
  },
  {
    name: 'how-long-stay',
    test: (q, _f, { questionLower }) =>
      q.includes('how long') && q.includes('stay') && questionLower.includes('how long') && questionLower.includes('stay'),
    boost: 5
  },
  {
    name: 'complication-home',
    test: (q, _f, { questionLower }) =>
      q.includes('complication') && q.includes('home') && questionLower.includes('complication') && questionLower.includes('home'),
    boost: 5
  },
  {
    name: 'payment',
    test: (q, _f, { questionLower }) => q.includes('payment') && questionLower.includes('payment'),
    boost: 5
  },
  {
    name: 'follow-up',
    test: (q, _f, { questionLower, answerLower }) =>
      (q.includes('follow-up') || q.includes('follow up')) &&
      (questionLower.includes('follow-up') || answerLower.includes('follow-up')),
    boost: 5
  },
  // Split from one if/else-if (mutually exclusive: the +3 branch only
  // applied when the +5 branch's inner condition was false) into two
  // mutually-exclusive boosts, since a single FaqScoreBoost has one fixed
  // boost amount.
  {
    name: 'aftercare-direct',
    test: (q, _f, { questionLower, answerLower }) =>
      q.includes('aftercare') && (questionLower.includes('aftercare') || answerLower.includes('aftercare')),
    boost: 5
  },
  {
    name: 'aftercare-stay-fallback',
    test: (q, _f, { questionLower, answerLower }) =>
      q.includes('aftercare') && !(questionLower.includes('aftercare') || answerLower.includes('aftercare')) &&
      q.includes('how long') && questionLower.includes('stay'),
    boost: 3
  },
  {
    name: 'surgeon-assignment',
    test: (q, _f, { questionLower }) => {
      const isSurgeonAssignmentQuestion = q.includes('who will') || q.includes('which surgeon') ||
        q.includes('my surgeon') || (q.includes('meet') && q.includes('surgeon'))
      // NOTE: a bare questionLower.includes('surgeon') fallback used to be
      // here too, but it's true for nearly every surgeon-related FAQ ("How
      // do you select your surgeons?" included) - since "surgeon" is often
      // the *only* surviving content word after stopword filtering (query
      // "who will be my surgeon" has no other non-stopword left), that bare
      // clause created a same-score tie against the actually-intended "Who
      // will be my surgeon?" FAQ, with array order picking the wrong one.
      return isSurgeonAssignmentQuestion &&
        (questionLower.includes('who will') || questionLower.includes('meet'))
    },
    boost: 5
  },
  {
    name: 'meet-before-surgery',
    test: (q, _f, { questionLower }) =>
      (q.includes('meet') || q.includes('see')) && q.includes('before') &&
      (questionLower.includes('meet') || questionLower.includes('consultation')),
    boost: 5
  },
  {
    name: 'anesthesia',
    test: (q, _f, { questionLower, answerLower }) =>
      (q.includes('anesthesia') || q.includes('anesthetic') || q.includes('sedation')) &&
      (questionLower.includes('anesthesia') || answerLower.includes('anesthesia')),
    boost: 5
  },
  {
    name: 'emergency-goes-wrong',
    test: (q, _f, { questionLower, answerLower }) =>
      (q.includes('something goes wrong') || q.includes('goes wrong') || q.includes('worst case')) &&
      (questionLower.includes('emergency') || questionLower.includes('complication') ||
       answerLower.includes('emergency') || answerLower.includes('protocols')),
    boost: 5
  },
  {
    name: 'consultation-timeline',
    test: (q, _f, { questionLower }) =>
      (q.includes('how long from') || q.includes('time from') || q.includes('timeline')) && q.includes('consultation') &&
      questionLower.includes('consultation') && questionLower.includes('surgery'),
    boost: 5
  },
  {
    name: 'language-translator',
    test: (q, _f, { questionLower, answerLower }) =>
      (q.includes('speak english') || q.includes('do you speak') || q.includes('language') ||
       q.includes('translator') || q.includes('translation') || q.includes('translate')) &&
      (questionLower.includes('english') || questionLower.includes('translator') ||
       questionLower.includes('language') || answerLower.includes('translation')),
    boost: 5
  },
  {
    name: 'payment-plan-installment',
    test: (q, _f, { questionLower, answerLower }) =>
      (q.includes('installment') || q.includes('installments') ||
       (q.includes('pay') && (q.includes('when') || q.includes('how'))) ||
       q.includes('payment plan') || q.includes('deposit') || q.includes('refund') || q.includes('cancel')) &&
      (questionLower.includes('pay') || questionLower.includes('installment') || questionLower.includes('payment') ||
       questionLower.includes('deposit') || questionLower.includes('refund') || questionLower.includes('cancel') ||
       answerLower.includes('payment') || answerLower.includes('deposit')),
    boost: 5
  },
  // Deliberately narrow, on top of the broad boost above: "when do I need to
  // pay" and "what payment methods do you accept" both satisfy that boost
  // equally (same query-level gate, same broad per-FAQ condition), and with
  // "pay" as the only surviving content word after stopword filtering, the
  // two FAQs tied on base score too - array order then picked the wrong one.
  // This adds a small extra nudge specifically for the "when...pay" timing
  // phrasing pairing, breaking the tie toward the FAQ actually about payment
  // *timing* rather than payment *methods*.
  {
    name: 'payment-timing',
    test: (q, _f, { questionLower }) =>
      q.includes('when') && q.includes('pay') && questionLower.includes('when') && questionLower.includes('pay'),
    boost: 3
  },
  {
    name: 'international-patient',
    test: (q, _f, { questionLower, answerLower }) =>
      (q.includes('international') || q.includes('foreign')) && q.includes('patient') &&
      (questionLower.includes('international') || answerLower.includes('international')),
    boost: 5
  },
  {
    name: 'airport-transfer',
    test: (q, _f, { questionLower, answerLower }) =>
      (q.includes('airport') || q.includes('pick me up') || q.includes('pickup') || q.includes('transfer')) &&
      (questionLower.includes('airport') || questionLower.includes('pick') ||
       answerLower.includes('airport') || answerLower.includes('transfer')),
    boost: 5
  },
  {
    name: 'companion-family',
    test: (q, _f, { questionLower, answerLower }) => {
      const hasBringOrTake = q.includes('bring') || q.includes('take')
      // Real visitors usually name a specific relation rather than the
      // generic word "companion" - "can I bring my husband with me".
      const hasRelationWord = ['companion', 'partner', 'friend', 'family', 'husband', 'wife', 'spouse',
        'mother', 'father', 'sister', 'brother', 'mom', 'dad'].some(w => q.includes(w))
      // "companion" only, not bare "bring" - a separate FAQ ("What should I
      // bring with me?", a packing-list question) also has "bring" in its
      // question, and that bare check was boosting it over this one.
      return hasBringOrTake && hasRelationWord && (questionLower.includes('companion') || answerLower.includes('companion'))
    },
    boost: 6
  },
  // Procedure-context boosts: only ever allowed to *tip the balance* between
  // otherwise-plausible matches, never manufacture one from nothing - hence
  // the info.currentScore > 0 guard on both. Without it, a content-free
  // message ("ok thanks") scores 0 against every FAQ on its own merits, but
  // the boost alone was enough to clear the match threshold into a
  // confidently wrong, unrelated answer.
  {
    name: 'procedure-context-title-mention',
    test: (_q, _f, { answerLower, context, currentScore }) => {
      if (!(currentScore > 0 && context.lastProcedure && isProcedureContextFresh(context))) return false
      const title = context.lastProcedure.title.toLowerCase()
      return answerLower.includes(title) || answerLower.includes(context.lastProcedure.slug)
    },
    boost: 3
  },
  {
    name: 'procedure-context-faq-relevance-keywords',
    test: (_q, faq, { answerLower, context, currentScore }) => {
      if (!(currentScore > 0 && context.lastProcedure && isProcedureContextFresh(context))) return false
      if (faq.category !== 'Procedures') return false
      const service = servicesData.find((s: Service) => s.slug === context.lastProcedure!.slug)
      return !!service?.faqRelevanceKeywords?.some(keyword => answerLower.includes(keyword))
    },
    boost: 5
  }
]

export const faqShortAbbreviations = ['jci', 'ivf', 'fue', 'dhi']

export const faqCategorySuggestions: Record<string, string[]> = {
  payments: ["What's included?", 'Get free quote', 'Currency accepted?', 'Book consultation'],
  travel: ['Visa requirements?', 'What to bring?', 'Airport pickup?', 'Book consultation'],
  process: ['Recovery timeline', 'How long in Turkey?', 'Surgeon qualifications', 'Get started'],
  aftercare: ['Follow-up care', 'Travel after surgery?', 'Complication support', 'Talk to doctor'],
  procedures: ['View all procedures', 'Hair transplant', 'Gastric sleeve', 'Get evaluated']
  // 'general' intentionally omitted - handled by defaultSuggestions in index.ts
}

export { faqData }
