import { ApiProperty } from '@nestjs/swagger'
import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator'

export class CreateUserDto {
  @ApiProperty({ example: 'ada', description: 'Unique across all users' })
  @IsString()
  @IsNotEmpty({ message: "Provide user's name" })
  @MaxLength(255)
  name: string

  @ApiProperty({ example: 's3cret', format: 'password', minLength: 6 })
  @IsString()
  @IsNotEmpty({ message: "Provide user's password" })
  @MinLength(6)
  @MaxLength(72)
  password: string
}
