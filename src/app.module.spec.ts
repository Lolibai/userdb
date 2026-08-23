import { AppModule, validationPipe } from './app.module'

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
