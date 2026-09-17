// Stress-tests a single long conversation (40+ turns, mixing procedures,
// FAQs, off-topic, repeats) for state-accumulation bugs: does
// conversationHistory growing large affect matching, does the repeated-
// query detector still work deep into a conversation, does the freshness
// window still behave correctly after many turns, does anything throw.
import { chatEngine } from '../src/app/components/chatbot/config'
import { ChatContext } from '../src/app/components/chatbot/core/types'

const TURNS = [
  'hi', 'tell me about rhinoplasty', 'how much does it cost', 'what are the risks',
  'tell me about gastric sleeve', 'am i a good candidate', 'recovery time',
  'what payment methods do you accept', 'can i pay in installments',
  'tell me a joke', 'are you a real person', 'this is useless',
  'tell me about hair transplant', 'how does it work', 'benefits',
  'who will be my surgeon', 'can i meet my surgeon',
  'what kind of hotels do you use', 'da vinci robot',
  'tell me about facelift', 'what are the risks', 'what are the risks', 'what are the risks', // repeated 3x
  'is it safe', 'what is jci accreditation',
  'tell me about breast augmentation', 'recovery', 'cost', 'benefits', 'process', 'candidates',
  "i'm nervous about traveling alone", 'can i bring my husband',
  'tell me about veneers', 'how long do they last',
  'what procedures do you offer', 'book a consultation',
  'tell me about ivf', 'success rates',
  'thank you', 'bye'
]

async function main() {
  const context: ChatContext = {
    sessionId: 'long_stress_test',
    previousMessages: [],
    metadata: {},
    conversationHistory: [],
    queryCount: 0
  }

  let errors = 0
  for (let i = 0; i < TURNS.length; i++) {
    try {
      const response = await chatEngine.generateResponse(TURNS[i], context)
      const ok = typeof response.content === 'string' && response.content.length > 0 &&
        Array.isArray(response.suggestions) && typeof response.confidence === 'number'
      if (!ok) {
        errors++
        console.log(`FAIL turn ${i} "${TURNS[i]}": malformed response`)
      }
      if (i % 10 === 0 || i === TURNS.length - 1) {
        console.log(`turn ${i} "${TURNS[i]}" -> intent=${response.intent} queryCount=${context.queryCount} historyLen=${context.conversationHistory.length} lastProcedure=${context.lastProcedure?.slug ?? 'none'}`)
      }
    } catch (error) {
      errors++
      console.log(`FAIL turn ${i} "${TURNS[i]}": threw ${error}`)
    }
  }

  console.log(`\n${TURNS.length - errors}/${TURNS.length} turns succeeded.`)
  console.log(`Final queryCount: ${context.queryCount} (expected ${TURNS.length})`)
  console.log(`Final conversationHistory length: ${context.conversationHistory.length}`)
}

main()
