import { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import User from '../models/user.model'
import { DecodedUser } from '../types/auth'

const SECRET = 'extraterrestrial3power2of1hyper-vomit!'

const ERROR_CODES = {
  INVALID_PASSWORD_ERROR: 1,
  EXPIRED_TOKEN_ERROR: 2,
  EMPTY_FIELD_ERROR: 3,
  USER_DOESNT_EXIST: 4,
  INTERNAL_SERVER_ERROR: 5,
  NOT_ROOM_ADMIN: 6,
}

export const protectRoute = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    if (req.headers && req.headers.authorization) {
      const token = req.headers.authorization
      let decodedJWT = {} as DecodedUser
      try {
        // jwt.verify is synchronous when no callback is supplied.
        const verified = jwt.verify(token, SECRET) as DecodedUser | null
        if (verified === null) {
          // A returned rejected promise escapes this function's own catch, and
          // Express never awaits middleware — that would be an unhandled
          // rejection. Answer the request instead.
          res.status(400)
          res.json({
            errorCode: ERROR_CODES.EXPIRED_TOKEN_ERROR,
            message: 'Invalid token',
          })
          return
        }
        decodedJWT = verified
        const user = await User.find({ _id: decodedJWT._id })
        if (user.length === 0) {
          res.status(401)
          res.json({
            errorCode: ERROR_CODES.EXPIRED_TOKEN_ERROR,
            message: 'Invalid token',
          })
          return
        }
      } catch (err) {
        res.status(400)
        res.json({
          errorCode: ERROR_CODES.EXPIRED_TOKEN_ERROR,
          message: 'jwt expired',
        })
        return
      }
      req.decodedJWT = decodedJWT
      next()
    } else {
      res.status(401)
      res.json({
        errorCode: ERROR_CODES.EMPTY_FIELD_ERROR,
        message: `Provide token`,
      })
    }
  } catch (err) {
    res.status(401).send(err)
  }
}
