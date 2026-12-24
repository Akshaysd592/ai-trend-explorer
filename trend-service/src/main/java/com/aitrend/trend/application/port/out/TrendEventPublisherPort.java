package com.aitrend.trend.application.port.out;

import com.aitrend.trend.domain.model.Trend;

/**
 * Outbound port for publishing trend lifecycle events to the event broker (Kafka).
 */
public interface TrendEventPublisherPort {

    /**
     * Publishes an event when a trend has been ingested and saved.
     *
     * @param trend the persisted Trend domain entity
     */
    void publishTrendIngestedEvent(Trend trend);

    /**
     * Publishes an event requesting AI analysis for an existing trend.
     *
     * @param trend the persisted Trend domain entity
     */
    void publishTrendAnalysisRequestedEvent(Trend trend);

    /**
     * Records a request to refresh the semantic index for a trend.
     *
     * @param trendId the persisted trend identifier
     */
    void publishTrendIndexRequestedEvent(Long trendId);
}
