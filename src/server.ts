import { createServer } from 'http'
import mongoose from 'mongoose'
import { Server } from 'socket.io'
import { createApp } from './app'
import { database, databaseName, port } from './config'
import { onconnect } from './services/sockets/websocket.service'
import { AppServer } from './types/auth'

export const startServer = (): void => {
  const app = createApp()

  // connect() rejects on server-selection failure; without a handler that is an
  // unhandled rejection and Node kills the process. Log and keep the HTTP
  // server up — queries then fail individually with a buffering timeout.
  mongoose.connect(database, { dbName: databaseName }).catch(err => {
    console.error('MongoDB connection error:', err)
  })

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
}

startServer()
