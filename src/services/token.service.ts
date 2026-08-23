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
      next(new Error('Provide token'))
      return
    }
    const token = Array.isArray(rawToken) ? rawToken[0] : rawToken
    let decodedJWT: DecodedUser
    try {
      // jwt.verify is synchronous when no callback is supplied.
      decodedJWT = jwt.verify(token, SECRET) as DecodedUser
    } catch (err) {
      console.error(err)
      next(new Error('Invalid token'))
      return
    }
    const user = await User.find({ name: decodedJWT.name })
    if (user.length === 0) {
      next(new Error('Invalid token'))
      return
    }
    await User.updateOne({ name: decodedJWT.name }, { status: true })
    // Only reached with a verified payload, so listeners can rely on
    // socket.data.decodedJWT being populated.
    socket.data.decodedJWT = decodedJWT
    next()
  } catch (err) {
    console.error(err)
    next(new Error('Internal server error'))
  }
}
