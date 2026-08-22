import { JwtPayload } from 'jsonwebtoken'
import { Server, Socket } from 'socket.io'
import { DefaultEventsMap } from 'socket.io/dist/typed-events'

/**
 * The JWT payload shape this app actually signs and consumes.
 * `auth.controller.login` signs the whole user document, so every field of the
 * user is present at runtime; these are the two that are read anywhere.
 */
export interface DecodedUser extends JwtPayload {
  _id: string
  name: string
}

/** Per-socket state attached by `chackSocketForToken`. */
export interface SocketData {
  decodedJWT: DecodedUser
}

export type AppServer = Server<
  DefaultEventsMap,
  DefaultEventsMap,
  DefaultEventsMap,
  SocketData
>

export type AppSocket = Socket<
  DefaultEventsMap,
  DefaultEventsMap,
  DefaultEventsMap,
  SocketData
>
