// Exhaustive customer-flow audit. Where test-chatbot-giant.ts checks "does
// item X resolve to itself" and audit-collisions.ts checks static data
// shape, this checks *conversational flows* a real customer would actually
// have: naming a procedure then asking a one-word follow-up for every
// question-type bucket (does the item stay attached within the freshness
// window?), clicking every clarifying-suggestion chip the bot itself offers
// (does it round-trip to the right answer?), and naming a procedure
// together with a priority-intent trigger phrase in the same breath (does
// the more specific, procedure-aware answer win where it should?).
import { chatEngine } from '../src/app/components/chatbot/config'
import { catalog } from '../src/app/components/chatbot/config/catalogAdapter'
import { PRIORITY_INTENTS } from '../src/app/components/chatbot/config/siteConfig'
import { ChatContext } from '../src/app/components/chatbot/core/types'

function freshContext(id: string): ChatContext {
  return { sessionId: `flow_${id}`, previousMessages: [], metadata: {}, conversationHistory: [], queryCount: 0 }
}

interface Issue { group: string; detail: string }
const issues: Issue[] = []
let totalChecks = 0

const GENERIC_INTENTS = new Set([
  'procedure_cost_generic', 'procedure_process_generic', 'procedure_candidates_generic',
  'procedure_recovery_generic', 'fallback_general', 'off_topic', 'bot_identity', 'frustrated_visitor'
])

// === A: item + one-word follow-up, for every bucket, for every item ===
async function checkFollowUpChains() {
  const followUps: Array<{ query: string; expectIntentPrefix: string | null }> = [
    { query: 'cost', expectIntentPrefix: 'procedure_cost' },
    { query: 'how much', expectIntentPrefix: 'procedure_cost' },
    { query: 'process', expectIntentPrefix: 'procedure_process' },
    { query: 'am i a good candidate', expectIntentPrefix: 'procedure_candidates' },
    { query: 'recovery time', expectIntentPrefix: 'procedure_recovery' },
    { query: 'what are the benefits', expectIntentPrefix: 'procedure_benefits' },
    { query: 'what are the risks', expectIntentPrefix: 'procedure_risks' },
    { query: 'tell me more', expectIntentPrefix: null }, // no bucket - just needs the item to stay attached (not verifiable via intent alone, skip strict check)
  ]

  for (const item of catalog) {
    for (const followUp of followUps) {
      totalChecks++
      const context = freshContext(`${item.slug}_${followUp.query}`)
      await chatEngine.generateResponse(`tell me about ${item.title}`, context)
      const response = await chatEngine.generateResponse(followUp.query, context)

      const stayedAttached = context.lastProcedure?.slug === item.slug
      if (!stayedAttached) {
        issues.push({
          group: 'followup-lost-item',
          detail: `"${item.title}" -> "${followUp.query}": lastProcedure became "${context.lastProcedure?.slug ?? 'none'}" (expected to stay "${item.slug}")`
        })
        continue
      }

      if (followUp.expectIntentPrefix && !response.intent?.startsWith(followUp.expectIntentPrefix)) {
        issues.push({
          group: 'followup-wrong-bucket',
          detail: `"${item.title}" -> "${followUp.query}": intent=${response.intent} (expected prefix "${followUp.expectIntentPrefix}") | content: ${response.content.slice(0, 90)}`
        })
      } else if (followUp.expectIntentPrefix && GENERIC_INTENTS.has(response.intent ?? '')) {
        issues.push({
          group: 'followup-fell-to-generic',
          detail: `"${item.title}" -> "${followUp.query}": intent=${response.intent} even though item was attached and content likely exists`
        })
      }
    }
  }
}

