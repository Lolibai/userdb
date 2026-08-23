import { INestApplication } from '@nestjs/common'
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'

export const SWAGGER_PATH = 'api-docs'

export const buildDocument = (app: INestApplication, port: number) =>
  SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('userdb API')
      .setDescription(
        [
          'User directory with JWT auth and a Socket.IO presence layer.',
          '',
          '**Authentication.** `POST /api/auth/login` returns a token; send it',
          'as `Authorization: Bearer <token>`. Every endpoint except that one',
          'and `POST /api/users` (registration) requires it.',
          '',
          '**Presence.** Connect a Socket.IO client with `?token=<jwt>`. The',
          'server emits `status change` when a user goes on- or offline, and',
          '`new user` when someone registers.',
        ].join('\n'),
      )
      .setVersion('2.0.0')
      .addServer(`http://localhost:${port}`, 'Local server')
      .addTag('Auth', 'Login and token issuing')
      .addTag('Users', 'Operations about users')
      .addBearerAuth(
        { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        'bearer',
      )
      .build(),
  )

export const setupSwagger = (app: INestApplication, port: number): void => {
  const document = buildDocument(app, port)

  SwaggerModule.setup(SWAGGER_PATH, app, document, {
    jsonDocumentUrl: `${SWAGGER_PATH}.json`,
    customSiteTitle: 'userdb API',
    swaggerOptions: {
      persistAuthorization: true,
      displayRequestDuration: true,
      docExpansion: 'list',
      filter: true,
    },
  })
}
