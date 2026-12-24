import { Transform } from 'class-transformer';

const mapString = (map: (value: string) => string) =>
  Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? map(value) : value));

export const Trim = () => mapString((value) => value.trim());

/** One spelling per address, so the unique index on email means what it says. */
export const NormalizeEmail = () => mapString((value) => value.trim().toLowerCase());

/** `?status=TODO` arrives as a string, `?status=TODO&status=DONE` as an array. */
export const ToArray = () =>
  Transform(({ value }: { value: unknown }) =>
    value === undefined || Array.isArray(value) ? (value as unknown) : [value],
  );