// === F: click every clarifying-suggestion chip the bot offers ===
async function checkClarifyingSuggestionRoundTrip() {
  const bucketQueries = [
    { bare: 'cost', expectPrefix: 'procedure_cost' },
    { bare: 'process', expectPrefix: 'procedure_process' },
    { bare: 'candidates', expectPrefix: 'procedure_candidates' },
    { bare: 'recovery', expectPrefix: 'procedure_recovery' },
    { bare: 'benefits', expectPrefix: 'procedure_benefits' },
    { bare: 'risks', expectPrefix: 'procedure_risks' }
  ]

  for (const bq of bucketQueries) {
    totalChecks++
    const context = freshContext(`clarify_${bq.bare}`)
    const generic = await chatEngine.generateResponse(bq.bare, context)

    if (!generic.intent?.endsWith('_generic')) {
      issues.push({ group: 'clarify-not-generic', detail: `bare "${bq.bare}" -> intent=${generic.intent} (expected a _generic bucket response with clarifying suggestions)` })
      continue
    }

    for (const suggestion of generic.suggestions) {
      totalChecks++
      const clickContext = freshContext(`clarify_click_${suggestion}`)
      const clicked = await chatEngine.generateResponse(suggestion, clickContext)
      if (!clicked.intent?.startsWith(bq.expectPrefix) || clicked.intent.endsWith('_generic')) {
        issues.push({
          group: 'clarify-suggestion-does-not-round-trip',
          detail: `bare "${bq.bare}" offered suggestion "${suggestion}" -> clicking it gives intent=${clicked.intent} (expected specific "${bq.expectPrefix}") | content: ${clicked.content.slice(0, 90)}`
        })
      }
    }
  }
}

// === D: procedure name + priority-intent trigger phrase in the same query ===
async function checkPriorityIntentVsProcedure() {
  // Intents whose patterns are broad/bare words most likely to appear
  // alongside a genuine procedure-specific question.
  const riskyIntents = ['cost_savings', 'view_procedures', 'safety_quality', 'medical_technology', 'booking_consultation']
  const sampleItems = catalog.filter((_, i) => i % 4 === 0) // every 4th item, keep the combinatorial space sane

  for (const intentName of riskyIntents) {
    const intent = PRIORITY_INTENTS.find(i => i.name === intentName)
    if (!intent) continue
    // Use the shortest pattern (most likely to appear incidentally inside
    // an unrelated sentence, and thus the highest collision risk).
    const shortestPattern = [...intent.patterns].sort((a, b) => a.length - b.length)[0]

    for (const item of sampleItems) {
      totalChecks++
      const query = `is ${item.title} ${shortestPattern}`
      const context = freshContext(`collide_${intentName}_${item.slug}`)
      const response = await chatEngine.generateResponse(query, context)

      // Not asserting a specific correct answer (genuinely ambiguous which
      // should win for some phrasings) - just flagging for manual review
      // when the priority intent hijacks a query that explicitly names a
      // procedure, since that's the pattern that caused a real, fixed bug
      // earlier (bare 'safe'/'safety' winning over procedure-specific risk
      // info) - worth a human's eyes on each one, not asserting pass/fail.
      if (response.intent === intentName) {
        issues.push({
          group: 'priority-intent-vs-procedure-name (review)',
          detail: `"${query}" -> intent=${intentName} (procedure "${item.title}" was named but the generic priority intent won) | content: ${response.content.slice(0, 90)}`
        })
      }
    }
  }
}

async function main() {
  console.log('Running exhaustive flow audit...\n')
  await checkFollowUpChains()
  await checkClarifyingSuggestionRoundTrip()
  await checkPriorityIntentVsProcedure()

  console.log(`Ran ${totalChecks} checks.\n`)

  const byGroup = new Map<string, Issue[]>()
  for (const issue of issues) {
    if (!byGroup.has(issue.group)) byGroup.set(issue.group, [])
    byGroup.get(issue.group)!.push(issue)
  }

  for (const [group, groupIssues] of byGroup) {
    console.log(`=== ${group} (${groupIssues.length}) ===`)
    for (const issue of groupIssues.slice(0, 50)) {
      console.log(`  ${issue.detail}`)
    }
    if (groupIssues.length > 50) console.log(`  ... and ${groupIssues.length - 50} more`)
    console.log('')
  }

  console.log(`${issues.length} total flagged item(s) across ${byGroup.size} group(s).`)
}

main()
