import { ExecutionContext } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { JwtAuthGuard } from './jwt-auth.guard'
import { IS_PUBLIC_KEY, Public } from './public.decorator'

const contextFor = (handler: () => void): ExecutionContext =>
  ({
    getHandler: () => handler,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => ({ headers: {} }) }),
    getType: () => 'http',
  }) as unknown as ExecutionContext

describe('Public decorator', () => {
  it('stamps the metadata the guard looks for', () => {
    class Controller {
      @Public()
      handler() {}
    }

    expect(
      Reflect.getMetadata(IS_PUBLIC_KEY, Controller.prototype.handler),
    ).toBe(true)
  })
})

describe('JwtAuthGuard', () => {
  let reflector: Reflector
  let guard: JwtAuthGuard

  beforeEach(() => {
    reflector = new Reflector()
    guard = new JwtAuthGuard(reflector)
  })

  it('lets a @Public() route through without consulting passport', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true)
    const superCanActivate = jest
      .spyOn(
        Object.getPrototypeOf(JwtAuthGuard.prototype),
        'canActivate',
      )
      .mockReturnValue(true)

    expect(guard.canActivate(contextFor(() => {}))).toBe(true)
    expect(superCanActivate).not.toHaveBeenCalled()
  })

  it('defers to passport for everything else', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(false)
    const superCanActivate = jest
      .spyOn(
        Object.getPrototypeOf(JwtAuthGuard.prototype),
        'canActivate',
      )
      .mockReturnValue(true)

    expect(guard.canActivate(contextFor(() => {}))).toBe(true)
    expect(superCanActivate).toHaveBeenCalled()
  })
})
