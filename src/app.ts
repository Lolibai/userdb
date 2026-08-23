import express, { NextFunction, Request, Response } from 'express'
import bodyParser from 'body-parser'
import mongoose from 'mongoose'
import cors from 'cors'
import { createServer } from 'http'
import { Server } from 'socket.io'
import expressSwaggerGenerator from 'express-swagger-generator'
import swaggerUi from 'express-swaggerize-ui'
import { database, databaseName } from './config'
import userRouter from './routes/user.routes'
import authRouter from './routes/auth.routes'
import { onconnect } from './services/sockets/websocket.service'
import { AppServer } from './types/auth'

const app = express()
const port = Number(process.env.PORT ?? 8081)
const expressSwagger = expressSwaggerGenerator(app)

// connect() rejects on server-selection failure; without a handler that is an
// unhandled rejection and Node kills the process. Log and keep the HTTP server
// up — queries then fail individually with a buffering timeout.
mongoose.connect(database, { dbName: databaseName }).catch(err => {
  console.error('MongoDB connection error:', err)
})

app.use(cors())
app.use(bodyParser.json())
app.use(
  bodyParser.urlencoded({
    extended: true,
  }),
)

app.use((req: Request, res: Response, next: NextFunction) => {
  res.header('Access-Control-Allow-Origin', '*')
  res.header(
    'Access-Control-Allow-Headers',
    'Origin, X-Requested-With, Content-Type, Accept',
  )
  res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, DELETE')
  next()
})

app.use('/api', userRouter)
app.use('/api', authRouter)

const options = {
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
  // The generator scans route files from disk at runtime, so the glob has to
  // match whatever is actually on disk next to us: .ts under `npm run dev`
  // (ts-node runs from src/), .js under `npm start` (compiled into dist/).
  files: [`./routes/*.${__filename.endsWith('.ts') ? 'ts' : 'js'}`],
}
expressSwagger(options)

app.use('/api-docs', swaggerUi())

const server = createServer(app)

const io: AppServer = new Server(server, {
  cors: {
    origin: 'http://localhost:3000',
  },
})

global.io = io

onconnect(io)

server.listen(port, function() {
  console.log(`Server is listenings ${port} port`)
})
