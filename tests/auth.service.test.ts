jest.mock('../src/models/user.model')
jest.mock('jsonwebtoken')

import jwt from 'jsonwebtoken'
import User from '../src/models/user.model'
import { protectRoute } from '../src/services/auth.service'
import { mockRequest, mockResponse } from './helpers'

const UserMock = User as unknown as jest.Mocked<typeof User>
const jwtMock = jwt as jest.Mocked<typeof jwt>

const ERROR_CODES = { EXPIRED_TOKEN_ERROR: 2, EMPTY_FIELD_ERROR: 3 }
const authed = { headers: { authorization: 'a.jwt.token' } }

describe('auth.service.protectRoute', () => {
  it('attaches the payload and continues for a known user', async () => {
    const payload = { _id: '1', name: 'someone' }
    ;(jwtMock.verify as jest.Mock).mockReturnValue(payload)
    ;(UserMock.find as jest.Mock).mockResolvedValue([{ _id: '1' }])
    const req = mockRequest(authed as never)
    const res = mockResponse()
    const next = jest.fn()

    await protectRoute(req, res, next)

    expect(jwtMock.verify).toHaveBeenCalledWith('a.jwt.token', expect.any(String))
    expect(UserMock.find).toHaveBeenCalledWith({ _id: '1' })
    expect(req.decodedJWT).toEqual(payload)
    expect(next).toHaveBeenCalled()
    expect(res.json).not.toHaveBeenCalled()
  })

  it('answers 401 when no Authorization header is present', async () => {
    const res = mockResponse()
    const next = jest.fn()

    await protectRoute(mockRequest(), res, next)

    expect(res.status).toHaveBeenCalledWith(401)
    expect(res.json).toHaveBeenCalledWith({
      errorCode: ERROR_CODES.EMPTY_FIELD_ERROR,
      message: 'Provide token',
    })
    expect(next).not.toHaveBeenCalled()
  })

  it('answers 401 when the request carries no headers at all', async () => {
    const res = mockResponse()
    const next = jest.fn()

    await protectRoute({ headers: undefined } as never, res, next)

    expect(res.status).toHaveBeenCalledWith(401)
    expect(next).not.toHaveBeenCalled()
  })

  it('answers 400 when the token cannot be verified', async () => {
    ;(jwtMock.verify as jest.Mock).mockImplementation(() => {
      throw new Error('jwt expired')
    })
    const res = mockResponse()
    const next = jest.fn()

    await protectRoute(mockRequest(authed as never), res, next)

    expect(res.status).toHaveBeenCalledWith(400)
    expect(res.json).toHaveBeenCalledWith({
      errorCode: ERROR_CODES.EXPIRED_TOKEN_ERROR,
      message: 'jwt expired',
    })
    expect(next).not.toHaveBeenCalled()
  })

  it('answers 401 and stops when the token names a deleted user', async () => {
    ;(jwtMock.verify as jest.Mock).mockReturnValue({ _id: 'gone' })
    ;(UserMock.find as jest.Mock).mockResolvedValue([])
    const res = mockResponse()
    const next = jest.fn()

    await protectRoute(mockRequest(authed as never), res, next)

    expect(res.status).toHaveBeenCalledWith(401)
    expect(res.json).toHaveBeenCalledWith({
      errorCode: ERROR_CODES.EXPIRED_TOKEN_ERROR,
      message: 'Invalid token',
    })
    // The regression this guards: falling through to next() here let the
    // controller send a second response, which killed the process.
    expect(next).not.toHaveBeenCalled()
  })

  it('treats a null verification result as an invalid token', async () => {
    ;(jwtMock.verify as jest.Mock).mockReturnValue(null)
    const res = mockResponse()
    const next = jest.fn()

    await protectRoute(mockRequest(authed as never), res, next)

    expect(res.status).toHaveBeenCalledWith(400)
    expect(res.json).toHaveBeenCalledWith({
      errorCode: ERROR_CODES.EXPIRED_TOKEN_ERROR,
      message: 'Invalid token',
    })
    expect(UserMock.find).not.toHaveBeenCalled()
    expect(next).not.toHaveBeenCalled()
  })

  it('falls back to 401 when next() itself throws', async () => {
    ;(jwtMock.verify as jest.Mock).mockReturnValue({ _id: '1' })
    ;(UserMock.find as jest.Mock).mockResolvedValue([{ _id: '1' }])
    const error = new Error('downstream exploded')
    const next = jest.fn(() => {
      throw error
    })
    const res = mockResponse()

    await protectRoute(mockRequest(authed as never), res, next)

    expect(res.status).toHaveBeenLastCalledWith(401)
    expect(res.send).toHaveBeenCalledWith(error)
  })
})
