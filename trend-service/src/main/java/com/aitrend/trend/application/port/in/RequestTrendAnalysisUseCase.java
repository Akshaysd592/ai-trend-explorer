package com.aitrend.trend.application.port.in;

/**
 * Inbound use case for requesting asynchronous AI analysis for a trend.
 */
public interface RequestTrendAnalysisUseCase {

    /**
     * Validates that the trend exists, acquires a distributed lock, and enqueues
     * an AI analysis request event if not already queued.
     *
     * @param trendId the trend identifier
     * @return true if a new analysis request was queued, false if one is already in progress
     */
    boolean requestAnalysis(Long trendId);
}
