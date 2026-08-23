import { ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import { IsIn, IsInt, IsOptional, Min } from 'class-validator'

/** Columns a client is allowed to sort by. Anything else is rejected. */
export const SORTABLE_COLUMNS = ['name', 'status', 'createdAt'] as const
export type SortableColumn = (typeof SORTABLE_COLUMNS)[number]

export class QueryUsersDto {
  @ApiPropertyOptional({ enum: SORTABLE_COLUMNS, default: 'name' })
  @IsOptional()
  @IsIn(SORTABLE_COLUMNS as unknown as string[])
  orderBy: SortableColumn = 'name'

  @ApiPropertyOptional({ enum: ['asc', 'desc'], default: 'asc' })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  order: 'asc' | 'desc' = 'asc'

  @ApiPropertyOptional({ minimum: 1, default: 1, description: '1-based' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1

  @ApiPropertyOptional({ minimum: 1, default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  perPage = 10
}
