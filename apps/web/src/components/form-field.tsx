import { useId, type ReactNode } from 'react';
import { Label } from '@/components/ui/label';

interface Props {
  label: string;
  error?: string;
  hint?: string;
  /** Receives what ties the control to its label and error for screen readers. */
  children: (control: {
    id: string;
    'aria-invalid': boolean;
    'aria-describedby': string | undefined;
  }) => ReactNode;
}

export function FormField({ label, error, hint, children }: Props) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className="grid content-start gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children({
        id,
        'aria-invalid': error !== undefined,
        'aria-describedby': note ? `${id}-note` : undefined,
      })}
      {note && (
        <p
          id={`${id}-note`}
          className={error ? 'text-destructive text-sm' : 'text-muted-foreground text-sm'}
        >
          {note}
        </p>
      )}
    </div>
  );
}
