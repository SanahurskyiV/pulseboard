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
import { ApiErrors } from '../common/api-errors.decorator.js';
import { Roles } from '../workspaces/roles.decorator.js';
import {
  CreateProjectDto,
  ProjectDto,
  ProjectPageDto,
  ProjectsQueryDto,
  UpdateProjectDto,
} from './dto/project.dto.js';
import { ProjectsService } from './projects.service.js';

@ApiTags('projects')
@ApiBearerAuth()
@ApiErrors(400, 401, 404)
@Controller('workspaces/:workspaceId/projects')
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Get()
  @ApiOkResponse({ type: ProjectPageDto })
  list(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Query() query: ProjectsQueryDto,
  ): Promise<ProjectPageDto> {
    return this.projects.list(workspaceId, query);
  }

  @Get(':projectId')
  @ApiOkResponse({ type: ProjectDto })
  get(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('projectId', ParseUUIDPipe) id: string,
  ): Promise<ProjectDto> {
    return this.projects.get(workspaceId, id);
  }

  @Post()
  @Roles('OWNER', 'MEMBER')
  @ApiCreatedResponse({ type: ProjectDto })
  @ApiErrors(403, 409)
  create(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Body() dto: CreateProjectDto,
  ): Promise<ProjectDto> {
    return this.projects.create(workspaceId, dto);
  }

  @Patch(':projectId')
  @Roles('OWNER', 'MEMBER')
  @ApiOkResponse({ type: ProjectDto })
  @ApiErrors(403, 409)
  update(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('projectId', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProjectDto,
  ): Promise<ProjectDto> {
    return this.projects.update(workspaceId, id, dto);
  }

  @Delete(':projectId')
  @Roles('OWNER')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete the project with all its tasks' })
  @ApiNoContentResponse()
  @ApiErrors(403)
  remove(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('projectId', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.projects.remove(workspaceId, id);
  }
}
