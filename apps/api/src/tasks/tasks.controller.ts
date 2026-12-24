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
  Query,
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
import { CurrentRole } from '../workspaces/current-role.decorator.js';
import { Roles } from '../workspaces/roles.decorator.js';
import { CreateTaskDto, TaskDto, TaskPageDto, UpdateTaskDto } from './dto/task.dto.js';
import { TasksQueryDto } from './dto/tasks-query.dto.js';
import { TasksService } from './tasks.service.js';

@ApiTags('tasks')
@ApiBearerAuth()
@ApiErrors(400, 401, 404)
@Controller('workspaces/:workspaceId/tasks')
export class TasksController {
  constructor(private readonly tasks: TasksService) {}

  @Get()
  @ApiOperation({ summary: 'Filter, search, sort and page through tasks' })
  @ApiOkResponse({ type: TaskPageDto })
  list(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Query() query: TasksQueryDto,
  ): Promise<TaskPageDto> {
    return this.tasks.list(workspaceId, query);
  }

  @Get(':taskId')
  @ApiOkResponse({ type: TaskDto })
  get(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('taskId', ParseUUIDPipe) id: string,
  ): Promise<TaskDto> {
    return this.tasks.get(workspaceId, id);
  }

  @Post()
  @Roles('OWNER', 'MEMBER')
  @ApiCreatedResponse({ type: TaskDto })
  @ApiErrors(403)
  create(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @CurrentUserId() userId: string,
    @Body() dto: CreateTaskDto,
  ): Promise<TaskDto> {
    return this.tasks.create(workspaceId, userId, dto);
  }

  @Patch(':taskId')
  @Roles('OWNER', 'MEMBER')
  @ApiOkResponse({ type: TaskDto })
  @ApiErrors(403, 409)
  update(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('taskId', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTaskDto,
  ): Promise<TaskDto> {
    return this.tasks.update(workspaceId, id, dto);
  }

  @Delete(':taskId')
  @Roles('OWNER', 'MEMBER')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete a task. Members can delete only tasks they created' })
  @ApiNoContentResponse()
  @ApiErrors(403)
  remove(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('taskId', ParseUUIDPipe) id: string,
    @CurrentUserId() userId: string,
    @CurrentRole() role: Role,
  ): Promise<void> {
    return this.tasks.remove(workspaceId, id, userId, role);
  }
}
