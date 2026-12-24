package com.aitrend.trend.infrastructure.kafka.event;

import java.io.Serializable;
import java.time.Instant;

public record TrendIndexingRequestedEvent(Long trendId, Instant timestamp) implements Serializable {
    public TrendIndexingRequestedEvent(Long trendId) {
        this(trendId, Instant.now());
    }
}
