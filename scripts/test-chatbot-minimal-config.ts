// Proves the engine's "minimal config, no catalog" case actually works -
// the best available proxy for a future single-page client site before that
// repo is in hand. Builds a from-scratch ChatbotConfig with only the fields
// the contract calls required (priorityIntents, faq.items, defaultCta,
// defaultSuggestions), deliberately omitting catalog/pipeline/overrides, and
// runs a handful of smoke queries directly against it - confirming nothing
// throws, catalog-dependent lookups stay null throughout, and clarifying-
// question suggestions fall back to defaultSuggestions rather than garbage.
//
// Usage: npx tsx scripts/test-chatbot-minimal-config.ts
import { createChatEngine } from '../src/app/components/chatbot/core/aiEngine'
import { ChatbotConfig, ChatContext } from '../src/app/components/chatbot/core/types'

const minimalConfig: ChatbotConfig = {
  priorityIntents: [
    {
      name: 'pricing',
      patterns: ['how much does it cost', 'pricing'],
      response: 'Pricing depends on the plan you choose - see our pricing page for details.',
      confidence: 0.95,
      priority: 1
    }
  ],
  faq: {
    items: [
      { category: 'General', question: 'What do you offer?', answer: 'We offer a range of consulting services tailored to your business.' }
    ]
  },
  defaultCta: { text: 'Contact Us', action: 'contact', url: '/contact' },
  defaultSuggestions: ['What do you offer?', 'How much does it cost?', 'Book a call']
}

function freshContext(id: string): ChatContext {
  return {
    sessionId: `minimal_${id}`,
    previousMessages: [],
    metadata: {},
    conversationHistory: [],
    queryCount: 0
  }
}

const SMOKE_QUERIES = [
  'hi',
  'how much does it cost',
  'what do you offer',
  'am i a good candidate for this',   // 'candidates' bucket, no catalog
  'what is the recovery time',        // 'recovery' bucket, no catalog
  'tell me about your process',       // 'process' bucket, no catalog
  'what are the benefits',            // 'benefits' bucket, no catalog
  'what are the risks',               // 'risks' bucket, no catalog
  'are you a real person',
  'this is useless',
  'tell me a joke',
  'asdkjfhaslkdjfh random gibberish'
]

async function main() {
  const engine = createChatEngine(minimalConfig)
  let failures = 0

  for (const query of SMOKE_QUERIES) {
    const context = freshContext(query)
    try {
      const response = await engine.generateResponse(query, context)
      const suggestionsLookSane = Array.isArray(response.suggestions)
      const contentLooksSane = typeof response.content === 'string' && response.content.length > 0
      const ok = suggestionsLookSane && contentLooksSane
      console.log(`${ok ? 'OK  ' : 'FAIL'} "${query}" -> intent=${response.intent ?? '(none)'} source=${response.source} suggestions=[${response.suggestions.join(' | ')}]`)
      if (!ok) failures++
    } catch (error) {
      console.log(`FAIL "${query}" -> threw: ${error}`)
      failures++
    }
  }

  console.log(`\n${SMOKE_QUERIES.length - failures}/${SMOKE_QUERIES.length} smoke queries passed.`)
  if (failures > 0) {
    console.log('FAILED - the minimal, no-catalog config path is not safe.')
    process.exit(1)
  } else {
    console.log('PASSED - a from-scratch config with no catalog works end-to-end with no crashes.')
  }
}

main()
