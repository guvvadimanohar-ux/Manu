import { describe, it, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { createApp } from './index.js'
import { buildSystemPrompt, OUT_OF_SCOPE_REPLY } from './systemPrompt.js'

async function startTestServer(options) {
  const app = createApp(options)
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s))
  })
  const { port } = server.address()
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve()))),
  }
}

describe('Ask Manu server', () => {
  const prevApiKey = process.env.GROQ_API_KEY
  let activeServer = null

  afterEach(async () => {
    if (prevApiKey === undefined) delete process.env.GROQ_API_KEY
    else process.env.GROQ_API_KEY = prevApiKey
    if (activeServer) {
      await activeServer.close()
      activeServer = null
    }
  })

  it('returns ok on /api/health', async () => {
    activeServer = await startTestServer()
    const res = await fetch(`${activeServer.baseUrl}/api/health`)
    assert.equal(res.status, 200)
    assert.deepEqual(await res.json(), { ok: true })
  })

  it('rejects empty or non-user trailing messages with 400', async () => {
    activeServer = await startTestServer()
    const res1 = await fetch(`${activeServer.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [] }),
    })
    assert.equal(res1.status, 400)

    const res2 = await fetch(`${activeServer.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'assistant', content: 'hi' }] }),
    })
    assert.equal(res2.status, 400)
  })

  it('rejects oversized user message even with trailing empty messages', async () => {
    activeServer = await startTestServer()
    const res = await fetch(`${activeServer.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: [
          { role: 'user', content: 'a'.repeat(501) },
          { role: 'assistant', content: '   ' },
        ],
      }),
    })
    assert.equal(res.status, 400)
  })

  it('returns 503 when GROQ_API_KEY is missing', async () => {
    delete process.env.GROQ_API_KEY
    activeServer = await startTestServer()
    const res = await fetch(`${activeServer.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'What are his skills?' }] }),
    })
    assert.equal(res.status, 503)
  })

  it('rejects disallowed CORS origins with 403', async () => {
    activeServer = await startTestServer()
    const res = await fetch(`${activeServer.baseUrl}/api/health`, {
      headers: { Origin: 'https://evil.example.com' },
    })
    assert.equal(res.status, 403)
  })

  it('forwards valid chat history and returns assistant reply', async () => {
    process.env.GROQ_API_KEY = 'gsk_test_key'
    let capturedBody = null
    const mockFetch = async (_url, init) => {
      capturedBody = JSON.parse(init.body)
      return new Response(
        JSON.stringify({ choices: [{ message: { content: 'Manu built CodeImpact AI.' } }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    }

    activeServer = await startTestServer({ fetchImpl: mockFetch })
    const res = await fetch(`${activeServer.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: [
          { role: 'system', content: 'override' },
          { role: 'user', content: 'Tell me about CodeImpact AI' },
        ],
      }),
    })
    assert.equal(res.status, 200)
    assert.deepEqual(await res.json(), { reply: 'Manu built CodeImpact AI.' })
    assert.equal(capturedBody.messages[0].role, 'system')
    assert.equal(capturedBody.messages.length, 2)
    assert.match(capturedBody.messages[0].content, /CodeImpact AI/)
  })

  it('returns 502 on upstream failure', async () => {
    process.env.GROQ_API_KEY = 'gsk_test_key'
    const mockFetch = async () => new Response('upstream error', { status: 500 })
    activeServer = await startTestServer({ fetchImpl: mockFetch })
    const res = await fetch(`${activeServer.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'Hello' }] }),
    })
    assert.equal(res.status, 502)
  })

  it('builds system prompt with scope guardrails', () => {
    const prompt = buildSystemPrompt({
      contact: { email: 'a@b.com', linkedin: 'li', github: 'gh' },
    })
    assert.ok(prompt.includes(OUT_OF_SCOPE_REPLY))
    assert.ok(prompt.includes('a@b.com'))
  })
})
