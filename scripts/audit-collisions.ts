// Proactive collision audit - unlike test-chatbot-giant.ts (which tests
// "does item X resolve to itself"), this checks *every pair* of catalog
// items/patterns for the underlying condition that causes a collision
// (one identifier being a literal substring of another), regardless of
// whether any of my hand-picked test queries happened to trigger it. This
// is how the gastric-balloon/gynecomastia/scar-removal bugs generalize:
// find every instance of the same root cause at once, not one at a time.
import { catalog } from '../src/app/components/chatbot/config/catalogAdapter'
import { PRIORITY_INTENTS } from '../src/app/components/chatbot/config/siteConfig'
import { faqData } from '../src/lib/faqData'

console.log('=== Catalog item identifier containment (title/slug/keyword) ===')
type Identifier = { text: string; kind: string }
const identifiers = catalog.map(item => {
  const ids: Identifier[] = [{ text: item.title.toLowerCase(), kind: 'title' }, { text: item.slug.replace(/-/g, ' '), kind: 'slug-as-words' }]
  for (const kw of item.searchKeywords ?? []) ids.push({ text: kw.toLowerCase(), kind: 'keyword' })
  return { item, ids }
})

let containmentCount = 0
for (const a of identifiers) {
  for (const b of identifiers) {
    if (a.item.slug === b.item.slug) continue
    for (const idA of a.ids) {
      for (const idB of b.ids) {
        if (idA.text.length < 4) continue // too short to be meaningfully collision-worthy
        if (idB.text.includes(idA.text) && idB.text.length > idA.text.length) {
          containmentCount++
          console.log(`  "${a.item.slug}" ${idA.kind} "${idA.text}" is contained within "${b.item.slug}" ${idB.kind} "${idB.text}"`)
        }
      }
    }
  }
}
console.log(`${containmentCount} containment pair(s) found (each pair means: a query containing the LONGER text will correctly prefer the longer item, per longest-match-wins - listed for awareness, not necessarily bugs).\n`)

console.log('=== Exact-duplicate patterns across different priority intents ===')
const patternOwners = new Map<string, string[]>()
for (const intent of PRIORITY_INTENTS) {
  for (const pattern of intent.patterns) {
    if (!patternOwners.has(pattern)) patternOwners.set(pattern, [])
    patternOwners.get(pattern)!.push(intent.name)
  }
}
let dupeCount = 0
for (const [pattern, owners] of patternOwners) {
  if (owners.length > 1) {
    dupeCount++
    console.log(`  pattern "${pattern}" appears in multiple intents: ${owners.join(', ')}`)
  }
}
console.log(`${dupeCount} duplicate pattern(s) found.\n`)

console.log('=== Exact-duplicate FAQ questions ===')
const faqQuestionOwners = new Map<string, number>()
faqData.forEach((faq, i) => {
  const key = faq.question.toLowerCase().trim()
  if (faqQuestionOwners.has(key)) {
    console.log(`  duplicate question: "${faq.question}" at index ${i} and ${faqQuestionOwners.get(key)}`)
  } else {
    faqQuestionOwners.set(key, i)
  }
})

console.log('\n=== Catalog items with incomplete content ===')
for (const item of catalog) {
  const missing: string[] = []
  if (!item.content?.what) missing.push('content.what')
  if (!item.content?.process) missing.push('content.process')
  if (!item.content?.candidates) missing.push('content.candidates')
  if (!item.content?.recovery) missing.push('content.recovery')
  if (!item.benefits || item.benefits.length === 0) missing.push('benefits')
  if (!item.risks || item.risks.length === 0) missing.push('risks')
  if (!item.searchKeywords || item.searchKeywords.length === 0) missing.push('searchKeywords')
  if (missing.length > 0) {
    console.log(`  ${item.slug}: missing ${missing.join(', ')}`)
  }
}
