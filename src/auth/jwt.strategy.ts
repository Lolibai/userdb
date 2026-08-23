import {
  forwardRef,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { PassportStrategy } from '@nestjs/passport'
import { ExtractJwt, Strategy } from 'passport-jwt'
import { UsersService } from '../users/users.service'
import { User } from '../users/user.entity'
import { JwtPayload } from './jwt-payload'

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    @Inject(forwardRef(() => UsersService))
    private readonly users: UsersService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('jwt.secret'),
    })
  }

  /**
   * Runs only for a signature-valid, unexpired token. Re-reads the user so a
   * token for a deleted account stops working immediately.
   */
  async validate(payload: JwtPayload): Promise<User> {
    const user = await this.users
      .findById(payload.sub)
      .catch(() => null)

    if (!user) {
      throw new UnauthorizedException('Invalid token')
    }
    return user
  }
}
