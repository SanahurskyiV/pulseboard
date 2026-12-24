import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsIn, IsOptional, IsString, IsUUID, MaxLength, ValidateIf } from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination.js';
import { ToArray, Trim } from '../../common/transforms.js';
import { TaskPriority, TaskStatus } from '../../generated/prisma/client.js';

/** An allow-list: the client never names a database column directly. */
export const SORT_FIELDS = ['createdAt', 'dueDate', 'priority', 'title'] as const;
export const UNASSIGNED = 'none';

export class TasksQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: TaskStatus, enumName: 'TaskStatus', isArray: true })
  @IsOptional()
  @ToArray()
  @IsEnum(TaskStatus, { each: true })
  status?: TaskStatus[];

  @ApiPropertyOptional({ enum: TaskPriority, enumName: 'TaskPriority', isArray: true })
  @IsOptional()
  @ToArray()
  @IsEnum(TaskPriority, { each: true })
  priority?: TaskPriority[];

  @ApiPropertyOptional({ description: `User id, or "${UNASSIGNED}" for tasks without an assignee` })
  @ValidateIf((_, value) => value !== undefined && value !== UNASSIGNED)
  @IsUUID()
  assigneeId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  projectId?: string;

  @ApiPropertyOptional({ description: 'Part of the title or description' })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ enum: SORT_FIELDS, default: 'createdAt' })
  @IsIn(SORT_FIELDS)
  sortBy: (typeof SORT_FIELDS)[number] = 'createdAt';

  @ApiPropertyOptional({ enum: ['asc', 'desc'], default: 'desc' })
  @IsIn(['asc', 'desc'])
  order: 'asc' | 'desc' = 'desc';
}
