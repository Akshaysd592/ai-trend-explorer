package com.aitrend.trend.adapter.out.kafka;

import com.aitrend.trend.adapter.out.persistence.KafkaOutboxEventJpaEntity;
import com.aitrend.trend.adapter.out.persistence.KafkaOutboxEventRepository;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

@Component
public class KafkaOutboxRelay {

    private static final Logger log = LoggerFactory.getLogger(KafkaOutboxRelay.class);

    private final KafkaOutboxEventRepository outboxRepository;
    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final ObjectMapper objectMapper;
    private final int batchSize;

    public KafkaOutboxRelay(
            KafkaOutboxEventRepository outboxRepository,
            KafkaTemplate<String, Object> kafkaTemplate,
            ObjectMapper objectMapper,
            @Value("${app.kafka.outbox.batch-size:50}") int batchSize
    ) {
        this.outboxRepository = outboxRepository;
        this.kafkaTemplate = kafkaTemplate;
        this.objectMapper = objectMapper;
        this.batchSize = batchSize;
    }

    @Scheduled(fixedDelayString = "${app.kafka.outbox.poll-interval-ms:1000}")
    @Transactional
    public void publishPendingEvents() {
        List<KafkaOutboxEventJpaEntity> events = outboxRepository.lockNextBatch(batchSize);
        for (KafkaOutboxEventJpaEntity event : events) {
            try {
                JsonNode payload = objectMapper.readTree(event.getPayload());
                kafkaTemplate.send(event.getTopic(), event.getMessageKey(), payload)
                        .get(10, TimeUnit.SECONDS);
                event.markPublished(LocalDateTime.now());
            } catch (InterruptedException exception) {
                Thread.currentThread().interrupt();
                event.markFailed(LocalDateTime.now(), exception);
                log.error("Interrupted while publishing outbox event id={} topic={}", event.getId(), event.getTopic(), exception);
                return;
            } catch (ExecutionException | TimeoutException | JsonProcessingException exception) {
                event.markFailed(LocalDateTime.now(), exception);
                if (event.getAttemptCount() >= 10) {
                    log.error("Outbox event id={} topic={} moved to dead-letter state after repeated failures",
                            event.getId(), event.getTopic(), exception);
                } else {
                    log.warn("Failed to publish outbox event id={} topic={}; retry {} scheduled",
                            event.getId(), event.getTopic(), event.getAttemptCount(), exception);
                }
            }
        }
    }
}
