import { Request, Response } from 'express'
import { SortOrder } from 'mongoose'
import bcrypt from 'bcrypt'
import User from '../models/user.model'

export const root = (req: Request, res: Response): void => {
  res.send('HELLO WORLD')
}

export const getAllUsers = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const count = await User.countDocuments()
    const orderBy = String(req.query.orderBy)
    const order = String(req.query.order) as SortOrder
    const page = Number(req.query.page)
    const perPage = Number(req.query.perPage)

    try {
      const users = await User.find({})
        .sort([[orderBy, order]])
        .skip(page * perPage - perPage)
        .limit(perPage)
        .select({ name: 1, _id: 1, status: 1 })
        .exec()
      console.log('users', users)
      res.json({ total: count, users })
    } catch (err) {
      res.json({ message: 'getAllUsers', error: err })
    }
  } catch (err) {
    console.error(err)
  }
}

export const getUserById = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const user = await User.findOne({
      _id: req.params.id,
    }).exec()
    res.json(user)
  } catch (err) {
    res.json({ message: 'getUserById', error: err })
  }
}

export const createUser = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const password = await bcrypt.hash(req.body.password, 10)
    const user = new User({ ...req.body, password })

    try {
      const savedUser = await user.save()
      const { password: _password, ...newUser } = savedUser.toObject()
      global.io.emit('new user', newUser)
      res.json(newUser)
    } catch (err) {
      res.status(409)
      res.json({ message: 'createUser', error: err })
    }
  } catch (err) {
    console.log('err: ', err)
  }
}

export const updateUser = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const newUser = await User.findOneAndUpdate(
      {
        _id: req.body.id,
      },
      {
        $set: req.body,
      },
      {
        new: true,
      },
    )
    res.json(newUser)
  } catch (err) {
    res.status(400).json({ message: 'updateUser', error: err })
  }
}

export const removeUser = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    await User.findOneAndDelete({
      _id: req.params.id,
    })
    res.json({
      message: `The user with id ${req.params.id} was deleted!`,
      id: req.params.id,
    })
  } catch (err) {
    res.json({ message: 'removeUser', error: err })
  }
}

export const removeAllUsers = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    await User.deleteMany({})
    res.json({ message: `Users were deleted!` })
  } catch (err) {
    res.json({ message: 'removeAllUsers', error: err })
  }
}
