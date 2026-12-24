import { cn } from 'cn';
import { TriangleAlert } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { ErrorState, PageLoader } from '@/components/states';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useCurrentWorkspace } from '@/features/workspaces/workspace-context';
import type { Summary } from '@/lib/api-types';
import { formatDay, PRIORITY_LABELS, STATUS_LABELS } from '@/lib/format';
import { useCompletionTrend, useSummary } from './analytics-queries';
import { CategoryBars, TimeColumns, type Point } from './charts';

const RANGES = [4, 8, 12, 26];

export function AnalyticsPage() {
  const workspace = useCurrentWorkspace();
  const { data, error, refetch } = useSummary(workspace.id);

  if (error && !data) return <ErrorState error={error} onRetry={() => void refetch()} />;
  if (!data) return <PageLoader />;

  return (
    <div className="grid gap-8">
      <CurrentState summary={data} />
      <Trend workspaceId={workspace.id} />
    </div>
  );
}

function CurrentState({ summary }: { summary: Summary }) {
  const done = summary.byStatus.find(({ status }) => status === 'DONE')?.count ?? 0;
  const byStatus = summary.byStatus.map(({ status, count }) => ({
    label: STATUS_LABELS[status],
    value: count,
  }));
  // Most urgent on top, as in the task list.
  const byPriority = summary.byPriority
    .map(({ priority, count }) => ({ label: PRIORITY_LABELS[priority], value: count }))
    .reverse();

  return (
    <section className="grid gap-4">
      <h1 className="text-xl font-semibold">Analytics</h1>
      <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Tile label="All tasks" value={summary.total} />
        <Tile label="Open" value={summary.total - done} />
        <Tile label="Done" value={done} />
        <Tile label="Overdue" value={summary.overdue} alert={summary.overdue > 0} />
      </dl>
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Tasks by status" category="Status" data={byStatus} Chart={CategoryBars} />
        <ChartCard
          title="Tasks by priority"
          category="Priority"
          data={byPriority}
          Chart={CategoryBars}
        />
      </div>
    </section>
  );
}

function Trend({ workspaceId }: { workspaceId: string }) {
  const [weeks, setWeeks] = useState(8);
  const { data, error, refetch, isPlaceholderData } = useCompletionTrend(workspaceId, weeks);
  const points = data?.map(({ weekStart, completed }, index) => ({
    label: formatDay(weekStart),
    name:
      index === data.length - 1
        ? `This week so far, since ${formatDay(weekStart)}`
        : `Week of ${formatDay(weekStart, { year: true })}`,
    value: completed,
  }));

  return (
    <section className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold">Over time</h2>
        <NativeSelect
          aria-label="Period"
          value={weeks}
          onChange={(event) => setWeeks(Number(event.target.value))}
        >
          {RANGES.map((range) => (
            <NativeSelectOption key={range} value={range}>
              Last {range} weeks
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      {error && !data && <ErrorState error={error} onRetry={() => void refetch()} />}
      {!data && !error && <PageLoader />}
      {points && (
        <ChartCard
          className={cn('transition-opacity', isPlaceholderData && 'opacity-60')}
          title="Completed tasks per week"
          category="Week"
          data={points}
          Chart={TimeColumns}
        />
      )}
    </section>
  );
}

function Tile({ label, value, alert = false }: { label: string; value: number; alert?: boolean }) {
  return (
    <div className="bg-card rounded-xl border p-4">
      <dt className="text-muted-foreground flex items-center gap-1.5 text-sm">
        {alert && <TriangleAlert aria-hidden className="text-destructive size-4" />}
        {label}
      </dt>
      <dd className="mt-1 text-3xl font-semibold">{value.toLocaleString('en')}</dd>
    </div>
  );
}

/** A chart that can turn into a table, for screen readers and for anyone who wants the numbers. */
function ChartCard(props: {
  title: string;
  category: string;
  data: Point[];
  Chart: (props: { data: Point[]; title: string }) => ReactNode;
  className?: string;
}) {
  const { title, category, data, Chart, className } = props;
  const [asTable, setAsTable] = useState(false);
  const titleId = useId();

  return (
    <Card className={cn('content-start', className)} role="group" aria-labelledby={titleId}>
      <CardHeader className="flex items-center justify-between">
        <CardTitle>
          <h3 id={titleId}>{title}</h3>
        </CardTitle>
        <button
          type="button"

          onClick={() => setAsTable(!asTable)}
          className="text-muted-foreground hover:text-foreground rounded-sm text-sm underline-offset-4 hover:underline"
        >
          {asTable ? 'Show chart' : 'Show table'}
        </button>
      </CardHeader>
      <CardContent>
        {asTable ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{category}</TableHead>
                <TableHead className="text-right">Tasks</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map(({ label, name = label, value }) => (
                <TableRow key={label}>
                  <TableCell>{name}</TableCell>
                  <TableCell className="text-right tabular-nums">{value}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <Chart data={data} title={title} />
        )}
      </CardContent>
    </Card>
  );
}
