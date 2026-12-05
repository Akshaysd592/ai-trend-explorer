package com.aitrend.analysis.adapter.out.rest;

import com.aitrend.analysis.application.port.out.TrendServiceClientPort;
import com.aitrend.analysis.domain.model.AiAnalysisResult;
import com.aitrend.analysis.domain.model.TrendAnalysisRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Component
public class TrendServiceClientAdapter implements TrendServiceClientPort {

    private static final Logger log = LoggerFactory.getLogger(TrendServiceClientAdapter.class);
    private static final String INTERNAL_TOKEN_HEADER = "X-Internal-Service-Token";

    private final RestClient restClient;

    public TrendServiceClientAdapter(
            @Value("${app.trend-service.url:http://localhost:8081}") String trendServiceUrl,
            @Value("${internal.service-token:}") String internalServiceToken
    ) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofSeconds(3));
        requestFactory.setReadTimeout(Duration.ofSeconds(5));

        RestClient.Builder builder = RestClient.builder()
                .baseUrl(trendServiceUrl)
                .requestFactory(requestFactory)
                .defaultHeader("Content-Type", MediaType.APPLICATION_JSON_VALUE);

        if (internalServiceToken != null && !internalServiceToken.isBlank()) {
            builder.defaultHeader(INTERNAL_TOKEN_HEADER, internalServiceToken);
        }

        this.restClient = builder.build();
    }

    @Override
    @SuppressWarnings("unchecked")
    public Optional<TrendAnalysisRequest> fetchTrendById(Long trendId) {
        try {
            Map<String, Object> trend = restClient.get()
                    .uri("/api/v1/trends/{id}", trendId)
                    .retrieve()
                    .body(Map.class);

            if (trend == null) {
                return Optional.empty();
            }

            List<String> topics = trend.get("topics") instanceof List<?> rawTopics
                    ? rawTopics.stream().map(String::valueOf).toList()
                    : List.of();

            return Optional.of(new TrendAnalysisRequest(
                    trendId,
                    (String) trend.get("title"),
                    (String) trend.get("description"),
                    (String) trend.get("repositoryUrl"),
                    (String) trend.get("language"),
                    topics,
                    trend.get("stars") instanceof Number n ? n.intValue() : 0,
                    trend.get("forks") instanceof Number n ? n.intValue() : 0
            ));
        } catch (HttpClientErrorException.NotFound e) {
            log.warn("Trend id: {} not found in trend-service", trendId);
            return Optional.empty();
        } catch (Exception e) {
            log.error("Failed to fetch trend id: {} from trend-service: {}", trendId, e.getMessage());
            return Optional.empty();
        }
    }

    @Override
    public void updateTrendAiMetadata(Long trendId, AiAnalysisResult result) {
        try {
            Map<String, String> requestBody = Map.of(
                    "aiCategory", result.category(),
                    "aiSummary", result.summary()
            );

            log.info("Sending PATCH /api/v1/trends/{}/ai-metadata to trend-service", trendId);

            restClient.patch()
                    .uri("/api/v1/trends/{id}/ai-metadata", trendId)
                    .body(requestBody)
                    .retrieve()
                    .toBodilessEntity();

            log.info("Successfully updated trend id: {} in trend-service", trendId);

        } catch (Exception e) {
            log.error("Failed to update AI metadata in trend-service for trend id: {}: {}",
                    trendId, e.getMessage());
            throw new IllegalStateException("Failed to update AI metadata for trend id: " + trendId, e);
        }
    }
}
