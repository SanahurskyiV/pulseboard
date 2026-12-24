import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { isUniqueViolation } from '../common/prisma-error.js';
import type { Prisma, Role } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';
import type { AddMemberDto, MemberDto } from './dto/workspace.dto.js';

const FIELDS = {
  userId: true,
  role: true,
  user: { select: { name: true, email: true } },
} as const;

type Row = Prisma.MembershipGetPayload<{ select: typeof FIELDS }>;
const toDto = ({ userId, role, user }: Row): MemberDto => ({ userId, role, ...user });

@Injectable()
export class MembersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
  ) {}

  async list(workspaceId: string): Promise<MemberDto[]> {
    const rows = await this.prisma.membership.findMany({
      where: { workspaceId },
      select: FIELDS,
      orderBy: { user: { name: 'asc' } },
    });
    return rows.map(toDto);
  }

  async add(workspaceId: string, { email, role }: AddMemberDto): Promise<MemberDto> {
    const user = await this.prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (!user) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'Nobody has registered with this email',
      });
    }
    try {
      const row = await this.prisma.membership.create({
        data: { workspaceId, userId: user.id, role },
        select: FIELDS,
      });
      this.realtime.workspaceChanged(workspaceId);
      return toDto(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException({
          code: 'ALREADY_MEMBER',
          message: 'This user is already a member',
        });
      }
      throw error;
    }
  }

  async changeRole(workspaceId: string, userId: string, role: Role): Promise<MemberDto> {
    const member = await this.prisma.$transaction(async (tx) => {
      await this.lockMembers(tx, workspaceId);
      if (role !== 'OWNER') await this.assertNotLastOwner(tx, workspaceId, userId);

      const row = await tx.membership.update({
        where: { workspaceId_userId: { workspaceId, userId } },
        data: { role },
        select: FIELDS,
      });
      return toDto(row);
    });
    this.realtime.workspaceChanged(workspaceId);
    return member;
  }

  async remove(workspaceId: string, userId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await this.lockMembers(tx, workspaceId);
      await this.assertNotLastOwner(tx, workspaceId, userId);

      // The foreign key on assignee refuses to drop a member who still has tasks.
      await tx.task.updateMany({
        where: { workspaceId, assigneeId: userId },
        data: { assigneeId: null, version: { increment: 1 } },
      });
      await tx.membership.delete({ where: { workspaceId_userId: { workspaceId, userId } } });
    });
    this.realtime.workspaceChanged(workspaceId);
    this.realtime.removeMember(workspaceId, userId);
  }

  /**
   * Makes role changes in one workspace wait for each other. Without it, two owners could
   * demote each other at the same moment: each would still count two owners.
   * NO KEY UPDATE, because plain FOR UPDATE would also block inserting tasks and projects.
   */
  private async lockMembers(tx: Prisma.TransactionClient, workspaceId: string): Promise<void> {
    await tx.$queryRaw`
      SELECT 1 FROM "Workspace" WHERE "id" = ${workspaceId}::uuid FOR NO KEY UPDATE`;
  }

  private async assertNotLastOwner(
    tx: Prisma.TransactionClient,
    workspaceId: string,
    userId: string,
  ): Promise<void> {
    const member = await tx.membership.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
      select: { role: true },
    });
    if (!member) throw new NotFoundException('Member not found');
    if (member.role !== 'OWNER') return;

    const owners = await tx.membership.count({ where: { workspaceId, role: 'OWNER' } });
    if (owners === 1) {
      throw new ConflictException({
        code: 'LAST_OWNER',
        message: 'A workspace needs at least one owner',
      });
    }
  }
}
