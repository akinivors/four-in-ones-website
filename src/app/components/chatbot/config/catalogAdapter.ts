// Adapts this project's own procedure data (servicesData.ts + serviceContent.tsx
// + chatbotKnowledgeMap.ts - none of which are chatbot-specific; servicesData/
// serviceContent are also read directly by the real /services/[slug] page) into
// the generic CatalogItem[] shape the engine understands. This file is the only
// place that needs to know about that three-file indirection - the engine
// itself just reads item.content.{what,process,candidates,recovery} as plain
// strings, already resolved.
import { isValidElement, type ReactNode, type ReactElement } from 'react'
import { servicesData } from '@/lib/servicesData'
import { contentMap } from '@/lib/serviceContent'
import { knowledgeMap, PROCEDURE_SEARCH_KEYWORDS } from '@/lib/chatbotKnowledgeMap'
import { CatalogItem } from '../core/types'

// Extracts a markdown-ish plain-text version of a serviceContent.tsx JSX node
// (h3 -> **heading**, li -> * item, p -> paragraph) so the chatbot can surface
// the real procedure content through the same markdown rendering the chat UI
// already supports, instead of a generic "read our website" deflection.
function extractPlainTextFromContent(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') {
    return ''
  }
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node)
  }
  if (Array.isArray(node)) {
    return node.map(extractPlainTextFromContent).join('')
  }
  if (isValidElement(node)) {
    const element = node as ReactElement<{ children?: ReactNode }>
    const inner = extractPlainTextFromContent(element.props.children)
    switch (element.type) {
      case 'h3':
        return `**${inner.trim()}**\n\n`
      case 'p':
      case 'ul':
      case 'ol':
        return `${inner.trim()}\n\n`
      case 'li':
        return `* ${inner.trim()}\n`
      case 'strong':
      case 'b':
        return `**${inner}**`
      default:
        return inner
    }
  }
  return ''
}

function resolveContentKey(contentKey: string | undefined): string | undefined {
  if (!contentKey || !contentMap.hasOwnProperty(contentKey)) return undefined
  const detail = extractPlainTextFromContent(contentMap[contentKey]).trim()
  return detail.length > 0 ? detail : undefined
}

export const catalog: CatalogItem[] = servicesData.map(service => {
  const procedureKnowledge = knowledgeMap[service.slug]
  return {
    slug: service.slug,
    title: service.hero.title,
    subtitle: service.hero.subtitle,
    searchKeywords: PROCEDURE_SEARCH_KEYWORDS[service.slug],
    benefits: service.benefits,
    risks: service.risks,
    content: {
      what: resolveContentKey(procedureKnowledge?.what),
      process: resolveContentKey(procedureKnowledge?.process),
      candidates: resolveContentKey(procedureKnowledge?.candidates),
      recovery: resolveContentKey(procedureKnowledge?.recovery)
    },
    faqRelevanceKeywords: service.faqRelevanceKeywords
  }
})
