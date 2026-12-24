package com.aitrend.trend.adapter.out.persistence;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface KafkaOutboxEventRepository extends JpaRepository<KafkaOutboxEventJpaEntity, Long> {

    @Query(value = """
            SELECT * FROM kafka_outbox_events
            WHERE published_at IS NULL
              AND dead_lettered_at IS NULL
              AND next_attempt_at <= CURRENT_TIMESTAMP
            ORDER BY created_at, id
            LIMIT :batchSize
            FOR UPDATE SKIP LOCKED
            """, nativeQuery = true)
    List<KafkaOutboxEventJpaEntity> lockNextBatch(@Param("batchSize") int batchSize);
}
