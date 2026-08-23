import { Module } from '@nestjs/common'
import { APP_GUARD, APP_PIPE } from '@nestjs/core'
import { ConfigModule, ConfigService } from '@nestjs/config'
import { ValidationPipe } from '@nestjs/common'
import { configuration, resolveEnvFile } from './config/configuration'
import { PrismaModule } from './prisma/prisma.module'
import { UsersModule } from './users/users.module'
import { AuthModule } from './auth/auth.module'
import { PresenceModule } from './presence/presence.module'
import { JwtAuthGuard } from './auth/jwt-auth.guard'

export const validationPipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
})

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      envFilePath: resolveEnvFile(),
      load: [configuration],
    }),
    PrismaModule,
    UsersModule,
    AuthModule,
    PresenceModule,
  ],
  providers: [
    // Every route requires a token unless it is marked @Public().
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_PIPE, useValue: validationPipe },
  ],
})
export class AppModule {}
