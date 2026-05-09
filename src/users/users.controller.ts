import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import type { UserDto } from '@senlabvisa/shared-types';
import { UsersService, type Caller, type BulkImportResult } from './users.service';
import { BulkImportInput, CreateUserInput, ListUsersQuery, ResetPasswordInput } from './dto';
import { Roles, RolesGuard } from './roles.guard';

type AuthedReq = { user: { userId: string; role: string; schoolId?: string } };
const toCaller = (req: AuthedReq): Caller =>
  req.user.schoolId
    ? { role: req.user.role, schoolId: req.user.schoolId }
    : { role: req.user.role };

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('health')
  health() {
    return { status: 'ok', service: 'users-service' };
  }

  /**
   * Inscription publique — création d'un compte student auto-géré.
   *
   * Mode démo : pas d'authentification requise. Crée un user avec un
   * identifier auto-généré (`demo/<slug>-<hex>`) et le rôle student.
   *
   * À sécuriser pour la prod : CAPTCHA, rate limit, email verification.
   */
  @Post('register')
  register(@Body() input: { fullName: string; password: string }): Promise<UserDto> {
    return this.users.register(input);
  }

  @Get('me')
  @UseGuards(AuthGuard('jwt'))
  async me(@Req() req: { user: { userId: string } }) {
    return this.users.findById(req.user.userId);
  }

  @Get()
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles('sysadmin', 'admin', 'teacher')
  findAll(@Req() req: AuthedReq, @Query() query: ListUsersQuery): Promise<UserDto[]> {
    return this.users.findAllScoped(toCaller(req), {
      ...(query.schoolId ? { schoolId: query.schoolId } : {}),
      ...(query.role ? { role: query.role } : {}),
    });
  }

  @Post()
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles('sysadmin', 'admin')
  create(@Req() req: AuthedReq, @Body() input: CreateUserInput): Promise<UserDto> {
    return this.users.createScoped(toCaller(req), input);
  }

  @Post('bulk')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles('sysadmin', 'admin')
  bulkImport(@Req() req: AuthedReq, @Body() input: BulkImportInput): Promise<BulkImportResult> {
    return this.users.bulkImport(toCaller(req), input.rows);
  }

  @Patch(':id/password')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles('sysadmin', 'admin')
  resetPassword(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() input: ResetPasswordInput,
  ): Promise<{ newPassword: string }> {
    return this.users.resetPassword(id, input.newPassword);
  }
}
