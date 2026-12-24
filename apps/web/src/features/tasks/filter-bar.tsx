import { ListFilter, Search, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { TASK_PRIORITIES, TASK_STATUSES, type Member, type Project } from '@/lib/api-types';
import { PRIORITY_LABELS, STATUS_LABELS } from '@/lib/format';
import { UNASSIGNED, type TaskFilters } from './task-filters';

interface Props {
  filters: TaskFilters;
  projects: Project[];
  members: Member[];
  onChange: (changes: Record<string, string | readonly string[]>) => void;
}

export function FilterBar({ filters, projects, members, onChange }: Props) {
  const { search, status, priority, assigneeId, projectId, view } = filters;
  const isFiltered =
    search || priority.length || assigneeId || projectId || (view === 'table' && status.length);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <SearchBox value={search} onSearch={(value) => onChange({ search: value })} />
      {/* The board already splits tasks by status. */}
      {view === 'table' && (
        <MultiSelect
          label="Status"
          options={TASK_STATUSES}
          labels={STATUS_LABELS}
          selected={status}
          onSelect={(value) => onChange({ status: value })}
        />
      )}
      <MultiSelect
        label="Priority"
        options={TASK_PRIORITIES}
        labels={PRIORITY_LABELS}
        selected={priority}
        onSelect={(value) => onChange({ priority: value })}
      />
      <NativeSelect
        aria-label="Assignee"
        className="max-w-44"
        value={assigneeId}
        onChange={(event) => onChange({ assignee: event.target.value })}
      >
        <NativeSelectOption value="">Any assignee</NativeSelectOption>
        <NativeSelectOption value={UNASSIGNED}>Unassigned</NativeSelectOption>
        {members.map(({ userId, name }) => (
          <NativeSelectOption key={userId} value={userId}>
            {name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <NativeSelect
        aria-label="Project"
        className="max-w-52"
        value={projectId}
        onChange={(event) => onChange({ project: event.target.value })}
      >
        <NativeSelectOption value="">All projects</NativeSelectOption>
        {projects.map(({ id, name }) => (
          <NativeSelectOption key={id} value={id}>
            {name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      {isFiltered ? (
        <Button
          variant="ghost"
          onClick={() =>
            onChange({ search: '', status: [], priority: [], assignee: '', project: '' })
          }
        >
          <X /> Clear
        </Button>
      ) : null}
    </div>
  );
}

/** Searches 300 ms after the last key press, so typing a word sends one request. */
function SearchBox({ value, onSearch }: { value: string; onSearch: (value: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // The URL can change without typing: Back, or Clear. Never touch the text being typed.
  useEffect(() => {
    if (input.current && document.activeElement !== input.current) input.current.value = value;
  }, [value]);
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <div className="relative w-full sm:w-60">
      <Search className="text-muted-foreground pointer-events-none absolute top-2.5 left-2.5 size-4" />
      <Input
        ref={input}
        type="search"
        aria-label="Search tasks"
        placeholder="Search tasks"
        className="bg-card pl-8"
        maxLength={100}
        defaultValue={value}
        onChange={(event) => {
          const text = event.target.value;
          clearTimeout(timer.current);
          timer.current = setTimeout(() => onSearch(text), 300);
        }}
      />
    </div>
  );
}

function MultiSelect<Value extends string>(props: {
  label: string;
  options: readonly Value[];
  labels: Record<Value, string>;
  selected: Value[];
  onSelect: (selected: Value[]) => void;
}) {
  const { label, options, labels, selected, onSelect } = props;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className="bg-card font-normal">
          <ListFilter className="opacity-50" />
          {label}
          {selected.length > 0 && (
            <span className="font-medium">
              : {selected.length === 1 ? labels[selected[0]!] : `${selected.length} selected`}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {options.map((option) => (
          <DropdownMenuCheckboxItem
            key={option}
            checked={selected.includes(option)}
            // Stay open: people usually pick more than one.
            onSelect={(event) => event.preventDefault()}
            onCheckedChange={(checked) =>
              onSelect(options.filter((o) => (o === option ? checked : selected.includes(o))))
            }
          >
            {labels[option]}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
