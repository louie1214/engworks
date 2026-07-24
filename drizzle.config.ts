import { defineConfig } from 'drizzle-kit'

// Used only for generating migration SQL from the schema at build time.
// The runtime DB path is resolved from Electron's userData dir (see src/main/db/client.ts).
export default defineConfig({
  dialect: 'sqlite',
  schema: './src/main/db/schema.ts',
  out: './src/main/db/migrations'
})
