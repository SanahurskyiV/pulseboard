import type { SummaryDto, TrendPointDto } from '../src/analytics/analytics.dto.js';
import { TestApp, type TestUser } from './test-app.js';

const DAY = 24 * 60 * 60 * 1000;

describe('Analytics', () => {
  let app: TestApp;
  let owner: TestUser;
  let ws: string;
  /** Monday 00:00 UTC of the current week. */
  let monday: number;

  beforeAll(async () => {
    app = await TestApp.start();
    owner = await app.register();
    ws = await app.createWorkspace(owner);
    const project = await app.prisma.project.create({ data: { workspaceId: ws, name: 'P' } });

    const now = new Date();
    const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    monday = today - ((now.getUTCDay() + 6) % 7) * DAY;

    const base = { workspaceId: ws, projectId: project.id, createdById: owner.id, title: 'T' };
    const done = (at: number) => ({
      ...base,
      status: 'DONE' as const,
      completedAt: new Date(at),
      dueDate: new Date(at - 5 * DAY), // finished late, but not overdue any more
    });
    await app.prisma.task.createMany({
      data: [
        done(monday), // first moment of this week
        done(monday - 1), // last moment of the previous one
        done(monday - 7 * DAY),
        done(monday - 21 * DAY),
        { ...base, priority: 'URGENT', dueDate: new Date(today - DAY) },
        { ...base, status: 'IN_PROGRESS', dueDate: new Date(today) }, // due today is not overdue
      ],
    });
  });
  afterAll(() => app.close());

  const get = async (path: string) =>
    (await app.as(owner, 'get', `/${ws}/analytics/${path}`).expect(200)).body as unknown;

  it('counts by status and priority, including zeros', async () => {
    const summary = (await get('summary')) as SummaryDto;
    expect(summary).toEqual({
      total: 6,
      overdue: 1,
      byStatus: [
        { status: 'TODO', count: 1 },
        { status: 'IN_PROGRESS', count: 1 },
        { status: 'IN_REVIEW', count: 0 },
        { status: 'DONE', count: 4 },
      ],
      byPriority: [
        { priority: 'LOW', count: 0 },
        { priority: 'MEDIUM', count: 5 },
        { priority: 'HIGH', count: 0 },
        { priority: 'URGENT', count: 1 },
      ],
    });
  });

  it('splits weeks on Monday UTC and fills empty weeks with 0', async () => {
    const trend = (await get('completion-trend?weeks=4')) as TrendPointDto[];
    const week = (ago: number) => new Date(monday - ago * 7 * DAY).toISOString().slice(0, 10);
    expect(trend).toEqual([
      { weekStart: week(3), completed: 1 },
      { weekStart: week(2), completed: 0 },
      { weekStart: week(1), completed: 2 },
      { weekStart: week(0), completed: 1 },
    ]);
  });

  it('defaults to 8 weeks, limits the range and hides other workspaces', async () => {
    expect(await get('completion-trend')).toHaveLength(8);
    await app.as(owner, 'get', `/${ws}/analytics/completion-trend?weeks=53`).expect(400);
    const outsider = await app.register();
    await app.as(outsider, 'get', `/${ws}/analytics/summary`).expect(404);
  });
});
