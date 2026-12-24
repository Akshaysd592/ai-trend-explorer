package com.aitrend.trend.adapter.out.persistence;

import jakarta.persistence.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "kafka_outbox_events")
public class KafkaOutboxEventJpaEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String topic;

    @Column(name = "event_type", nullable = false)
    private String eventType;

    @Column(name = "message_key", nullable = false)
    private String messageKey;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String payload;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "published_at")
    private LocalDateTime publishedAt;

    @Column(name = "attempt_count", nullable = false)
    private int attemptCount;

    @Column(name = "next_attempt_at", nullable = false)
    private LocalDateTime nextAttemptAt;

    @Column(name = "last_error", columnDefinition = "TEXT")
    private String lastError;

    @Column(name = "dead_lettered_at")
    private LocalDateTime deadLetteredAt;

    protected KafkaOutboxEventJpaEntity() {}

    public KafkaOutboxEventJpaEntity(String topic, String eventType, String messageKey,
                                     String payload, LocalDateTime now) {
        this.topic = topic;
        this.eventType = eventType;
        this.messageKey = messageKey;
        this.payload = payload;
        this.createdAt = now;
        this.nextAttemptAt = now;
    }

    public Long getId() {
        return id;
    }

    public String getTopic() {
        return topic;
    }

    public String getMessageKey() {
        return messageKey;
    }

    public String getPayload() {
        return payload;
    }

    public int getAttemptCount() {
        return attemptCount;
    }

    public void markPublished(LocalDateTime now) {
        this.publishedAt = now;
        this.lastError = null;
    }

    public void markFailed(LocalDateTime now, Throwable failure) {
        attemptCount++;
        String message = failure.getMessage();
        this.lastError = message == null ? failure.getClass().getSimpleName()
                : message.substring(0, Math.min(message.length(), 4000));
        if (attemptCount >= 10) {
            this.deadLetteredAt = now;
        } else {
            long delaySeconds = Math.min(300L, 1L << Math.min(attemptCount, 8));
            this.nextAttemptAt = now.plusSeconds(delaySeconds);
        }
    }
}
