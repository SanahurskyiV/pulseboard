import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from 'recharts';

export interface Point {
  label: string;
  value: number;
  /** Longer than the label, for the tooltip and the table. */
  name?: string;
}

const TICK = { fill: 'var(--muted-foreground)', fontSize: 12 };
const HOVER = { fill: 'var(--muted)', opacity: 0.6, stroke: 'none' };
/** One series, one color: the axis already names each bar. */
const COLOR = 'var(--chart-1)';

/** Categories, compared by length. The exact number stands at the end of each bar. */
export function CategoryBars({ data, title }: { data: Point[]; title: string }) {
  return (
    <ResponsiveContainer width="100%" height={data.length * 40}>
      <BarChart
        data={data}
        layout="vertical"
        margin={{ top: 0, right: 36, bottom: 0, left: 0 }}
        title={title}
      >
        <XAxis type="number" hide domain={[0, 'dataMax']} />
        <YAxis
          type="category"
          dataKey="label"
          width={88}
          tick={TICK}
          tickLine={false}
          axisLine={{ stroke: 'var(--chart-axis)' }}
        />
        <Tooltip content={ChartTooltip} cursor={HOVER} isAnimationActive={false} />
        <Bar dataKey="value" fill={COLOR} barSize={18} radius={[0, 4, 4, 0]}>
          <LabelList
            dataKey="value"
            position="right"
            fill="var(--foreground)"
            fontSize={12}
            offset={8}
          />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Values over time. */
export function TimeColumns({ data, title }: { data: Point[]; title: string }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} title={title}>
        <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
        <XAxis
          dataKey="label"
          tick={TICK}
          tickLine={false}
          axisLine={{ stroke: 'var(--chart-axis)' }}
          minTickGap={16}
        />
        <YAxis width={32} tick={TICK} tickLine={false} axisLine={false} allowDecimals={false} />
        <Tooltip content={ChartTooltip} cursor={HOVER} isAnimationActive={false} />
        <Bar dataKey="value" fill={COLOR} maxBarSize={24} radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

function ChartTooltip({ active, payload }: TooltipContentProps) {
  const point = payload[0]?.payload as Point | undefined;
  if (!active || !point) return null;
  return (
    <div className="bg-popover rounded-md border px-3 py-2 text-sm shadow-md">
      <div className="font-semibold">
        {point.value} {point.value === 1 ? 'task' : 'tasks'}
      </div>
      <div className="text-muted-foreground">{point.name ?? point.label}</div>
    </div>
  );
}
