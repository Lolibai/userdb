import dotenv from 'dotenv'

dotenv.config()

export const database =
  process.env.MONGO_URI ?? 'mongodb://localhost/userdb'

/** Overrides the database named in the connection string when set. */
export const databaseName = process.env.MONGO_DB

export default { database, databaseName }
