import { Module } from '@nestjs/common'
import { APP_GUARD, APP_PIPE } from '@nestjs/core'
import { ConfigModule, ConfigService } from '@nestjs/config'
import { TypeOrmModule } from '@nestjs/typeorm'
import { ValidationPipe } from '@nestjs/common'
import { configuration, resolveEnvFile } from './config/configuration'
import { UsersModule } from './users/users.module'
import { AuthModule } from './auth/auth.module'
import { PresenceModule } from './presence/presence.module'
import { JwtAuthGuard } from './auth/jwt-auth.guard'

/** TypeORM options factory; exported so it can be tested in isolation. */
export const typeOrmFactory = (config: ConfigService) => ({
  type: 'postgres' as const,
  url: config.getOrThrow<string>('database.url'),
  autoLoadEntities: true,
  // Schema changes go through migrations, run by the owner role.
  synchronize: false,
  migrationsRun: false,
})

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
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: typeOrmFactory,
    }),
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
