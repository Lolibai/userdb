/**
 * `npm run dev` sets NODE_ENV=development and so reads `.env.dev`; everything
 * else reads `.env`. ENV_FILE overrides both.
 */
export const resolveEnvFile = (): string =>
  process.env.ENV_FILE ??
  (process.env.NODE_ENV === 'development' ? '.env.dev' : '.env')

export interface AppConfig {
  port: number
  corsOrigin: string
  database: {
    url: string
    migrationsUrl: string
  }
  jwt: {
    secret: string
    expiresIn: string
  }
}

const required = (name: string): string => {
  const value = process.env[name]
  if (!value) {
    throw new Error(
      `${name} is not set. Add it to ${resolveEnvFile()} (see .env.example).`,
    )
  }
  return value
}

export const configuration = (): AppConfig => ({
  port: Number(process.env.PORT ?? 8081),
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:3000',
  database: {
    url: required('DATABASE_URL'),
    // A separate, higher-privileged role: the runtime role owns no DDL rights.
    migrationsUrl: process.env.DATABASE_URL_MIGRATIONS ?? required('DATABASE_URL'),
  },
  jwt: {
    secret: required('JWT_SECRET'),
    expiresIn: process.env.JWT_EXPIRES_IN ?? '10h',
  },
})
