import { SetMetadata } from '@nestjs/common';
import type { Role } from '../generated/prisma/client.js';

export const ROLES = 'roles';

/** Workspace roles allowed to call this route. Required on every write under :workspaceId. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles);
