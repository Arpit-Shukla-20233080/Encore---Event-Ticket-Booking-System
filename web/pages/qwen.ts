import { planMessages, planSchema, format, type SearchPlan } from '../../shared/search-plan'
import type { MLCEngine } from '@mlc-ai/web-llm'

let engine: Promise<MLCEngine> | undefined
let last: { question: string; plan: SearchPlan } | undefined
function status(message: string) {
  window.dispatchEvent(new CustomEvent('encore:model-status', { detail: message }))
}
export async function planQuestion(question: string) {
  if (last?.question === question) return last.plan
  try {
    if (!engine) {
      status('Preparing the browser model…')
      engine = (async () => {
        const adapter = await navigator.gpu?.requestAdapter()
        if (!adapter) throw Error('WebGPU unavailable')
        const { CreateMLCEngine } = await import('@mlc-ai/web-llm')
        const precision = adapter.features.has('shader-f16') ? 'f16' : 'f32'
        return CreateMLCEngine(
          'Qwen2.5-3B-Instruct-q4' + precision + '_1-MLC',
          {
            initProgressCallback: ({ text }) => status(text),
          },
          { context_window_size: 2048 },
        )
      })()
    }
    const model = await engine
    status('Interpreting your question with Qwen…')
    const response = await model.chat.completions.create({
      messages: planMessages(question),
      temperature: 0,
      max_tokens: 220,
      response_format: { type: 'json_object', schema: JSON.stringify(format) },
    })
    const plan = planSchema.parse(JSON.parse(response.choices[0].message.content ?? ''))
    last = { question, plan }
    return plan
  } catch (error) {
    console.warn(
      'Ask Encore browser inference:',
      error instanceof Error ? error.message : String(error),
    )
    void engine?.then((model) => model.unload()).catch(() => {})
    engine = undefined
    status('Qwen could not run on this device. Showing the instant lookup result.')
    return undefined
  }
}
