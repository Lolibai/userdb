jest.mock('../src/models/user.model')
jest.mock('bcrypt')
jest.mock('jsonwebtoken')

import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
import User from '../src/models/user.model'
import { login } from '../src/controllers/auth.controller'
import { mockRequest, mockResponse } from './helpers'

const UserMock = User as unknown as jest.Mocked<typeof User>
const bcryptMock = bcrypt as jest.Mocked<typeof bcrypt>
const jwtMock = jwt as jest.Mocked<typeof jwt>

const ERROR_CODES = {
  INVALID_PASSWORD_ERROR: 1,
  EMPTY_FIELD_ERROR: 3,
  USER_DOESNT_EXIST: 4,
  INTERNAL_SERVER_ERROR: 5,
}

const storedUser = (overrides: Record<string, unknown> = {}) => ({
  password: 'hashed',
  toObject: () => ({
    _id: '1',
    name: 'someone',
    password: 'hashed',
    status: false,
    ...overrides,
  }),
})

/** bcrypt.compare's callback overload, resolved with the given verdict. */
const compareYields = (result: boolean | null, err: Error | null = null) => {
  ;(bcryptMock.compare as unknown as jest.Mock).mockImplementation(
    (_pw, _hash, cb: (e: Error | null, r: boolean | null) => void) =>
      cb(err, result),
  )
}

describe('auth.controller.login', () => {
  let consoleError: jest.SpyInstance

  beforeEach(() => {
    consoleError = jest
      .spyOn(console, 'error')
      .mockImplementation(() => undefined)
  })

  describe('field validation', () => {
    it.each([
      ['null', null],
      ['undefined', undefined],
      ['empty', ''],
    ])('rejects a %s name without touching the database', async (_l, name) => {
      const res = mockResponse()

      await login(mockRequest({ body: { name, password: 'pw' } } as never), res)

      expect(res.status).toHaveBeenCalledWith(400)
      expect(res.json).toHaveBeenCalledWith({
        errorCode: ERROR_CODES.EMPTY_FIELD_ERROR,
        message: "Provide user's name",
      })
      expect(res.json).toHaveBeenCalledTimes(1)
      expect(UserMock.findOne).not.toHaveBeenCalled()
    })

    it.each([
      ['null', null],
      ['undefined', undefined],
      ['empty', ''],
    ])(
      'rejects a %s password without touching the database',
      async (_l, password) => {
        const res = mockResponse()

        await login(
          mockRequest({ body: { name: 'someone', password } } as never),
          res,
        )

        expect(res.status).toHaveBeenCalledWith(400)
        expect(res.json).toHaveBeenCalledWith({
          errorCode: ERROR_CODES.EMPTY_FIELD_ERROR,
          message: "Provide user's password",
        })
        expect(res.json).toHaveBeenCalledTimes(1)
        expect(UserMock.findOne).not.toHaveBeenCalled()
      },
    )
  })

  it('signs a token and returns the user without its password hash', async () => {
    ;(UserMock.findOne as jest.Mock).mockResolvedValue(storedUser())
    compareYields(true)
    ;(jwtMock.sign as jest.Mock).mockReturnValue('a.jwt.token')
    const res = mockResponse()

    await login(
      mockRequest({ body: { name: 'someone', password: 'pw' } } as never),
      res,
    )

    expect(jwtMock.sign).toHaveBeenCalledWith(
      { _id: '1', name: 'someone', password: 'hashed', status: false },
      expect.any(String),
      { expiresIn: '10h' },
    )
    expect(res.status).toHaveBeenCalledWith(200)
    expect(res.json).toHaveBeenCalledWith({
      token: 'a.jwt.token',
      user: { _id: '1', name: 'someone', status: false },
    })
  })

  it('reports an unknown user and stops', async () => {
    ;(UserMock.findOne as jest.Mock).mockResolvedValue(null)
    const res = mockResponse()

    await login(
      mockRequest({ body: { name: 'ghost', password: 'pw' } } as never),
      res,
    )

    expect(res.status).toHaveBeenCalledWith(400)
    expect(res.json).toHaveBeenCalledWith({
      errorCode: ERROR_CODES.USER_DOESNT_EXIST,
      message: 'User with name "ghost" doesn\'t exist',
    })
    expect(res.json).toHaveBeenCalledTimes(1)
    expect(jwtMock.sign).not.toHaveBeenCalled()
  })

  it('never issues a token when the password is wrong', async () => {
    ;(UserMock.findOne as jest.Mock).mockResolvedValue(storedUser())
    compareYields(false)
    const res = mockResponse()

    await login(
      mockRequest({ body: { name: 'someone', password: 'wrong' } } as never),
      res,
    )

    expect(res.status).toHaveBeenCalledWith(400)
    expect(res.json).toHaveBeenCalledWith({
      errorCode: ERROR_CODES.INVALID_PASSWORD_ERROR,
      message: 'Invalid password',
    })
    // The regression this guards: the handler used to fall through and send a
    // second response carrying a perfectly valid token.
    expect(res.json).toHaveBeenCalledTimes(1)
    expect(jwtMock.sign).not.toHaveBeenCalled()
  })

  it('answers 500 with the message of a rejected lookup', async () => {
    ;(UserMock.findOne as jest.Mock).mockRejectedValue(new Error('db down'))
    const res = mockResponse()

    await login(
      mockRequest({ body: { name: 'someone', password: 'pw' } } as never),
      res,
    )

    expect(res.status).toHaveBeenCalledWith(500)
    expect(res.json).toHaveBeenCalledWith({
      errorCode: ERROR_CODES.INTERNAL_SERVER_ERROR,
      message: 'db down',
    })
  })

  it('stringifies a non-Error rejection', async () => {
    ;(UserMock.findOne as jest.Mock).mockRejectedValue('plain string failure')
    const res = mockResponse()

    await login(
      mockRequest({ body: { name: 'someone', password: 'pw' } } as never),
      res,
    )

    expect(res.json).toHaveBeenCalledWith({
      errorCode: ERROR_CODES.INTERNAL_SERVER_ERROR,
      message: 'plain string failure',
    })
  })

  it('surfaces a bcrypt failure through the 500 handler', async () => {
    ;(UserMock.findOne as jest.Mock).mockResolvedValue(storedUser())
    compareYields(null, new Error('bcrypt exploded'))
    const res = mockResponse()

    await login(
      mockRequest({ body: { name: 'someone', password: 'pw' } } as never),
      res,
    )

    expect(res.status).toHaveBeenCalledWith(500)
    expect(res.json).toHaveBeenCalledWith({
      errorCode: ERROR_CODES.INTERNAL_SERVER_ERROR,
      message: 'bcrypt exploded',
    })
  })

  it('logs when the query throws synchronously', async () => {
    const error = new Error('findOne blew up')
    ;(UserMock.findOne as jest.Mock).mockImplementation(() => {
      throw error
    })
    const res = mockResponse()

    await login(
      mockRequest({ body: { name: 'someone', password: 'pw' } } as never),
      res,
    )

    expect(consoleError).toHaveBeenCalledWith(error)
    expect(res.json).not.toHaveBeenCalled()
  })
})
