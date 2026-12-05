package com.aitrend.trend.application.service;

import com.aitrend.trend.application.port.in.IngestTrendsUseCase;
import com.aitrend.trend.application.port.in.IngestionResult;
import com.aitrend.trend.application.port.out.FetchGitHubTrendsPort;
import com.aitrend.trend.application.port.out.FetchHuggingFaceTrendsPort;
import com.aitrend.trend.domain.model.SourceType;
import com.aitrend.trend.domain.model.Trend;
import com.aitrend.trend.domain.service.TrendScoringCalculator;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.List;

@Service
public class IngestTrendsService implements IngestTrendsUseCase {

    private static final Logger log = LoggerFactory.getLogger(IngestTrendsService.class);

    private final FetchGitHubTrendsPort gitHubTrendsPort;
    private final FetchHuggingFaceTrendsPort huggingFaceTrendsPort;
    private final TrendScoringCalculator scoringCalculator;
    private final TrendIngestionCoordinator ingestionCoordinator;

    public IngestTrendsService(FetchGitHubTrendsPort gitHubTrendsPort,
                               FetchHuggingFaceTrendsPort huggingFaceTrendsPort,
                               TrendScoringCalculator scoringCalculator,
                               TrendIngestionCoordinator ingestionCoordinator) {
        this.gitHubTrendsPort = gitHubTrendsPort;
        this.huggingFaceTrendsPort = huggingFaceTrendsPort;
        this.scoringCalculator = scoringCalculator;
        this.ingestionCoordinator = ingestionCoordinator;
    }

    @Override
    @CacheEvict(value = "trends", allEntries = true)
    public IngestionResult ingestTrends() {
        log.info("Starting multi-platform AI trend ingestion process...");

        int savedGithub = ingestSource(SourceType.GITHUB, gitHubTrendsPort::fetchTrendingRepositories);
        int savedHuggingFace = ingestSource(SourceType.HUGGING_FACE, huggingFaceTrendsPort::fetchTrendingModels);

        int totalSaved = savedGithub + savedHuggingFace;
        log.info("Ingestion completed. Total items persisted: {} (GitHub: {}, HuggingFace: {})",
                totalSaved, savedGithub, savedHuggingFace);

        return new IngestionResult(totalSaved, savedGithub, savedHuggingFace, Instant.now());
    }

    private int ingestSource(SourceType source, TrendFetcher fetcher) {
        Long runId = ingestionCoordinator.startRun(source);
        try {
            List<Trend> trends = fetcher.fetch();
            for (Trend trend : trends) {
                ingestionCoordinator.saveIngestedTrend(
                        runId,
                        scoringCalculator.applyScoring(trend)
                );
            }
            int archived = ingestionCoordinator.completeRun(runId);
            log.info("Completed {} ingestion snapshot with {} items; archived {} trends",
                    source, trends.size(), archived);
            return trends.size();
        } catch (RuntimeException exception) {
            ingestionCoordinator.failRun(runId, exception);
            throw exception;
        }
    }

    @FunctionalInterface
    private interface TrendFetcher {
        List<Trend> fetch();
    }
}
