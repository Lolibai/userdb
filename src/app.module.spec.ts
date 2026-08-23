import { ConfigService } from '@nestjs/config'
import { AppModule, typeOrmFactory, validationPipe } from './app.module'

describe('typeOrmFactory', () => {
  it('builds postgres options that never auto-synchronise', () => {
    const config = {
      getOrThrow: jest.fn().mockReturnValue('postgresql://app@host/db'),
    } as unknown as ConfigService

    expect(typeOrmFactory(config)).toEqual({
      type: 'postgres',
      url: 'postgresql://app@host/db',
      autoLoadEntities: true,
      // Schema changes belong to migrations run by the owner role.
      synchronize: false,
      migrationsRun: false,
    })
    expect(config.getOrThrow).toHaveBeenCalledWith('database.url')
  })
})

describe('validationPipe', () => {
  it('strips unknown properties and rejects them outright', () => {
    const options = (validationPipe as unknown as { validatorOptions: unknown })
      .validatorOptions

    expect(options).toEqual(
      expect.objectContaining({ whitelist: true, forbidNonWhitelisted: true }),
    )
  })
})

describe('AppModule', () => {
  it('is a module', () => {
    expect(AppModule).toBeDefined()
  })
})
