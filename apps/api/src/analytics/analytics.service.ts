import { Injectable } from '@nestjs/common';
import { TaskPriority, TaskStatus } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { SummaryDto, TrendPointDto } from './analytics.dto.js';

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(workspaceId: string): Promise<SummaryDto> {
    const today = new Date(new Date().toISOString().slice(0, 10));
    const [groups, overdue] = await Promise.all([
      // One query for both charts, so their totals always agree.
      this.prisma.task.groupBy({
        by: ['status', 'priority'],
        where: { workspaceId },
        _count: true,
      }),
      this.prisma.task.count({
        where: { workspaceId, status: { not: 'DONE' }, dueDate: { lt: today } },
      }),
    ]);

    const sum = (matches: (group: (typeof groups)[number]) => boolean) =>
      groups.filter(matches).reduce((total, group) => total + group._count, 0);

    return {
      total: sum(() => true),
      overdue,
      // Walk the enums, not the rows: a status without tasks must still appear, as 0.
      byStatus: Object.values(TaskStatus).map((status) => ({
        status,
        count: sum((group) => group.status === status),
      })),
      byPriority: Object.values(TaskPriority).map((priority) => ({
        priority,
        count: sum((group) => group.priority === priority),
      })),
    };
  }

  /**
   * Raw SQL, because Prisma cannot group by an expression. The values are bound parameters,
   * not string concatenation. generate_series supplies the weeks in which nothing was completed.
   */
  completionTrend(workspaceId: string, weeks: number): Promise<TrendPointDto[]> {
    return this.prisma.$queryRaw<TrendPointDto[]>`
      WITH this_week AS (
        SELECT date_trunc('week', now() AT TIME ZONE 'UTC') AS start
      )
      SELECT to_char(week, 'YYYY-MM-DD') AS "weekStart", count(t."id")::int AS "completed"
      FROM this_week
      CROSS JOIN generate_series(
        this_week.start - (${weeks}::int - 1) * interval '1 week',
        this_week.start,
        interval '1 week'
      ) AS week
      LEFT JOIN "Task" t
        ON t."workspaceId" = ${workspaceId}::uuid
        AND t."completedAt" >= week AT TIME ZONE 'UTC'
        AND t."completedAt" < (week + interval '1 week') AT TIME ZONE 'UTC'
      GROUP BY week
      ORDER BY week`;
  }
}
