// Generic default question-type classifier: plain word-list membership, no
// special-case guards. See the comment on QuestionTypeWordLists (types.ts)
// for why this stays simple - a project with more nuanced classification
// needs (this one included) supplies its own ChatbotConfig.detectQuestionType
// instead of trying to force that nuance through config data.
import { QuestionType, QuestionTypeWordLists } from './types'

export function detectQuestionType(query: string, words: QuestionTypeWordLists): QuestionType {
  const lowerQuery = query.toLowerCase()

  if (words.costWords.some(w => lowerQuery.includes(w))) return 'cost'

  const hasEligibilityCondition = words.eligibilityConditionWords.some(w => lowerQuery.includes(w))
  const hasEligibilityActivity = words.eligibilityActivityNouns.some(w => lowerQuery.includes(w))
  if (words.candidateWords.some(w => lowerQuery.includes(w)) || (hasEligibilityCondition && hasEligibilityActivity)) {
    return 'candidates'
  }

  if (words.benefitWords.some(w => lowerQuery.includes(w))) return 'benefits'

  const hasGeneralSafetyContext = words.generalSafetyContextWords.some(w => lowerQuery.includes(w))
  if (!hasGeneralSafetyContext && words.riskWords.some(w => lowerQuery.includes(w))) return 'risks'

  const hasRecoverySymptom = words.recoverySymptomWords.some(w => lowerQuery.includes(w))
  if (words.recoveryWords.some(w => lowerQuery.includes(w)) || hasRecoverySymptom) return 'recovery'

  if (words.processWords.some(w => lowerQuery.includes(w))) return 'process'

  return 'intro'
}

// Sensible, business-agnostic defaults for a project that doesn't override
// detectQuestionType entirely. The three engine-default-empty lists
// (eligibilityConditionWords, eligibilityActivityNouns, generalSafetyContextWords,
// recoverySymptomWords) stay empty here - they only make sense filled in with
// a specific business's own vocabulary (medical conditions, location names,
// physical symptoms), which a generic default can't guess at.
export const DEFAULT_QUESTION_TYPE_WORDS: QuestionTypeWordLists = {
  costWords: ['cost', 'price', 'expensive', 'cheap', 'cheaper', 'affordable', 'how much'],
  candidateWords: ['candidate', 'eligible', 'suitable', 'qualify', 'eligibility', 'requirements'],
  eligibilityConditionWords: [],
  eligibilityActivityNouns: [],
  benefitWords: ['benefit', 'benefits', 'advantage', 'advantages', 'pros', 'why choose'],
  riskWords: ['risk', 'risks', 'danger', 'dangers', 'side effect', 'side effects'],
  generalSafetyContextWords: [],
  recoveryWords: ['recovery', 'healing', 'aftercare'],
  recoverySymptomWords: [],
  processWords: ['process', 'procedure', 'steps']
}
