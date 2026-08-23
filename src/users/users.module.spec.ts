import { UsersModule } from './users.module'
import { PresenceModule } from '../presence/presence.module'

interface ForwardRef {
  forwardRef: () => unknown
}

const importsOf = (module: unknown): unknown[] =>
  Reflect.getMetadata('imports', module as object) as unknown[]

describe('UsersModule', () => {
  it('reaches PresenceModule through a forwardRef', () => {
    // UsersModule -> PresenceModule -> AuthModule -> UsersModule; without the
    // forwardRef Nest sees `undefined` in the imports array at startup.
    const lazy = importsOf(UsersModule).filter(
      (i): i is ForwardRef => typeof (i as ForwardRef)?.forwardRef === 'function',
    )

    expect(lazy.map(ref => ref.forwardRef())).toContain(PresenceModule)
  })
})
