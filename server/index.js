import 'dotenv/config'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApp } from './app.js'

export { createApp } from './app.js'

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  const port = Number(process.env.PORT) || 3001
  createApp().listen(port, () => {
    console.log(`Ask Manu API listening on http://localhost:${port}`)
  })
}
