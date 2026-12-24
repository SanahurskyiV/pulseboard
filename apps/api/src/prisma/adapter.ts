import { PrismaPg } from '@prisma/adapter-pg';

/** Used by the API and the seed, so both talk to the database in the same way. */
export function createAdapter(connectionString: string): PrismaPg {
  return new PrismaPg({
    connectionString,
    connectionTimeoutMillis: 5_000,
    // Required for correct data. The adapter sends timestamps without an offset, and Postgres
    // reads them in the session's time zone: on a server set to Kyiv every value is 2-3 h off.
    options: '-c timezone=UTC',
  });
}
