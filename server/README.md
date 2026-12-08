# Ask Manu — Portfolio AI Chatbot Backend

Node.js + Express backend powering the **Ask Manu** floating chat widget via the Groq OpenAI-compatible API.

## Setup

1. Install dependencies:
   ```bash
   cd server
   npm install
   ```

2. Create your `.env` file from `.env.example`:
   ```bash
   cp .env.example .env
   ```

3. Add your Groq API key to `server/.env`:
   - Get a key from [https://console.groq.com/keys](https://console.groq.com/keys)
   - Set `GROQ_API_KEY=gsk_...`
   - Optional: change `GROQ_MODEL` (defaults to `llama-3.3-70b-versatile`)
   - Set `ALLOWED_ORIGINS` to your local/production frontend URLs (comma-separated)

4. Run locally (with frontend running in `web/`):
   ```bash
   # Terminal 1 — backend (http://localhost:3001)
   cd server
   npm run dev

   # Terminal 2 — frontend (http://localhost:5173, proxies /api -> localhost:3001)
   cd web
   npm run dev
   ```

## Editing Profile Data

Edit [`profile.json`](./profile.json) to update Manu's skills, projects, internship, certifications, or contact details. Restart the server to pick up changes—the system prompt in [`systemPrompt.js`](./systemPrompt.js) injects `profile.json` automatically.

## Deploying to Render

1. Push your repo to GitHub (`.env` is gitignored and will not be committed).
2. Create a new **Web Service** on Render pointing to the `server` root directory:
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Health Check Path**: `/api/health`
3. Add Environment Variables in Render:
   - `GROQ_API_KEY`: your Groq key
   - `GROQ_MODEL`: `llama-3.3-70b-versatile`
   - `ALLOWED_ORIGINS`: your deployed frontend URL (e.g. `https://manoharguvvadi.runs-on.dev`)
4. In your frontend deployment (Vercel / Cloudflare Pages / GitHub Pages), set:
   - `VITE_API_URL`: your Render backend URL (e.g. `https://ask-manu-api.onrender.com`)
