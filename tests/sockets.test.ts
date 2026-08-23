jest.mock('../src/models/user.model')
jest.mock('../src/services/token.service')

import User from '../src/models/user.model'
import * as tokenService from '../src/services/token.service'
import {
  disconnect,
  onnewconnect,
} from '../src/services/sockets/listeners.service'
import { onconnect } from '../src/services/sockets/websocket.service'
import { AppServer, AppSocket } from '../src/types/auth'

const UserMock = User as unknown as jest.Mocked<typeof User>

const socketWith = (decodedJWT: { _id: string; name: string }): AppSocket =>
  ({ data: { decodedJWT }, on: jest.fn() } as unknown as AppSocket)

describe('listeners.service', () => {
  const payload = { _id: '1', name: 'someone' }

  beforeEach(() => {
    ;(UserMock.updateOne as jest.Mock).mockResolvedValue({})
  })

  it('marks the user online and broadcasts on connect', async () => {
    const conn = { emit: jest.fn() } as unknown as AppServer

    await onnewconnect(conn, socketWith(payload))

    expect(UserMock.updateOne).toHaveBeenCalledWith(
      { name: 'someone' },
      { $set: { status: true } },
    )
    expect(conn.emit).toHaveBeenCalledWith(
      'status change',
      JSON.stringify({ _id: '1', name: 'someone', status: true }),
    )
  })

  it('marks the user offline and broadcasts on disconnect', async () => {
    const conn = { emit: jest.fn() } as unknown as AppServer

    await disconnect(conn, socketWith(payload))

    expect(UserMock.updateOne).toHaveBeenCalledWith(
      { name: 'someone' },
      { $set: { status: false } },
    )
    expect(conn.emit).toHaveBeenCalledWith(
      'status change',
      JSON.stringify({ _id: '1', name: 'someone', status: false }),
    )
  })
})

describe('websocket.service.onconnect', () => {
  const payload = { _id: '1', name: 'someone' }

  /** Captures the handlers onconnect registers so they can be invoked. */
  const wireUp = () => {
    let middleware!: (socket: AppSocket, next: jest.Mock) => void
    let onConnection!: (socket: AppSocket) => void
    const connection = {
      use: jest.fn(fn => {
        middleware = fn
      }),
      on: jest.fn((event, fn) => {
        onConnection = fn
      }),
      emit: jest.fn(),
    } as unknown as AppServer

    onconnect(connection)
    return { connection, middleware, onConnection }
  }

  beforeEach(() => {
    ;(UserMock.updateOne as jest.Mock).mockResolvedValue({})
  })

  it('registers the token middleware and a connection handler', () => {
    const { connection } = wireUp()

    expect(connection.use).toHaveBeenCalledTimes(1)
    expect(connection.on).toHaveBeenCalledWith(
      'connection',
      expect.any(Function),
    )
  })

  it('delegates the handshake to chackSocketForToken', () => {
    const { middleware } = wireUp()
    const socket = socketWith(payload)
    const next = jest.fn()

    middleware(socket, next)

    expect(tokenService.chackSocketForToken).toHaveBeenCalledWith(socket, next)
  })

  it('announces a new connection and subscribes to its disconnect', async () => {
    // onconnect fires the listeners without awaiting them, so the emit lands a
    // microtask after the update resolves.
    const flush = () => new Promise(resolve => setImmediate(resolve))
    const { connection, onConnection } = wireUp()
    const socket = socketWith(payload)

    onConnection(socket)
    await flush()

    expect(socket.on).toHaveBeenCalledWith('disconnect', expect.any(Function))
    expect(UserMock.updateOne).toHaveBeenCalledWith(
      { name: 'someone' },
      { $set: { status: true } },
    )
    expect(connection.emit).toHaveBeenCalledWith(
      'status change',
      JSON.stringify({ _id: '1', name: 'someone', status: true }),
    )

    // Fire the disconnect handler the connection handler just registered.
    const [, onDisconnect] = (socket.on as jest.Mock).mock.calls[0]
    onDisconnect()
    await flush()

    expect(UserMock.updateOne).toHaveBeenLastCalledWith(
      { name: 'someone' },
      { $set: { status: false } },
    )
    expect(connection.emit).toHaveBeenLastCalledWith(
      'status change',
      JSON.stringify({ _id: '1', name: 'someone', status: false }),
    )
  })
})
