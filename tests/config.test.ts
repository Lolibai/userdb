// The real .env files would populate MONGO_URI before the fallback can run.
const dotenvConfig = jest.fn()
jest.mock('dotenv', () => ({
  __esModule: true,
  default: { config: dotenvConfig },
}))

describe('config', () => {
  const ORIGINAL = { ...process.env }

  afterEach(() => {
    process.env = { ...ORIGINAL }
  })

  const load = (): typeof import('../src/config') => {
    let config: typeof import('../src/config') | undefined
    jest.isolateModules(() => {
      config = require('../src/config')
    })
    return config as typeof import('../src/config')
  }

  it('reads MONGO_URI, MONGO_DB and PORT from the environment', () => {
    process.env.MONGO_URI = 'mongodb://example/db'
    process.env.MONGO_DB = 'somedb'
    process.env.PORT = '9999'

    const config = load()

    expect(config.database).toBe('mongodb://example/db')
    expect(config.databaseName).toBe('somedb')
    expect(config.port).toBe(9999)
    expect(config.default).toEqual({
      database: 'mongodb://example/db',
      databaseName: 'somedb',
      port: 9999,
    })
  })

  it('falls back to localhost and port 8081 when unset', () => {
    delete process.env.MONGO_URI
    delete process.env.MONGO_DB
    delete process.env.PORT

    const config = load()

    expect(config.database).toBe('mongodb://localhost/userdb')
    expect(config.databaseName).toBeUndefined()
    expect(config.port).toBe(8081)
  })

  describe('env file selection', () => {
    beforeEach(() => {
      delete process.env.ENV_FILE
      delete process.env.NODE_ENV
    })

    it('reads .env.dev under NODE_ENV=development', () => {
      process.env.NODE_ENV = 'development'

      const config = load()

      expect(config.envFile).toBe('.env.dev')
      expect(dotenvConfig).toHaveBeenCalledWith({ path: '.env.dev', quiet: true })
    })

    it('reads .env otherwise', () => {
      process.env.NODE_ENV = 'production'

      const config = load()

      expect(config.envFile).toBe('.env')
      expect(dotenvConfig).toHaveBeenCalledWith({ path: '.env', quiet: true })
    })

    it('lets ENV_FILE override the choice', () => {
      process.env.NODE_ENV = 'development'
      process.env.ENV_FILE = '.env.custom'

      const config = load()

      expect(config.envFile).toBe('.env.custom')
      expect(dotenvConfig).toHaveBeenCalledWith({ path: '.env.custom', quiet: true })
    })
  })
})
