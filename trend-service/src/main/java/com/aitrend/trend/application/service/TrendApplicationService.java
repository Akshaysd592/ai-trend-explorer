package com.aitrend.trend.application.service;

import com.aitrend.trend.application.port.in.CreateTrendCommand;
import com.aitrend.trend.application.port.in.GetTrendsQuery;
import com.aitrend.trend.application.port.in.PagedResult;
import com.aitrend.trend.application.port.in.TrendUseCase;
import com.aitrend.trend.application.port.out.TrendEventPublisherPort;
import com.aitrend.trend.application.port.out.TrendRepositoryPort;
import com.aitrend.trend.domain.exception.TrendNotFoundException;
import com.aitrend.trend.domain.model.Trend;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.CachePut;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;

@Service
@Transactional
public class TrendApplicationService implements TrendUseCase {

    private final TrendRepositoryPort trendRepositoryPort;
    private final TrendEventPublisherPort eventPublisher;

    public TrendApplicationService(
            TrendRepositoryPort trendRepositoryPort,
            TrendEventPublisherPort eventPublisher
    ) {
        this.trendRepositoryPort = trendRepositoryPort;
        this.eventPublisher = eventPublisher;
    }

    /**
     * Cached paginated trends query.
     * Cache key includes all query parameters so each unique filter combination
     * gets its own cache entry. TTL is 5 minutes (configured in RedisConfig).
     */
    @Override
    @Transactional(readOnly = true)
    @Cacheable(
        value = "trends",
        key = "#query.page() + '-' + #query.size() + '-' + #query.source() + '-' + #query.language() + '-' + #query.searchKeyword() + '-' + #query.sortBy() + '-' + #query.sortDirection() + '-' + #query.includeArchived()"
    )
    public PagedResult<Trend> getTrends(GetTrendsQuery query) {
        return trendRepositoryPort.findTrends(query);
    }

    @Override
    @Transactional(readOnly = true)
    @Cacheable(value = "trendById", key = "#id")
    public Trend getTrendById(Long id) {
        return trendRepositoryPort.findById(id)
                .orElseThrow(() -> new TrendNotFoundException(id));
    }

    /**
     * Evicts all "trends" cache entries when a new trend is manually created,
     * so the next GET reflects the latest data immediately.
     */
    @Override
    @CacheEvict(value = "trends", allEntries = true)
    public Trend createTrend(CreateTrendCommand command) {
        Trend newTrend = new Trend(
                null,
                command.title(),
                command.description(),
                command.repositoryUrl(),
                command.source(),
                command.stars(),
                command.forks(),
                command.language(),
                command.topics(),
                command.trendScore(),
                command.aiCategory(),
                command.aiSummary(),
                LocalDateTime.now(),
                LocalDateTime.now()
        );
        Trend saved = trendRepositoryPort.save(newTrend);
        eventPublisher.publishTrendIndexRequestedEvent(saved.getId());
        return saved;
    }

    /**
     * Updates AI metadata (category & summary) for an existing trend entity,
     * and updates the single-item cache in-place without thrashing the paginated "trends" cache.
     */
    @Override
    @CachePut(value = "trendById", key = "#id")
    public Trend updateAiMetadata(Long id, String aiCategory, String aiSummary) {
        Trend existing = trendRepositoryPort.findById(id)
                .orElseThrow(() -> new TrendNotFoundException(id));

        Trend updated = new Trend(
                existing.getId(),
                existing.getTitle(),
                existing.getDescription(),
                existing.getRepositoryUrl(),
                existing.getSource(),
                existing.getStars(),
                existing.getForks(),
                existing.getLanguage(),
                existing.getTopics(),
                existing.getTrendScore(),
                aiCategory,
                aiSummary,
                existing.getCreatedAt(),
                LocalDateTime.now(),
                LocalDateTime.now(),
                existing.getTrendStatus(),
                existing.getLastSeenAt(),
                existing.getArchivedAt()
        );

        Trend saved = trendRepositoryPort.save(updated);
        eventPublisher.publishTrendIndexRequestedEvent(saved.getId());
        return saved;
    }
}
