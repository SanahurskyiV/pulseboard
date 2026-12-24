import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErrors } from '../common/api-errors.decorator.js';
import { SummaryDto, TrendPointDto, TrendQueryDto } from './analytics.dto.js';
import { AnalyticsService } from './analytics.service.js';

@ApiTags('analytics')
@ApiBearerAuth()
@ApiErrors(401, 404)
@Controller('workspaces/:workspaceId/analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('summary')
  @ApiOperation({ summary: 'Task counts by status and priority' })
  @ApiOkResponse({ type: SummaryDto })
  summary(@Param('workspaceId', ParseUUIDPipe) workspaceId: string): Promise<SummaryDto> {
    return this.analytics.summary(workspaceId);
  }

  @Get('completion-trend')
  @ApiOperation({ summary: 'Tasks completed per week, the current week last' })
  @ApiOkResponse({ type: [TrendPointDto] })
  @ApiErrors(400)
  completionTrend(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Query() { weeks }: TrendQueryDto,
  ): Promise<TrendPointDto[]> {
    return this.analytics.completionTrend(workspaceId, weeks);
  }
}
