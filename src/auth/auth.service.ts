import { Injectable, UnauthorizedException } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import * as bcrypt from 'bcrypt'
import { UsersService } from '../users/users.service'
import { UserDto } from '../users/dto/user-response.dto'
import { LoginDto, LoginResultDto } from './dto/login.dto'
import { JwtPayload } from './jwt-payload'

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly jwt: JwtService,
  ) {}

  async login({ name, password }: LoginDto): Promise<LoginResultDto> {
    const user = await this.users.findByNameWithPassword(name)

    // One message for both failure modes: distinguishing them tells an
    // attacker which names exist.
    const valid = user && (await bcrypt.compare(password, user.password))
    if (!valid) {
      throw new UnauthorizedException('Invalid name or password')
    }

    const payload: JwtPayload = { sub: user.id, name: user.name }
    return {
      token: await this.jwt.signAsync(payload),
      user: UserDto.from(user),
    }
  }

  /** Used by the socket gateway, which cannot go through an HTTP guard. */
  async verify(token: string): Promise<JwtPayload> {
    try {
      return await this.jwt.verifyAsync<JwtPayload>(token)
    } catch {
      throw new UnauthorizedException('Invalid token')
    }
  }
}
