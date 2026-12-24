import { Prisma } from '../generated/prisma/client.js';

const isCode = (error: unknown, code: string) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;

export const isUniqueViolation = (error: unknown) => isCode(error, 'P2002');
export const isForeignKeyViolation = (error: unknown) => isCode(error, 'P2003');
