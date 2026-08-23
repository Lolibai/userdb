import { ConfigService } from '@nestjs/config'
import { AuthModule, jwtFactory } from './auth.module'

describe('jwtFactory', () => {
  it('reads the secret and lifetime from config', () => {
    const config = {
      getOrThrow: jest.fn((key: string) =>
        key === 'jwt.secret' ? 'a-secret' : '10h',
      ),
    } as unknown as ConfigService

    expect(jwtFactory(config)).toEqual({
      secret: 'a-secret',
      signOptions: { expiresIn: '10h' },
    })
  })
})

describe('AuthModule', () => {
  it('reaches UsersModule through a forwardRef', () => {
    const imports = Reflect.getMetadata('imports', AuthModule) as unknown[]
    const resolved = imports
      .filter(
        (i): i is { forwardRef: () => unknown } =>
          typeof (i as { forwardRef?: unknown })?.forwardRef === 'function',
      )
      .map(ref => ref.forwardRef())

    // eslint-disable-next-line @typescript-eslint/no-var-requires
    expect(resolved).toContain(require('../users/users.module').UsersModule)
  })
})
