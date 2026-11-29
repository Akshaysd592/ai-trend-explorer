package com.aitrend.trend.adapter.out.redis;

import com.aitrend.trend.application.port.out.AnalysisLockPort;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

import java.time.Duration;

/**
 * Redis SETNX-based distributed lock adapter to prevent duplicate
 * AI analysis requests for the same trend under high concurrency.
 */
@Component
public class RedisAnalysisLockAdapter implements AnalysisLockPort {

    private static final Logger log = LoggerFactory.getLogger(RedisAnalysisLockAdapter.class);
    private static final String LOCK_KEY_PREFIX = "trend:analyze:lock:";

    private final StringRedisTemplate redisTemplate;

    public RedisAnalysisLockAdapter(StringRedisTemplate redisTemplate) {
        this.redisTemplate = redisTemplate;
    }

    @Override
    public boolean tryAcquireAnalysisLock(Long trendId, Duration ttl) {
        String key = LOCK_KEY_PREFIX + trendId;
        try {
            Boolean acquired = redisTemplate.opsForValue().setIfAbsent(key, "1", ttl);
            return Boolean.TRUE.equals(acquired);
        } catch (Exception e) {
            // Fail open so temporary Redis unavailability does not block analysis
            log.warn("Redis SETNX lock error for key '{}': {}. Proceeding without lock.", key, e.getMessage());
            return true;
        }
    }
}
