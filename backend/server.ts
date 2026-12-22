import { createApp } from './app.ts'
import { checkDatabase, query, transaction } from './database.ts'

const app = createApp(checkDatabase, { query, transaction })
const port = Number(process.env.PORT ?? 3000)
const server = app.listen(port, '127.0.0.1', error => {
  if (error) throw error
  const address = server.address()
  if (address && typeof address !== 'string') console.log(`Listening on http://${address.address}:${address.port}`)
})
