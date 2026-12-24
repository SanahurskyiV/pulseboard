import { describe, expect, it } from 'vitest';
import { readFilters, toTableQuery, withParams } from './task-filters';

describe('task filters', () => {
  it('replaces nonsense in the URL with defaults, so the API never answers 400', () => {
    const filters = readFilters(
      new URLSearchParams(
        'page=-2&sort=password&order=up&status=NOPE&status=DONE&assignee=1&project=x',
      ),
    );
    expect(toTableQuery(filters)).toBe('status=DONE&sortBy=createdAt&order=desc&page=1&limit=20');
  });

  it('goes back to page 1 when a filter changes', () => {
    const next = withParams(new URLSearchParams('page=3&search=a&status=DONE'), {
      status: ['TODO', 'IN_REVIEW'],
      search: '',
    });
    expect(next.toString()).toBe('status=TODO&status=IN_REVIEW');
  });
});
