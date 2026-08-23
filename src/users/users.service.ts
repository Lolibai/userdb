import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { Prisma } from '@prisma/client'
import * as bcrypt from 'bcrypt'
import { PrismaService } from '../prisma/prisma.service'
import { User, UserWithPassword } from './user.model'
import { CreateUserDto } from './dto/create-user.dto'
import { UpdateUserDto } from './dto/update-user.dto'
import { QueryUsersDto } from './dto/query-users.dto'

export const BCRYPT_ROUNDS = 10

/** Prisma error codes: unique constraint failed, record not found. */
const UNIQUE_VIOLATION = 'P2002'
const RECORD_NOT_FOUND = 'P2025'

const isPrismaError = (error: unknown, code: string): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === code

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async findPage({
    orderBy,
    order,
    page,
    perPage,
  }: QueryUsersDto): Promise<{ total: number; users: User[] }> {
    // One round trip: Prisma batches both queries into a transaction.
    const [total, users] = await this.prisma.$transaction([
      this.prisma.user.count(),
      this.prisma.user.findMany({
        orderBy: { [orderBy]: order },
        skip: (page - 1) * perPage,
        take: perPage,
      }),
    ])
    return { total, users }
  }

  async findById(id: string): Promise<User> {
    const user = await this.prisma.user.findUnique({ where: { id } })
    if (!user) {
      throw new NotFoundException(`User ${id} does not exist`)
    }
    return user
  }

  /** Includes the password hash; only for verifying credentials. */
  findByNameWithPassword(name: string): Promise<UserWithPassword | null> {
    return this.prisma.user.findUnique({
      where: { name },
      omit: { password: false },
    })
  }

  async create({ name, password }: CreateUserDto): Promise<User> {
    try {
      return await this.prisma.user.create({
        data: { name, password: await bcrypt.hash(password, BCRYPT_ROUNDS) },
      })
    } catch (error) {
      if (isPrismaError(error, UNIQUE_VIOLATION)) {
        throw new ConflictException(`User "${name}" already exists`)
      }
      throw error
    }
  }

  async update({ id, ...changes }: UpdateUserDto): Promise<User> {
    try {
      return await this.prisma.user.update({ where: { id }, data: changes })
    } catch (error) {
      if (isPrismaError(error, RECORD_NOT_FOUND)) {
        throw new NotFoundException(`User ${id} does not exist`)
      }
      if (isPrismaError(error, UNIQUE_VIOLATION)) {
        throw new ConflictException(`User "${changes.name}" already exists`)
      }
      throw error
    }
  }

  async remove(id: string): Promise<void> {
    try {
      await this.prisma.user.delete({ where: { id } })
    } catch (error) {
      if (isPrismaError(error, RECORD_NOT_FOUND)) {
        throw new NotFoundException(`User ${id} does not exist`)
      }
      throw error
    }
  }

  async removeAll(): Promise<number> {
    const { count } = await this.prisma.user.deleteMany()
    return count
  }

  /** Flips the presence flag; used by the socket gateway. */
  async setStatus(id: string, status: boolean): Promise<void> {
    await this.prisma.user.updateMany({ where: { id }, data: { status } })
  }
}
