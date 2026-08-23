import { Test } from '@nestjs/testing'
import { Logger } from '@nestjs/common'
import { Server, Socket } from 'socket.io'
import {
  PresenceGateway,
  PresenceSocket,
  readToken,
} from './presence.gateway'
import { AuthService } from '../auth/auth.service'
import { UsersService } from '../users/users.service'
import { UserDto } from '../users/dto/user-response.dto'

const socketWith = (
  handshake: { auth?: unknown; query?: unknown },
  data: Record<string, unknown> = {},
): PresenceSocket =>
  ({ handshake, data } as unknown as PresenceSocket)

describe('readToken', () => {
  it.each([
    ['auth.token', { auth: { token: 'from-auth' }, query: {} }, 'from-auth'],
    ['query.token', { auth: {}, query: { token: 'from-query' } }, 'from-query'],
    [
      'the first of a repeated query value',
      { auth: {}, query: { token: ['first', 'second'] } },
      'first',
    ],
  ])('reads the token from %s', (_label, handshake, expected) => {
    expect(readToken(socketWith(handshake) as unknown as Socket)).toBe(expected)
  })

  it.each([
    ['nothing is supplied', { auth: {}, query: {} }],
    ['the value is empty', { auth: {}, query: { token: '' } }],
    ['the value is not a string', { auth: {}, query: { token: 42 } }],
  ])('returns undefined when %s', (_label, handshake) => {
    expect(
      readToken(socketWith(handshake) as unknown as Socket),
    ).toBeUndefined()
  })

  it('prefers auth over query', () => {
    const token = readToken(
      socketWith({
        auth: { token: 'auth' },
        query: { token: 'query' },
      }) as unknown as Socket,
    )

    expect(token).toBe('auth')
  })
})

describe('PresenceGateway', () => {
  let gateway: PresenceGateway
  let auth: jest.Mocked<AuthService>
  let users: jest.Mocked<UsersService>
  let server: { emit: jest.Mock; use: jest.Mock }

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        PresenceGateway,
        { provide: AuthService, useValue: { verify: jest.fn() } },
        { provide: UsersService, useValue: { setStatus: jest.fn() } },
      ],
    }).compile()

    gateway = module.get(PresenceGateway)
    auth = module.get(AuthService)
    users = module.get(UsersService)
    server = { emit: jest.fn(), use: jest.fn() }
    gateway.server = server as unknown as Server
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined)
  })

  describe('afterInit handshake middleware', () => {
    /** Registers the middleware and hands it back for direct invocation. */
    const middleware = () => {
      gateway.afterInit(server as unknown as Server)
      return server.use.mock.calls[0][0] as (
        client: unknown,
        next: jest.Mock,
      ) => void
    }

    it('rejects a handshake with no token', () => {
      const next = jest.fn()

      middleware()(socketWith({ auth: {}, query: {} }), next)

      expect(next).toHaveBeenCalledWith(new Error('Provide token'))
      expect(auth.verify).not.toHaveBeenCalled()
    })

    it('rejects a handshake whose token will not verify', async () => {
      auth.verify.mockRejectedValue(new Error('jwt expired'))
      const next = jest.fn()

      middleware()(socketWith({ query: { token: 'bad' } }), next)
      await new Promise(resolve => setImmediate(resolve))

      expect(next).toHaveBeenCalledWith(new Error('Invalid token'))
    })

    it('attaches the identity so handleConnection can rely on it', async () => {
      auth.verify.mockResolvedValue({ sub: 'abc', name: 'ada' })
      const next = jest.fn()
      const client = socketWith({ query: { token: 'good' } })

      middleware()(client, next)
      await new Promise(resolve => setImmediate(resolve))

      expect(client.data).toEqual({ userId: 'abc', name: 'ada' })
      expect(next).toHaveBeenCalledWith()
    })
  })

  describe('handleConnection', () => {
    it('marks the user online and broadcasts', async () => {
      users.setStatus.mockResolvedValue(undefined)

      await gateway.handleConnection(
        socketWith({}, { userId: 'abc', name: 'ada' }),
      )

      expect(users.setStatus).toHaveBeenCalledWith('abc', true)
      expect(server.emit).toHaveBeenCalledWith('status change', {
        id: 'abc',
        name: 'ada',
        status: true,
      })
    })

    it('logs rather than throwing when the update fails', async () => {
      users.setStatus.mockRejectedValue(new Error('db down'))

      await expect(
        gateway.handleConnection(socketWith({}, { userId: 'abc', name: 'a' })),
      ).resolves.toBeUndefined()
      expect(server.emit).not.toHaveBeenCalled()
    })
  })

  describe('handleDisconnect', () => {
    it('marks the user offline and broadcasts', async () => {
      users.setStatus.mockResolvedValue(undefined)

      await gateway.handleDisconnect(
        socketWith({}, { userId: 'abc', name: 'ada' }),
      )

      expect(users.setStatus).toHaveBeenCalledWith('abc', false)
      expect(server.emit).toHaveBeenCalledWith('status change', {
        id: 'abc',
        name: 'ada',
        status: false,
      })
    })

    it('ignores a socket that never authenticated', async () => {
      await gateway.handleDisconnect(socketWith({}, {}))

      expect(users.setStatus).not.toHaveBeenCalled()
      expect(server.emit).not.toHaveBeenCalled()
    })

    it('never lets a failed cleanup escape', async () => {
      users.setStatus.mockRejectedValue(new Error('db down'))

      await expect(
        gateway.handleDisconnect(socketWith({}, { userId: 'a', name: 'b' })),
      ).resolves.toBeUndefined()
    })
  })

  describe('announceNewUser', () => {
    it('broadcasts the new user', () => {
      const user = { id: 'abc', name: 'ada' } as UserDto

      gateway.announceNewUser(user)

      expect(server.emit).toHaveBeenCalledWith('new user', user)
    })

    it('is a no-op before the server is attached', () => {
      gateway.server = undefined as unknown as Server

      expect(() =>
        gateway.announceNewUser({ id: 'a' } as UserDto),
      ).not.toThrow()
    })
  })
})
