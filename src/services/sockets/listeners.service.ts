import User from '../../models/user.model'
import { AppServer, AppSocket } from '../../types/auth'

export const onnewconnect = async (
  conn: AppServer,
  socket: AppSocket,
): Promise<void> => {
  await User.updateOne(
    { name: socket.data.decodedJWT.name },
    { $set: { status: true } },
  )
  const sendData = {
    _id: socket.data.decodedJWT._id,
    name: socket.data.decodedJWT.name,
    status: true,
  }
  conn.emit('status change', JSON.stringify(sendData))
}

export const disconnect = async (
  conn: AppServer,
  socket: AppSocket,
): Promise<void> => {
  await User.updateOne(
    { name: socket.data.decodedJWT.name },
    { $set: { status: false } },
  )
  const sendData = {
    _id: socket.data.decodedJWT._id,
    name: socket.data.decodedJWT.name,
    status: false,
  }
  conn.emit('status change', JSON.stringify(sendData))
}
