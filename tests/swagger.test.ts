import path from 'path'
import {
  ERROR_CODES,
  buildSpec,
  routeGlob,
  routeGlobPath,
  swaggerDefinition,
} from '../src/swagger'

interface Operation {
  tags?: string[]
  summary?: string
  security?: unknown[]
  responses: Record<string, unknown>
}

interface Spec {
  openapi: string
  paths: Record<string, Record<string, Operation>>
  components: {
    schemas: Record<string, unknown>
    responses: Record<string, unknown>
    securitySchemes: Record<string, { type: string; in: string; name: string }>
  }
  security: unknown[]
}

const SRC = path.join(__dirname, '..', 'src')
const spec = buildSpec(SRC, path.join(SRC, 'app.ts')) as unknown as Spec

const operations = () =>
  Object.entries(spec.paths).flatMap(([route, methods]) =>
    Object.entries(methods).map(([method, op]) => ({ route, method, op })),
  )

describe('routeGlob', () => {
  it('scans .ts sources when running from src via ts-node', () => {
    expect(routeGlob('/app/src/app.ts')).toBe('routes/*.ts')
  })

  it('scans compiled .js when running from dist', () => {
    expect(routeGlob('/app/dist/app.js')).toBe('routes/*.js')
  })

  it('forward-slashes the absolute glob so it works on Windows', () => {
    const glob = routeGlobPath('D:\\app\\src', 'D:\\app\\src\\app.ts')

    expect(glob).toBe('D:/app/src/routes/*.ts')
    expect(glob).not.toContain('\\')
  })
})

describe('swaggerDefinition', () => {
  it('declares the raw-header auth scheme, not bearer', () => {
    // protectRoute reads req.headers.authorization verbatim, so an http/bearer
    // scheme would make the UI send an unusable "Bearer <token>" value.
    expect(swaggerDefinition.components?.securitySchemes?.tokenAuth).toEqual(
      expect.objectContaining({
        type: 'apiKey',
        in: 'header',
        name: 'Authorization',
      }),
    )
  })

  it('requires a token by default', () => {
    expect(swaggerDefinition.security).toEqual([{ tokenAuth: [] }])
  })

  it('enumerates the error codes the API actually returns', () => {
    expect(Object.values(ERROR_CODES)).toEqual([1, 2, 3, 4, 5, 6])
  })
})

describe('buildSpec', () => {
  it('emits an OpenAPI 3 document', () => {
    expect(spec.openapi).toBe('3.0.3')
  })

  it('documents every route, including the previously undocumented GET /', () => {
    expect(operations().map(o => `${o.method.toUpperCase()} ${o.route}`).sort())
      .toEqual([
        'DELETE /user/{id}',
        'DELETE /users',
        'GET /',
        'GET /user/{id}',
        'GET /users',
        'POST /login',
        'POST /user',
        'PUT /user',
      ])
  })

  it('marks exactly registration and login as public', () => {
    const publicOps = operations()
      .filter(({ op }) => op.security?.length === 0)
      .map(({ route, method }) => `${method.toUpperCase()} ${route}`)
      .sort()

    expect(publicOps).toEqual(['POST /login', 'POST /user'])
  })

  it('gives every operation a summary, a tag and a 200 response', () => {
    const incomplete = operations()
      .filter(
        ({ op }) =>
          !op.summary ||
          op.tags?.length !== 1 ||
          !Object.keys(op.responses).includes('200'),
      )
      .map(({ route, method }) => `${method.toUpperCase()} ${route}`)

    expect(incomplete).toEqual([])
  })

  it('documents a 401 on every guarded operation', () => {
    const missing401 = operations()
      .filter(({ op }) => op.security?.length !== 0)
      .filter(({ op }) => !Object.keys(op.responses).includes('401'))
      .map(({ route, method }) => `${method.toUpperCase()} ${route}`)

    expect(missing401).toEqual([])
  })

  it('resolves every $ref against a defined component', () => {
    const refs = JSON.stringify(spec).match(/"#\/components\/[^"]+"/g) ?? []
    const known = [
      ...Object.keys(spec.components.schemas).map(
        n => `"#/components/schemas/${n}"`,
      ),
      ...Object.keys(spec.components.responses).map(
        n => `"#/components/responses/${n}"`,
      ),
    ]

    expect(refs.length).toBeGreaterThan(0)
    expect([...new Set(refs)].filter(r => !known.includes(r))).toEqual([])
  })
})
