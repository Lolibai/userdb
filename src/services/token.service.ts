import jwt from 'jsonwebtoken' // used to create, sign, and verify tokens
import { ExtendedError } from 'socket.io/dist/namespace'
import User from '../models/user.model'
import { AppSocket, DecodedUser } from '../types/auth'

const SECRET = 'extraterrestrial3power2of1hyper-vomit!'

export const chackSocketForToken = async function(
  socket: AppSocket,
  next: (err?: ExtendedError) => void,
): Promise<void> {
  try {
    const rawToken = socket.handshake.query.token
    if (rawToken === undefined || rawToken === null) {
      return
    }
    const token = Array.isArray(rawToken) ? rawToken[0] : rawToken
    let decodedJWT = {} as DecodedUser
    try {
      // jwt.verify is synchronous when no callback is supplied.
      decodedJWT = jwt.verify(token, SECRET) as DecodedUser
      const user = await User.find({ name: decodedJWT.name })
      if (user.length === 0) {
        return
      }
      await User.updateOne({ name: decodedJWT.name }, { status: true })
    } catch (err) {
      console.error(err)
    }
    socket.data.decodedJWT = decodedJWT
    next()
  } catch (err) {
    console.error(err)
  }
}
