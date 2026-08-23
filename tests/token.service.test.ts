jest.mock('../src/models/user.model')
jest.mock('jsonwebtoken')

import jwt from 'jsonwebtoken'
import User from '../src/models/user.model'
import { chackSocketForToken } from '../src/services/token.service'
import { AppSocket } from '../src/types/auth'

const UserMock = User as unknown as jest.Mocked<typeof User>
const jwtMock = jwt as jest.Mocked<typeof jwt>

const socketWith = (token?: string | string[] | null): AppSocket =>
  ({
    handshake: { query: token === undefined ? {} : { token } },
    data: {},
  } as unknown as AppSocket)

describe('token.service.chackSocketForToken', () => {
  let consoleError: jest.SpyInstance

  beforeEach(() => {
    consoleError = jest
      .spyOn(console, 'error')
      .mockImplementation(() => undefined)
  })

  it('marks the user online and lets the handshake through', async () => {
    const payload = { _id: '1', name: 'someone' }
    ;(jwtMock.verify as jest.Mock).mockReturnValue(payload)
    ;(UserMock.find as jest.Mock).mockResolvedValue([{ _id: '1' }])
    ;(UserMock.updateOne as jest.Mock).mockResolvedValue({})
    const socket = socketWith('a.jwt.token')
    const next = jest.fn()

    await chackSocketForToken(socket, next)

    expect(UserMock.updateOne).toHaveBeenCalledWith(
      { name: 'someone' },
      { status: true },
    )
    expect(socket.data.decodedJWT).toEqual(payload)
    expect(next).toHaveBeenCalledWith()
  })

  it('accepts the first value when the query repeats the token', async () => {
    ;(jwtMock.verify as jest.Mock).mockReturnValue({ _id: '1', name: 'a' })
    ;(UserMock.find as jest.Mock).mockResolvedValue([{ _id: '1' }])
    ;(UserMock.updateOne as jest.Mock).mockResolvedValue({})
    const next = jest.fn()

    await chackSocketForToken(socketWith(['first', 'second']), next)

    expect(jwtMock.verify).toHaveBeenCalledWith('first', expect.any(String))
    expect(next).toHaveBeenCalledWith()
  })

  it.each([
    ['absent', undefined],
    ['null', null],
  ])('rejects the handshake when the token is %s', async (_label, token) => {
    const next = jest.fn()

    await chackSocketForToken(socketWith(token), next)

    expect(next).toHaveBeenCalledWith(new Error('Provide token'))
    expect(jwtMock.verify).not.toHaveBeenCalled()
  })

  it('rejects the handshake when verification throws', async () => {
    const error = new Error('jwt malformed')
    ;(jwtMock.verify as jest.Mock).mockImplementation(() => {
      throw error
    })
    const next = jest.fn()

    await chackSocketForToken(socketWith('bad.token'), next)

    expect(consoleError).toHaveBeenCalledWith(error)
    expect(next).toHaveBeenCalledWith(new Error('Invalid token'))
    expect(UserMock.find).not.toHaveBeenCalled()
  })

  it('rejects the handshake when the user no longer exists', async () => {
    ;(jwtMock.verify as jest.Mock).mockReturnValue({ _id: 'gone', name: 'gone' })
    ;(UserMock.find as jest.Mock).mockResolvedValue([])
    const next = jest.fn()
    const socket = socketWith('a.jwt.token')

    await chackSocketForToken(socket, next)

    expect(next).toHaveBeenCalledWith(new Error('Invalid token'))
    expect(UserMock.updateOne).not.toHaveBeenCalled()
    expect(socket.data.decodedJWT).toBeUndefined()
  })

  it('rejects the handshake when the lookup fails', async () => {
    ;(jwtMock.verify as jest.Mock).mockReturnValue({ _id: '1', name: 'a' })
    const error = new Error('db down')
    ;(UserMock.find as jest.Mock).mockRejectedValue(error)
    const next = jest.fn()

    await chackSocketForToken(socketWith('a.jwt.token'), next)

    expect(consoleError).toHaveBeenCalledWith(error)
    expect(next).toHaveBeenCalledWith(new Error('Internal server error'))
  })
})
