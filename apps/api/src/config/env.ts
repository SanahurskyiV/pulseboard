import { plainToInstance, Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsUrl,
  Matches,
  Max,
  Min,
  MinLength,
  validateSync,
} from 'class-validator';

export class Env {
  @IsIn(['development', 'test', 'production'])
  NODE_ENV: string = 'development';

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT: number = 3000;

  @Matches(/^postgres(ql)?:\/\//, { message: 'DATABASE_URL must be a postgresql:// URL' })
  DATABASE_URL: string;

  /** Origin of the front-end, for CORS. */
  @IsUrl({ require_tld: false, require_protocol: true })
  WEB_ORIGIN: string = 'http://localhost:5173';

  @MinLength(32)
  JWT_ACCESS_SECRET: string;

  /** Send the refresh cookie over HTTPS only. Safe by default; turn off for plain-http localhost. */
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  COOKIE_SECURE: boolean = true;
}

/** Stops the app at startup if the configuration is wrong. Never prints the values. */
export function validateEnv(raw: Record<string, unknown>): Env {
  const env = plainToInstance(Env, raw, { exposeDefaultValues: true });
  const errors = validateSync(env);

  if (errors.length > 0) {
    const reasons = errors.flatMap((error) => Object.values(error.constraints ?? {}));
    throw new Error(`Invalid environment:\n- ${reasons.join('\n- ')}`);
  }
  return env;
}
