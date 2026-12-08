import { env } from 'cloudflare:workers'
import profile from './profile.json' with { type: 'json' }
import { buildSystemPrompt } from './systemPrompt.js'

const MAX_INPUT_CHARS = 500
const MAX_HISTORY_MESSAGES = 8
const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions'
const TOO_MANY_MESSAGES = 'Too many messages sent. Please wait a minute before asking again.'
const systemPrompt = buildSystemPrompt(profile)

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers },
  })
}

export default {
  async fetch(request) {
    const origin = request.headers.get('Origin')
    const allowedOrigins = (env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean)
    const corsHeaders = {}
    if (origin) {
      if (!allowedOrigins.includes(origin)) return json({ error: 'Origin not allowed.' }, 403)
      corsHeaders['Access-Control-Allow-Origin'] = origin
      corsHeaders.Vary = 'Origin'
    }

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          ...corsHeaders,
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
        },
      })
    }

    const url = new URL(request.url)
    if (request.method === 'GET' && url.pathname === '/api/health') {
      return json({ ok: true }, 200, corsHeaders)
    }
    if (request.method !== 'POST' || url.pathname !== '/api/chat') {
      return json({ error: 'Not found.' }, 404, corsHeaders)
    }

    let body
    try {
      body = await request.json()
    } catch {
      return json({ error: 'Invalid JSON payload.' }, 400, corsHeaders)
    }
    if (!body || !Array.isArray(body.messages) || body.messages.length === 0) {
      return json({ error: 'Please provide a non-empty messages array.' }, 400, corsHeaders)
    }

    const sanitized = []
    let latestRawUserLength = 0
    for (const msg of body.messages) {
      if (!msg || (msg.role !== 'user' && msg.role !== 'assistant')) continue
      if (typeof msg.content !== 'string') continue
      const content = msg.content.trim()
      if (!content) continue
      if (msg.role === 'user') latestRawUserLength = content.length
      sanitized.push({ role: msg.role, content: content.slice(0, MAX_INPUT_CHARS) })
    }
    if (sanitized.length === 0 || sanitized[sanitized.length - 1].role !== 'user') {
      return json({ error: 'The latest message must be a non-empty user message.' }, 400, corsHeaders)
    }
    if (latestRawUserLength > MAX_INPUT_CHARS) {
      return json({
        error: `Message is too long. Please keep questions under ${MAX_INPUT_CHARS} characters.`,
      }, 400, corsHeaders)
    }

    try {
      const { success } = await env.CHAT_RATE_LIMIT.limit({
        key: request.headers.get('CF-Connecting-IP') || 'unknown',
      })
      if (!success) return json({ error: TOO_MANY_MESSAGES }, 429, corsHeaders)
    } catch {
      return json({ error: 'Chat is temporarily unavailable. Please try again shortly.' }, 503, corsHeaders)
    }

    if (!env.GROQ_API_KEY || env.GROQ_API_KEY === 'your_groq_api_key_here') {
      return json({
        error: `Ask Manu is not configured yet. Please reach out to Manu directly at ${profile.contact.email}.`,
      }, 503, corsHeaders)
    }

    try {
      const response = await fetch(env.GROQ_API_URL || GROQ_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.GROQ_API_KEY}` },
        body: JSON.stringify({
          model: env.GROQ_MODEL || 'qwen/qwen3.8-27b',
          temperature: 0.3,
          max_tokens: 400,
          messages: [{ role: 'system', content: systemPrompt }, ...sanitized.slice(-MAX_HISTORY_MESSAGES)],
        }),
        signal: AbortSignal.timeout(15000),
      })
      if (!response.ok) {
        return json({
          error: `Sorry, I couldn't reach the assistant right now. Please try again shortly or email ${profile.contact.email}.`,
        }, 502, corsHeaders)
      }
      const data = await response.json()
      const reply = data?.choices?.[0]?.message?.content?.trim()
      if (!reply) return json({ error: 'Received an empty response. Please try asking again.' }, 502, corsHeaders)
      return json({ reply }, 200, corsHeaders)
    } catch {
      return json({
        error: `Sorry, the assistant timed out or is temporarily unreachable. You can contact Manu at ${profile.contact.email}.`,
      }, 502, corsHeaders)
    }
  },
}
