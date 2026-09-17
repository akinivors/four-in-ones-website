// Two more customer-realistic angles: (1) does a pronoun follow-up ("is
// this safe", "will this hurt") correctly resolve against whichever
// procedure was just named, for every catalog item - not just the couple
// of patterns spot-checked earlier; (2) does a realistic single-character
// typo in every procedure's title still find the right item, the way real
// customers actually mistype (missing letter, doubled letter, adjacent-key
// swap) rather than the couple of hand-picked typos tested so far.
import { chatEngine } from '../src/app/components/chatbot/config'
import { catalog } from '../src/app/components/chatbot/config/catalogAdapter'
import { ChatContext } from '../src/app/components/chatbot/core/types'

function freshContext(id: string): ChatContext {
  return { sessionId: `typo_${id}`, previousMessages: [], metadata: {}, conversationHistory: [], queryCount: 0 }
}

interface Issue { group: string; detail: string }
const issues: Issue[] = []
let totalChecks = 0

// === Pronoun follow-ups, every item ===
async function checkPronounFollowUps() {
  const pronounQueries = ['is this safe', 'will this hurt', 'does this leave scars', 'is this painful']
  for (const item of catalog) {
    for (const query of pronounQueries) {
      totalChecks++
      const context = freshContext(`${item.slug}_${query}`)
      await chatEngine.generateResponse(`tell me about ${item.title}`, context)
      await chatEngine.generateResponse(query, context)
      if (context.lastProcedure?.slug !== item.slug) {
        issues.push({ group: 'pronoun-followup-lost-item', detail: `"${item.title}" -> "${query}": lastProcedure became "${context.lastProcedure?.slug ?? 'none'}"` })
      }
    }
  }
}

// === Realistic single-typo variants of every item's title, main word ===
function makeTypoVariants(word: string): string[] {
  if (word.length < 4) return []
  const variants: string[] = []
  // missing letter (deletion)
  variants.push(word.slice(0, -1))
  // doubled letter (common fat-finger typo) at the midpoint
  const mid = Math.floor(word.length / 2)
  variants.push(word.slice(0, mid) + word[mid] + word.slice(mid))
  // adjacent letter transposition (swap two middle letters)
  if (word.length >= 5) {
    const chars = word.split('')
    ;[chars[mid], chars[mid + 1]] = [chars[mid + 1], chars[mid]]
    variants.push(chars.join(''))
  }
  return variants
}

async function checkTypoVariants() {
  for (const item of catalog) {
    // Typo one word *within* a real, independently-matchable phrase (a
    // search keyword if one exists, else the full title) rather than an
    // isolated single word - "Transplant" alone was never a valid search
    // term on its own (the real keyword is "hair transplant"), so typo-ing
    // just that word and dropping the rest isn't a realistic customer input
    // and isn't testing typo-correction at all, just testing whether a
    // fragment nobody would type resolves (it doesn't, correctly-spelled or
    // not - confirmed separately). Keeping the rest of the real phrase intact
    // and typo-ing one word inside it is what an actual mistyped customer
    // query looks like.
    const basePhrase = (item.searchKeywords?.[0] ?? item.title.replace(/[()]/g, '')).toLowerCase()
    const words = basePhrase.split(' ').filter(w => /^[a-z]+$/.test(w))
    const longestWord = [...words].sort((a, b) => b.length - a.length)[0]
    if (!longestWord || longestWord.length < 6) continue

    for (const typo of makeTypoVariants(longestWord)) {
      totalChecks++
      const typoedPhrase = basePhrase.replace(longestWord, typo)
      const query = `tell me about ${typoedPhrase}`
      const context = freshContext(`${item.slug}_typo_${typo}`)
      const response = await chatEngine.generateResponse(query, context)
      if (context.lastProcedure?.slug !== item.slug) {
        issues.push({
          group: 'typo-not-corrected',
          detail: `"${basePhrase}" -> typo "${typoedPhrase}": resolved to "${context.lastProcedure?.slug ?? 'none'}" (expected "${item.slug}") | intent=${response.intent}`
        })
      }
    }
  }
}

// === Every CTA button used anywhere has a sane, non-empty url/text ===
async function checkCtaButtons() {
  const probes = [
    ...catalog.map(i => `tell me about ${i.title}`),
    'what procedures do you offer', 'tell me about packages', 'how much can i save',
    'is it safe in turkey', 'what kind of hotels', 'da vinci robot', 'book a consultation',
    'are you a real person', 'tell me a joke', 'this is useless', 'asdkfjhasldkfjh'
  ]
  for (const query of probes) {
    totalChecks++
    const context = freshContext(query)
    const response = await chatEngine.generateResponse(query, context)
    if (response.ctaButton) {
      const { text, url, action } = response.ctaButton
      if (!text || !action || (action !== 'external' && url !== undefined && !url.startsWith('/'))) {
        issues.push({ group: 'cta-button-malformed', detail: `"${query}" -> cta text="${text}" action="${action}" url="${url}"` })
      }
    }
    if (!Array.isArray(response.suggestions) || response.suggestions.some(s => typeof s !== 'string' || s.length === 0)) {
      issues.push({ group: 'suggestions-malformed', detail: `"${query}" -> suggestions=${JSON.stringify(response.suggestions)}` })
    }
  }
}

async function main() {
  console.log('Running typo/pronoun/CTA audit...\n')
  await checkPronounFollowUps()
  await checkTypoVariants()
  await checkCtaButtons()

  console.log(`Ran ${totalChecks} checks.\n`)

  const byGroup = new Map<string, Issue[]>()
  for (const issue of issues) {
    if (!byGroup.has(issue.group)) byGroup.set(issue.group, [])
    byGroup.get(issue.group)!.push(issue)
  }
  for (const [group, groupIssues] of byGroup) {
    console.log(`=== ${group} (${groupIssues.length}) ===`)
    for (const issue of groupIssues.slice(0, 40)) console.log(`  ${issue.detail}`)
    if (groupIssues.length > 40) console.log(`  ... and ${groupIssues.length - 40} more`)
    console.log('')
  }
  console.log(`${issues.length} total flagged item(s) across ${byGroup.size} group(s).`)
}

main()
