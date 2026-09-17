// This project's actual detectQuestionType logic, ported verbatim from the
// engine's original hardcoded method into a ChatbotConfig.detectQuestionType
// full-override function. Kept separate from the generic, word-list-driven
// core/questionType.ts default: this project's real classification has
// special-case nuance (a weight-loss "how much" resolving to 'benefits' not
// 'cost', general-safety-context exclusions, stay-duration vs. recovery-
// timeline disambiguation...) that would need a much bigger generic rules
// engine to express as plain config data - see the comment on
// QuestionTypeWordLists in types.ts for why that trade wasn't worth making
// for logic that may not even recur in a future project.
import { ChatContext, QuestionType } from '../core/types'

export function detectQuestionType(query: string, _context: ChatContext): QuestionType {
  const lowerQuery = query.toLowerCase()

  const isConsultationTimelineQ = (lowerQuery.includes('consultation') && lowerQuery.includes('surgery')) &&
                                   (lowerQuery.includes('how long') || lowerQuery.includes('timeline') ||
                                    lowerQuery.includes('time from') || lowerQuery.includes('from'))
  if (isConsultationTimelineQ) return 'intro'

  const isWeightLossQuestion = (lowerQuery.includes('how much') || lowerQuery.includes('how many')) &&
                                (lowerQuery.includes('weight') || lowerQuery.includes('pounds') ||
                                 lowerQuery.includes('kilos') || lowerQuery.includes('lose'))

  if (isWeightLossQuestion) {
    return 'benefits'
  }

  const costKeywords = ['cost', 'price', 'expensive', 'cheap', 'cheaper', 'affordable', 'how much', 'bucks', 'dolla']
  if (costKeywords.some(keyword => lowerQuery.includes(keyword))) return 'cost'

  const candidateKeywords = ['candidate', 'eligible', 'suitable', 'good for', 'right for me', 'qualify', 'eligibility', 'requirements', 'too old', 'too young', 'minimum age', 'maximum age', 'age limit']
  const candidateConditions = ['diabetes', 'diabetic', 'pregnant', 'pregnancy', 'breastfeeding', 'heart condition', 'blood pressure', 'medication']

  const hasEligibilityPhrasing = lowerQuery.includes('can i') || lowerQuery.includes('can someone') ||
                                  lowerQuery.includes('am i able') || lowerQuery.includes('is someone')
  const hasMedicalCondition = candidateConditions.some(cond => lowerQuery.includes(cond)) ||
                              lowerQuery.includes('if i have') || lowerQuery.includes('if i\'m') ||
                              (lowerQuery.includes('with') && candidateConditions.some(cond => lowerQuery.includes(cond)))
  // A condition mentioned alongside "surgery"/"procedure"/"operation" also
  // counts even without exact "can i" phrasing - non-native English often
  // reverses the word order ("i can do this surgery or not, i have
  // diabetes" instead of "can i have this surgery if I have diabetes").
  const hasSurgeryMention = lowerQuery.includes('surgery') || lowerQuery.includes('procedure') || lowerQuery.includes('operation')
  const isConditionEligibilityQuestion = hasMedicalCondition && (hasEligibilityPhrasing || hasSurgeryMention)

  if (candidateKeywords.some(keyword => lowerQuery.includes(keyword)) || isConditionEligibilityQuestion) return 'candidates'

  const benefitKeywords = ['benefit', 'benefits', 'advantage', 'advantages', 'pros', 'why choose', 'why should i choose', 'why would i choose', 'natural', 'look natural']
  const isNaturalResultsQuestion = (lowerQuery.includes('natural') || lowerQuery.includes('look')) &&
                                    (lowerQuery.includes('will') || lowerQuery.includes('look') || lowerQuery.includes('appear'))
  if (benefitKeywords.some(keyword => lowerQuery.includes(keyword)) || isNaturalResultsQuestion) return 'benefits'

  // 'scar' is deliberately not in this list as a bare substring check: it would match
  // inside words like "scared", misrouting emotional statements ("I'm scared to travel
  // alone") to a surgical-risk disclaimer. \bscar\b below catches "a scar" / "scar" on
  // its own without that false positive.
  // NOTE: bare 'cons' (as in "pros and cons") used to be here as a bare
  // substring check - it matches inside "consultation", "consider",
  // "construction", "consequence", or literally any word starting with
  // "cons", which is exactly as dangerous as it sounds (a pasted Lorem
  // Ipsum block routed to the risks answer via "consectetur"). 'risk'/
  // 'risks'/'danger'/'side effect' already cover the intended meaning.
  const riskKeywords = ['risk', 'risks', 'danger', 'dangers', 'side effect', 'side effects', 'scars', 'scarring']
  // Excludes "scar removal"/"scar revision" specifically - those name an
  // actual catalog procedure (Scar Removal), so "tell me about scar
  // removal" was being misrouted to a generic risk disclaimer instead of
  // ever reaching that procedure's own intro. "will it leave a scar" / "is
  // there a scar" (the case this check exists for) don't use that adjacent
  // phrasing, so they're unaffected.
  const hasBareScarWord = /\bscar\b/.test(lowerQuery) && !/\bscar (removal|revision)\b/.test(lowerQuery)
  const isPostReturnComplication = (lowerQuery.includes('complication') || lowerQuery.includes('complications')) &&
                                    (lowerQuery.includes('at home') || lowerQuery.includes('after i return') ||
                                     lowerQuery.includes('back home') || lowerQuery.includes('when i get home'))

  const hasGeneralSafetyContext = lowerQuery.includes('turkey') || lowerQuery.includes('turkish') ||
                                   lowerQuery.includes('hospital') || lowerQuery.includes('hospitals') ||
                                   lowerQuery.includes('country') || lowerQuery.includes('abroad')

  if (!isPostReturnComplication && !hasGeneralSafetyContext && (riskKeywords.some(keyword => lowerQuery.includes(keyword)) || hasBareScarWord)) return 'risks'
  if (!isPostReturnComplication && !hasGeneralSafetyContext && (lowerQuery.includes('complication') || lowerQuery.includes('complications'))) return 'risks'

  const hasSafe = lowerQuery.includes('safe') || lowerQuery.includes('safety')
  const isGeneralSafetyQuestion = lowerQuery.includes('how safe') || lowerQuery.includes('is it safe') ||
                                   lowerQuery.includes('is this safe') || lowerQuery.includes('is surgery safe') ||
                                   (lowerQuery.includes('turkey') || lowerQuery.includes('turkish') ||
                                    lowerQuery.includes('hospital') || lowerQuery.includes('hospitals') ||
                                    lowerQuery.includes('country') || lowerQuery.includes('abroad'))

  if (hasSafe && !isGeneralSafetyQuestion) {
    return 'risks'
  }

  const isStayDurationQuestion = (lowerQuery.includes('how long') && lowerQuery.includes('stay')) ||
                                  (lowerQuery.includes('how many days') && lowerQuery.includes('stay'))
  const isConsultationTimelineQuestion = (lowerQuery.includes('consultation') && lowerQuery.includes('surgery')) &&
                                         (lowerQuery.includes('how long') || lowerQuery.includes('timeline') || lowerQuery.includes('time from'))

  if (!isStayDurationQuestion && !isConsultationTimelineQuestion) {
    const recoveryKeywords = ['recovery', 'healing', 'aftercare']
    const hasTimingWord = lowerQuery.includes('when can i') || lowerQuery.includes('how soon') ||
                          lowerQuery.includes('how long before') || lowerQuery.includes('can i')
    const hasActivityWord = lowerQuery.includes('fly') || lowerQuery.includes('travel') ||
                            lowerQuery.includes('work') || lowerQuery.includes('exercise') ||
                            lowerQuery.includes('drive') || lowerQuery.includes('return to')
    const hasAfterSurgery = lowerQuery.includes('after surgery') || lowerQuery.includes('after the surgery') ||
                            lowerQuery.includes('after procedure') || lowerQuery.includes('after')

    const temporalRecovery = hasTimingWord && hasActivityWord && hasAfterSurgery

    const isResultsTimingQuestion = (lowerQuery.includes('when will') || lowerQuery.includes('when do') ||
                                     lowerQuery.includes('how long until') || lowerQuery.includes('how soon')) &&
                                    (lowerQuery.includes('see results') || lowerQuery.includes('see the results') ||
                                     lowerQuery.includes('notice results') || lowerQuery.includes('results'))

    const recoverySymptoms = ['swelling', 'bruising', 'pain', 'painful', 'hurt', 'discomfort', 'soreness', 'numbness']
    const symptomActions = ['go down', 'go away', 'subside', 'decrease', 'reduce', 'disappear', 'heal']
    // Timing ("when will the swelling go down") and severity ("how bad is
    // the pain", "is it very painful") are both common ways to ask about a
    // symptom - only checking for timing missed plain severity questions.
    const symptomSeverityWords = ['how much', 'how bad', 'how big', 'how severe', 'very painful', 'is it painful', 'will it hurt', 'will it be painful']
    const hasSymptom = recoverySymptoms.some(symptom => lowerQuery.includes(symptom))
    const hasSymptomAction = symptomActions.some(action => lowerQuery.includes(action))
    const hasSymptomSeverity = symptomSeverityWords.some(phrase => lowerQuery.includes(phrase))
    const isSymptomRecoveryQuestion = hasSymptom && (hasSymptomAction || hasSymptomSeverity || lowerQuery.includes('when will') || lowerQuery.includes('how long'))

    if (recoveryKeywords.some(keyword => lowerQuery.includes(keyword)) || temporalRecovery || isResultsTimingQuestion || isSymptomRecoveryQuestion) {
      return 'recovery'
    }
  }

  const isAskingAboutProcedures = (lowerQuery.includes('what procedures') || lowerQuery.includes('which procedures')) &&
                                   (lowerQuery.includes('offer') || lowerQuery.includes('have') || lowerQuery.includes('available') || lowerQuery.includes('do you do'))

  const isHowDoesItWork = (lowerQuery.includes('how does') || lowerQuery.includes('how do')) &&
                          (lowerQuery.includes('work') || lowerQuery.includes('happen'))
  const isWhatHappens = lowerQuery.includes('what happens') &&
                        (lowerQuery.includes('surgery') || lowerQuery.includes('procedure') || lowerQuery.includes('day'))

  if (!isAskingAboutProcedures && (lowerQuery.includes('process') || lowerQuery.includes('procedure') || lowerQuery.includes('steps') || isHowDoesItWork || isWhatHappens)) {
    return 'process'
  }

  if (lowerQuery.includes('what is') || lowerQuery.includes('tell me about') || lowerQuery.includes('explain')) return 'intro'

  return 'intro'
}
