import {
  Catch,
  HttpException,
  HttpStatus,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Prisma } from '../generated/prisma/client.js';
import type { ErrorResponseDto, FieldErrorDto } from './error-response.dto.js';

type ErrorBody = Pick<ErrorResponseDto, 'statusCode' | 'code' | 'message' | 'details'>;

/** A safety net. Services should still check expected cases and throw a clearer error. */
const PRISMA_ERRORS: Record<string, ErrorBody> = {
  P2002: { statusCode: 409, code: 'ALREADY_EXISTS', message: 'This record already exists' },
  P2003: { statusCode: 409, code: 'RELATION_CONFLICT', message: 'A related record prevents this' },
  P2025: { statusCode: 404, code: 'NOT_FOUND', message: 'Record not found' },
  P2034: { statusCode: 409, code: 'WRITE_CONFLICT', message: 'Concurrent change, please retry' },
};

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const body = this.toBody(exception);
    const path = request.originalUrl.split('?')[0] ?? '';

    if (body.statusCode >= 500) {
      this.logger.error(
        `${request.method} ${path}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }
    if (response.headersSent) {
      response.end();
      return;
    }

    response
      .status(body.statusCode)
      .json({ ...body, path, timestamp: new Date().toISOString() } satisfies ErrorResponseDto);
  }

  private toBody(exception: unknown): ErrorBody {
    if (exception instanceof HttpException) return this.fromHttpException(exception);

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      const known = PRISMA_ERRORS[exception.code];
      if (known) return known;
    }

    // Express middleware errors, e.g. 413 from the body parser.
    if (exception instanceof Error && 'statusCode' in exception) {
      const { statusCode } = exception;
      if (typeof statusCode === 'number' && statusCode >= 400 && statusCode < 500) {
        return { statusCode, code: codeOf(statusCode), message: exception.message };
      }
    }

    // Anything else is a bug. Details go to the log, never to the client.
    return { statusCode: 500, code: 'INTERNAL_SERVER_ERROR', message: 'Something went wrong' };
  }

  private fromHttpException(exception: HttpException): ErrorBody {
    const statusCode = exception.getStatus();
    const raw = exception.getResponse();
    const custom = (typeof raw === 'object' ? raw : {}) as {
      code?: string;
      details?: FieldErrorDto[];
    };

    return {
      statusCode,
      code: custom.code ?? codeOf(statusCode),
      message: exception.message,
      ...(custom.details && { details: custom.details }),
    };
  }
}

function codeOf(status: number): string {
  return HttpStatus[status] ?? 'ERROR';
}
