package com.aitrend.trend.adapter.out.persistence;

import com.aitrend.trend.domain.model.SourceType;
import jakarta.persistence.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "trend_ingestion_runs")
public class TrendIngestionRunJpaEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private SourceType source;

    @Column(nullable = false)
    private String status;

    @Column(name = "started_at", nullable = false)
    private LocalDateTime startedAt;

    @Column(name = "completed_at")
    private LocalDateTime completedAt;

    @Column(name = "failure_message", length = 2000)
    private String failureMessage;

    protected TrendIngestionRunJpaEntity() {}

    public TrendIngestionRunJpaEntity(SourceType source, LocalDateTime startedAt) {
        this.source = source;
        this.startedAt = startedAt;
        this.status = "RUNNING";
    }

    public Long getId() {
        return id;
    }

    public SourceType getSource() {
        return source;
    }

    public String getStatus() {
        return status;
    }

    public LocalDateTime getStartedAt() {
        return startedAt;
    }

    public void complete(LocalDateTime completedAt) {
        this.status = "COMPLETED";
        this.completedAt = completedAt;
        this.failureMessage = null;
    }

    public void fail(LocalDateTime failedAt, String failureMessage) {
        this.status = "FAILED";
        this.completedAt = failedAt;
        this.failureMessage = failureMessage == null ? "Unknown ingestion failure"
                : failureMessage.substring(0, Math.min(failureMessage.length(), 2000));
    }
}
