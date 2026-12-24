import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsEnum, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { NormalizeEmail, Trim } from '../../common/transforms.js';
import { Role } from '../../generated/prisma/client.js';

/** Used for both create and update: a workspace has only a name. */
export class SaveWorkspaceDto {
  @ApiProperty({ example: 'Acme', maxLength: 100 })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;
}

export class ChangeRoleDto {
  @ApiProperty({ enum: Role, enumName: 'Role' })
  @IsEnum(Role)
  role: Role;
}

export class AddMemberDto extends ChangeRoleDto {
  @ApiProperty({ example: 'colleague@example.com' })
  @NormalizeEmail()
  @IsEmail()
  email: string;
}

export class WorkspaceDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty({ enum: Role, enumName: 'Role', description: 'Your role here' })
  role: Role;

  @ApiProperty()
  createdAt: Date;
}

export class MemberDto {
  @ApiProperty({ format: 'uuid' })
  userId: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  email: string;

  @ApiProperty({ enum: Role, enumName: 'Role' })
  role: Role;
}
