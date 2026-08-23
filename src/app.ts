import express, {
  Express,
  NextFunction,
  Request,
  Response,
} from 'express'
import bodyParser from 'body-parser'
import cors from 'cors'
import swaggerUi from 'swagger-ui-express'
import userRouter from './routes/user.routes'
import authRouter from './routes/auth.routes'
import { buildSpec } from './swagger'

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

  const spec = buildSpec(__dirname, __filename)

  app.get('/api-docs.json', (req: Request, res: Response) => {
    res.json(spec)
  })
  app.use(
    '/api-docs',
    swaggerUi.serve,
    swaggerUi.setup(spec, {
      customSiteTitle: 'userdb API',
      swaggerOptions: {
        persistAuthorization: true,
        displayRequestDuration: true,
        docExpansion: 'list',
        filter: true,
      },
    }),
  )

  return app
}

export default createApp
