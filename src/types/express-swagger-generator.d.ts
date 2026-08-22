declare module 'express-swagger-generator' {
  import { Express } from 'express'

  interface SwaggerOptions {
    swaggerDefinition: Record<string, unknown>
    basedir: string
    files: string[]
  }

  function expressSwaggerGenerator(
    app: Express,
  ): (options: SwaggerOptions) => void

  export = expressSwaggerGenerator
}
