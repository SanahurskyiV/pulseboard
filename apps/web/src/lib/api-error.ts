interface ErrorBody {
  code?: string;
  message?: string;
  details?: { field: string; errors: string[] }[];
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    /** Stable, unlike the message. Compare this one. */
    readonly code: string,
    message: string,
    readonly details: { field: string; errors: string[] }[] = [],
  ) {
    super(message);
    this.name = 'ApiError';
  }

  static async from(response: Response): Promise<ApiError> {
    // A proxy in front of a stopped API answers with HTML or nothing at all.
    const body = (await response.json().catch(() => ({}))) as ErrorBody;
    return new ApiError(
      response.status,
      body.code ?? 'UNKNOWN',
      body.message ?? 'The server is not responding. Try again in a moment.',
      body.details,
    );
  }
}

export function isApiError(error: unknown, code: string): boolean {
  return error instanceof ApiError && error.code === code;
}

export function errorMessage(error: unknown): string {
  // fetch() rejects with a TypeError when there is no connection.
  return error instanceof ApiError
    ? error.message
    : 'Could not reach the server. Check your connection.';
}
