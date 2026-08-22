import * as authService from '../token.service'
import * as listeners from './listeners.service'
import { AppServer } from '../../types/auth'

export const onconnect = (connection: AppServer): void => {
  connection.use((socket, next) => {
    void authService.chackSocketForToken(socket, next)
  })
  connection.on('connection', socket => {
    void listeners.onnewconnect(connection, socket)

    socket.on('disconnect', () => {
      void listeners.disconnect(connection, socket)
    })
  })
}
