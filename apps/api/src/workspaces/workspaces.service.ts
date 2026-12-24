import { Injectable, NotFoundException } from '@nestjs/common';
import type { Role } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';
import type { SaveWorkspaceDto, WorkspaceDto } from './dto/workspace.dto.js';

const FIELDS = { id: true, name: true, createdAt: true } as const;

/** Access is already checked by WorkspaceRoleGuard. */
@Injectable()
export class WorkspacesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
  ) {}

  async list(userId: string): Promise<WorkspaceDto[]> {
    const memberships = await this.prisma.membership.findMany({
      where: { userId },
      select: { role: true, workspace: { select: FIELDS } },
      orderBy: { workspace: { name: 'asc' } },
    });
    return memberships.map(({ role, workspace }) => ({ ...workspace, role }));
  }

  async create(userId: string, { name }: SaveWorkspaceDto): Promise<WorkspaceDto> {
    // A nested write is one transaction: a workspace without an owner cannot appear.
    const workspace = await this.prisma.workspace.create({
      data: { name, memberships: { create: { userId, role: 'OWNER' } } },
      select: FIELDS,
    });
    return { ...workspace, role: 'OWNER' };
  }

  async get(id: string, role: Role): Promise<WorkspaceDto> {
    const workspace = await this.prisma.workspace.findUnique({ where: { id }, select: FIELDS });
    if (!workspace) throw new NotFoundException('Workspace not found');
    return { ...workspace, role };
  }

  async rename(id: string, role: Role, { name }: SaveWorkspaceDto): Promise<WorkspaceDto> {
    const workspace = await this.prisma.workspace.update({
      where: { id },
      data: { name },
      select: FIELDS,
    });
    this.realtime.workspaceChanged(id);
    return { ...workspace, role };
  }

  async remove(id: string): Promise<void> {
    await this.prisma.workspace.delete({ where: { id } });
    this.realtime.workspaceChanged(id);
    this.realtime.closeWorkspace(id);
  }
}
