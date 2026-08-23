import dotenv from 'dotenv'

/**
 * `npm run dev` sets NODE_ENV=development (see nodemon.json) and so reads
 * `.env.dev`; everything else reads `.env`. ENV_FILE overrides both.
 */
export const envFile =
  process.env.ENV_FILE ??
  (process.env.NODE_ENV === 'development' ? '.env.dev' : '.env')

dotenv.config({ path: envFile, quiet: true })

export const database = process.env.MONGO_URI ?? 'mongodb://localhost/userdb'

/** Overrides the database named in the connection string when set. */
export const databaseName = process.env.MONGO_DB

export const port = Number(process.env.PORT ?? 8081)

export default { database, databaseName, port }
