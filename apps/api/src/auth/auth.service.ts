import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { hash, verify } from 'argon2';
import { isUniqueViolation } from '../common/prisma-error.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AccessTokenService } from './access-token.service.js';
import type { AuthResponseDto, UserDto } from './dto/auth-response.dto.js';
import type { LoginDto, RegisterDto } from './dto/credentials.dto.js';
import { SessionsService, type RefreshToken } from './sessions.service.js';

export interface AuthResult {
  body: AuthResponseDto;
  refreshToken: RefreshToken;
}

/** Never select passwordHash by accident. */
const PUBLIC_USER = { id: true, email: true, name: true } as const;

@Injectable()
export class AuthService {
  /** Checked when the email is unknown, so both failures take the same time. */
  private readonly decoyHash = hash('no user has this password');

  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionsService,
    private readonly accessTokens: AccessTokenService,
  ) {}

  async register({ email, name, password }: RegisterDto): Promise<AuthResult> {
    const passwordHash = await hash(password); // argon2id
    try {
      const user = await this.prisma.user.create({
        data: { email, name, passwordHash },
        select: PUBLIC_USER,
      });
      return await this.respond(user, await this.sessions.start(user.id));
    } catch (error) {
      // No findUnique first: two parallel requests would both pass it. The index decides.
      if (isUniqueViolation(error)) {
        throw new ConflictException({
          code: 'EMAIL_TAKEN',
          message: 'This email is already registered',
        });
      }
      throw error;
    }
  }

  async login({ email, password }: LoginDto): Promise<AuthResult> {
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { ...PUBLIC_USER, passwordHash: true },
    });
    const passwordMatches = await verify(user?.passwordHash ?? (await this.decoyHash), password);

    if (!user || !passwordMatches) {
      // The same answer for both cases: do not reveal which emails exist.
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Wrong email or password',
      });
    }
    const { id, name } = user;
    return this.respond({ id, email, name }, await this.sessions.start(id));
  }

  async refresh(token: string | undefined): Promise<AuthResult> {
    const rotated = token ? await this.sessions.rotate(token) : null;
    if (!rotated) {
      throw new UnauthorizedException({
        code: 'SESSION_EXPIRED',
        message: 'Please sign in again',
      });
    }
    return this.respond(await this.getUser(rotated.userId), rotated.next);
  }

  async logout(token: string | undefined): Promise<void> {
    if (token) await this.sessions.end(token);
  }

  async getUser(id: string): Promise<UserDto> {
    const user = await this.prisma.user.findUnique({ where: { id }, select: PUBLIC_USER });
    if (!user) throw new UnauthorizedException('This account no longer exists');
    return user;
  }

  private async respond(user: UserDto, refreshToken: RefreshToken): Promise<AuthResult> {
    return { body: { accessToken: await this.accessTokens.sign(user.id), user }, refreshToken };
  }
}
