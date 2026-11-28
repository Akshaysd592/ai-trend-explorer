package com.aitrend.analysis.adapter.in.web;

import com.aitrend.analysis.application.port.in.AnalyzeTrendUseCase;
import com.aitrend.analysis.application.port.out.TrendServiceClientPort;
import com.aitrend.analysis.domain.model.AiAnalysisResult;
import com.aitrend.analysis.domain.model.TrendAnalysisRequest;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * REST controller exposing on-demand AI analysis endpoints for trends.
 */
@RestController
@RequestMapping("/api/v1/analysis")
@Tag(name = "AI Analysis", description = "On-demand Gemini & rule-based AI trend enrichment endpoints")
public class AiAnalysisController {

    private final AnalyzeTrendUseCase analyzeTrendUseCase;
    private final TrendServiceClientPort trendServiceClientPort;

    public AiAnalysisController(
            AnalyzeTrendUseCase analyzeTrendUseCase,
            TrendServiceClientPort trendServiceClientPort
    ) {
        this.analyzeTrendUseCase = analyzeTrendUseCase;
        this.trendServiceClientPort = trendServiceClientPort;
    }

    @PostMapping("/trend/{id}")
    @Operation(summary = "Analyze a trend by ID and update its AI category and summary in trend-service")
    public ResponseEntity<AiAnalysisResult> analyzeTrend(@PathVariable Long id) {
        return trendServiceClientPort.fetchTrendById(id)
                .map(request -> ResponseEntity.ok(analyzeTrendUseCase.processAndDispatchAnalysis(request)))
                .orElseGet(() -> ResponseEntity.notFound().build());
    }
}
