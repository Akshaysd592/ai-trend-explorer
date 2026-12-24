package com.aitrend.trend.adapter.out.kafka;

import com.aitrend.trend.adapter.out.persistence.KafkaOutboxEventJpaEntity;
import com.aitrend.trend.adapter.out.persistence.KafkaOutboxEventRepository;
import com.aitrend.trend.application.port.out.TrendEventPublisherPort;
import com.aitrend.trend.domain.model.Trend;
import com.aitrend.trend.infrastructure.kafka.event.TrendIndexingRequestedEvent;
import com.aitrend.trend.infrastructure.kafka.event.TrendIngestedEvent;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.time.LocalDateTime;

@Component
public class OutboxTrendEventPublisherAdapter implements TrendEventPublisherPort {

    private final KafkaOutboxEventRepository outboxRepository;
    private final ObjectMapper objectMapper;
    private final String trendIngestedTopic;
    private final String trendAnalysisRequestedTopic;
    private final String trendIndexRequestedTopic;

    public OutboxTrendEventPublisherAdapter(
            KafkaOutboxEventRepository outboxRepository,
            ObjectMapper objectMapper,
            @Value("${app.kafka.topics.trend-ingested:ai.trends.ingested}") String trendIngestedTopic,
            @Value("${app.kafka.topics.trend-analysis-requested:ai.trends.analysis.requested}") String trendAnalysisRequestedTopic,
            @Value("${app.kafka.topics.trend-indexing-requested:ai.trends.indexing.requested}") String trendIndexRequestedTopic
    ) {
        this.outboxRepository = outboxRepository;
        this.objectMapper = objectMapper;
        this.trendIngestedTopic = trendIngestedTopic;
        this.trendAnalysisRequestedTopic = trendAnalysisRequestedTopic;
        this.trendIndexRequestedTopic = trendIndexRequestedTopic;
    }

    @Override
    public void publishTrendIngestedEvent(Trend trend) {
        TrendIngestedEvent event = new TrendIngestedEvent(
                trend.getId(),
                trend.getTitle(),
                trend.getDescription(),
                trend.getRepositoryUrl(),
                trend.getSource() != null ? trend.getSource().name() : "UNKNOWN",
                trend.getStars(),
                trend.getForks(),
                trend.getLanguage(),
                trend.getTopics(),
                trend.getTrendScore(),
                Instant.now()
        );
        record(trendIngestedTopic, "TrendIngestedEvent", trend.getId(), event);
    }

    @Override
    public void publishTrendAnalysisRequestedEvent(Trend trend) {
        TrendIngestedEvent event = new TrendIngestedEvent(
                trend.getId(),
                trend.getTitle(),
                trend.getDescription(),
                trend.getRepositoryUrl(),
                trend.getSource() != null ? trend.getSource().name() : "UNKNOWN",
                trend.getStars(),
                trend.getForks(),
                trend.getLanguage(),
                trend.getTopics(),
                trend.getTrendScore(),
                Instant.now()
        );
        record(trendAnalysisRequestedTopic, "TrendAnalysisRequestedEvent", trend.getId(), event);
    }

    @Override
    public void publishTrendIndexRequestedEvent(Long trendId) {
        record(
                trendIndexRequestedTopic,
                "TrendIndexingRequestedEvent",
                trendId,
                new TrendIndexingRequestedEvent(trendId)
        );
    }

    private void record(String topic, String eventType, Long trendId, Object event) {
        if (trendId == null) {
            throw new IllegalArgumentException("Cannot publish a trend event without a persisted trend ID");
        }
        try {
            String payload = objectMapper.writeValueAsString(event);
            outboxRepository.save(new KafkaOutboxEventJpaEntity(
                    topic,
                    eventType,
                    trendId.toString(),
                    payload,
                    LocalDateTime.now()
            ));
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Could not serialize " + eventType, exception);
        }
    }
}
