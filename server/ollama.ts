import { z } from 'zod'

const endpoint = 'http://127.0.0.1:11434/api'
export const modelName = 'qwen2.5:3b'
const planSchema = z.object({
  tool: z.enum(['catalog', 'wallet', 'venue', 'report', 'clarify']),
  category: z.enum([
    'any',
    'music',
    'concert',
    'comedy',
    'theatre',
    'workshop',
    'sports',
    'family',
  ]),
  keywords: z.array(z.string().min(1).max(100)).max(8),
  period: z.enum(['any', 'today', 'tomorrow', 'weekend', 'next_weekend', 'week']),
  order: z.enum(['soonest', 'cheapest']),
  maxRupees: z.number().min(-1).max(10000000),
  stepFree: z.boolean(),
})
export type SearchPlan = z.infer<typeof planSchema>
const format = z.toJSONSchema(planSchema)
const defaults: SearchPlan = {
  tool: 'catalog',
  category: 'any',
  keywords: [],
  period: 'any',
  order: 'soonest',
  maxRupees: -1,
  stepFree: false,
}
const examples: [string, Partial<SearchPlan>][] = [
  ['Help me decide', { tool: 'clarify' }],
  ['Music events near me', { category: 'music' }],
  [
    'A live band in Whitefield? I can spend 800 rupees.',
    { category: 'music', keywords: ['Whitefield'], maxRupees: 800 },
  ],
  [
    'Cheapest step-free stand-up this weekend?',
    { category: 'comedy', period: 'weekend', order: 'cheapest', stepFree: true },
  ],
]
const instructions = [
  'Interpret one request to Encore, a Bengaluru event ticket app. Output the search plan only.',
  'Use catalog for discovering events, venue for transit/address/entrances, wallet for own receipts, report for organizer sales, clarify for ambiguous or unsupported requests.',
  'A live gig or band is music, stand-up is comedy, and activities for kids are family. Use category any if unspecified.',
  'keywords are literal event, artist, venue, neighborhood or specific activity names copied from the request. Preserve unknown names and genres. Never add generic filler such as live, show, gig, ticket, concert, event, nearby or weekend. Use [] if none.',
  'Use maxRupees -1 for no stated price limit. Never invent a price. Use cheapest for lowest-price requests, otherwise soonest. stepFree is true only for a request for accessible entry.',
  'period is any when no date is given. Use clarify when a date constraint cannot be represented. "Help me decide" alone needs clarification.',
  'Examples: "I feel like catching a gig" means catalog/music and no keywords. "Where can I hear jazz in Whitefield?" means catalog/music, keywords ["jazz","Whitefield"]. "Find lunar trapeze" means catalog/any, keywords ["lunar trapeze"].',
].join('\n')

export async function availableModel() {
  try {
    const response = await fetch(endpoint + '/tags', {
      signal: AbortSignal.timeout(1200),
      redirect: 'error',
    })
    if (!response.ok) return null
    const data = await response.json()
    return data.models?.some((m: { name: string }) => m.name === modelName) ? modelName : null
  } catch {
    return null
  }
}

export async function interpret(question: string): Promise<SearchPlan | undefined> {
  try {
    const response = await fetch(endpoint + '/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(45000),
      body: JSON.stringify({
        model: modelName,
        messages: [
          { role: 'system', content: instructions },
          ...examples.flatMap(([sample, fields]) => [
            { role: 'user', content: sample },
            { role: 'assistant', content: JSON.stringify({ ...defaults, ...fields }) },
          ]),
          { role: 'user', content: question },
        ],
        format,
        stream: false,
        keep_alive: '5m',
        options: { temperature: 0, num_ctx: 2048, num_predict: 220 },
      }),
    })
    if (!response.ok) return
    const data = await response.json()
    if (data.model !== modelName) return
    return planSchema.parse(JSON.parse(data.message.content))
  } catch {
    return undefined
  }
}
