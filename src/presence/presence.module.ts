import { forwardRef, Module } from '@nestjs/common'
import { AuthModule } from '../auth/auth.module'
import { UsersModule } from '../users/users.module'
import { PresenceGateway } from './presence.gateway'

@Module({
  imports: [forwardRef(() => AuthModule), forwardRef(() => UsersModule)],
  providers: [PresenceGateway],
  exports: [PresenceGateway],
})
export class PresenceModule {}
