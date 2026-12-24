import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/authenticated-request.js';
import type { Role } from '../generated/prisma/client.js';

/** The caller's role in the :workspaceId of this route. */
export const CurrentRole = createParamDecorator(
  (_: unknown, context: ExecutionContext): Role | undefined =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().role,
);
