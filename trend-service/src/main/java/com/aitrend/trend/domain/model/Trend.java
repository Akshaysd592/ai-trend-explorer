package com.aitrend.trend.domain.model;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Objects;

public class Trend {
    private final Long id;
    private final String title;
    private final String description;
    private final String repositoryUrl;
    private final SourceType source;
    private final Integer stars;
    private final Integer forks;
    private final String language;
    private final List<String> topics;
    private final Double trendScore;
    private final String aiCategory;
    private final String aiSummary;
    private final LocalDateTime createdAt;
    private final LocalDateTime updatedAt;
    private final LocalDateTime aiAnalyzedAt;
    private final TrendStatus trendStatus;
    private final LocalDateTime lastSeenAt;
    private final LocalDateTime archivedAt;

    public Trend(
            Long id,
            String title,
            String description,
            String repositoryUrl,
            SourceType source,
            Integer stars,
            Integer forks,
            String language,
            List<String> topics,
            Double trendScore,
            String aiCategory,
            String aiSummary,
            LocalDateTime createdAt,
            LocalDateTime updatedAt
    ) {
        this(id, title, description, repositoryUrl, source, stars, forks, language,
                topics, trendScore, aiCategory, aiSummary, createdAt, updatedAt, null,
                TrendStatus.CURRENT, null, null);
    }

    public Trend(
            Long id,
            String title,
            String description,
            String repositoryUrl,
            SourceType source,
            Integer stars,
            Integer forks,
            String language,
            List<String> topics,
            Double trendScore,
            String aiCategory,
            String aiSummary,
            LocalDateTime createdAt,
            LocalDateTime updatedAt,
            LocalDateTime aiAnalyzedAt
    ) {
        this(id, title, description, repositoryUrl, source, stars, forks, language,
                topics, trendScore, aiCategory, aiSummary, createdAt, updatedAt, aiAnalyzedAt,
                TrendStatus.CURRENT, null, null);
    }

    @JsonCreator
    public Trend(
            @JsonProperty("id") Long id,
            @JsonProperty("title") String title,
            @JsonProperty("description") String description,
            @JsonProperty("repositoryUrl") String repositoryUrl,
            @JsonProperty("source") SourceType source,
            @JsonProperty("stars") Integer stars,
            @JsonProperty("forks") Integer forks,
            @JsonProperty("language") String language,
            @JsonProperty("topics") List<String> topics,
            @JsonProperty("trendScore") Double trendScore,
            @JsonProperty("aiCategory") String aiCategory,
            @JsonProperty("aiSummary") String aiSummary,
            @JsonProperty("createdAt") LocalDateTime createdAt,
            @JsonProperty("updatedAt") LocalDateTime updatedAt,
            @JsonProperty("aiAnalyzedAt") LocalDateTime aiAnalyzedAt,
            @JsonProperty("trendStatus") TrendStatus trendStatus,
            @JsonProperty("lastSeenAt") LocalDateTime lastSeenAt,
            @JsonProperty("archivedAt") LocalDateTime archivedAt
    ) {
        this.id = id;
        this.title = Objects.requireNonNull(title, "Title cannot be null");
        this.description = description;
        this.repositoryUrl = repositoryUrl;
        this.source = Objects.requireNonNull(source, "Source cannot be null");
        this.stars = stars != null ? stars : 0;
        this.forks = forks != null ? forks : 0;
        this.language = language;
        this.topics = topics != null ? topics : List.of();
        this.trendScore = trendScore != null ? trendScore : 0.0;
        this.aiCategory = aiCategory;
        this.aiSummary = aiSummary;
        this.createdAt = createdAt != null ? createdAt : LocalDateTime.now();
        this.updatedAt = updatedAt != null ? updatedAt : LocalDateTime.now();
        this.aiAnalyzedAt = aiAnalyzedAt;
        this.trendStatus = trendStatus != null ? trendStatus : TrendStatus.CURRENT;
        this.lastSeenAt = lastSeenAt != null ? lastSeenAt : this.createdAt;
        this.archivedAt = archivedAt;
    }

    public Long getId() { return id; }
    public String getTitle() { return title; }
    public String getDescription() { return description; }
    public String getRepositoryUrl() { return repositoryUrl; }
    public SourceType getSource() { return source; }
    public Integer getStars() { return stars; }
    public Integer getForks() { return forks; }
    public String getLanguage() { return language; }
    public List<String> getTopics() { return topics; }
    public Double getTrendScore() { return trendScore; }
    public String getAiCategory() { return aiCategory; }
    public String getAiSummary() { return aiSummary; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public LocalDateTime getAiAnalyzedAt() { return aiAnalyzedAt; }
    public TrendStatus getTrendStatus() { return trendStatus; }
    public LocalDateTime getLastSeenAt() { return lastSeenAt; }
    public LocalDateTime getArchivedAt() { return archivedAt; }

    /**
     * Returns true when AI metadata is populated and was generated within maxAge.
     */
    public boolean hasFreshAiAnalysis(Duration maxAge) {
        return aiCategory != null && !aiCategory.isBlank()
                && aiSummary != null && !aiSummary.isBlank()
                && aiAnalyzedAt != null
                && aiAnalyzedAt.isAfter(LocalDateTime.now().minus(maxAge));
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || getClass() != o.getClass()) return false;
        Trend trend = (Trend) o;
        return Objects.equals(id, trend.id);
    }

    @Override
    public int hashCode() {
        return Objects.hash(id);
    }
}
