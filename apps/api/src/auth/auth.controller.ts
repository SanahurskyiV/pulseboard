import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { CookieOptions, Request, Response } from 'express';
import { ApiErrors } from '../common/api-errors.decorator.js';
import type { Env } from '../config/env.js';
import { AuthService, type AuthResult } from './auth.service.js';
import { CurrentUserId } from './current-user.decorator.js';
import { AuthResponseDto, UserDto } from './dto/auth-response.dto.js';
import { LoginDto, RegisterDto } from './dto/credentials.dto.js';
import { Public } from './public.decorator.js';

const REFRESH_COOKIE = 'pb_refresh';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  private readonly cookieOptions: CookieOptions;

  constructor(
    private readonly auth: AuthService,
    config: ConfigService<Env, true>,
  ) {
    this.cookieOptions = {
      httpOnly: true, // JavaScript cannot read it, so XSS cannot steal it
      sameSite: 'strict', // never sent from another site, which stops CSRF
      secure: config.get('COOKIE_SECURE', { infer: true }),
      path: '/api/auth', // no other route needs it
    };
  }

  @Post('register')
  @Public()
  @UseGuards(ThrottlerGuard)
  @ApiOperation({ summary: 'Create an account and sign in' })
  @ApiCreatedResponse({ type: AuthResponseDto })
  @ApiErrors(400, 409, 429)
  async register(
    @Body() dto: RegisterDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResponseDto> {
    return this.send(response, await this.auth.register(dto));
  }

  @Post('login')
  @Public()
  @UseGuards(ThrottlerGuard)
  @HttpCode(200)
  @ApiOperation({ summary: 'Sign in' })
  @ApiOkResponse({ type: AuthResponseDto })
  @ApiErrors(400, 401, 429)
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResponseDto> {
    return this.send(response, await this.auth.login(dto));
  }

  @Post('refresh')
  @Public() // the access token has usually expired by now; the cookie is the credential
  @HttpCode(200)
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Swap the refresh cookie for new tokens' })
  @ApiOkResponse({ type: AuthResponseDto })
  @ApiErrors(401)
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResponseDto> {
    return this.send(response, await this.auth.refresh(readCookie(request)));
  }

  @Post('logout')
  @Public()
  @HttpCode(204)
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Sign this device out' })
  @ApiNoContentResponse()
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.auth.logout(readCookie(request));
    response.clearCookie(REFRESH_COOKIE, this.cookieOptions);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'The signed-in user' })
  @ApiOkResponse({ type: UserDto })
  @ApiErrors(401)
  me(@CurrentUserId() userId: string): Promise<UserDto> {
    return this.auth.getUser(userId);
  }

  private send(response: Response, { body, refreshToken }: AuthResult): AuthResponseDto {
    response.cookie(REFRESH_COOKIE, refreshToken.value, {
      ...this.cookieOptions,
      expires: refreshToken.expiresAt,
    });
    return body;
  }
}

function readCookie(request: Request): string | undefined {
  const value = (request.cookies as Record<string, unknown>)[REFRESH_COOKIE];
  // cookie-parser turns "j:{...}" values into objects
  return typeof value === 'string' ? value : undefined;
}
