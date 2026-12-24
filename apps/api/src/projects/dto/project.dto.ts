import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { MayBeOmitted } from '../../common/may-be-omitted.decorator.js';
import { PageMetaDto, PaginationQueryDto } from '../../common/pagination.js';
import { Trim } from '../../common/transforms.js';

export class ProjectsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Part of the name' })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(100)
  search?: string;
}

export class CreateProjectDto {
  @ApiProperty({ example: 'Website Redesign', maxLength: 100 })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string | null;
}

export class UpdateProjectDto extends PartialType(CreateProjectDto, { skipNullProperties: false }) {
  @MayBeOmitted()
  declare name?: string;
}

export class ProjectDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty({ type: String, nullable: true })
  description: string | null;

  @ApiProperty()
  createdAt: Date;
}

export class ProjectPageDto {
  @ApiProperty({ type: [ProjectDto] })
  data: ProjectDto[];

  @ApiProperty()
  meta: PageMetaDto;
}
