describe('migrations DataSource', () => {
  const ORIGINAL = { ...process.env }

  afterEach(() => {
    process.env = { ...ORIGINAL }
    jest.resetModules()
  })

  const load = () => {
    let dataSource: { options: Record<string, unknown> } | undefined
    jest.isolateModules(() => {
      dataSource = require('./data-source').default
    })
    return dataSource as { options: Record<string, unknown> }
  }

  it('connects as the owner role, never the runtime role', () => {
    process.env.DATABASE_URL = 'postgresql://app@host/db'
    process.env.DATABASE_URL_MIGRATIONS = 'postgresql://owner@host/db'

    const { options } = load()

    expect(options.url).toBe('postgresql://owner@host/db')
    expect(options.type).toBe('postgres')
    expect(options.synchronize).toBe(false)
  })

  it('falls back to the runtime URL when no owner role is configured', () => {
    process.env.DATABASE_URL = 'postgresql://app@host/db'
    delete process.env.DATABASE_URL_MIGRATIONS

    expect(load().options.url).toBe('postgresql://app@host/db')
  })
})
