package com.aitrend.trend.application.service;

import com.aitrend.trend.application.port.in.RequestTrendAnalysisUseCase.AnalysisRequestStatus;
import com.aitrend.trend.application.port.out.AnalysisLockPort;
import com.aitrend.trend.application.port.out.TrendEventPublisherPort;
import com.aitrend.trend.application.port.out.TrendRepositoryPort;
import com.aitrend.trend.domain.model.SourceType;
import com.aitrend.trend.domain.model.Trend;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RequestTrendAnalysisServiceTest {

    @Mock
    private TrendRepositoryPort trendRepositoryPort;

    @Mock
    private AnalysisLockPort analysisLockPort;

    @Mock
    private TrendEventPublisherPort eventPublisherPort;

    private RequestTrendAnalysisService service;

    @BeforeEach
    void setUp() {
        service = new RequestTrendAnalysisService(trendRepositoryPort, analysisLockPort, eventPublisherPort);
    }

    @Test
    void shouldReturnAlreadyAnalyzedWhenFreshWithin24Hours() {
        Trend freshTrend = new Trend(1L, "ollama/ollama", "LLMs locally", "https://github.com/ollama/ollama",
                SourceType.GITHUB, 90000, 7000, "Go", List.of("llm"), 99.0,
                "Local LLM Execution", "Run LLMs locally",
                LocalDateTime.now().minusDays(2), LocalDateTime.now(), LocalDateTime.now().minusHours(2));

        when(trendRepositoryPort.findById(1L)).thenReturn(Optional.of(freshTrend));

        AnalysisRequestStatus status = service.requestAnalysis(1L, false);

        assertThat(status).isEqualTo(AnalysisRequestStatus.ALREADY_ANALYZED);
        verify(analysisLockPort, never()).tryAcquireAnalysisLock(any(), any());
        verify(eventPublisherPort, never()).publishTrendAnalysisRequestedEvent(any());
    }

    @Test
    void shouldQueueWhenAnalysisIsStaleOlderThan24Hours() {
        Trend staleTrend = new Trend(1L, "ollama/ollama", "LLMs locally", "https://github.com/ollama/ollama",
                SourceType.GITHUB, 95000, 7500, "Go", List.of("llm"), 99.5,
                "Local LLM Execution", "Old summary",
                LocalDateTime.now().minusDays(3), LocalDateTime.now(), LocalDateTime.now().minusHours(25));

        when(trendRepositoryPort.findById(1L)).thenReturn(Optional.of(staleTrend));
        when(analysisLockPort.tryAcquireAnalysisLock(eq(1L), any(Duration.class))).thenReturn(true);

        AnalysisRequestStatus status = service.requestAnalysis(1L, false);

        assertThat(status).isEqualTo(AnalysisRequestStatus.QUEUED);
        verify(eventPublisherPort).publishTrendAnalysisRequestedEvent(staleTrend);
    }

    @Test
    void shouldReturnAlreadyQueuedWhenLockIsAlreadyHeld() {
        Trend unanalyzed = new Trend(1L, "ollama/ollama", "LLMs locally", "https://github.com/ollama/ollama",
                SourceType.GITHUB, 95000, 7500, "Go", List.of("llm"), 99.5,
                null, null, LocalDateTime.now(), LocalDateTime.now(), null);

        when(trendRepositoryPort.findById(1L)).thenReturn(Optional.of(unanalyzed));
        when(analysisLockPort.tryAcquireAnalysisLock(eq(1L), any(Duration.class))).thenReturn(false);

        AnalysisRequestStatus status = service.requestAnalysis(1L, false);

        assertThat(status).isEqualTo(AnalysisRequestStatus.ALREADY_QUEUED);
        verify(eventPublisherPort, never()).publishTrendAnalysisRequestedEvent(any());
    }
}
