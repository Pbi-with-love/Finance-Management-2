import { createApp } from "./app.ts"
import { checkDatabase } from "./database.ts"

const app = createApp(checkDatabase)
const port = Number(process.env.PORT ?? 3000)
app.listen(port, (error) => {
  if (error) throw error
  console.log(`Listening on http://localhost:${port}`)
})
