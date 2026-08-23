import { PresenceModule } from './presence.module'
import { AuthModule } from '../auth/auth.module'
import { UsersModule } from '../users/users.module'

interface ForwardRef {
  forwardRef: () => unknown
}

describe('PresenceModule', () => {
  it('reaches both AuthModule and UsersModule through forwardRefs', () => {
    const imports = Reflect.getMetadata('imports', PresenceModule) as unknown[]
    const resolved = imports
      .filter(
        (i): i is ForwardRef =>
          typeof (i as ForwardRef)?.forwardRef === 'function',
      )
      .map(ref => ref.forwardRef())

    expect(resolved).toEqual([AuthModule, UsersModule])
  })
})
