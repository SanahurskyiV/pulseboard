import { Loader2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/lib/api-error';

export function PageLoader() {
  return (
    <div role="status" className="grid min-h-60 place-items-center">
      <Loader2 className="text-muted-foreground size-6 animate-spin" />
      <span className="sr-only">Loading</span>
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <Message title="Something went wrong" text={errorMessage(error)}>
      <Button variant="outline" onClick={onRetry}>
        Try again
      </Button>
    </Message>
  );
}

export function Message(props: { title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="mx-auto grid max-w-md justify-items-center gap-2 px-4 py-16 text-center">
      <h2 className="font-semibold">{props.title}</h2>
      {props.text && <p className="text-muted-foreground text-sm">{props.text}</p>}
      {props.children && <div className="mt-3 flex gap-2">{props.children}</div>}
    </div>
  );
}

/** Shown above a form after a failed submit. */
export function FormError({ children }: { children: ReactNode }) {
  return (
    <p
      role="alert"
      className="border-destructive/40 bg-destructive/10 text-destructive rounded-md border px-3 py-2 text-sm"
    >
      {children}
    </p>
  );
}
