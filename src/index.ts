import 'dotenv/config'
import { createApp } from './app'

const port = Number(process.env.PORT) || 4000

createApp().listen(port, () => {
  console.log(`[caresync-server] API listening on http://localhost:${port}`)
})
