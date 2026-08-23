import { forwardRef, Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { JwtModule } from '@nestjs/jwt'
import type { SignOptions } from 'jsonwebtoken'
import { PassportModule } from '@nestjs/passport'
import { UsersModule } from '../users/users.module'
import { AuthController } from './auth.controller'
import { AuthService } from './auth.service'
import { JwtStrategy } from './jwt.strategy'

/** JWT options factory; exported so it can be tested in isolation. */
export const jwtFactory = (config: ConfigService) => ({
  secret: config.getOrThrow<string>('jwt.secret'),
  signOptions: {
    // ms-style string ('10h'); the typings want its template literal type.
    expiresIn: config.getOrThrow<string>(
      'jwt.expiresIn',
    ) as SignOptions['expiresIn'],
  },
})

@Module({
  imports: [
    forwardRef(() => UsersModule),
    PassportModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: jwtFactory,
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy],
  exports: [AuthService],
})
export class AuthModule {}
