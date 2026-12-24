import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

export interface AccessTokenInfo {
  userId: string;
  expiresAt: Date;
}

/** Issues and checks access tokens, for HTTP and for WebSocket connections. */
@Injectable()
export class AccessTokenService {
  constructor(private readonly jwt: JwtService) {}

  sign(userId: string): Promise<string> {
    // No roles inside: they differ per workspace and must take effect at once when changed.
    return this.jwt.signAsync({ sub: userId });
  }

  /** Returns null if the token is invalid or expired. */
  async verify(token: string): Promise<AccessTokenInfo | null> {
    try {
      const { sub, exp } = await this.jwt.verifyAsync<{ sub?: unknown; exp?: unknown }>(token);
      if (typeof sub !== 'string' || typeof exp !== 'number') return null;
      return { userId: sub, expiresAt: new Date(exp * 1000) };
    } catch {
      return null;
    }
  }
}
