export type AssistantAnswer = {
  summary: string
  mode: string
  model?: string
  facts: { text: string; href: string; title?: string }[]
  neighborhoods?: string[]
}

export type SearchLocation = { latitude: number; longitude: number }
