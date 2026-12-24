import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { escapeLike, toMeta, toSkipTake } from '../common/pagination.js';
import { isForeignKeyViolation } from '../common/prisma-error.js';
import type { Prisma, Role, Task, TaskStatus } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';
import type { CreateTaskDto, TaskDto, TaskPageDto, UpdateTaskDto } from './dto/task.dto.js';
import { UNASSIGNED, type TasksQueryDto } from './dto/tasks-query.dto.js';

/** Every query filters by workspaceId: the guard checked access to the workspace, not to the id. */
@Injectable()
export class TasksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
  ) {}

  async list(workspaceId: string, query: TasksQueryDto): Promise<TaskPageDto> {
    const where = toWhere(workspaceId, query);
    const [rows, total] = await this.prisma.$transaction(
      [
        this.prisma.task.findMany({ where, orderBy: toOrderBy(query), ...toSkipTake(query) }),
        this.prisma.task.count({ where }),
      ],
      { isolationLevel: 'RepeatableRead' }, // both queries see the same snapshot
    );
    return { data: rows.map(toDto), meta: toMeta(query, total) };
  }

  async get(workspaceId: string, id: string): Promise<TaskDto> {
    return toDto(await this.find(workspaceId, id));
  }

  async create(workspaceId: string, userId: string, dto: CreateTaskDto): Promise<TaskDto> {
    try {
      const row = await this.prisma.task.create({
        data: {
          ...dto,
          dueDate: toDate(dto.dueDate),
          completedAt: dto.status === 'DONE' ? new Date() : null,
          workspaceId,
          createdById: userId,
        },
      });
      const task = toDto(row);
      this.realtime.taskCreated(task);
      return task;
    } catch (error) {
      throw await this.explain(error, workspaceId, dto.projectId);
    }
  }

  async update(workspaceId: string, id: string, dto: UpdateTaskDto): Promise<TaskDto> {
    const { version, dueDate, ...fields } = dto;
    const current = await this.find(workspaceId, id);
    if (current.version !== version) throw staleVersion();

    let rows: Task[];
    try {
      // Someone may have saved since the read above. The version in WHERE settles it: one UPDATE
      // statement, so of two simultaneous edits exactly one matches a row.
      rows = await this.prisma.task.updateManyAndReturn({
        where: { id, workspaceId, version },
        data: {
          ...fields,
          dueDate: toDate(dueDate),
          completedAt: completedAtAfter(current.status, dto.status),
          version: { increment: 1 },
        },
      });
    } catch (error) {
      throw await this.explain(error, workspaceId);
    }

    const [row] = rows;
    if (!row) throw staleVersion();
    const task = toDto(row);
    this.realtime.taskUpdated(task);
    return task;
  }

  /** Owners delete any task, members only those they created. */
  async remove(workspaceId: string, id: string, userId: string, role: Role): Promise<void> {
    const task = await this.find(workspaceId, id);
    if (role !== 'OWNER' && task.createdById !== userId) {
      throw new ForbiddenException('Only an owner or the author can delete this task');
    }
    const { count } = await this.prisma.task.deleteMany({ where: { id, workspaceId } });
    if (count > 0) this.realtime.taskDeleted(workspaceId, id);
  }

  private async find(workspaceId: string, id: string): Promise<Task> {
    const task = await this.prisma.task.findUnique({ where: { id, workspaceId } });
    if (!task) throw new NotFoundException('Task not found');
    return task;
  }

  /**
   * Foreign keys decide whether the project and assignee are valid, so there is no gap between
   * a check and the write. This only finds out which key failed, for a helpful message.
   */
  private async explain(error: unknown, workspaceId: string, projectId?: string): Promise<unknown> {
    if (!isForeignKeyViolation(error)) return error;

    const projectExists =
      projectId === undefined ||
      (await this.prisma.project.count({ where: { id: projectId, workspaceId } })) > 0;
    return projectExists
      ? new BadRequestException({
          code: 'ASSIGNEE_NOT_MEMBER',
          message: 'The assignee must be a member of this workspace',
        })
      : new BadRequestException({
          code: 'PROJECT_NOT_FOUND',
          message: 'This workspace has no such project',
        });
  }
}

function toWhere(workspaceId: string, query: TasksQueryDto): Prisma.TaskWhereInput {
  const { status, priority, assigneeId, projectId, search } = query;
  const matches = search && { contains: escapeLike(search), mode: 'insensitive' as const };

  return {
    workspaceId,
    projectId, // undefined means "no filter"
    status: status && { in: status },
    priority: priority && { in: priority },
    assigneeId: assigneeId === UNASSIGNED ? null : assigneeId,
    ...(matches && { OR: [{ title: matches }, { description: matches }] }),
  };
}

function toOrderBy({ sortBy, order }: TasksQueryDto): Prisma.TaskOrderByWithRelationInput[] {
  return [
    sortBy === 'dueDate' ? { dueDate: { sort: order, nulls: 'last' } } : { [sortBy]: order },
    // Many tasks share a priority. Without a unique tie-breaker their order may differ between
    // queries, and a task could show up on two pages or on none.
    { id: order },
  ];
}

/** undefined leaves the column alone. */
function completedAtAfter(before: TaskStatus, after?: TaskStatus): Date | null | undefined {
  if (after === undefined || after === before) return undefined;
  return after === 'DONE' ? new Date() : null;
}

function toDate(date: string | null | undefined): Date | null | undefined {
  return date ? new Date(date) : (date as null | undefined);
}

function toDto({ dueDate, ...task }: Task): TaskDto {
  return { ...task, dueDate: dueDate?.toISOString().slice(0, 10) ?? null };
}

function staleVersion(): ConflictException {
  return new ConflictException({
    code: 'STALE_VERSION',
    message: 'Someone else changed this task. Reload it and try again',
  });
}
