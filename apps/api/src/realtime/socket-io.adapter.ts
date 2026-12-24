import type { INestApplication } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import type { Server, ServerOptions } from 'socket.io';

/** Applies the same CORS rule as HTTP. A second API instance would add the Redis adapter here. */
export class SocketIoAdapter extends IoAdapter {
  constructor(
    app: INestApplication,
    private readonly webOrigin: string,
  ) {
    super(app);
  }

  override createIOServer(port: number, options?: ServerOptions): Server {
    return super.createIOServer(port, {
      ...options,
      cors: { origin: this.webOrigin, credentials: true },
      maxHttpBufferSize: 10_000, // clients only send a workspace id
    } as ServerOptions);
  }
}
