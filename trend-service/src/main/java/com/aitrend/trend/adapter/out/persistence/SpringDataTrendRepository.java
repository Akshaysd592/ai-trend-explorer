package com.aitrend.trend.adapter.out.persistence;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.time.LocalDateTime;

@Repository
public interface SpringDataTrendRepository 
        extends JpaRepository<TrendJpaEntity, Long>, JpaSpecificationExecutor<TrendJpaEntity> {

    Optional<TrendJpaEntity> findByRepositoryUrl(String repositoryUrl);

    Optional<TrendJpaEntity> findByTitle(String title);

    @Modifying
    @Query(value = """
            UPDATE trends trend
            SET trend_status = 'ARCHIVED',
                archived_at = CURRENT_TIMESTAMP
            WHERE trend.source = :source
              AND trend.trend_status = 'CURRENT'
              AND (
                SELECT COUNT(*)
                FROM trend_ingestion_runs run
                WHERE run.source = trend.source
                  AND run.status = 'COMPLETED'
                  AND run.started_at > trend.last_seen_at
                  AND run.started_at <= :snapshotStartedAt
              ) >= :missedSnapshotThreshold
            """, nativeQuery = true)
    int archiveMissingFromSnapshots(
            @Param("source") String source,
            @Param("snapshotStartedAt") LocalDateTime snapshotStartedAt,
            @Param("missedSnapshotThreshold") int missedSnapshotThreshold
    );
}
