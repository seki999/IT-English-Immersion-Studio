import type { AIMessage, AIProvider, Capability } from './types'

/**
 * Default: no API. The app produces prompts the learner copies into ChatGPT
 * and later imports the JSON result. Zero running cost.
 */
export class PromptOnlyAIProvider implements AIProvider {
  readonly id = 'prompt-only'
  capability(): Capability {
    return { available: false, reason: 'No AI API configured. Use "Copy prompt" → ChatGPT → "Import result".' }
  }
  async chat(): Promise<string> {
    throw new Error('ai-unavailable')
  }
}

export interface OpenAICompatibleConfig {
  baseUrl: string
  apiKey: string
  model: string
}

/**
 * Optional OpenAI-compatible chat endpoint configured by the learner at runtime.
 * The key is stored only in this browser's IndexedDB and is never bundled or committed.
 */
export class OpenAICompatibleProvider implements AIProvider {
  readonly id = 'openai-compatible'
  constructor(private cfg: OpenAICompatibleConfig) {}
  capability(): Capability {
    if (!this.cfg.apiKey || !this.cfg.baseUrl) return { available: false, reason: 'API endpoint or key missing.' }
    return { available: true }
  }
  async chat(messages: AIMessage[], opts: { json?: boolean; signal?: AbortSignal } = {}) {
    const res = await fetch(`${this.cfg.baseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      signal: opts.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.cfg.apiKey}` },
      body: JSON.stringify({
        model: this.cfg.model,
        messages,
        temperature: 0.4,
        ...(opts.json ? { response_format: { type: 'json_object' } } : {}),
      }),
    })
    if (!res.ok) throw new Error(`AI request failed: ${res.status}`)
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> }
    return data.choices?.[0]?.message?.content ?? ''
  }
}
