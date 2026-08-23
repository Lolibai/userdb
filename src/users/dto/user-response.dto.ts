import { ApiProperty } from '@nestjs/swagger'
import { User } from '../user.model'

export class UserDto {
  @ApiProperty({ format: 'uuid' })
  id: string

  @ApiProperty({ example: 'ada' })
  name: string

  @ApiProperty({ description: 'True while the user has a live socket' })
  status: boolean

  @ApiProperty()
  createdAt: Date

  @ApiProperty()
  updatedAt: Date

  /** Builds the response shape. The hash is not on `User` to begin with. */
  static from(user: User): UserDto {
    return {
      id: user.id,
      name: user.name,
      status: user.status,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    }
  }
}

export class UserListDto {
  @ApiProperty({ description: 'Total users, ignoring pagination', example: 42 })
  total: number

  @ApiProperty({ type: [UserDto] })
  users: UserDto[]
}
