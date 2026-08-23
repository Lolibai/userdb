import type { Prisma, User as PrismaUser } from '@prisma/client'

/**
 * A user as the rest of the app sees it: the bcrypt hash is omitted globally
 * by PrismaService, so it is absent from the type as well as the row.
 */
export type User = Omit<PrismaUser, 'password'>

/** Only `findByNameWithPassword` opts back into the hash. */
export type UserWithPassword = PrismaUser

export type UserCreateInput = Prisma.UserCreateInput
