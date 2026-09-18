# Chat engine core

A rule-based (no LLM) chat engine, factored into a generic **core** (this
folder — copy it verbatim into a new project) and a per-project **config**
(everything under `../config` — rewritten for each business).

Nothing in this folder imports anything project-specific. If you're starting
a new site's chatbot from this one, copy the whole `core/` folder as-is and
write a fresh `config/` folder next to it.

## How it fits together

```
ChatEngine.generateResponse(query, context)
  1. repeated-query check          -> config.repeatedQuery.response
  2. bare greeting                 -> config.bareGreeting
  3. bot-identity ("are you a bot")-> config.botIdentity
  4. priorityIntents               -> config.priorityIntents (longest pattern match wins)
  5. catalog item lookup + question-type classification (cost/process/
     candidates/recovery/benefits/risks/intro)
       -> config.catalogResponses, or config.detectQuestionType override
  6. concernIntercepts             -> config.pipeline.concernIntercepts
  7. FAQ scoring                   -> config.faq
  8. disambiguationGuards          -> config.pipeline.disambiguationGuards
  9. addKnowledgeSource() sources (optional, added at runtime)
  10. generic fallback: non-English / frustrated / off-topic / generic
       -> config.nonEnglish / config.frustrated / config.offTopic / config.genericFallback
```

Steps 4, 6, and 8 are three separate, ordered checkpoints rather than one
flat plugin list, because they run at different points in the pipeline for
real correctness reasons (e.g. a trust/emotion signal should win over a
plausible FAQ match, but a priority intent should win over everything). See
the comment on `QueryRule` in `types.ts`.

## Files

- `types.ts` — every type, and the `ChatbotConfig` contract itself. Start here.
- `defaults.ts` — bland, business-agnostic default patterns/copy for bot-
  identity, off-topic, frustrated, bare-greeting, repeated-query, and generic
  fallback. A project that doesn't override these still gets sane behavior.
- `catalogDefaults.ts` — bland default response builders for the six
  question-type buckets (cost/process/candidates/recovery/benefits/risks)
  plus the catalog-item intro. Reads `CatalogItem.content`/`.benefits`/
  `.risks` when present; falls back to a generic templated sentence.
- `queryAnalysis.ts` — typo correction (edit-distance based) and non-English
  detection. `createTypoCorrector(options)` takes a project's vocabulary as
  input rather than importing it.
- `faqScorer.ts` — the generic FAQ word-overlap scoring algorithm. A
  project's own boosts (`FaqScoreBoost[]`) plug into it as data.
- `questionType.ts` — the generic, word-list-driven cost/process/candidates/
  recovery/benefits/risks classifier, plus its own sane default word lists.
- `aiEngine.ts` — `ChatEngine` (the class) and `createChatEngine(config)` (the
  factory). This is the actual pipeline described above.

## Standing up a new project

1. Copy `core/` as-is.
2. Write a `config/` folder with, at minimum:
   - `priorityIntents: Intent[]` — your highest-priority, exact-match answers
     (pricing, "what's included," booking).
   - `faq: { items: FAQItem[] }` — your FAQ list.
   - `defaultCta` and `defaultSuggestions` — the fallback CTA/suggestions used
     everywhere nothing more specific applies.
3. Call `createChatEngine(config)` once, at module scope, and export the
   result — normal ES module caching gives you a singleton for free.
4. Everything else in `ChatbotConfig` is optional. In particular, if your
   business has nothing catalog-shaped to explain, just omit `catalog`
   entirely — every catalog-dependent code path (procedure lookup, the six
   question-type buckets, clarifying-question suggestions) no-ops cleanly on
   an empty list.

For a business whose classification needs more nuance than plain word-list
membership (this project's own `config/questionTypeOverride.ts` is an
example — a weight-loss "how much" question needs to resolve to 'benefits'
rather than 'cost', a general "is it safe in Turkey" needs to be excluded
from the narrower risk bucket, etc.), supply `ChatbotConfig.detectQuestionType`
as a full override instead of trying to force that nuance through
`questionTypeWords`. The same escape-hatch pattern applies to
`catalogResponses` for a bucket whose reply needs real, business-specific
copy rather than the generic default in `catalogDefaults.ts`.

## If your project's primary language isn't English

Found by porting this core into a second, non-English-primary project - two
things default to assuming English is the *primary* language and secondary
languages (if any) show up as occasional diacritics, which is backwards for
a project where one of those languages IS primary:

- **`config.nonEnglish.exemptCharacters`** — the "this probably isn't
  English" check (used by the last-resort fallback) flags Turkish/German/
  French/Spanish/etc. diacritics as foreign. If your own primary market
  speaks one of those languages, nearly every real message contains one of
  those characters and gets wrongly redirected as "please write in English" -
  worse, that check runs *before* the off-topic/frustrated checks, so it was
  quietly preventing those from ever running on most of your real traffic.
  Pass the diacritic characters your own language actually uses (e.g.
  `exemptCharacters: 'çşğıüö'` for Turkish) and this stops misfiring on them.
  Note this only stops the *mislabeling* - it doesn't make `botIdentity`/
  `offTopic`/`frustrated` themselves multilingual, since their default
  pattern lists are English literals. Add your own language's equivalents
  via each one's `extraPatterns` if you need those to fire too.
- **`config.faq.stopwords`** — the FAQ scorer filters English function words
  (the/a/is/are/...) out of the query before scoring. For a non-English FAQ
  set, none of your language's own function words get filtered, which
  inflates false-positive matches - especially with a small FAQ list, where
  one unfiltered common word can cross the match threshold against an
  unrelated FAQ on its own. Supply your own function words here; they're
  additive to core's English list, not a replacement. If tightening this
  drops a query's surviving content words to just one short word, you may
  also need to lower `config.faq.minScore` below its default of 2 - a
  different language's queries don't necessarily carry the same word-count
  patterns English does.
- **`config.locale`** — a BCP-47 tag (e.g. `'tr'`), found necessary by a
  second real port attempt on a genuinely Turkish-primary project. Plain
  `.toLowerCase()` doesn't round-trip Turkish text correctly: `'İnfertilite'
  .toLowerCase()` produces a dotted-i *combining sequence*, not plain `'i'`,
  so a visitor who plainly types `"infertilite"` silently fails to match your
  own catalog item's title. The same underlying letters (`ı ş ğ ü ö ç`) also
  break vocabulary tokenization if treated as ASCII-only. Setting
  `locale: 'tr'` fixes both, via a bound case-fold function used everywhere
  the engine compares two independently-cased strings (query vs. catalog
  title, query vs. FAQ text, query word vs. vocabulary word). Left unset
  (the default), behavior is byte-identical to not having this field at all -
  **do not set this to `'tr'` "just in case"**: Turkish locale rules fold
  capital `I` to dotless `ı`, not `i`, which silently breaks matching for
  ordinary English text containing a capital I (`"IVF Treatment"` would fold
  to `"ıvf treatment"`). Only set it when your catalog/FAQ/query text is
  genuinely in that language.

## What's NOT generic yet

The actual React widget component (`../ModernChatbot.tsx`) and its provider
(`../ChatbotProvider.tsx`) are still this project's own — they render this
project's visual design and hardcode this project's own route slugs for
proactive, page-aware greetings (see `getInitialContext` and
`PROACTIVE_GREETINGS` in `../config/siteConfig.ts`). Copying those two files
into a new project means adapting them by hand, the same way you'd adapt any
other page's markup — they were deliberately left out of "core" rather than
forced into a generic shape that would have been non-trivial and unproven
extra work for two files whose job is visual/routing, not the actual
decision-making logic that lives in this folder.
