import { AppServer, DecodedUser } from './auth'

declare global {
  // Set once in app.ts; read by controllers that need to broadcast.
  // eslint-disable-next-line no-var
  var io: AppServer

  namespace Express {
    interface Request {
      decodedJWT?: DecodedUser
    }
  }
}

export {}
