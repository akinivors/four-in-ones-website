// Engine-level defaults: pattern lists and bland fallback copy for the
// fallback-stage checks (bot-identity, off-topic, frustrated-visitor). The
// *patterns* below are close to business-agnostic already - "are you a bot"
// or "useless bot" reads the same regardless of what the business sells -
// confirmed by checking every one of these against this project's own
// original, business-specific versions: none of them reference anything
// medical/location-specific. Only the *response copy* is project-specific,
// so that's what a project overrides via ChatbotConfig.botIdentity/offTopic/
// frustrated.response - a brand-new project gets sane, working behavior on
// day one, before any of its own copy is written.
import { ChatbotResponse } from './types'

export const DEFAULT_BOT_IDENTITY_PATTERNS = [
  'are you a bot', 'are you a robot', 'are you human', 'are you real',
  'are you ai', 'are you a real person', 'are you a person',
  'is this a bot', 'is this a real person', 'is this automated',
  'talk to a human', 'talk to a person', 'talk to a real person',
  'talk to a robot', 'talk to a bot',
  'speak to a human', 'speak to a person', 'speak with a human',
  'connect me to a human', 'what is your name', "what's your name",
  'who are you', 'are you chatgpt',
  "don't want to talk to a robot", "dont want to talk to a robot",
  'not a robot', 'not a bot'
]

export const DEFAULT_OFF_TOPIC_PATTERNS = [
  'weather', 'tell me a joke', 'know any jokes', 'sing a song', 'sing me a song',
  'capital of', 'president of', 'prime minister of', 'who won the',
  'football score', 'basketball score', 'stock market',
  'recipe for', 'movie recommendation', 'what time is it', 'what day is it',
  "what's the date", 'meaning of life', 'are you sentient', 'do you love me',
  'tell me a story', 'what is 2+2', 'how old are you'
]

export const DEFAULT_FRUSTRATED_PATTERNS = [
  'useless', 'this is bs', 'waste of time', 'not helpful', 'unhelpful',
  'star review', 'leaving a review', 'bad review', 'worst bot',
  'worst chatbot', 'stupid bot', 'dumb bot', 'this sucks', 'terrible service'
]

// Exact-match only (not .includes()) by design - see ChatEngine.isBareGreeting.
// Short words like 'hi' are substrings of lots of unrelated words ("this",
// "hi-tech"), so a bare greeting is only recognized when the *entire*
// message is just the greeting itself.
export const DEFAULT_BARE_GREETING_PATTERNS = [
  'hi', 'hello', 'hey', 'hiya', 'yo', 'good morning', 'good afternoon', 'good evening'
]

export const DEFAULT_BOT_IDENTITY_RESPONSE: ChatbotResponse = {
  content: "I'm an AI-powered assistant, not a human. If you'd rather speak with a real person, let us know and we'll connect you.",
  suggestions: [],
  confidence: 0.9,
  source: 'ai',
  intent: 'bot_identity'
}

export const DEFAULT_OFF_TOPIC_RESPONSE: ChatbotResponse = {
  content: "That's outside what I can help with. Is there something about our products or services I can help you with instead?",
  suggestions: [],
  confidence: 0.3,
  source: 'fallback',
  intent: 'off_topic'
}

export const DEFAULT_FRUSTRATED_RESPONSE: ChatbotResponse = {
  content: "I'm sorry this hasn't been helpful. Let me connect you with someone who can help directly.",
  suggestions: [],
  confidence: 0.9,
  source: 'ai',
  intent: 'frustrated_visitor'
}

export const DEFAULT_NON_ENGLISH_RESPONSE: ChatbotResponse = {
  content: "It looks like you might be writing in a different language. I understand English best - feel free to continue in English, or reach out through another channel if one is available.",
  suggestions: [],
  confidence: 0.3,
  source: 'fallback',
  intent: 'non_english_redirect'
}

export const DEFAULT_GENERIC_FALLBACK_RESPONSE: ChatbotResponse = {
  content: "I'm not sure I have a good answer for that. Could you tell me more about what you're looking for?",
  suggestions: [],
  confidence: 0.1,
  source: 'fallback',
  intent: 'fallback_general'
}

export const DEFAULT_BARE_GREETING_RESPONSE: ChatbotResponse = {
  content: "Hi there! How can I help you today?",
  suggestions: [],
  confidence: 0.9,
  source: 'ai',
  intent: 'bare_greeting'
}

export const DEFAULT_REPEATED_QUERY_RESPONSE: ChatbotResponse = {
  content: "I notice you've asked this question before. Would you like to speak with someone who can give you more detailed, personalized information?",
  suggestions: [],
  confidence: 0.95,
  source: 'ai',
  intent: 'repeated_query_escalation'
}
