import { PrismaModule } from './prisma.module'
import { PrismaService } from './prisma.service'

describe('PrismaModule', () => {
  it('is global, so feature modules need not import it', () => {
    expect(Reflect.getMetadata('__module:global__', PrismaModule)).toBe(true)
  })

  it('exports the PrismaService', () => {
    expect(Reflect.getMetadata('exports', PrismaModule)).toEqual([
      PrismaService,
    ])
  })
})
