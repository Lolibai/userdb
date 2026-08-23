import { Test } from '@nestjs/testing'
import { UsersController } from './users.controller'
import { UsersService } from './users.service'
import { PresenceGateway } from '../presence/presence.gateway'
import { User } from './user.entity'
import { UserDto } from './dto/user-response.dto'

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

describe('UsersController', () => {
  let controller: UsersController
  let users: jest.Mocked<UsersService>
  let presence: jest.Mocked<PresenceGateway>

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [
        {
          provide: UsersService,
          useValue: {
            findPage: jest.fn(),
            findById: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
            remove: jest.fn(),
            removeAll: jest.fn(),
          },
        },
        { provide: PresenceGateway, useValue: { announceNewUser: jest.fn() } },
      ],
    }).compile()

    controller = module.get(UsersController)
    users = module.get(UsersService)
    presence = module.get(PresenceGateway)
  })

  it('lists users as DTOs, never entities', async () => {
    users.findPage.mockResolvedValue({ total: 1, users: [aUser()] })

    const result = await controller.findAll({
      orderBy: 'name',
      order: 'asc',
      page: 1,
      perPage: 10,
    })

    expect(result.total).toBe(1)
    expect(result.users[0]).toEqual(UserDto.from(aUser()))
    expect(JSON.stringify(result)).not.toContain('hashed')
  })

  it('fetches one user', async () => {
    users.findById.mockResolvedValue(aUser())

    await expect(controller.findOne('abc')).resolves.toEqual(
      UserDto.from(aUser()),
    )
    expect(users.findById).toHaveBeenCalledWith('abc')
  })

  it('announces a newly registered user over the socket', async () => {
    users.create.mockResolvedValue(aUser())

    const dto = await controller.create({ name: 'ada', password: 's3cret' })

    expect(users.create).toHaveBeenCalledWith({
      name: 'ada',
      password: 's3cret',
    })
    expect(presence.announceNewUser).toHaveBeenCalledWith(dto)
    expect(JSON.stringify(dto)).not.toContain('hashed')
  })

  it('updates a user', async () => {
    users.update.mockResolvedValue(aUser({ name: 'renamed' }))

    const dto = await controller.update({ id: 'abc', name: 'renamed' })

    expect(users.update).toHaveBeenCalledWith({ id: 'abc', name: 'renamed' })
    expect(dto.name).toBe('renamed')
  })

  it('deletes one user', async () => {
    users.remove.mockResolvedValue(undefined)

    await expect(controller.remove('abc')).resolves.toBeUndefined()
    expect(users.remove).toHaveBeenCalledWith('abc')
  })

  it('reports how many users a wipe removed', async () => {
    users.removeAll.mockResolvedValue(7)

    await expect(controller.removeAll()).resolves.toEqual({ deleted: 7 })
  })
})
