import { Test } from '@nestjs/testing'
import { AuthController } from './auth.controller'
import { AuthService } from './auth.service'

describe('AuthController', () => {
  let controller: AuthController
  let auth: jest.Mocked<AuthService>

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [{ provide: AuthService, useValue: { login: jest.fn() } }],
    }).compile()

    controller = module.get(AuthController)
    auth = module.get(AuthService)
  })

  it('delegates to the service', async () => {
    const result = { token: 't', user: { id: 'a' } } as never
    auth.login.mockResolvedValue(result)

    await expect(
      controller.login({ name: 'ada', password: 's3cret' }),
    ).resolves.toBe(result)
    expect(auth.login).toHaveBeenCalledWith({
      name: 'ada',
      password: 's3cret',
    })
  })
})
