import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { AnimatePresence, motion } from 'framer-motion'

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
}

const STORAGE_KEY = 'ask-manu-history-v1'
const MAX_STORED_MESSAGES = 8
const MAX_INPUT_CHARS = 500
const EASE = [0.22, 1, 0.36, 1] as const

const STARTER_CHIPS = [
  'What are your skills?',
  'Tell me about Hisab AI',
  'Tell me about your internship',
  'How can I contact you?',
]

const WELCOME_MESSAGE: ChatMessage = {
  id: 'welcome',
  role: 'assistant',
  content:
    "Hi! I'm Ask Manu — Manu's AI assistant. Ask me about his skills, Hisab AI, Smart Campus Buddy, his Kulture Hire internship, or how to get in touch.",
}

const API_ENDPOINT = (() => {
  const base = import.meta.env.VITE_API_URL
  if (typeof base === 'string' && base.trim()) {
    return `${base.trim().replace(/\/$/, '')}/api/chat`
  }
  return '/api/chat'
})()

function loadStoredMessages(): ChatMessage[] {
  if (typeof window === 'undefined') return [WELCOME_MESSAGE]
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return [WELCOME_MESSAGE]
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed) || parsed.length === 0) return [WELCOME_MESSAGE]
    const valid = parsed.filter(
      (m): m is ChatMessage =>
        m &&
        typeof m.id === 'string' &&
        (m.role === 'user' || m.role === 'assistant') &&
        typeof m.content === 'string' &&
        m.content.trim().length > 0
    )
    return valid.length > 0 ? valid.slice(-MAX_STORED_MESSAGES) : [WELCOME_MESSAGE]
  } catch {
    return [WELCOME_MESSAGE]
  }
}

