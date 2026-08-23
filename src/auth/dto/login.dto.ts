import { ApiProperty } from '@nestjs/swagger'
import { IsNotEmpty, IsString } from 'class-validator'
import { UserDto } from '../../users/dto/user-response.dto'

export class LoginDto {
  @ApiProperty({ example: 'ada' })
  @IsString()
  @IsNotEmpty({ message: "Provide user's name" })
  name: string

  @ApiProperty({ example: 's3cret', format: 'password' })
  @IsString()
  @IsNotEmpty({ message: "Provide user's password" })
  password: string
}

export class LoginResultDto {
  @ApiProperty({ description: 'Send as `Authorization: Bearer <token>`' })
  token: string

  @ApiProperty({ type: UserDto })
  user: UserDto
}
