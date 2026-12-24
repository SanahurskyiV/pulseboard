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
import { CurrentUserId } from '../auth/current-user.decorator.js';
import { ApiErrors } from '../common/api-errors.decorator.js';
import type { Role } from '../generated/prisma/client.js';
import { CurrentRole } from './current-role.decorator.js';
import { SaveWorkspaceDto, WorkspaceDto } from './dto/workspace.dto.js';
import { Roles } from './roles.decorator.js';
import { WorkspacesService } from './workspaces.service.js';

@ApiTags('workspaces')
@ApiBearerAuth()
@ApiErrors(401)
@Controller('workspaces')
export class WorkspacesController {
  constructor(private readonly workspaces: WorkspacesService) {}

  @Get()
  @ApiOperation({ summary: 'Workspaces you belong to' })
  @ApiOkResponse({ type: [WorkspaceDto] })
  list(@CurrentUserId() userId: string): Promise<WorkspaceDto[]> {
    return this.workspaces.list(userId);
  }

  @Post()
  @ApiOperation({ summary: 'Create a workspace; you become its owner' })
  @ApiErrors(400)
  @ApiCreatedResponse({ type: WorkspaceDto })
  create(@CurrentUserId() userId: string, @Body() dto: SaveWorkspaceDto): Promise<WorkspaceDto> {
    return this.workspaces.create(userId, dto);
  }

  @Get(':workspaceId')
  @ApiOkResponse({ type: WorkspaceDto })
  @ApiErrors(404)
  get(
    @Param('workspaceId', ParseUUIDPipe) id: string,
    @CurrentRole() role: Role,
  ): Promise<WorkspaceDto> {
    return this.workspaces.get(id, role);
  }

  @Patch(':workspaceId')
  @Roles('OWNER')
  @ApiOkResponse({ type: WorkspaceDto })
  @ApiErrors(400, 403, 404)
  rename(
    @Param('workspaceId', ParseUUIDPipe) id: string,
    @CurrentRole() role: Role,
    @Body() dto: SaveWorkspaceDto,
  ): Promise<WorkspaceDto> {
    return this.workspaces.rename(id, role, dto);
  }

  @Delete(':workspaceId')
  @Roles('OWNER')
  @HttpCode(204)
  @ApiNoContentResponse()
  @ApiOperation({ summary: 'Delete the workspace with all its projects and tasks' })
  @ApiErrors(403, 404)
  remove(@Param('workspaceId', ParseUUIDPipe) id: string): Promise<void> {
    return this.workspaces.remove(id);
  }
}
