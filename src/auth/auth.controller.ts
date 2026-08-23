import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { AuthService } from './auth.service'
import { LoginDto, LoginResultDto } from './dto/login.dto'
import { Public } from './public.decorator'

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Exchange credentials for a token',
    description:
      'Returns a JWT plus the caller. Send it back as `Authorization: Bearer <token>`.',
  })
  @ApiOkResponse({ type: LoginResultDto })
  @ApiBadRequestResponse({ description: 'A required field was empty' })
  @ApiUnauthorizedResponse({ description: 'Unknown name, or wrong password' })
  login(@Body() credentials: LoginDto): Promise<LoginResultDto> {
    return this.auth.login(credentials)
  }
}
