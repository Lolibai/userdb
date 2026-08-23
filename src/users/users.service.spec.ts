import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import { ConflictException, NotFoundException } from '@nestjs/common'
import { Repository } from 'typeorm'
import * as bcrypt from 'bcrypt'
import { User } from './user.entity'
import { BCRYPT_ROUNDS, UsersService } from './users.service'

jest.mock('bcrypt')

const bcryptMock = bcrypt as jest.Mocked<typeof bcrypt>

const aUser = (overrides: Partial<User> = {}): User =>
  ({
    id: '11111111-1111-4111-8111-111111111111',
    name: 'ada',
    password: 'hashed',
    status: false,
    createdAt: new Date('2026-01-01'),
    updatedAt: new Date('2026-01-01'),
    ...overrides,
  }) as User

/** Postgres unique-violation shape. */
const uniqueViolation = Object.assign(new Error('duplicate key'), {
  code: '23505',
})

describe('UsersService', () => {
  let service: UsersService
  let repo: jest.Mocked<Repository<User>>
  let deleteBuilder: { delete: jest.Mock; execute: jest.Mock }

  beforeEach(async () => {
    deleteBuilder = {
      delete: jest.fn().mockReturnThis(),
      execute: jest.fn().mockResolvedValue({ affected: 3 }),
    }
    const module = await Test.createTestingModule({
      providers: [
        UsersService,
        {
          provide: getRepositoryToken(User),
          useValue: {
            findAndCount: jest.fn(),
            findOne: jest.fn(),
            create: jest.fn(),
            save: jest.fn(),
            delete: jest.fn(),
            update: jest.fn(),
            createQueryBuilder: jest.fn(() => deleteBuilder),
          },
        },
      ],
    }).compile()

    service = module.get(UsersService)
    repo = module.get(getRepositoryToken(User))
  })

  describe('findPage', () => {
    it('translates the query into order, skip and take', async () => {
      const users = [aUser()]
      repo.findAndCount.mockResolvedValue([users, 42])

      const result = await service.findPage({
        orderBy: 'name',
        order: 'asc',
        page: 3,
        perPage: 10,
      })

      expect(repo.findAndCount).toHaveBeenCalledWith({
        order: { name: 'ASC' },
        skip: 20, // (3 - 1) * 10
        take: 10,
      })
      expect(result).toEqual({ total: 42, users })
    })

    it('maps desc onto DESC', async () => {
      repo.findAndCount.mockResolvedValue([[], 0])

      await service.findPage({
        orderBy: 'createdAt',
        order: 'desc',
        page: 1,
        perPage: 5,
      })

      expect(repo.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({ order: { createdAt: 'DESC' }, skip: 0 }),
      )
    })
  })

  describe('findById', () => {
    it('returns the user', async () => {
      const user = aUser()
      repo.findOne.mockResolvedValue(user)

      await expect(service.findById(user.id)).resolves.toBe(user)
      expect(repo.findOne).toHaveBeenCalledWith({ where: { id: user.id } })
    })

    it('throws NotFound when there is no such id', async () => {
      repo.findOne.mockResolvedValue(null)

      await expect(service.findById('missing')).rejects.toBeInstanceOf(
        NotFoundException,
      )
    })
  })

  describe('findByNameWithPassword', () => {
    it('explicitly selects the hash, which is select:false on the entity', async () => {
      const user = aUser()
      repo.findOne.mockResolvedValue(user)

      await expect(service.findByNameWithPassword('ada')).resolves.toBe(user)
      expect(repo.findOne).toHaveBeenCalledWith({
        where: { name: 'ada' },
        select: { id: true, name: true, status: true, password: true },
      })
    })
  })

  describe('create', () => {
    it('hashes the password before saving', async () => {
      ;(bcryptMock.hash as jest.Mock).mockResolvedValue('hashed')
      const user = aUser()
      repo.create.mockReturnValue(user)
      repo.save.mockResolvedValue(user)

      await expect(
        service.create({ name: 'ada', password: 'plain' }),
      ).resolves.toBe(user)

      expect(bcryptMock.hash).toHaveBeenCalledWith('plain', BCRYPT_ROUNDS)
      expect(repo.create).toHaveBeenCalledWith({
        name: 'ada',
        password: 'hashed',
        status: false,
      })
    })

    it('turns a unique violation into 409', async () => {
      ;(bcryptMock.hash as jest.Mock).mockResolvedValue('hashed')
      repo.create.mockReturnValue(aUser())
      repo.save.mockRejectedValue(uniqueViolation)

      await expect(
        service.create({ name: 'ada', password: 'plain' }),
      ).rejects.toBeInstanceOf(ConflictException)
    })

    it('rethrows any other database error', async () => {
      ;(bcryptMock.hash as jest.Mock).mockResolvedValue('hashed')
      const boom = new Error('connection lost')
      repo.create.mockReturnValue(aUser())
      repo.save.mockRejectedValue(boom)

      await expect(
        service.create({ name: 'ada', password: 'plain' }),
      ).rejects.toBe(boom)
    })
  })

  describe('update', () => {
    it('applies the changes to the loaded user', async () => {
      const user = aUser()
      repo.findOne.mockResolvedValue(user)
      repo.save.mockImplementation(u => Promise.resolve(u as User))

      const result = await service.update({ id: user.id, name: 'renamed' })

      expect(result.name).toBe('renamed')
    })

    it('propagates NotFound for an unknown id', async () => {
      repo.findOne.mockResolvedValue(null)

      await expect(
        service.update({ id: 'missing', name: 'x' }),
      ).rejects.toBeInstanceOf(NotFoundException)
    })

    it('turns a unique violation into 409', async () => {
      repo.findOne.mockResolvedValue(aUser())
      repo.save.mockRejectedValue(uniqueViolation)

      await expect(
        service.update({ id: 'x', name: 'taken' }),
      ).rejects.toBeInstanceOf(ConflictException)
    })

    it('rethrows any other database error', async () => {
      const boom = new Error('connection lost')
      repo.findOne.mockResolvedValue(aUser())
      repo.save.mockRejectedValue(boom)

      await expect(service.update({ id: 'x', name: 'y' })).rejects.toBe(boom)
    })
  })

  describe('remove', () => {
    it('deletes the row', async () => {
      repo.delete.mockResolvedValue({ affected: 1, raw: [] })

      await expect(service.remove('abc')).resolves.toBeUndefined()
      expect(repo.delete).toHaveBeenCalledWith({ id: 'abc' })
    })

    it('throws NotFound when nothing matched', async () => {
      repo.delete.mockResolvedValue({ affected: 0, raw: [] })

      await expect(service.remove('abc')).rejects.toBeInstanceOf(
        NotFoundException,
      )
    })
  })

  describe('removeAll', () => {
    it('uses the query builder, since delete({}) is rejected outright', async () => {
      await expect(service.removeAll()).resolves.toBe(3)
      expect(repo.createQueryBuilder).toHaveBeenCalled()
      expect(deleteBuilder.delete).toHaveBeenCalled()
    })

    it('reports zero when the driver omits the count', async () => {
      deleteBuilder.execute.mockResolvedValue({ affected: null })

      await expect(service.removeAll()).resolves.toBe(0)
    })
  })

  describe('setStatus', () => {
    it('flips the presence flag', async () => {
      repo.update.mockResolvedValue({ affected: 1, raw: [], generatedMaps: [] })

      await service.setStatus('abc', true)

      expect(repo.update).toHaveBeenCalledWith({ id: 'abc' }, { status: true })
    })
  })
})
