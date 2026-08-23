import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'

/**
 * `omit` hides the bcrypt hash from every query by default, the way the
 * TypeORM entity's `select: false` did. A query that genuinely needs it opts
 * back in with `omit: { password: false }`.
 */
export const PRISMA_OMIT = { user: { password: true } } as const

@Injectable()
export class PrismaService
  extends PrismaClient<{ omit: typeof PRISMA_OMIT }>
  implements OnModuleInit, OnModuleDestroy
{
  constructor() {
    super({ omit: PRISMA_OMIT })
  }

  async onModuleInit(): Promise<void> {
    await this.$connect()
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect()
  }
}
