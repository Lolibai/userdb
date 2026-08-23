import {
  Body,
  Controller,
  Inject,
  forwardRef,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common'
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { Public } from '../auth/public.decorator'
import { UsersService } from './users.service'
import { PresenceGateway } from '../presence/presence.gateway'
import { CreateUserDto } from './dto/create-user.dto'
import { UpdateUserDto } from './dto/update-user.dto'
import { QueryUsersDto } from './dto/query-users.dto'
import { UserDto, UserListDto } from './dto/user-response.dto'

@ApiTags('Users')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Token missing, expired or invalid' })
@Controller('users')
export class UsersController {
  constructor(
    private readonly users: UsersService,
    @Inject(forwardRef(() => PresenceGateway))
    private readonly presence: PresenceGateway,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List users, paginated' })
  @ApiOkResponse({ type: UserListDto })
  async findAll(@Query() query: QueryUsersDto): Promise<UserListDto> {
    const { total, users } = await this.users.findPage(query)
    return { total, users: users.map(UserDto.from) }
  }

  @Get(':id')
  @ApiOperation({ summary: 'Fetch one user by id' })
  @ApiOkResponse({ type: UserDto })
  @ApiNotFoundResponse({ description: 'No user with that id' })
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<UserDto> {
    return UserDto.from(await this.users.findById(id))
  }

  @Public()
  @Post()
  @ApiOperation({
    summary: 'Register a new user',
    description:
      'The only write endpoint that needs no token. Broadcasts `new user`.',
  })
  @ApiCreatedResponse({ type: UserDto })
  @ApiConflictResponse({ description: 'That name is already taken' })
  async create(@Body() body: CreateUserDto): Promise<UserDto> {
    const user = UserDto.from(await this.users.create(body))
    this.presence.announceNewUser(user)
    return user
  }

  @Put()
  @ApiOperation({ summary: 'Update a user', description: 'Keyed by `id`.' })
  @ApiOkResponse({ type: UserDto })
  @ApiNotFoundResponse({ description: 'No user with that id' })
  @ApiConflictResponse({ description: 'That name is already taken' })
  async update(@Body() body: UpdateUserDto): Promise<UserDto> {
    return UserDto.from(await this.users.update(body))
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete one user' })
  @ApiNoContentResponse({ description: 'The user was deleted' })
  @ApiNotFoundResponse({ description: 'No user with that id' })
  async remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.users.remove(id)
  }

  @Delete()
  @ApiOperation({
    summary: 'Delete every user',
    description: '**Destructive and unfiltered.** Any valid token may call it.',
  })
  @ApiOkResponse({ description: 'How many users were deleted' })
  async removeAll(): Promise<{ deleted: number }> {
    return { deleted: await this.users.removeAll() }
  }
}
