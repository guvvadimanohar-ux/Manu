import 'dotenv/config'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import cors from 'cors'
import rateLimit from 'express-rate-limit'
import { buildSystemPrompt } from './systemPrompt.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

const MAX_INPUT_CHARS = 500
const MAX_HISTORY_MESSAGES = 8
const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions'

function loadProfile() {
  const raw = fs.readFileSync(path.join(__dirname, 'profile.json'), 'utf8')
  return JSON.parse(raw)
}

export function createApp({
  groqApiUrl = GROQ_API_URL,
  fetchImpl = fetch,
} = {}) {
  const profile = loadProfile()
  const systemPrompt = buildSystemPrompt(profile)

  const allowedOrigins = (
    process.env.ALLOWED_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173'
  )
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

  const app = express()
  app.set('trust proxy', 1)

  app.use(
    cors({
      origin(origin, callback) {
        // Allow non-browser / same-origin requests without Origin header, or explicitly allowed origins
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true)
          return
        }
        callback(new Error('Origin not allowed by CORS'))
      },
      methods: ['GET', 'POST', 'OPTIONS'],
      allowedHeaders: ['Content-Type'],
    })
  )

  app.use(express.json({ limit: '16kb' }))

  const chatLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: 'Too many messages sent. Please wait a minute before asking again.',
    },
  })

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true })
  })

  app.post('/api/chat', chatLimiter, async (req, res) => {
    const body = req.body
    if (!body || !Array.isArray(body.messages) || body.messages.length === 0) {
      res.status(400).json({ error: 'Please provide a non-empty messages array.' })
      return
    }

    // Sanitize and keep only the last MAX_HISTORY_MESSAGES user/assistant turns
    const sanitized = []
    for (const msg of body.messages) {
      if (!msg || (msg.role !== 'user' && msg.role !== 'assistant')) continue
      if (typeof msg.content !== 'string') continue
      const text = msg.content.trim()
      if (!text) continue
      sanitized.push({
        role: msg.role,
        content: text.slice(0, MAX_INPUT_CHARS),
      })
    }

    if (sanitized.length === 0 || sanitized[sanitized.length - 1].role !== 'user') {
      res.status(400).json({ error: 'The latest message must be a non-empty user message.' })
      return
    }

    const latestRaw = body.messages[body.messages.length - 1]?.content
    if (typeof latestRaw === 'string' && latestRaw.trim().length > MAX_INPUT_CHARS) {
      res.status(400).json({
        error: `Message is too long. Please keep questions under ${MAX_INPUT_CHARS} characters.`,
      })
      return
    }

    const history = sanitized.slice(-MAX_HISTORY_MESSAGES)

    const apiKey = process.env.GROQ_API_KEY
    if (!apiKey || apiKey === 'your_groq_api_key_here') {
      res.status(503).json({
        error: `Ask Manu is not configured yet. Please reach out to Manu directly at ${profile.contact.email}.`,
      })
      return
    }

    const model = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile'

    try {
      const response = await fetchImpl(groqApiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.3,
          max_tokens: 400,
          messages: [{ role: 'system', content: systemPrompt }, ...history],
        }),
        signal: AbortSignal.timeout(15000),
      })

      if (!response.ok) {
        res.status(502).json({
          error: `Sorry, I couldn't reach the assistant right now. Please try again shortly or email ${profile.contact.email}.`,
        })
        return
      }

      const data = await response.json()
      const reply = data?.choices?.[0]?.message?.content?.trim()
      if (!reply) {
        res.status(502).json({
          error: 'Received an empty response. Please try asking again.',
        })
        return
      }

      res.json({ reply })
    } catch {
      res.status(502).json({
        error: `Sorry, the assistant timed out or is temporarily unreachable. You can contact Manu at ${profile.contact.email}.`,
      })
    }
  })

  // Handle CORS & malformed JSON errors cleanly
  app.use((err, _req, res, _next) => {
    if (err?.message === 'Origin not allowed by CORS') {
      res.status(403).json({ error: 'Origin not allowed.' })
      return
    }
    if (err?.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Invalid JSON payload.' })
      return
    }
    res.status(500).json({ error: 'Unexpected server error.' })
  })

  return app
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  const port = Number(process.env.PORT) || 3001
  const app = createApp()
  app.listen(port, () => {
    console.log(`Ask Manu API listening on http://localhost:${port}`)
  })
}
