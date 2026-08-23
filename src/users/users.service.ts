import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import * as bcrypt from 'bcrypt'
import { User } from './user.entity'
import { CreateUserDto } from './dto/create-user.dto'
import { UpdateUserDto } from './dto/update-user.dto'
import { QueryUsersDto } from './dto/query-users.dto'

export const BCRYPT_ROUNDS = 10

/** Postgres error code for a unique-constraint violation. */
const UNIQUE_VIOLATION = '23505'

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly users: Repository<User>,
  ) {}

  async findPage({
    orderBy,
    order,
    page,
    perPage,
  }: QueryUsersDto): Promise<{ total: number; users: User[] }> {
    const [users, total] = await this.users.findAndCount({
      order: { [orderBy]: order === 'asc' ? 'ASC' : 'DESC' },
      skip: (page - 1) * perPage,
      take: perPage,
    })
    return { total, users }
  }

  async findById(id: string): Promise<User> {
    const user = await this.users.findOne({ where: { id } })
    if (!user) {
      throw new NotFoundException(`User ${id} does not exist`)
    }
    return user
  }

  /** Includes the password hash; only for verifying credentials. */
  findByNameWithPassword(name: string): Promise<User | null> {
    return this.users.findOne({
      where: { name },
      select: { id: true, name: true, status: true, password: true },
    })
  }

  async create({ name, password }: CreateUserDto): Promise<User> {
    const user = this.users.create({
      name,
      password: await bcrypt.hash(password, BCRYPT_ROUNDS),
      status: false,
    })

    try {
      return await this.users.save(user)
    } catch (error) {
      if ((error as { code?: string }).code === UNIQUE_VIOLATION) {
        throw new ConflictException(`User "${name}" already exists`)
      }
      throw error
    }
  }

  async update({ id, ...changes }: UpdateUserDto): Promise<User> {
    const user = await this.findById(id)
    Object.assign(user, changes)

    try {
      return await this.users.save(user)
    } catch (error) {
      if ((error as { code?: string }).code === UNIQUE_VIOLATION) {
        throw new ConflictException(`User "${changes.name}" already exists`)
      }
      throw error
    }
  }

  async remove(id: string): Promise<void> {
    const { affected } = await this.users.delete({ id })
    if (!affected) {
      throw new NotFoundException(`User ${id} does not exist`)
    }
  }

  async removeAll(): Promise<number> {
    // repository.delete({}) throws: TypeORM refuses empty criteria outright.
    const { affected } = await this.users
      .createQueryBuilder()
      .delete()
      .execute()
    return affected ?? 0
  }

  /** Flips the presence flag; used by the socket gateway. */
  async setStatus(id: string, status: boolean): Promise<void> {
    await this.users.update({ id }, { status })
  }
}
