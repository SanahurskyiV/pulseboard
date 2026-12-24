import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const DAY = 24 * 60 * 60 * 1000;
/** Sign in again after a week without visits... */
const TOKEN_TTL = 7 * DAY;
/** ...or a month after signing in, however active. */
const SESSION_TTL = 30 * DAY;

export interface RefreshToken {
  value: string;
  expiresAt: Date;
}

/** Refresh tokens: random, single-use, stored only as hashes. */
@Injectable()
export class SessionsService {
  constructor(private readonly prisma: PrismaService) {}

  async start(userId: string): Promise<RefreshToken> {
    const now = Date.now();
    const sessionEnd = new Date(now + SESSION_TTL);

    return this.prisma.$transaction(async (tx) => {
      // Housekeeping: this user's dead sessions, so the table does not grow forever.
      await tx.session.deleteMany({ where: { userId, expiresAt: { lt: new Date(now) } } });
      const session = await tx.session.create({ data: { userId, expiresAt: sessionEnd } });
      return this.issue(tx, session.id, sessionEnd);
    });
  }

  /**
   * Swaps a refresh token for a new one. Returns null if it is not valid.
   * A token that comes back a second time was copied, so its whole session is revoked.
   */
  async rotate(value: string): Promise<{ userId: string; next: RefreshToken } | null> {
    const tokenHash = sha256(value);

    return this.prisma.$transaction(async (tx) => {
      const now = new Date();
      // Claim the token atomically. Of two parallel requests, only one gets count = 1:
      // the other waits for the row lock and then no longer matches usedAt: null.
      const { count } = await tx.refreshToken.updateMany({
        where: {
          tokenHash,
          usedAt: null,
          expiresAt: { gt: now },
          session: { revokedAt: null, expiresAt: { gt: now } },
        },
        data: { usedAt: now },
      });
      const token = await tx.refreshToken.findUnique({
        where: { tokenHash },
        include: { session: true },
      });

      if (count === 0 || !token) {
        if (token?.usedAt) await this.revoke(tx, token.sessionId);
        // Return, do not throw: an exception here would roll the revocation back.
        return null;
      }

      const next = await this.issue(tx, token.sessionId, token.session.expiresAt);
      return { userId: token.session.userId, next };
    });
  }

  /** Signs this device out. Unknown tokens are ignored, so logout always succeeds. */
  async end(value: string): Promise<void> {
    const token = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: sha256(value) },
    });
    if (token) await this.revoke(this.prisma, token.sessionId);
  }

  private async issue(
    tx: Prisma.TransactionClient,
    sessionId: string,
    sessionEnd: Date,
  ): Promise<RefreshToken> {
    const value = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Math.min(Date.now() + TOKEN_TTL, sessionEnd.getTime()));
    await tx.refreshToken.create({ data: { sessionId, tokenHash: sha256(value), expiresAt } });
    return { value, expiresAt };
  }

  private async revoke(tx: Prisma.TransactionClient, sessionId: string): Promise<void> {
    await tx.session.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}

/** A fast hash is fine here: 256 random bits cannot be guessed, unlike a password. */
function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}
