import { cn } from 'cn';

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('flex items-center gap-2 font-semibold', className)}>
      <img src="/favicon.svg" alt="" className="size-[1.5em]" />
      PulseBoard
    </span>
  );
}
