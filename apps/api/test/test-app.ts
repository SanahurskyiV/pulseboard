import { randomUUID } from 'node:crypto';
import type { Type } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { setupApp } from '../src/app.setup.js';
import type { AuthResponseDto } from '../src/auth/dto/auth-response.dto.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import type { Role } from '../src/generated/prisma/client.js';
import type { WorkspaceDto } from '../src/workspaces/dto/workspace.dto.js';

export const PASSWORD = 'correct horse battery';

export interface TestUser {
  id: string;
  email: string;
  token: string;
  cookie: string;
}

/** The real application on the real database. Everything it creates is removed by close(). */
export class TestApp {
  private readonly emailDomain = `${randomUUID()}.example.com`;
  private users = 0;

  private constructor(
    private readonly app: NestExpressApplication,
    readonly prisma: PrismaService,
  ) {}

  static async start(controllers: Type[] = []): Promise<TestApp> {
    const module = await Test.createTestingModule({ imports: [AppModule], controllers }).compile();
    const app = module.createNestApplication<NestExpressApplication>({ logger: false });
    setupApp(app);
    await app.listen(0, '127.0.0.1');
    return new TestApp(app, app.get(PrismaService));
  }

  http() {
    return request(this.app.getHttpServer());
  }

  newEmail(): string {
    return `user${++this.users}@${this.emailDomain}`;
  }

  async register(): Promise<TestUser> {
    const email = this.newEmail();
    const res = await this.http()
      .post('/api/auth/register')
      .send({ email, name: 'Test User', password: PASSWORD })
      .expect(201);
    const { accessToken, user } = res.body as AuthResponseDto;
    return { id: user.id, email, token: accessToken, cookie: refreshCookie(res) };
  }

  /** A request to /api/workspaces... signed in as the given user. */
  as(user: TestUser, method: 'get' | 'post' | 'patch' | 'delete', path: string, body?: object) {
    return this.http()
      [method](`/api/workspaces${path}`)
      .set('Authorization', `Bearer ${user.token}`)
      .send(body);
  }

  /** Returns the id of a new workspace with these members. */
  async createWorkspace(owner: TestUser, members: [TestUser, Role][] = []): Promise<string> {
    const res = await this.as(owner, 'post', '', { name: 'Team' }).expect(201);
    const { id } = res.body as WorkspaceDto;
    for (const [{ email }, role] of members) {
      await this.as(owner, 'post', `/${id}/members`, { email, role }).expect(201);
    }
    return id;
  }

  url(): Promise<string> {
    return this.app.getUrl();
  }

  async close(): Promise<void> {
    const ours = { email: { endsWith: `@${this.emailDomain}` } };
    await this.prisma.workspace.deleteMany({ where: { memberships: { some: { user: ours } } } });
    await this.prisma.user.deleteMany({ where: ours });
    await this.app.close();
  }
}

export function setCookie(res: request.Response): string {
  return (res.get('Set-Cookie') ?? []).find((c) => c.startsWith('pb_refresh=')) ?? '';
}

/** The "name=value" part, ready to send back. */
export function refreshCookie(res: request.Response): string {
  return setCookie(res).split(';')[0] ?? '';
}
