import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { isUUID } from 'class-validator';
import type { AuthenticatedRequest } from '../auth/authenticated-request.js';
import type { Role } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ROLES } from './roles.decorator.js';

const READ_METHODS = ['GET', 'HEAD'];

/**
 * Protects every route that has :workspaceId in its path.
 * Reads are open to any member. Writes need @Roles(); without it they are refused,
 * so forgetting the decorator breaks the route instead of opening it to viewers.
 */
@Injectable()
export class WorkspaceRoleGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true; // see JwtAuthGuard

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const allowed = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES, [
      context.getHandler(),
      context.getClass(),
    ]);

    const { workspaceId } = request.params;
    if (workspaceId === undefined) {
      if (allowed) throw new Error('@Roles() needs :workspaceId in the route path');
      return true;
    }

    const { userId } = request;
    // Guards run before pipes, so the id has not been validated yet.
    const membership = isUUID(workspaceId)
      ? await this.prisma.membership.findUnique({
          where: { workspaceId_userId: { workspaceId: String(workspaceId), userId } },
          select: { role: true },
        })
      : null;

    // 404, not 403: an outsider should not learn that this workspace exists.
    if (!membership) throw new NotFoundException('Workspace not found');

    const permitted = allowed
      ? allowed.includes(membership.role)
      : READ_METHODS.includes(request.method);
    if (!permitted) throw new ForbiddenException('Your role does not allow this');

    request.role = membership.role;
    return true;
  }
}
