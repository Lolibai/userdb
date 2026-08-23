import { Test } from '@nestjs/testing'
import { JwtService } from '@nestjs/jwt'
import { UnauthorizedException } from '@nestjs/common'
import * as bcrypt from 'bcrypt'
import { AuthService } from './auth.service'
import { UsersService } from '../users/users.service'
import { User } from '../users/user.entity'

jest.mock('bcrypt')
const bcryptMock = bcrypt as jest.Mocked<typeof bcrypt>

const aUser = (): User =>
  ({
    id: '11111111-1111-4111-8111-111111111111',
    name: 'ada',
    password: '$2b$10$hash',
    status: false,
    createdAt: new Date('2026-01-01'),
    updatedAt: new Date('2026-01-01'),
  }) as User

describe('AuthService', () => {
  let service: AuthService
  let users: jest.Mocked<UsersService>
  let jwt: jest.Mocked<JwtService>

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: UsersService,
          useValue: { findByNameWithPassword: jest.fn() },
        },
        {
          provide: JwtService,
          useValue: { signAsync: jest.fn(), verifyAsync: jest.fn() },
        },
      ],
    }).compile()

    service = module.get(AuthService)
    users = module.get(UsersService)
    jwt = module.get(JwtService)
  })

  describe('login', () => {
    it('signs a minimal payload and returns the user without its hash', async () => {
      users.findByNameWithPassword.mockResolvedValue(aUser())
      ;(bcryptMock.compare as jest.Mock).mockResolvedValue(true)
      jwt.signAsync.mockResolvedValue('a.jwt.token')

      const result = await service.login({ name: 'ada', password: 's3cret' })

      // The old implementation signed the whole row, hash included.
      expect(jwt.signAsync).toHaveBeenCalledWith({
        sub: aUser().id,
        name: 'ada',
      })
      expect(result.token).toBe('a.jwt.token')
      expect(JSON.stringify(result)).not.toContain('$2b$10$hash')
    })

    it('rejects a wrong password without issuing a token', async () => {
      users.findByNameWithPassword.mockResolvedValue(aUser())
      ;(bcryptMock.compare as jest.Mock).mockResolvedValue(false)

      await expect(
        service.login({ name: 'ada', password: 'wrong' }),
      ).rejects.toBeInstanceOf(UnauthorizedException)
      expect(jwt.signAsync).not.toHaveBeenCalled()
    })

    it('gives an unknown name the same answer as a wrong password', async () => {
      users.findByNameWithPassword.mockResolvedValue(null)

      // Distinguishing the two would leak which names exist.
      await expect(
        service.login({ name: 'ghost', password: 'x' }),
      ).rejects.toThrow('Invalid name or password')
      expect(bcryptMock.compare).not.toHaveBeenCalled()
    })
  })

  describe('verify', () => {
    it('returns the payload for a good token', async () => {
      const payload = { sub: 'abc', name: 'ada' }
      jwt.verifyAsync.mockResolvedValue(payload)

      await expect(service.verify('a.jwt.token')).resolves.toEqual(payload)
    })

    it('converts any verification failure into Unauthorized', async () => {
      jwt.verifyAsync.mockRejectedValue(new Error('jwt expired'))

      await expect(service.verify('bad')).rejects.toBeInstanceOf(
        UnauthorizedException,
      )
    })
  })
})
