import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';
import { PrismaClient } from '../generated/prisma/client.js';
import { createAdapter } from './adapter.js';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(config: ConfigService<Env, true>) {
    super({ adapter: createAdapter(config.get('DATABASE_URL', { infer: true })) });
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
