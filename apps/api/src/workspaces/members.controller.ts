import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ApiErrors } from '../common/api-errors.decorator.js';
import { AddMemberDto, ChangeRoleDto, MemberDto } from './dto/workspace.dto.js';
import { MembersService } from './members.service.js';
import { Roles } from './roles.decorator.js';

@ApiTags('members')
@ApiBearerAuth()
@ApiErrors(401, 404)
@Controller('workspaces/:workspaceId/members')
export class MembersController {
  constructor(private readonly members: MembersService) {}

  @Get()
  @ApiOkResponse({ type: [MemberDto] })
  list(@Param('workspaceId', ParseUUIDPipe) workspaceId: string): Promise<MemberDto[]> {
    return this.members.list(workspaceId);
  }

  @Post()
  @Roles('OWNER')
  @ApiCreatedResponse({ type: MemberDto })
  @ApiOperation({ summary: 'Add a registered user by email' })
  @ApiErrors(400, 403, 409)
  add(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Body() dto: AddMemberDto,
  ): Promise<MemberDto> {
    return this.members.add(workspaceId, dto);
  }

  @Patch(':userId')
  @Roles('OWNER')
  @ApiOkResponse({ type: MemberDto })
  @ApiErrors(400, 403, 409)
  changeRole(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() { role }: ChangeRoleDto,
  ): Promise<MemberDto> {
    return this.members.changeRole(workspaceId, userId, role);
  }

  @Delete(':userId')
  @Roles('OWNER')
  @HttpCode(204)
  @ApiNoContentResponse()
  @ApiOperation({ summary: 'Remove a member and unassign their tasks' })
  @ApiErrors(403, 409)
  remove(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
  ): Promise<void> {
    return this.members.remove(workspaceId, userId);
  }
}
