import { Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import bcrypt from 'bcrypt'
import User, { UserDocument } from '../models/user.model'

const TOKEN_EXPIRATION_TIME = '10h'
const SECRET = 'extraterrestrial3power2of1hyper-vomit!'
const ERROR_CODES = {
  INVALID_PASSWORD_ERROR: 1,
  EXPIRED_TOKEN_ERROR: 2,
  EMPTY_FIELD_ERROR: 3,
  USER_DOESNT_EXIST: 4,
  INTERNAL_SERVER_ERROR: 5,
  NOT_ROOM_ADMIN: 6,
}
const isValidPassword = (
  user: UserDocument,
  password: string,
): Promise<boolean> => {
  return new Promise<boolean>((resolve, reject) => {
    return bcrypt.compare(password, user.password, (err, result) => {
      if (err) {
        reject(err)
      }
      resolve(result)
    })
  })
}
export const login = async (req: Request, res: Response): Promise<void> => {
  try {
    if (
      req.body.name === null ||
      req.body.name === undefined ||
      req.body.name.length === 0
    ) {
      res.status(400)
      res.json({
        errorCode: ERROR_CODES.EMPTY_FIELD_ERROR,
        message: "Provide user's name",
      })
      return
    }
    if (
      req.body.password === null ||
      req.body.password === undefined ||
      req.body.password.length === 0
    ) {
      res.status(400)
      res.json({
        errorCode: ERROR_CODES.EMPTY_FIELD_ERROR,
        message: "Provide user's password",
      })
      return
    }
    return User.findOne({ name: req.body.name })
      .then(async user => {
        if (user === null) {
          res.status(400)
          res.json({
            errorCode: ERROR_CODES.USER_DOESNT_EXIST,
            message: `User with name "${req.body.name}" doesn't exist`,
          })
          return
        }
        if ((await isValidPassword(user, req.body.password)) === false) {
          res.status(400)
          res.json({
            errorCode: ERROR_CODES.INVALID_PASSWORD_ERROR,
            message: 'Invalid password',
          })
          return
        }
        const token = jwt.sign(user.toObject(), SECRET, {
          expiresIn: TOKEN_EXPIRATION_TIME,
        })
        const { password: _password, ...newUser } = user.toObject()
        res.status(200)
        res.json({ token, user: newUser })
      })
      .catch((err: unknown) => {
        res.status(500)
        res.json({
          errorCode: ERROR_CODES.INTERNAL_SERVER_ERROR,
          message: err instanceof Error ? err.message : String(err),
        })
      })
  } catch (err) {
    console.error(err)
  }
}
