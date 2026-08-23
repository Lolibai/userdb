import { Test } from '@nestjs/testing'
import { ConfigService } from '@nestjs/config'
import { UnauthorizedException, NotFoundException } from '@nestjs/common'
import { JwtStrategy } from './jwt.strategy'
import { UsersService } from '../users/users.service'
import { User } from '../users/user.entity'

describe('JwtStrategy', () => {
  let strategy: JwtStrategy
  let users: jest.Mocked<UsersService>

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        JwtStrategy,
        {
          provide: ConfigService,
          useValue: { getOrThrow: jest.fn().mockReturnValue('secret') },
        },
        { provide: UsersService, useValue: { findById: jest.fn() } },
      ],
    }).compile()

    strategy = module.get(JwtStrategy)
    users = module.get(UsersService)
  })

  it('resolves the user named by the token subject', async () => {
    const user = { id: 'abc', name: 'ada' } as User
    users.findById.mockResolvedValue(user)

    await expect(
      strategy.validate({ sub: 'abc', name: 'ada' }),
    ).resolves.toBe(user)
    expect(users.findById).toHaveBeenCalledWith('abc')
  })

  it('rejects a token whose user has been deleted', async () => {
    // findById throws NotFound; the strategy must turn that into a 401 rather
    // than let a 404 escape from the auth layer.
    users.findById.mockRejectedValue(new NotFoundException())

    await expect(
      strategy.validate({ sub: 'gone', name: 'ghost' }),
    ).rejects.toBeInstanceOf(UnauthorizedException)
  })
})
