import { jest } from '@jest/globals';
import { Body, Controller, Get, Post } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsEmail, IsNotEmpty, ValidateNested } from 'class-validator';
import { Public } from '../src/auth/public.decorator.js';
import type { ErrorResponseDto } from '../src/common/error-response.dto.js';
import { Prisma } from '../src/generated/prisma/client.js';
import { TestApp } from './test-app.js';

class ContactDto {
  @IsEmail()
  email: string;
}

class SampleDto {
  @IsNotEmpty()
  title: string;

  @ValidateNested()
  @Type(() => ContactDto)
  contact: ContactDto;
}

/** Exists only in this test: routes that fail in known ways. */
@Public()
@Controller('sample')
class SampleController {
  @Post()
  create(@Body() dto: SampleDto): SampleDto {
    return dto;
  }

  @Get('duplicate')
  duplicate(): never {
    throw new Prisma.PrismaClientKnownRequestError('raw database text', {
      code: 'P2002',
      clientVersion: 'test',
    });
  }

  @Get('crash')
  crash(): never {
    throw new Error('secret detail');
  }
}

describe('API foundation', () => {
  let app: TestApp;
  const valid = { title: 'Ship it', contact: { email: 'a@example.com' } };

  beforeAll(async () => {
    app = await TestApp.start([SampleController]);
  });

  afterAll(() => app.close());

  it('reports healthy when the database answers', () =>
    app.http().get('/api/health').expect(200, { status: 'ok' }));

  it('reports 503 when the database is gone, without details', async () => {
    const query = jest
      .spyOn(app.prisma, '$queryRaw')
      .mockRejectedValueOnce(new Error('connect ECONNREFUSED 10.0.0.5'));
    const res = await app.http().get('/api/health').expect(503);
    query.mockRestore();
    expect(res.body).toMatchObject({ code: 'DATABASE_UNAVAILABLE' });
    expect(res.text).not.toContain('10.0.0.5');
  });

  it('accepts a valid body', () => app.http().post('/api/sample').send(valid).expect(201, valid));

  it('lists every invalid field, nested ones by path', async () => {
    const res = await app
      .http()
      .post('/api/sample?token=abc')
      .send({ title: '', contact: { email: 'nope' } })
      .expect(400);

    const body = res.body as ErrorResponseDto;
    expect(body).toMatchObject({ code: 'VALIDATION_FAILED', path: '/api/sample' });
    expect(body.details?.map((d) => d.field)).toEqual(['title', 'contact.email']);
  });

  it('rejects unknown fields', async () => {
    const res = await app
      .http()
      .post('/api/sample')
      .send({ ...valid, role: 'OWNER' })
      .expect(400);
    expect((res.body as ErrorResponseDto).details?.[0]?.field).toBe('role');
  });

  it('rejects malformed JSON as 400, not 500', () =>
    app.http().post('/api/sample').type('json').send('{"title":').expect(400));

  it('rejects an oversized body as 413', () =>
    app
      .http()
      .post('/api/sample')
      .send({ ...valid, title: 'x'.repeat(200_000) })
      .expect(413));

  it('uses the same error shape for unknown routes', async () => {
    const res = await app.http().get('/api/nope').expect(404);
    expect(res.body).toMatchObject({ statusCode: 404, code: 'NOT_FOUND', path: '/api/nope' });
  });

  it('maps a unique violation to 409 without database details', async () => {
    const res = await app.http().get('/api/sample/duplicate').expect(409);
    expect(res.body).toMatchObject({ code: 'ALREADY_EXISTS' });
    expect(res.text).not.toContain('raw database text');
  });

  it('hides the cause of unexpected errors', async () => {
    const res = await app.http().get('/api/sample/crash').expect(500);
    expect(res.text).not.toContain('secret detail');
  });

  it('serves the OpenAPI document', async () => {
    const res = await app.http().get('/api/docs-json').expect(200);
    expect((res.body as { paths: object }).paths).toHaveProperty('/api/health');
  });
});
