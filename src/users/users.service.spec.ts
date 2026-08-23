import { Test } from '@nestjs/testing'
import { ConflictException, NotFoundException } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import * as bcrypt from 'bcrypt'
import { PrismaService } from '../prisma/prisma.service'
import { User } from './user.model'
import { BCRYPT_ROUNDS, UsersService } from './users.service'

jest.mock('bcrypt')

const bcryptMock = bcrypt as jest.Mocked<typeof bcrypt>

const aUser = (overrides: Partial<User> = {}): User => ({
  id: '11111111-1111-4111-8111-111111111111',
  name: 'ada',
  status: false,
  createdAt: new Date('2026-01-01'),
  updatedAt: new Date('2026-01-01'),
  ...overrides,
})

/** Prisma's known-request-error shape, as the driver would raise it. */
const prismaError = (code: string) =>
  new Prisma.PrismaClientKnownRequestError('failed', {
    code,
    clientVersion: '6.12.0',
  })

describe('UsersService', () => {
  let service: UsersService
  let prisma: { user: Record<string, jest.Mock>; $transaction: jest.Mock }

  beforeEach(async () => {
    prisma = {
      user: {
        count: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
        delete: jest.fn(),
        deleteMany: jest.fn(),
      },
      // The real client resolves the array of queries it is handed.
      $transaction: jest.fn(queries => Promise.all(queries)),
    }

    const module = await Test.createTestingModule({
      providers: [UsersService, { provide: PrismaService, useValue: prisma }],
    }).compile()

    service = module.get(UsersService)
  })

  describe('findPage', () => {
    it('counts and pages in a single transaction', async () => {
      const users = [aUser()]
      prisma.user.count.mockResolvedValue(42)
      prisma.user.findMany.mockResolvedValue(users)

      const result = await service.findPage({
        orderBy: 'name',
        order: 'asc',
        page: 3,
        perPage: 10,
      })

      expect(prisma.$transaction).toHaveBeenCalled()
      expect(prisma.user.findMany).toHaveBeenCalledWith({
        orderBy: { name: 'asc' },
        skip: 20, // (3 - 1) * 10
        take: 10,
      })
      expect(result).toEqual({ total: 42, users })
    })

    it('passes the sort direction through', async () => {
      prisma.user.count.mockResolvedValue(0)
      prisma.user.findMany.mockResolvedValue([])

      await service.findPage({
        orderBy: 'createdAt',
        order: 'desc',
        page: 1,
        perPage: 5,
      })

      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ orderBy: { createdAt: 'desc' }, skip: 0 }),
      )
    })
  })

  describe('findById', () => {
    it('returns the user', async () => {
      const user = aUser()
      prisma.user.findUnique.mockResolvedValue(user)

      await expect(service.findById(user.id)).resolves.toBe(user)
      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { id: user.id },
      })
    })

    it('throws NotFound when there is no such id', async () => {
      prisma.user.findUnique.mockResolvedValue(null)

      await expect(service.findById('missing')).rejects.toBeInstanceOf(
        NotFoundException,
      )
    })
  })

  describe('findByNameWithPassword', () => {
    it('opts back into the hash that PrismaService omits globally', async () => {
      const withHash = { ...aUser(), password: '$2b$10$hash' }
      prisma.user.findUnique.mockResolvedValue(withHash)

      await expect(service.findByNameWithPassword('ada')).resolves.toBe(
        withHash,
      )
      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { name: 'ada' },
        omit: { password: false },
      })
    })
  })

  describe('create', () => {
    it('hashes the password before writing', async () => {
      ;(bcryptMock.hash as jest.Mock).mockResolvedValue('hashed')
      const user = aUser()
      prisma.user.create.mockResolvedValue(user)

      await expect(
        service.create({ name: 'ada', password: 'plain' }),
      ).resolves.toBe(user)

      expect(bcryptMock.hash).toHaveBeenCalledWith('plain', BCRYPT_ROUNDS)
      expect(prisma.user.create).toHaveBeenCalledWith({
        data: { name: 'ada', password: 'hashed' },
      })
    })

    it('turns P2002 into 409', async () => {
      ;(bcryptMock.hash as jest.Mock).mockResolvedValue('hashed')
      prisma.user.create.mockRejectedValue(prismaError('P2002'))

      await expect(
        service.create({ name: 'ada', password: 'plain' }),
      ).rejects.toBeInstanceOf(ConflictException)
    })

    it('rethrows any other database error', async () => {
      ;(bcryptMock.hash as jest.Mock).mockResolvedValue('hashed')
      const boom = new Error('connection lost')
      prisma.user.create.mockRejectedValue(boom)

      await expect(
        service.create({ name: 'ada', password: 'plain' }),
      ).rejects.toBe(boom)
    })
  })

  describe('update', () => {
    it('applies the changes', async () => {
      const updated = aUser({ name: 'renamed' })
      prisma.user.update.mockResolvedValue(updated)

      await expect(
        service.update({ id: updated.id, name: 'renamed' }),
      ).resolves.toBe(updated)
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: updated.id },
        data: { name: 'renamed' },
      })
    })

    it('turns P2025 into 404', async () => {
      prisma.user.update.mockRejectedValue(prismaError('P2025'))

      await expect(
        service.update({ id: 'missing', name: 'x' }),
      ).rejects.toBeInstanceOf(NotFoundException)
    })

    it('turns P2002 into 409', async () => {
      prisma.user.update.mockRejectedValue(prismaError('P2002'))

      await expect(
        service.update({ id: 'abc', name: 'taken' }),
      ).rejects.toBeInstanceOf(ConflictException)
    })

    it('rethrows any other database error', async () => {
      const boom = new Error('connection lost')
      prisma.user.update.mockRejectedValue(boom)

      await expect(service.update({ id: 'a', name: 'b' })).rejects.toBe(boom)
    })
  })

  describe('remove', () => {
    it('deletes the row', async () => {
      prisma.user.delete.mockResolvedValue(aUser())

      await expect(service.remove('abc')).resolves.toBeUndefined()
      expect(prisma.user.delete).toHaveBeenCalledWith({ where: { id: 'abc' } })
    })

    it('turns P2025 into 404', async () => {
      prisma.user.delete.mockRejectedValue(prismaError('P2025'))

      await expect(service.remove('abc')).rejects.toBeInstanceOf(
        NotFoundException,
      )
    })

    it('rethrows any other database error', async () => {
      const boom = new Error('connection lost')
      prisma.user.delete.mockRejectedValue(boom)

      await expect(service.remove('abc')).rejects.toBe(boom)
    })
  })

  describe('removeAll', () => {
    it('reports how many rows went', async () => {
      prisma.user.deleteMany.mockResolvedValue({ count: 3 })

      await expect(service.removeAll()).resolves.toBe(3)
      expect(prisma.user.deleteMany).toHaveBeenCalledWith()
    })
  })

  describe('setStatus', () => {
    it('flips the presence flag without failing on a deleted user', async () => {
      prisma.user.updateMany.mockResolvedValue({ count: 1 })

      await service.setStatus('abc', true)

      // updateMany, not update: a socket closing after the account was deleted
      // must not throw P2025 inside the disconnect handler.
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: 'abc' },
        data: { status: true },
      })
    })
  })
})
