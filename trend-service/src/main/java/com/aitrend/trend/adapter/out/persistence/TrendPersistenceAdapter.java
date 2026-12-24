package com.aitrend.trend.adapter.out.persistence;

import com.aitrend.trend.application.port.in.GetTrendsQuery;
import com.aitrend.trend.application.port.in.PagedResult;
import com.aitrend.trend.application.port.out.TrendRepositoryPort;
import com.aitrend.trend.domain.model.SourceType;
import com.aitrend.trend.domain.model.Trend;
import com.aitrend.trend.domain.model.TrendStatus;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

@Component
public class TrendPersistenceAdapter implements TrendRepositoryPort {

    private final SpringDataTrendRepository repository;

    public TrendPersistenceAdapter(SpringDataTrendRepository repository) {
        this.repository = repository;
    }

    @Override
    public PagedResult<Trend> findTrends(GetTrendsQuery query) {
        Sort.Direction direction = "asc".equalsIgnoreCase(query.sortDirection()) 
                ? Sort.Direction.ASC 
                : Sort.Direction.DESC;

        String sortProperty = switch (query.sortBy().toLowerCase()) {
            case "score", "trendscore" -> "trendScore";
            case "created", "createdat" -> "createdAt";
            case "title" -> "title";
            default -> "stars";
        };

        Pageable pageable = PageRequest.of(query.page(), query.size(), Sort.by(direction, sortProperty));

        Specification<TrendJpaEntity> spec = (root, q, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            if (query.source() != null) {
                predicates.add(cb.equal(root.get("source"), query.source()));
            }

            if (!query.includeArchived()) {
                predicates.add(cb.equal(root.get("trendStatus"), TrendStatus.CURRENT));
            }

            if (query.language() != null && !query.language().isBlank()) {
                predicates.add(cb.equal(cb.lower(root.get("language")), query.language().toLowerCase()));
            }

            if (query.searchKeyword() != null && !query.searchKeyword().isBlank()) {
                String searchPattern = "%" + query.searchKeyword().toLowerCase() + "%";
                Predicate titleMatch = cb.like(cb.lower(root.get("title")), searchPattern);
                Predicate descMatch = cb.like(cb.lower(root.get("description")), searchPattern);
                Predicate categoryMatch = cb.like(cb.lower(root.get("aiCategory")), searchPattern);
                predicates.add(cb.or(titleMatch, descMatch, categoryMatch));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };

        Page<TrendJpaEntity> entityPage = repository.findAll(spec, pageable);

        List<Trend> domainContent = entityPage.getContent().stream()
                .map(this::toDomain)
                .toList();

        return new PagedResult<>(
                domainContent,
                entityPage.getNumber(),
                entityPage.getSize(),
                entityPage.getTotalElements(),
                entityPage.getTotalPages(),
                entityPage.isLast()
        );
    }

    @Override
    public Optional<Trend> findById(Long id) {
        return repository.findById(id).map(this::toDomain);
    }

    @Override
    public Trend save(Trend trend) {
        return save(trend, null);
    }

    @Override
    public Trend saveFromIngestion(Trend trend, LocalDateTime snapshotStartedAt) {
        return save(trend, snapshotStartedAt);
    }

    @Override
    public int archiveMissingFromSnapshots(
            SourceType source,
            LocalDateTime snapshotStartedAt,
            int missedSnapshotThreshold
    ) {
        return repository.archiveMissingFromSnapshots(source.name(), snapshotStartedAt, missedSnapshotThreshold);
    }

    private Trend save(Trend trend, LocalDateTime snapshotStartedAt) {
        TrendJpaEntity entity;

        if (trend.getId() != null) {
            entity = toEntity(trend);
        } else {
            // Deduplicate during ingestion lookup by repositoryUrl or title
            Optional<TrendJpaEntity> existingOpt = Optional.empty();
            if (trend.getRepositoryUrl() != null && !trend.getRepositoryUrl().isBlank()) {
                existingOpt = repository.findByRepositoryUrl(trend.getRepositoryUrl());
            }
            if (existingOpt.isEmpty() && trend.getTitle() != null && !trend.getTitle().isBlank()) {
                existingOpt = repository.findByTitle(trend.getTitle());
            }

            if (existingOpt.isPresent()) {
                TrendJpaEntity existing = existingOpt.get();
                existing.setTitle(trend.getTitle());
                existing.setDescription(trend.getDescription());
                existing.setRepositoryUrl(trend.getRepositoryUrl());
                existing.setSource(trend.getSource());
                existing.setStars(trend.getStars());
                existing.setForks(trend.getForks());
                existing.setLanguage(trend.getLanguage());
                existing.setTrendScore(trend.getTrendScore());
                existing.setTopicsList(trend.getTopics());
                existing.setUpdatedAt(LocalDateTime.now());

                if (trend.getAiAnalyzedAt() != null) {
                    existing.setAiCategory(trend.getAiCategory());
                    existing.setAiSummary(trend.getAiSummary());
                    existing.setAiAnalyzedAt(trend.getAiAnalyzedAt());
                } else if (existing.getAiAnalyzedAt() == null) {
                    if (trend.getAiCategory() != null && !trend.getAiCategory().isBlank()) {
                        existing.setAiCategory(trend.getAiCategory());
                    }
                    if (trend.getAiSummary() != null && !trend.getAiSummary().isBlank()) {
                        existing.setAiSummary(trend.getAiSummary());
                    }
                }

                entity = existing;
            } else {
                entity = toEntity(trend);
            }
        }

        if (snapshotStartedAt != null) {
            entity.setTrendStatus(TrendStatus.CURRENT);
            entity.setLastSeenAt(snapshotStartedAt);
            entity.setArchivedAt(null);
        }

        TrendJpaEntity saved = repository.save(entity);
        return toDomain(saved);
    }

    private Trend toDomain(TrendJpaEntity entity) {
        return new Trend(
                entity.getId(),
                entity.getTitle(),
                entity.getDescription(),
                entity.getRepositoryUrl(),
                entity.getSource(),
                entity.getStars(),
                entity.getForks(),
                entity.getLanguage(),
                entity.getTopicsList(),
                entity.getTrendScore(),
                entity.getAiCategory(),
                entity.getAiSummary(),
                entity.getCreatedAt(),
                entity.getUpdatedAt(),
                entity.getAiAnalyzedAt(),
                entity.getTrendStatus(),
                entity.getLastSeenAt(),
                entity.getArchivedAt()
        );
    }

    private TrendJpaEntity toEntity(Trend domain) {
        TrendJpaEntity entity = TrendJpaEntity.builder()
                .id(domain.getId())
                .title(domain.getTitle())
                .description(domain.getDescription())
                .repositoryUrl(domain.getRepositoryUrl())
                .source(domain.getSource())
                .stars(domain.getStars())
                .forks(domain.getForks())
                .language(domain.getLanguage())
                .trendScore(domain.getTrendScore())
                .aiCategory(domain.getAiCategory())
                .aiSummary(domain.getAiSummary())
                .createdAt(domain.getCreatedAt())
                .updatedAt(domain.getUpdatedAt())
                .aiAnalyzedAt(domain.getAiAnalyzedAt())
                .trendStatus(domain.getTrendStatus())
                .lastSeenAt(domain.getLastSeenAt())
                .archivedAt(domain.getArchivedAt())
                .build();

        entity.setTopicsList(domain.getTopics());
        return entity;
    }
}
