export type AssistantAnswer = {
  summary: string
  mode: string
  facts: { text: string; href: string }[]
  neighborhoods?: string[]
}

export type SearchLocation = { latitude: number; longitude: number }
