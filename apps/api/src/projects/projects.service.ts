import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { escapeLike, toMeta, toSkipTake } from '../common/pagination.js';
import { isUniqueViolation } from '../common/prisma-error.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';
import type {
  CreateProjectDto,
  ProjectDto,
  ProjectPageDto,
  ProjectsQueryDto,
  UpdateProjectDto,
} from './dto/project.dto.js';

const FIELDS = { id: true, name: true, description: true, createdAt: true } as const;

/** Every query filters by workspaceId: the guard checked access to the workspace, not to the id. */
@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
  ) {}

  async list(workspaceId: string, query: ProjectsQueryDto): Promise<ProjectPageDto> {
    const where: Prisma.ProjectWhereInput = {
      workspaceId,
      ...(query.search && { name: { contains: escapeLike(query.search), mode: 'insensitive' } }),
    };
    const [data, total] = await this.prisma.$transaction(
      [
        this.prisma.project.findMany({
          where,
          select: FIELDS,
          orderBy: { name: 'asc' }, // unique per workspace, so the order is stable
          ...toSkipTake(query),
        }),
        this.prisma.project.count({ where }),
      ],
      { isolationLevel: 'RepeatableRead' }, // both queries see the same snapshot
    );
    return { data, meta: toMeta(query, total) };
  }

  async get(workspaceId: string, id: string): Promise<ProjectDto> {
    const project = await this.prisma.project.findUnique({
      where: { id, workspaceId },
      select: FIELDS,
    });
    if (!project) throw new NotFoundException('Project not found');
    return project;
  }

  async create(workspaceId: string, dto: CreateProjectDto): Promise<ProjectDto> {
    const project = await this.prisma.project
      .create({ data: { ...dto, workspaceId }, select: FIELDS })
      .catch(rethrowNameTaken);
    this.realtime.workspaceChanged(workspaceId);
    return project;
  }

  async update(workspaceId: string, id: string, dto: UpdateProjectDto): Promise<ProjectDto> {
    await this.get(workspaceId, id); // a clear 404
    const project = await this.prisma.project
      .update({ where: { id, workspaceId }, data: dto, select: FIELDS })
      .catch(rethrowNameTaken);
    this.realtime.workspaceChanged(workspaceId);
    return project;
  }

  async remove(workspaceId: string, id: string): Promise<void> {
    const { count } = await this.prisma.project.deleteMany({ where: { id, workspaceId } });
    if (count === 0) throw new NotFoundException('Project not found');
    this.realtime.workspaceChanged(workspaceId);
  }
}

function rethrowNameTaken(error: unknown): never {
  if (isUniqueViolation(error)) {
    throw new ConflictException({
      code: 'PROJECT_NAME_TAKEN',
      message: 'This workspace already has a project with this name',
    });
  }
  throw error;
}
