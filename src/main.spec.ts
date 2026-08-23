import { NestFactory } from '@nestjs/core'
import { ConfigService } from '@nestjs/config'
import { bootstrap } from './main'
import { setupSwagger } from './swagger'

jest.mock('@nestjs/core', () => ({ NestFactory: { create: jest.fn() } }))
jest.mock('./swagger', () => ({ setupSwagger: jest.fn() }))
jest.mock('./app.module', () => ({ AppModule: class {} }))

describe('bootstrap', () => {
  it('applies the /api prefix, CORS, shutdown hooks and swagger, then listens', async () => {
    const config = {
      getOrThrow: jest.fn((key: string) =>
        key === 'port' ? 8081 : 'http://localhost:3000',
      ),
    } as unknown as ConfigService
    const app = {
      get: jest.fn().mockReturnValue(config),
      setGlobalPrefix: jest.fn(),
      enableCors: jest.fn(),
      enableShutdownHooks: jest.fn(),
      listen: jest.fn().mockResolvedValue(undefined),
    }
    ;(NestFactory.create as jest.Mock).mockResolvedValue(app)

    await bootstrap()

    // The docs must stay off the /api prefix or their URLs move.
    expect(app.setGlobalPrefix).toHaveBeenCalledWith('api', {
      exclude: ['api-docs', 'api-docs.json'],
    })
    expect(app.enableCors).toHaveBeenCalledWith({
      origin: 'http://localhost:3000',
    })
    expect(app.enableShutdownHooks).toHaveBeenCalled()
    expect(setupSwagger).toHaveBeenCalledWith(app, 8081)
    expect(app.listen).toHaveBeenCalledWith(8081)
  })
})
