// This project's concern-intercept and disambiguation-guard rules, ported
// verbatim from the engine's original hardcoded isEmotionalConcernQuestion/
// isSafetyQualityQuestion/isHotelAccommodationQuestion/isMedicalTechnologyQuestion
// methods into QueryRule data. concernIntercepts run after procedure/question-
// type dispatch (trust/emotion signals should win even over a plausible FAQ
// match); disambiguationGuards run after FAQ scoring, before the fallback.
import { QueryRule } from '../core/types'
import { CTA_BUTTONS } from './siteConfig'

export const concernIntercepts: QueryRule[] = [
  {
    name: 'emotional-concern',
    matches: query => {
      const concernWords = ['nervous', 'worried', 'worry', 'anxious', 'anxiety', 'scared', 'afraid', 'fear',
        'fearful', 'concern', 'concerned', 'trust', 'trustworthy', 'reliable', 'skeptical', 'hesitant',
        'unsure', 'doubt', 'doubts']
      const aloneWords = ['alone', 'by myself', 'solo']
      const trustPhrases = ['can i trust', 'how do i know', 'are you legitimate', 'are you real',
        'is this real', 'is this legitimate']
      const hasConcernWord = concernWords.some(w => query.includes(w))
      const hasAloneWord = aloneWords.some(w => query.includes(w))
      const hasTrustPhrase = trustPhrases.some(p => query.includes(p))
      return hasConcernWord || (hasAloneWord && query.includes('travel')) || hasTrustPhrase
    },
    respond: () => ({
      content: "Your safety and peace of mind are our top priorities. We understand that medical tourism can feel overwhelming, especially when traveling alone. You'll have 24/7 support from our patient coordinators, VIP airport transfers, and a personal assistant throughout your stay. We work exclusively with JCI-accredited hospitals and internationally trained, board-certified surgeons. Thousands of international patients trust us each year, and we're here to support you every step of the way.",
      suggestions: ['24/7 support details', 'See patient stories', 'Hospital certifications', 'Talk to coordinator'],
      ctaButton: CTA_BUTTONS.consultation,
      confidence: 0.95,
      source: 'ai',
      intent: 'safety_quality'
    })
  },
  {
    name: 'safety-quality-concern',
    matches: query => {
      // Informational questions should go to FAQ, not this concern intercept.
      const informationalPhrases = ['what is', 'what are', 'tell me about', 'what kind', 'what type', 'explain', 'describe']
      if (informationalPhrases.some(p => query.includes(p))) return false

      const safetyWords = ['safe', 'safety']
      const riskWords = ['risk', 'risks', 'danger', 'dangers']
      const concernWords = ['nervous', 'worried', 'concern', 'concerned', 'trust', 'reliable', 'reputation', 'skeptical', 'hesitant']
      const hospitalWords = ['hospital', 'hospitals', 'facility', 'facilities', 'clinic', 'clinics']
      const surgeonWords = ['surgeon', 'surgeons', 'doctor', 'doctors']
      // 'good'/'great'/'best' only ever checked *together with* a surgeon/
      // doctor word, so this stays narrow - it won't fire on an unrelated
      // "good" elsewhere in a message.
      const experienceWords = ['experienced', 'qualified', 'qualifications', 'expert', 'expertise', 'credentials', 'good', 'great', 'best']
      const generalContext = ['turkey', 'turkish', 'abroad', 'country', 'overseas']

      const hasSafetyWord = safetyWords.some(w => query.includes(w))
      const hasRiskWord = riskWords.some(w => query.includes(w))
      const hasConcernWord = concernWords.some(w => query.includes(w))
      const hasHospitalWord = hospitalWords.some(w => query.includes(w))
      const hasSurgeonWord = surgeonWords.some(w => query.includes(w))
      const hasExperienceWord = experienceWords.some(w => query.includes(w))
      const hasGeneralContext = generalContext.some(w => query.includes(w))

      return hasSafetyWord || hasConcernWord || (hasSafetyWord && hasHospitalWord) ||
        (hasSurgeonWord && hasExperienceWord) || (hasRiskWord && hasGeneralContext)
    },
    respond: () => ({
      content: 'Your safety is our top priority. We work exclusively with JCI-accredited hospitals and internationally trained, board-certified surgeons. All facilities meet the highest international standards for safety and quality. Our partner hospitals have multiple certifications including JCI (Joint Commission International), ISO standards, and Turkish Ministry of Health accreditation, ensuring world-class medical care.',
      suggestions: ['What is JCI accreditation?', 'Surgeon credentials', 'See success rates', 'Book consultation'],
      ctaButton: CTA_BUTTONS.consultation,
      confidence: 0.9,
      source: 'ai',
      intent: 'safety_quality'
    })
  }
]

export const disambiguationGuards: QueryRule[] = [
  {
    name: 'hotel-accommodation',
    matches: query => {
      const hotelWords = ['hotel', 'hotels', 'accommodation', 'room', 'lodging']
      const choiceWords = ['choose', 'select', 'pick', 'options', 'choice', 'assigned', 'pre-assigned',
        'which', 'where', 'what kind', 'kind of', 'type of']
      const questionWords = ['can i', 'do i', 'how i', 'how will i', 'how do i', 'will i', 'am i able',
        'is it possible', 'get any', 'get to']
      const generalInquiry = ['about', 'know about', 'tell me about', 'wanna know', 'want to know', 'information about']

      const hasHotelWord = hotelWords.some(w => query.includes(w))
      const hasChoiceWord = choiceWords.some(w => query.includes(w))
      const hasQuestionContext = questionWords.some(w => query.includes(w)) ||
        query.includes('curious') || query.includes('question') || query.includes('what kind') || query.includes('are they')
      const hasGeneralInquiry = generalInquiry.some(p => query.includes(p))

      return hasHotelWord && (hasChoiceWord || hasQuestionContext || hasGeneralInquiry)
    },
    respond: () => ({
      content: "Great question! You have options with our accommodation. We work with carefully selected 4-5 star hotels that are recovery-friendly and close to medical facilities. While we pre-select the best options based on your procedure and needs, we're happy to discuss preferences and can often accommodate specific requests. Our patient coordinators will work with you to ensure you're comfortable with your accommodation choice.",
      suggestions: ["What's included?", 'Hotel amenities', 'How long do I stay?', 'Talk to coordinator'],
      ctaButton: CTA_BUTTONS.consultation,
      confidence: 0.9,
      source: 'ai',
      intent: 'hotel_accommodation'
    })
  },
  {
    name: 'medical-technology',
    matches: query => {
      const techWords = ['da vinci', 'davinci', 'robot', 'robotic', 'technology', 'advanced tech', 'hi-tech']
      const questionWords = ['what is', 'tell me about', 'do you use', 'is it', 'how does']
      return techWords.some(w => query.includes(w)) && questionWords.some(w => query.includes(w))
    },
    respond: () => ({
      content: 'Da Vinci Robotic Surgery represents the cutting edge of minimally invasive surgical technology. This advanced robotic system allows our surgeons to perform complex procedures with enhanced precision, smaller incisions, reduced scarring, and faster recovery times. We use da Vinci technology for various procedures including gynecological surgeries, urological procedures, and certain gastrointestinal operations. The system provides 3D high-definition vision and instruments that move like a human hand but with greater range of motion and tremor elimination.',
      suggestions: ['Which procedures use it?', 'Benefits vs traditional?', 'Recovery advantages', 'Book consultation'],
      ctaButton: CTA_BUTTONS.consultation,
      confidence: 0.9,
      source: 'ai',
      intent: 'medical_technology'
    })
  }
]
