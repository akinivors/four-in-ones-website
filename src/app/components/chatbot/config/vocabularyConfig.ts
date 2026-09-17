// This project's extra typo-correction vocabulary: generic action/category
// words that aren't catalog item names but are common enough (and important
// enough to get right) to include alongside the catalog-derived terms the
// engine builds automatically from config.catalog. Ported verbatim from the
// original hardcoded EXTRA_VOCABULARY_WORDS list.
export const extraVocabularyWords = [
  'cost', 'costs', 'price', 'prices', 'pricing', 'expensive', 'cheap', 'cheaper', 'affordable',
  'recovery', 'healing', 'aftercare',
  'safe', 'safety', 'risk', 'risks', 'danger', 'dangers',
  'candidate', 'candidates', 'eligible', 'eligibility', 'suitable',
  // NOTE: 'qualify' was here but is edit-distance 1 from 'quality' (a distinct,
  // important word - hospital/surgeon quality) and got "corrected" away from it
  // in testing. 'eligible'/'eligibility'/'candidate' already cover this meaning.
  'benefit', 'benefits', 'advantage', 'advantages',
  'process', 'procedure', 'procedures', 'treatment', 'treatments', 'consultation',
  'package', 'packages', 'hotel', 'hotels', 'accommodation',
  'flight', 'flights', 'airfare', 'insurance',
  'surgeon', 'surgeons', 'hospital', 'hospitals', 'doctor', 'doctors',
  'scar', 'scars', 'scarring', 'pain', 'painful', 'anesthesia',
  'save', 'savings', 'saving', 'money',
  'transplant', 'transplantation', 'augmentation', 'reduction',
]
