// Finds *close calls* in FAQ scoring, not just outright wrong answers -
// for every FAQ's own question (as a stand-in query), scores it against
// every other FAQ and reports any case where the runner-up is close enough
// to the winner that a slightly different phrasing could flip the result
// (the exact mechanism behind the two bugs already found and fixed: base
// score ties + an overly broad boost applying to both).
import { faqData } from '../src/lib/faqData'
import { STOPWORDS } from '../src/app/components/chatbot/core/queryAnalysis'
import { faqScoreBoosts, faqShortAbbreviations } from '../src/app/components/chatbot/config/faqConfig'
import { ChatContext } from '../src/app/components/chatbot/core/types'

function freshContext(): ChatContext {
  return { sessionId: 'audit', previousMessages: [], metadata: {}, conversationHistory: [], queryCount: 1 }
}

function scoreAll(normalizedQuery: string, context: ChatContext) {
  const queryWords = normalizedQuery.toLowerCase().split(' ').filter(w => w.length >= 3 && !STOPWORDS.has(w))
  for (const abbr of faqShortAbbreviations) {
    if (normalizedQuery.includes(abbr) && !queryWords.includes(abbr)) queryWords.push(abbr)
  }
  if (queryWords.length === 0) return []

  return faqData.map((faq, index) => {
    const questionLower = faq.question.toLowerCase()
    const answerLower = faq.answer.toLowerCase()
    let score = 0
    for (const word of queryWords) {
      if (questionLower.includes(word)) score++
      if (answerLower.includes(word)) score += 0.5
    }
    for (const boost of faqScoreBoosts) {
      if (boost.test(normalizedQuery, faq, { questionLower, answerLower, context, currentScore: score })) {
        score += boost.boost
      }
    }
    return { index, faq, score }
  }).sort((a, b) => b.score - a.score)
}

let closeCallCount = 0
faqData.forEach((sourceFaq, sourceIndex) => {
  const query = sourceFaq.question.toLowerCase().replace(/[?,!.]/g, '')
  const ranked = scoreAll(query, freshContext())
  if (ranked.length < 2) return

  const winner = ranked[0]
  const runnerUp = ranked[1]
  const gap = winner.score - runnerUp.score

  // A gap of 0 was the exact mechanism of the two already-fixed bugs. A gap
  // of ~1-2 is still worth a look: a small vocabulary difference in how a
  // real visitor phrases the same question could erase that margin.
  if (gap <= 2 && runnerUp.score > 0) {
    closeCallCount++
    const winnerIsSource = winner.index === sourceIndex
    console.log(`${winnerIsSource ? 'OK  ' : 'MISS'} source[${sourceIndex}] "${sourceFaq.question}"`)
    console.log(`     winner[${winner.index}] score=${winner.score.toFixed(1)}: "${winner.faq.question}"`)
    console.log(`     runnerUp[${runnerUp.index}] score=${runnerUp.score.toFixed(1)} (gap ${gap.toFixed(1)}): "${runnerUp.faq.question}"`)
  }
})
console.log(`\n${closeCallCount} close call(s) found (gap <= 2 between winner and runner-up).`)
