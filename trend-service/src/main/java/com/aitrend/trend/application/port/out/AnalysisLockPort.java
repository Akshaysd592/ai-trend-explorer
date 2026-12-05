package com.aitrend.trend.application.port.out;

import java.time.Duration;

/**
 * Outbound port for distributed deduplication locks on AI analysis requests.
 */
public interface AnalysisLockPort {

    /**
     * Attempts to acquire an exclusive lock for analyzing the given trend ID.
     *
     * @param trendId the trend identifier
     * @param ttl     how long the lock should be held
     * @return true if the lock was acquired (caller may enqueue analysis), false if already locked
     */
    boolean tryAcquireAnalysisLock(Long trendId, Duration ttl);
}
