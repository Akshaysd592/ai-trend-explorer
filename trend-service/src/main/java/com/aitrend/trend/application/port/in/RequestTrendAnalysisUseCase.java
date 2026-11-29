package com.aitrend.trend.application.port.in;

/**
 * Inbound use case for requesting asynchronous AI analysis for a trend.
 */
public interface RequestTrendAnalysisUseCase {

    enum AnalysisRequestStatus {
        QUEUED,
        ALREADY_QUEUED,
        ALREADY_ANALYZED
    }

    /**
     * Returns ALREADY_ANALYZED if fresh AI metadata exists (unless force=true).
     * Otherwise acquires a distributed lock and enqueues an AI analysis request event.
     */
    AnalysisRequestStatus requestAnalysis(Long trendId, boolean force);
}