export default function AskManu() {
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>(loadStoredMessages)
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)

  const launcherRef = useRef<HTMLButtonElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const wasOpenRef = useRef(false)

  // Persist last N messages in sessionStorage for conversation context
  useEffect(() => {
    try {
      window.sessionStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(messages.slice(-MAX_STORED_MESSAGES))
      )
    } catch {
      // Ignore storage quota / private-mode restrictions
    }
  }, [messages])

  // Auto-scroll message list to latest bubble or typing indicator
  useEffect(() => {
    if (!open || !listRef.current) return
    listRef.current.scrollTop = listRef.current.scrollHeight
  }, [messages, loading, open])

  // Manage keyboard focus when opening / closing the dialog
  useEffect(() => {
    if (open) {
      wasOpenRef.current = true
      const timer = setTimeout(() => inputRef.current?.focus(), 60)
      return () => clearTimeout(timer)
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false
      launcherRef.current?.focus()
    }
  }, [open])

  // Close panel on Escape
  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open])

  const sendMessage = async (rawText: string) => {
    const text = rawText.trim()
    if (!text || loading || text.length > MAX_INPUT_CHARS) return

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
    }

    const nextMessages = [...messages, userMsg]
    setMessages(nextMessages)
    setInput('')
    setLoading(true)

    // Send up to last 8 non-welcome turns for context
    const payloadHistory = nextMessages
      .filter((m) => m.id !== 'welcome')
      .slice(-MAX_STORED_MESSAGES)
      .map(({ role, content }) => ({ role, content }))

    try {
      const res = await fetch(API_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: payloadHistory }),
      })
      const data = await res.json().catch(() => ({}))
      const replyText =
        res.ok && typeof data?.reply === 'string' && data.reply.trim()
          ? data.reply.trim()
          : typeof data?.error === 'string' && data.error.trim()
            ? data.error.trim()
            : 'Sorry, I could not get a response right now. Please try again or email guvvadimanohar@gmail.com.'

      setMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: 'assistant', content: replyText },
      ])
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content:
            'Unable to reach the Ask Manu server right now. Please check your connection or contact Manu at guvvadimanohar@gmail.com.',
        },
      ])
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    void sendMessage(input)
  }

  const handleInputKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void sendMessage(input)
    }
  }

  const handleReset = () => {
    setMessages([WELCOME_MESSAGE])
    setInput('')
    try {
      window.sessionStorage.removeItem(STORAGE_KEY)
    } catch {
      // Ignore storage errors
    }
  }

  const hasUserMessages = messages.some((m) => m.role === 'user')
  const remaining = MAX_INPUT_CHARS - input.length

  return (
    <div className="ask-manu-root">
      <AnimatePresence>
        {open && (
          <motion.section
            id="ask-manu-panel"
            className="ask-manu-panel"
            role="dialog"
            aria-modal="false"
            aria-label="Ask Manu AI chat assistant"
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.96 }}
            transition={{ duration: 0.24, ease: EASE }}
          >
            <header className="ask-manu-head">
              <div className="ask-manu-head-info">
                <span className="ask-manu-status" aria-hidden="true" />
                <div>
                  <h2 className="ask-manu-title">Ask Manu</h2>
                  <p className="ask-manu-sub">Manu&apos;s AI Assistant</p>
                </div>
              </div>
              <div className="ask-manu-head-actions">
                <a
                  className="ask-manu-resume"
                  href="https://drive.google.com/file/d/1H-gNOepb43hgYE6VDIolgjo4jz4iJWKx/view?usp=sharing"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="View Resume (opens in a new tab)"
                >
                  <span>View Resume</span>
                  <span aria-hidden="true">↗</span>
                </a>
                {hasUserMessages && (
                  <button
                    type="button"
                    className="ask-manu-icon-btn"
                    onClick={handleReset}
                    aria-label="Clear conversation"
                    title="Clear conversation"
                  >
                    ↺
                  </button>
                )}
                <button
                  type="button"
                  className="ask-manu-icon-btn"
                  onClick={() => setOpen(false)}
                  aria-label="Close Ask Manu chat"
                  title="Close (Esc)"
                >
                  ✕
                </button>
              </div>
            </header>

            <div
              ref={listRef}
              className="ask-manu-messages"
              role="log"
              aria-live="polite"
              aria-relevant="additions"
            >
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`ask-manu-msg ${msg.role === 'user' ? 'is-user' : 'is-bot'}`}
                >
                  <div className="ask-manu-bubble">{msg.content}</div>
                </div>
              ))}

              {loading && (
                <div className="ask-manu-msg is-bot" aria-label="Ask Manu is typing">
                  <div className="ask-manu-bubble ask-manu-typing">
                    <span />
                    <span />
                    <span />
                  </div>
                </div>
              )}
            </div>

            {!hasUserMessages && (
              <div className="ask-manu-chips" aria-label="Suggested questions">
                {STARTER_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    className="ask-manu-chip"
                    onClick={() => void sendMessage(chip)}
                    disabled={loading}
                  >
                    {chip}
                  </button>
                ))}
              </div>
            )}

            <form className="ask-manu-form" onSubmit={handleSubmit}>
              <input
                ref={inputRef}
                type="text"
                className="ask-manu-input"
                placeholder="Ask about Manu's skills, projects..."
                value={input}
                maxLength={MAX_INPUT_CHARS}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleInputKeyDown}
                disabled={loading}
                aria-label="Message Ask Manu"
              />
              {remaining <= 80 && (
                <span className="ask-manu-count" aria-live="polite">
                  {remaining}
                </span>
              )}
              <button
                type="submit"
                className="ask-manu-send"
                disabled={loading || !input.trim()}
                aria-label="Send message"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M22 2L11 13" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M22 2L15 22L11 13L2 9L22 2Z" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </form>
          </motion.section>
        )}
      </AnimatePresence>

      <button
        ref={launcherRef}
        type="button"
        className="ask-manu-fab"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="ask-manu-panel"
        aria-label={open ? 'Close Ask Manu chat' : 'Open Ask Manu chat'}
      >
        <span>Ask Manu</span>
      </button>
    </div>
  )
}
