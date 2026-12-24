import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';

export class PaginationQueryDto {
  @ApiProperty({ required: false, default: 1, minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100_000)
  page: number = 1;

  @ApiProperty({ required: false, default: 20, minimum: 1, maximum: 100 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20;
}

export class PageMetaDto {
  @ApiProperty()
  page: number;

  @ApiProperty()
  limit: number;

  @ApiProperty()
  total: number;

  @ApiProperty()
  totalPages: number;
}

export const toSkipTake = ({ page, limit }: PaginationQueryDto) => ({
  skip: (page - 1) * limit,
  take: limit,
});

export const toMeta = ({ page, limit }: PaginationQueryDto, total: number): PageMetaDto => ({
  page,
  limit,
  total,
  totalPages: Math.ceil(total / limit),
});

/** Prisma passes % and _ to LIKE as wildcards, so a search for "50%" would match "500". */
export const escapeLike = (text: string) => text.replace(/[\\%_]/g, '\\$&');
