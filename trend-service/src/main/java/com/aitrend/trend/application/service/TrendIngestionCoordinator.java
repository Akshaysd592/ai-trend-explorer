package com.aitrend.trend.application.service;

import com.aitrend.trend.adapter.out.persistence.TrendIngestionRunJpaEntity;
import com.aitrend.trend.adapter.out.persistence.TrendIngestionRunRepository;
import com.aitrend.trend.application.port.out.TrendEventPublisherPort;
import com.aitrend.trend.application.port.out.TrendRepositoryPort;
import com.aitrend.trend.domain.model.SourceType;
import com.aitrend.trend.domain.model.Trend;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;

@Service
public class TrendIngestionCoordinator {

    private static final int MISSED_SNAPSHOT_THRESHOLD = 3;

    private final TrendIngestionRunRepository runRepository;
    private final TrendRepositoryPort trendRepository;
    private final TrendEventPublisherPort eventPublisher;

    public TrendIngestionCoordinator(
            TrendIngestionRunRepository runRepository,
            TrendRepositoryPort trendRepository,
            TrendEventPublisherPort eventPublisher
    ) {
        this.runRepository = runRepository;
        this.trendRepository = trendRepository;
        this.eventPublisher = eventPublisher;
    }

    @Transactional
    public Long startRun(SourceType source) {
        TrendIngestionRunJpaEntity run = runRepository.save(
                new TrendIngestionRunJpaEntity(source, LocalDateTime.now())
        );
        return run.getId();
    }

    @Transactional
    public Trend saveIngestedTrend(Long runId, Trend trend) {
        TrendIngestionRunJpaEntity run = getRunningRun(runId);
        Trend saved = trendRepository.saveFromIngestion(trend, run.getStartedAt());
        eventPublisher.publishTrendIngestedEvent(saved);
        return saved;
    }

    @Transactional
    public int completeRun(Long runId) {
        TrendIngestionRunJpaEntity run = getRunningRun(runId);
        run.complete(LocalDateTime.now());
        runRepository.saveAndFlush(run);
        return trendRepository.archiveMissingFromSnapshots(
                run.getSource(),
                run.getStartedAt(),
                MISSED_SNAPSHOT_THRESHOLD
        );
    }

    @Transactional
    public void failRun(Long runId, RuntimeException failure) {
        TrendIngestionRunJpaEntity run = runRepository.findById(runId)
                .orElseThrow(() -> new IllegalStateException("Ingestion run not found: " + runId));
        if ("RUNNING".equals(run.getStatus())) {
            run.fail(LocalDateTime.now(), failure.getMessage());
        }
    }

    private TrendIngestionRunJpaEntity getRunningRun(Long runId) {
        TrendIngestionRunJpaEntity run = runRepository.findById(runId)
                .orElseThrow(() -> new IllegalStateException("Ingestion run not found: " + runId));
        if (!"RUNNING".equals(run.getStatus())) {
            throw new IllegalStateException("Ingestion run is not active: " + runId);
        }
        return run;
    }
}
