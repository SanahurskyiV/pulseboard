import { QueryClient } from '@tanstack/react-query';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Page, Task, TaskStatus } from '@/lib/api-types';
import { keys } from '@/lib/query-keys';
import { placeOnBoard, refreshTaskViews, storeTask } from './task-cache';

const WS = 'ws';
const QUERY = 'q';

const task = (id: string, changes: Partial<Task> = {}): Task => ({
  id,
  workspaceId: WS,
  projectId: 'p',
  assigneeId: null,
  createdById: 'u',
  title: id,
  description: null,
  status: 'TODO',
  priority: 'MEDIUM',
  dueDate: null,
  completedAt: null,
  version: 1,
  createdAt: '',
  updatedAt: '',
  ...changes,
});

const page = (data: Task[], total = data.length): Page<Task> => ({
  data,
  meta: { page: 1, limit: 50, total, totalPages: 1 },
});

let client: QueryClient;
const column = (status: TaskStatus) =>
  client.getQueryData<Page<Task>>(keys.taskColumn(WS, status, QUERY));

beforeEach(() => {
  client = new QueryClient();
});

describe('storeTask', () => {
  it('ignores an event that arrives after a newer version', () => {
    client.setQueryData(keys.task(WS, 'a'), task('a', { version: 3 }));
    storeTask(client, task('a', { version: 2, title: 'old' }));
    expect(client.getQueryData(keys.task(WS, 'a'))).toMatchObject({ version: 3, title: 'a' });

    storeTask(client, task('a', { version: 4, title: 'new' }));
    expect(client.getQueryData(keys.task(WS, 'a'))).toMatchObject({ version: 4, title: 'new' });
  });

  it('does not fill the cache with tasks nobody opened', () => {
    storeTask(client, task('a'));
    expect(client.getQueryCache().getAll()).toHaveLength(0);
  });
});

describe('placeOnBoard', () => {
  it('moves a card, keeps the order and corrects the totals', () => {
    const moved = task('b', { priority: 'HIGH' });
    client.setQueryData(keys.taskColumn(WS, 'TODO', QUERY), page([moved, task('a')], 60));
    client.setQueryData(
      keys.taskColumn(WS, 'DONE', QUERY),
      page([task('x', { priority: 'URGENT' }), task('y', { priority: 'LOW' })]),
    );

    placeOnBoard(client, QUERY, { ...moved, status: 'DONE' });

    expect(column('TODO')).toMatchObject({ data: [{ id: 'a' }], meta: { total: 59 } });
    expect(column('DONE')?.data.map(({ id }) => id)).toEqual(['x', 'b', 'y']);
    expect(column('DONE')?.meta.total).toBe(3);

    // A refused move is undone by placing the original again.
    placeOnBoard(client, QUERY, moved);
    expect(column('TODO')).toMatchObject({ data: [{ id: 'b' }, { id: 'a' }], meta: { total: 60 } });
    expect(column('DONE')?.meta.total).toBe(2);
  });
});

describe('refreshTaskViews', () => {
  it('marks lists and analytics of this workspace as stale, and nothing else', () => {
    const stale = [keys.taskTable(WS, 'x'), keys.taskColumn(WS, 'TODO', QUERY), keys.summary(WS)];
    const fresh = [keys.task(WS, 'a'), keys.members(WS), keys.taskTable('other', 'x')];
    [...stale, ...fresh].forEach((key) => client.setQueryData(key, {}));

    refreshTaskViews(client, WS);

    const isStale = (key: readonly unknown[]) => client.getQueryState(key)?.isInvalidated;
    expect(stale.map(isStale)).toEqual([true, true, true]);
    expect(fresh.map(isStale)).toEqual([false, false, false]);
  });
});
