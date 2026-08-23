import express, {
  Express,
  NextFunction,
  Request,
  Response,
} from 'express'
import bodyParser from 'body-parser'
import cors from 'cors'
import expressSwaggerGenerator from 'express-swagger-generator'
import swaggerUi from 'express-swaggerize-ui'
import { port } from './config'
import userRouter from './routes/user.routes'
import authRouter from './routes/auth.routes'

/**
 * `express-swagger-generator` re-reads the route files from disk at runtime, so
 * the glob has to match what is actually on disk next to `app`: `.ts` under
 * `npm run dev` (ts-node runs from `src/`), `.js` under `npm start` (`dist/`).
 */
export const routeGlob = (filename: string): string =>
  `./routes/*.${filename.endsWith('.ts') ? 'ts' : 'js'}`

export const corsHeaders = (
  req: Request,
  res: Response,
  next: NextFunction,
): void => {
  res.header('Access-Control-Allow-Origin', '*')
  res.header(
    'Access-Control-Allow-Headers',
    'Origin, X-Requested-With, Content-Type, Accept',
  )
  res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, DELETE')
  next()
}

/** Builds the Express app. Side-effect free: no DB connection, no listener. */
export const createApp = (): Express => {
  const app = express()
  const expressSwagger = expressSwaggerGenerator(app)

  app.use(cors())
  app.use(bodyParser.json())
  app.use(
    bodyParser.urlencoded({
      extended: true,
    }),
  )

  app.use(corsHeaders)

  app.use('/api', userRouter)
  app.use('/api', authRouter)

  expressSwagger({
    swaggerDefinition: {
      info: {
        description: 'This is a sample server',
        title: 'Swagger',
        version: '1.0.0',
      },
      host: `localhost:${port}`,
      basePath: '/api',
      produces: ['application/json', 'application/xml'],
      schemes: ['http'],
    },
    basedir: __dirname, //app absolute path
    files: [routeGlob(__filename)],
  })

  app.use('/api-docs', swaggerUi())

  return app
}

export default createApp
