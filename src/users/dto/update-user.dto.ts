import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator'

export class UpdateUserDto {
  @ApiProperty({ format: 'uuid', description: 'Id of the user to update' })
  @IsUUID()
  id: string

  @ApiPropertyOptional({ example: 'ada-renamed' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name?: string
}
