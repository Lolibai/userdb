import { NestFactory } from '@nestjs/core'
import { ConfigService } from '@nestjs/config'
import { Logger } from '@nestjs/common'
import { AppModule } from './app.module'
import { setupSwagger } from './swagger'

export const bootstrap = async (): Promise<void> => {
  const app = await NestFactory.create(AppModule)
  const config = app.get(ConfigService)
  const port = config.getOrThrow<number>('port')

  app.setGlobalPrefix('api', { exclude: ['api-docs', 'api-docs.json'] })
  app.enableCors({ origin: config.getOrThrow<string>('corsOrigin') })
  app.enableShutdownHooks()

  setupSwagger(app, port)

  await app.listen(port)
  new Logger('Bootstrap').log(`Listening on ${port}, docs at /api-docs`)
}

/* istanbul ignore next -- entry point, exercised by starting the process */
if (require.main === module) {
  void bootstrap()
}
