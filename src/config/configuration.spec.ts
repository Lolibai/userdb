import { configuration, resolveEnvFile } from './configuration'

describe('resolveEnvFile', () => {
  const ORIGINAL = { ...process.env }
  afterEach(() => {
    process.env = { ...ORIGINAL }
  })

  it('reads .env.dev under NODE_ENV=development', () => {
    delete process.env.ENV_FILE
    process.env.NODE_ENV = 'development'
    expect(resolveEnvFile()).toBe('.env.dev')
  })

  it('reads .env otherwise', () => {
    delete process.env.ENV_FILE
    process.env.NODE_ENV = 'production'
    expect(resolveEnvFile()).toBe('.env')
  })

  it('lets ENV_FILE override the choice', () => {
    process.env.ENV_FILE = '.env.custom'
    process.env.NODE_ENV = 'development'
    expect(resolveEnvFile()).toBe('.env.custom')
  })
})

describe('configuration', () => {
  const ORIGINAL = { ...process.env }

  beforeEach(() => {
    process.env.DATABASE_URL = 'postgresql://app@host/db'
    process.env.JWT_SECRET = 'secret'
  })
  afterEach(() => {
    process.env = { ...ORIGINAL }
  })

  it('reads every setting from the environment', () => {
    process.env.PORT = '9999'
    process.env.CORS_ORIGIN = 'http://example.test'
    process.env.DATABASE_URL_MIGRATIONS = 'postgresql://owner@host/db'
    process.env.JWT_EXPIRES_IN = '2h'

    expect(configuration()).toEqual({
      port: 9999,
      corsOrigin: 'http://example.test',
      database: {
        url: 'postgresql://app@host/db',
        migrationsUrl: 'postgresql://owner@host/db',
      },
      jwt: { secret: 'secret', expiresIn: '2h' },
    })
  })

  it('applies defaults for the optional settings', () => {
    delete process.env.PORT
    delete process.env.CORS_ORIGIN
    delete process.env.DATABASE_URL_MIGRATIONS
    delete process.env.JWT_EXPIRES_IN

    const config = configuration()

    expect(config.port).toBe(8081)
    expect(config.corsOrigin).toBe('http://localhost:3000')
    expect(config.jwt.expiresIn).toBe('10h')
    // Falls back to the runtime URL when no migrations role is configured.
    expect(config.database.migrationsUrl).toBe('postgresql://app@host/db')
  })

  it.each(['DATABASE_URL', 'JWT_SECRET'])(
    'refuses to start without %s',
    key => {
      delete process.env[key]

      expect(() => configuration()).toThrow(
        new RegExp(`^${key} is not set`),
      )
    },
  )
})
