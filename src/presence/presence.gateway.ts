import { forwardRef, Inject, Logger } from '@nestjs/common'
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets'
import { Server, Socket } from 'socket.io'
import { AuthService } from '../auth/auth.service'
import { UsersService } from '../users/users.service'
import { UserDto } from '../users/dto/user-response.dto'

export interface PresenceUpdate {
  id: string
  name: string
  status: boolean
}

/** Set by the handshake middleware; always present on a connected socket. */
export interface PresenceSocketData {
  userId: string
  name: string
}

export type PresenceSocket = Socket<
  Record<string, never>,
  Record<string, never>,
  Record<string, never>,
  PresenceSocketData
>

/** `?token=<jwt>` on the handshake, or `auth: { token }`. */
export const readToken = (client: Socket): string | undefined => {
  const fromAuth = (client.handshake.auth as { token?: unknown } | undefined)
    ?.token
  const raw = fromAuth ?? client.handshake.query?.token
  const value = Array.isArray(raw) ? raw[0] : raw
  return typeof value === 'string' && value.length > 0 ? value : undefined
}

@WebSocketGateway({ cors: { origin: true } })
export class PresenceGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server: Server

  private readonly logger = new Logger(PresenceGateway.name)

  constructor(
    @Inject(forwardRef(() => AuthService))
    private readonly auth: AuthService,
    @Inject(forwardRef(() => UsersService))
    private readonly users: UsersService,
  ) {}

  /**
   * Authenticates during the handshake rather than in handleConnection, so a
   * client with a bad token gets a `connect_error` and never counts as
   * connected. Anything past this point has a verified socket.data.
   */
  afterInit(server: Server): void {
    server.use((client, next) => {
      const token = readToken(client)
      if (!token) {
        next(new Error('Provide token'))
        return
      }

      this.auth
        .verify(token)
        .then(({ sub, name }) => {
          const data = client.data as PresenceSocketData
          data.userId = sub
          data.name = name
          next()
        })
        .catch(() => next(new Error('Invalid token')))
    })
  }

  async handleConnection(client: PresenceSocket): Promise<void> {
    const { userId, name } = client.data
    try {
      await this.users.setStatus(userId, true)
      this.broadcast({ id: userId, name, status: true })
    } catch (error) {
      this.logger.error('Failed to record presence', error as Error)
    }
  }

  async handleDisconnect(client: PresenceSocket): Promise<void> {
    const { userId, name } = client.data
    if (!userId) {
      return
    }

    try {
      await this.users.setStatus(userId, false)
      this.broadcast({ id: userId, name, status: false })
    } catch (error) {
      // A disconnect must never take the process down.
      this.logger.error('Failed to clear presence', error as Error)
    }
  }

  /** Emitted when someone registers. */
  announceNewUser(user: UserDto): void {
    this.server?.emit('new user', user)
  }

  private broadcast(update: PresenceUpdate): void {
    this.server?.emit('status change', update)
  }
}
