declare module 'express-swaggerize-ui' {
  import { RequestHandler } from 'express'

  function swaggerizeUi(options?: Record<string, unknown>): RequestHandler

  export = swaggerizeUi
}
