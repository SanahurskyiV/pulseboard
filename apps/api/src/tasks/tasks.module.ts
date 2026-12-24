import { Module } from '@nestjs/common';
import { RealtimeModule } from '../realtime/realtime.module.js';
import { TasksController } from './tasks.controller.js';
import { TasksService } from './tasks.service.js';

@Module({
  imports: [RealtimeModule],
  controllers: [TasksController],
  providers: [TasksService],
})
export class TasksModule {}
