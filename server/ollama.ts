import { planSchema, planMessages, format, type SearchPlan } from '../shared/search-plan.ts'
export type { SearchPlan } from '../shared/search-plan.ts'
const endpoint = 'http://127.0.0.1:11434/api'
export const modelName = 'qwen2.5:3b'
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
        messages: planMessages(question),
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
