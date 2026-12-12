import { Wllama } from '@wllama/wllama/esm/index.js'
import wasm from '@wllama/wllama/esm/single-thread/wllama.wasm?url'
import { send } from './api'
type Answer = { summary: string; mode: string; facts: { text: string; href: string }[] }
let runtime: Wllama | null = null,
  idle: ReturnType<typeof setTimeout> | undefined
async function load() {
  if (runtime) return runtime
  const model = new Wllama(
    { 'single-thread/wllama.wasm': new URL(wasm, location.origin).href },
    { suppressNativeLog: true },
  )
  try {
    const response = await fetch('/api/model/weights', { signal: AbortSignal.timeout(60000) })
    if (!response.ok) throw Error('Weights unavailable.')
    await model.loadModel([await response.blob()], {
      n_threads: 1,
      n_ctx: 768,
      n_batch: 64,
      seed: 17,
    })
    runtime = model
    return model
  } catch (e) {
    if (model.isModelLoaded()) await model.exit()
    throw e
  }
}
async function select(model: Wllama, question: string, options: string[]) {
  const labels = 'ABCDE'.slice(0, options.length).split('')
  const prompt =
    '<|im_start|>system\nChoose one letter.<|im_end|>\n<|im_start|>user\n' +
    question +
    '\n' +
    options.map((s, i) => labels[i] + '. ' + s).join('\n') +
    '<|im_end|>\n<|im_start|>assistant\n'
  const letter = await model.createCompletion(prompt, {
    nPredict: 1,
    sampling: { temp: 0, grammar: 'root ::= ' + labels.map((l) => JSON.stringify(l)).join(' | ') },
    abortSignal: AbortSignal.timeout(30000),
  })
  const index = labels.indexOf(letter.trim())
  if (index < 0) throw Error('Could not classify question.')
  return index
}
let active = false
export async function answer(question: string) {
  if (active) return send<Answer>('/assistant', { question })
  active = true
  clearTimeout(idle)
  let tool: string | undefined,
    model: Wllama | null = null
  try {
    model = await load()
    const i = await select(model, question, [
      'Event search',
      'Venue directions',
      'My receipts',
      'Sales analytics',
      'Clarify request',
    ])
    tool = ['catalog', 'venue', 'wallet', 'report', 'clarify'][i]
  } catch {
    model = null
  }
  try {
    const result = await send<Answer>('/assistant', { question, tool })
    if (model && result.mode !== 'Account boundary') {
      const options = [result.summary, ...result.facts.slice(0, 2).map((f) => f.text)]
      try {
        if (options.length > 1) result.summary = options[await select(model, question, options)]
        result.mode = 'Local model'
      } catch {
        result.mode = 'Search and lookup'
      }
    }
    return result
  } finally {
    active = false
    idle = setTimeout(() => {
      const m = runtime
      runtime = null
      void m?.exit()
    }, 60000)
  }
}
