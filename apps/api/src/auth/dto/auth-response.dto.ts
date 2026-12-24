import { ApiProperty } from '@nestjs/swagger';

export class UserDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  email: string;

  @ApiProperty()
  name: string;
}

/** The refresh token is not here on purpose: it travels only in the HttpOnly cookie. */
export class AuthResponseDto {
  @ApiProperty({ description: 'Keep in memory, not in localStorage' })
  accessToken: string;

  @ApiProperty()
  user: UserDto;
}
