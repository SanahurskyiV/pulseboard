import type { Request } from 'express';
import type { Role } from '../generated/prisma/client.js';

export interface AuthenticatedRequest extends Request {
  /** Set by JwtAuthGuard. */
  userId: string;
  /** Set by WorkspaceRoleGuard on routes with :workspaceId. */
  role?: Role;
}
