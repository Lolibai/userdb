import { PRISMA_OMIT, PrismaService } from './prisma.service'

describe('PrismaService', () => {
  let service: PrismaService

  beforeEach(() => {
    service = new PrismaService()
  })

  it('omits the password hash from every query by default', () => {
    // The equivalent of the previous entity's `select: false`: a query has to
    // opt back in with `omit: { password: false }` to see the hash.
    expect(PRISMA_OMIT).toEqual({ user: { password: true } })
  })

  it('connects on module init', async () => {
    const connect = jest
      .spyOn(service, '$connect')
      .mockResolvedValue(undefined)

    await service.onModuleInit()

    expect(connect).toHaveBeenCalled()
  })

  it('disconnects on module destroy', async () => {
    const disconnect = jest
      .spyOn(service, '$disconnect')
      .mockResolvedValue(undefined)

    await service.onModuleDestroy()

    expect(disconnect).toHaveBeenCalled()
  })
})
