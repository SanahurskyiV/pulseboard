import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';
import { TaskPriority, TaskStatus } from '../generated/prisma/client.js';

export class TrendQueryDto {
  @ApiProperty({ required: false, default: 8, minimum: 1, maximum: 52 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(52)
  weeks: number = 8;
}

export class StatusCountDto {
  @ApiProperty({ enum: TaskStatus, enumName: 'TaskStatus' })
  status: TaskStatus;

  @ApiProperty()
  count: number;
}

export class PriorityCountDto {
  @ApiProperty({ enum: TaskPriority, enumName: 'TaskPriority' })
  priority: TaskPriority;

  @ApiProperty()
  count: number;
}

export class SummaryDto {
  @ApiProperty()
  total: number;

  @ApiProperty({ description: 'Not done, and the due date has passed (UTC)' })
  overdue: number;

  @ApiProperty({ type: [StatusCountDto] })
  byStatus: StatusCountDto[];

  @ApiProperty({ type: [PriorityCountDto] })
  byPriority: PriorityCountDto[];
}

export class TrendPointDto {
  @ApiProperty({ format: 'date', description: 'Monday, UTC' })
  weekStart: string;

  @ApiProperty()
  completed: number;
}
