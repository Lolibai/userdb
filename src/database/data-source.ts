import 'reflect-metadata'
import { config as loadEnv } from 'dotenv'
import { DataSource } from 'typeorm'
import { resolveEnvFile } from '../config/configuration'

loadEnv({ path: resolveEnvFile(), quiet: true })

/**
 * CLI-only DataSource for generating and running migrations. It uses the
 * higher-privileged owner role; the app's runtime role has no DDL rights.
 */
export default new DataSource({
  type: 'postgres',
  url: process.env.DATABASE_URL_MIGRATIONS ?? process.env.DATABASE_URL,
  entities: [__dirname + '/../**/*.entity{.ts,.js}'],
  migrations: [__dirname + '/migrations/*{.ts,.js}'],
  synchronize: false,
})
