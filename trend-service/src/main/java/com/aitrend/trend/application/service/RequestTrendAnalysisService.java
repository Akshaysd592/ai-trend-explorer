package com.aitrend.trend.application.service;

import com.aitrend.trend.application.port.in.RequestTrendAnalysisUseCase;
import com.aitrend.trend.application.port.out.AnalysisLockPort;
import com.aitrend.trend.application.port.out.TrendEventPublisherPort;
import com.aitrend.trend.application.port.out.TrendRepositoryPort;
import com.aitrend.trend.domain.exception.TrendNotFoundException;
import com.aitrend.trend.domain.model.Trend;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.time.Duration;

/**
 * Enqueues on-demand AI analysis requests onto Kafka with Redis SETNX
 * deduplication to protect downstream LLM quotas under concurrent load.
 */
@Service
public class RequestTrendAnalysisService implements RequestTrendAnalysisUseCase {

    private static final Logger log = LoggerFactory.getLogger(RequestTrendAnalysisService.class);
    private static final Duration LOCK_TTL = Duration.ofMinutes(5);

    private final TrendRepositoryPort trendRepositoryPort;
    private final AnalysisLockPort analysisLockPort;
    private final TrendEventPublisherPort eventPublisherPort;

    public RequestTrendAnalysisService(
            TrendRepositoryPort trendRepositoryPort,
            AnalysisLockPort analysisLockPort,
            TrendEventPublisherPort eventPublisherPort
    ) {
        this.trendRepositoryPort = trendRepositoryPort;
        this.analysisLockPort = analysisLockPort;
        this.eventPublisherPort = eventPublisherPort;
    }

    @Override
    public boolean requestAnalysis(Long trendId) {
        Trend trend = trendRepositoryPort.findById(trendId)
                .orElseThrow(() -> new TrendNotFoundException(trendId));

        if (!analysisLockPort.tryAcquireAnalysisLock(trendId, LOCK_TTL)) {
            log.info("AI analysis already queued recently for trend id: {} — skipping duplicate publish", trendId);
            return false;
        }

        eventPublisherPort.publishTrendAnalysisRequestedEvent(trend);
        return true;
    }
}
