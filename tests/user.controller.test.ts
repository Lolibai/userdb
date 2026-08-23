jest.mock('../src/models/user.model')
jest.mock('bcrypt')

import bcrypt from 'bcrypt'
import User from '../src/models/user.model'
import * as controller from '../src/controllers/user.controller'
import { mockRequest, mockResponse } from './helpers'

const UserMock = User as unknown as jest.Mocked<typeof User> & jest.Mock
const bcryptMock = bcrypt as jest.Mocked<typeof bcrypt>

/** Mirrors the chained query builder used by getAllUsers. */
const findChain = (result: unknown, rejects = false) => {
  const chain = {
    sort: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    exec: jest.fn(() =>
      rejects ? Promise.reject(result) : Promise.resolve(result),
    ),
  }
  ;(UserMock.find as jest.Mock).mockReturnValue(chain)
  return chain
}

describe('user.controller', () => {
  let consoleLog: jest.SpyInstance
  let consoleError: jest.SpyInstance

  beforeEach(() => {
    consoleLog = jest.spyOn(console, 'log').mockImplementation(() => undefined)
    consoleError = jest
      .spyOn(console, 'error')
      .mockImplementation(() => undefined)
    global.io = { emit: jest.fn() } as never
  })

  describe('root', () => {
    it('sends the placeholder greeting', () => {
      const res = mockResponse()

      controller.root(mockRequest(), res)

      expect(res.send).toHaveBeenCalledWith('HELLO WORLD')
    })
  })

  describe('getAllUsers', () => {
    const query = { orderBy: 'name', order: 'asc', page: '2', perPage: '10' }

    it('returns the total alongside the requested page', async () => {
      ;(UserMock.countDocuments as jest.Mock).mockResolvedValue(42)
      const users = [{ name: 'a' }]
      const chain = findChain(users)
      const res = mockResponse()

      await controller.getAllUsers(mockRequest({ query } as never), res)

      expect(chain.sort).toHaveBeenCalledWith([['name', 'asc']])
      expect(chain.skip).toHaveBeenCalledWith(10) // (2 * 10) - 10
      expect(chain.limit).toHaveBeenCalledWith(10)
      expect(chain.select).toHaveBeenCalledWith({ name: 1, _id: 1, status: 1 })
      expect(res.json).toHaveBeenCalledWith({ total: 42, users })
      expect(consoleLog).toHaveBeenCalledWith('users', users)
    })

    it('reports a query failure', async () => {
      ;(UserMock.countDocuments as jest.Mock).mockResolvedValue(1)
      const error = new Error('find failed')
      findChain(error, true)
      const res = mockResponse()

      await controller.getAllUsers(mockRequest({ query } as never), res)

      expect(res.json).toHaveBeenCalledWith({
        message: 'getAllUsers',
        error,
      })
    })

    it('logs and answers nothing when counting throws', async () => {
      const error = new Error('count failed')
      ;(UserMock.countDocuments as jest.Mock).mockRejectedValue(error)
      const res = mockResponse()

      await controller.getAllUsers(mockRequest({ query } as never), res)

      expect(consoleError).toHaveBeenCalledWith(error)
      expect(res.json).not.toHaveBeenCalled()
    })
  })

  describe('getUserById', () => {
    it('returns the user', async () => {
      const user = { _id: 'abc', name: 'a' }
      ;(UserMock.findOne as jest.Mock).mockReturnValue({
        exec: jest.fn().mockResolvedValue(user),
      })
      const res = mockResponse()

      await controller.getUserById(
        mockRequest({ params: { id: 'abc' } } as never),
        res,
      )

      expect(UserMock.findOne).toHaveBeenCalledWith({ _id: 'abc' })
      expect(res.json).toHaveBeenCalledWith(user)
    })

    it('reports a lookup failure', async () => {
      const error = new Error('boom')
      ;(UserMock.findOne as jest.Mock).mockReturnValue({
        exec: jest.fn().mockRejectedValue(error),
      })
      const res = mockResponse()

      await controller.getUserById(
        mockRequest({ params: { id: 'abc' } } as never),
        res,
      )

      expect(res.json).toHaveBeenCalledWith({
        message: 'getUserById',
        error,
      })
    })
  })

  describe('createUser', () => {
    const body = { name: 'newbie', password: 'plain' }

    it('hashes the password, strips it from the response and emits "new user"', async () => {
      ;(bcryptMock.hash as jest.Mock).mockResolvedValue('hashed')
      const saved = {
        toObject: () => ({
          _id: '1',
          name: 'newbie',
          password: 'hashed',
          status: false,
        }),
      }
      ;(UserMock as unknown as jest.Mock).mockImplementation(() => ({
        save: jest.fn().mockResolvedValue(saved),
      }))
      const res = mockResponse()

      await controller.createUser(mockRequest({ body } as never), res)

      expect(bcryptMock.hash).toHaveBeenCalledWith('plain', 10)
      expect(UserMock).toHaveBeenCalledWith({
        name: 'newbie',
        password: 'hashed',
      })
      const expected = { _id: '1', name: 'newbie', status: false }
      expect(global.io.emit).toHaveBeenCalledWith('new user', expected)
      expect(res.json).toHaveBeenCalledWith(expected)
      expect(res.status).not.toHaveBeenCalled()
    })

    it('answers 409 when the save is rejected', async () => {
      ;(bcryptMock.hash as jest.Mock).mockResolvedValue('hashed')
      const error = new Error('duplicate key')
      ;(UserMock as unknown as jest.Mock).mockImplementation(() => ({
        save: jest.fn().mockRejectedValue(error),
      }))
      const res = mockResponse()

      await controller.createUser(mockRequest({ body } as never), res)

      expect(res.status).toHaveBeenCalledWith(409)
      expect(res.json).toHaveBeenCalledWith({
        message: 'createUser',
        error,
      })
    })

    it('logs and answers nothing when hashing throws', async () => {
      const error = new Error('hash failed')
      ;(bcryptMock.hash as jest.Mock).mockRejectedValue(error)
      const res = mockResponse()

      await controller.createUser(mockRequest({ body } as never), res)

      expect(consoleLog).toHaveBeenCalledWith('err: ', error)
      expect(res.json).not.toHaveBeenCalled()
    })
  })

  describe('updateUser', () => {
    it('returns the updated document', async () => {
      const updated = { _id: '1', name: 'renamed' }
      ;(UserMock.findOneAndUpdate as jest.Mock).mockResolvedValue(updated)
      const res = mockResponse()

      await controller.updateUser(
        mockRequest({ body: { id: '1', name: 'renamed' } } as never),
        res,
      )

      expect(UserMock.findOneAndUpdate).toHaveBeenCalledWith(
        { _id: '1' },
        { $set: { id: '1', name: 'renamed' } },
        { new: true },
      )
      expect(res.json).toHaveBeenCalledWith(updated)
    })

    it('answers 400 when the update fails', async () => {
      const error = new Error('nope')
      ;(UserMock.findOneAndUpdate as jest.Mock).mockRejectedValue(error)
      const res = mockResponse()

      await controller.updateUser(
        mockRequest({ body: { id: '1' } } as never),
        res,
      )

      expect(res.status).toHaveBeenCalledWith(400)
      expect(res.json).toHaveBeenCalledWith({
        message: 'updateUser',
        error,
      })
    })
  })

  describe('removeUser', () => {
    it('confirms the deletion', async () => {
      ;(UserMock.findOneAndDelete as jest.Mock).mockResolvedValue({})
      const res = mockResponse()

      await controller.removeUser(
        mockRequest({ params: { id: 'xyz' } } as never),
        res,
      )

      expect(UserMock.findOneAndDelete).toHaveBeenCalledWith({ _id: 'xyz' })
      expect(res.json).toHaveBeenCalledWith({
        message: 'The user with id xyz was deleted!',
        id: 'xyz',
      })
    })

    it('reports a deletion failure', async () => {
      const error = new Error('boom')
      ;(UserMock.findOneAndDelete as jest.Mock).mockRejectedValue(error)
      const res = mockResponse()

      await controller.removeUser(
        mockRequest({ params: { id: 'xyz' } } as never),
        res,
      )

      expect(res.json).toHaveBeenCalledWith({
        message: 'removeUser',
        error,
      })
    })
  })

  describe('removeAllUsers', () => {
    it('deletes every user', async () => {
      ;(UserMock.deleteMany as jest.Mock).mockResolvedValue({ deletedCount: 3 })
      const res = mockResponse()

      await controller.removeAllUsers(mockRequest(), res)

      expect(UserMock.deleteMany).toHaveBeenCalledWith({})
      expect(res.json).toHaveBeenCalledWith({ message: 'Users were deleted!' })
    })

    it('reports a failure', async () => {
      const error = new Error('boom')
      ;(UserMock.deleteMany as jest.Mock).mockRejectedValue(error)
      const res = mockResponse()

      await controller.removeAllUsers(mockRequest(), res)

      expect(res.json).toHaveBeenCalledWith({
        message: 'removeAllUsers',
        error,
      })
    })
  })
})
