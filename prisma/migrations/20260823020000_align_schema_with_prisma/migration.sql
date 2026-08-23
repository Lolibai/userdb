-- Reconciles the table the previous TypeORM migration created with the names
-- and defaults Prisma expects: constraint/index names, and the defaults Prisma
-- generates client-side instead (uuid(), @updatedAt).
--
-- "migrations" is TypeORM's own history table. TypeORM is no longer part of
-- this project and nothing references it. The "users" table and its rows are
-- untouched by this migration.
--
-- Written by hand: `prisma migrate diff` emitted RENAME CONSTRAINT combined
-- with ALTER COLUMN in a single ALTER TABLE, which Postgres rejects.

-- RenameConstraint
ALTER TABLE "users" RENAME CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" TO "users_pkey";

-- AlterTable: Prisma generates these values client-side
ALTER TABLE "users"
    ALTER COLUMN "id" DROP DEFAULT,
    ALTER COLUMN "updatedAt" DROP DEFAULT;

-- RenameIndex
ALTER INDEX "UQ_users_name" RENAME TO "users_name_key";

-- DropTable: TypeORM's migration history, now orphaned
DROP TABLE IF EXISTS "migrations";
