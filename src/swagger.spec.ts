import { INestApplication } from '@nestjs/common'
import { SwaggerModule } from '@nestjs/swagger'
import { buildDocument, setupSwagger, SWAGGER_PATH } from './swagger'

jest.mock('@nestjs/swagger', () => {
  const actual = jest.requireActual('@nestjs/swagger')
  return {
    ...actual,
    SwaggerModule: { createDocument: jest.fn(), setup: jest.fn() },
  }
})

const app = {} as INestApplication

describe('buildDocument', () => {
  it('describes the API with a bearer scheme and both tags', () => {
    ;(SwaggerModule.createDocument as jest.Mock).mockImplementation(
      (_app, config) => config,
    )

    const config = buildDocument(app, 8081) as unknown as {
      info: { title: string; version: string; description: string }
      servers: { url: string }[]
      tags: { name: string }[]
      components: { securitySchemes: Record<string, { scheme: string }> }
    }

    expect(config.info.title).toBe('userdb API')
    expect(config.info.version).toBe('2.0.0')
    expect(config.info.description).toContain('Bearer')
    expect(config.servers[0].url).toBe('http://localhost:8081')
    expect(config.tags.map(t => t.name)).toEqual(['Auth', 'Users'])
    expect(config.components.securitySchemes.bearer.scheme).toBe('bearer')
  })
})

describe('setupSwagger', () => {
  it('mounts the UI and exposes the raw document alongside it', () => {
    ;(SwaggerModule.createDocument as jest.Mock).mockReturnValue({ ok: true })

    setupSwagger(app, 8081)

    expect(SwaggerModule.setup).toHaveBeenCalledWith(
      SWAGGER_PATH,
      app,
      { ok: true },
      expect.objectContaining({
        jsonDocumentUrl: 'api-docs.json',
        swaggerOptions: expect.objectContaining({ persistAuthorization: true }),
      }),
    )
  })
})
