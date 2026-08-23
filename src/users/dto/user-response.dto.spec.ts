import { User } from '../user.entity'
import { UserDto } from './user-response.dto'

describe('UserDto.from', () => {
  it('drops the password hash even when the entity carries one', () => {
    const user = {
      id: 'abc',
      name: 'ada',
      password: '$2b$10$hash',
      status: true,
      createdAt: new Date('2026-01-01'),
      updatedAt: new Date('2026-01-02'),
    } as User

    const dto = UserDto.from(user)

    expect(dto).toEqual({
      id: 'abc',
      name: 'ada',
      status: true,
      createdAt: new Date('2026-01-01'),
      updatedAt: new Date('2026-01-02'),
    })
    expect('password' in dto).toBe(false)
  })
})
