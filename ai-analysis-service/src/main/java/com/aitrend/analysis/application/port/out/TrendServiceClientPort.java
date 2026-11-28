package com.aitrend.analysis.application.port.out;

import com.aitrend.analysis.domain.model.AiAnalysisResult;
import com.aitrend.analysis.domain.model.TrendAnalysisRequest;

import java.util.Optional;

public interface TrendServiceClientPort {
    Optional<TrendAnalysisRequest> fetchTrendById(Long trendId);
    void updateTrendAiMetadata(Long trendId, AiAnalysisResult result);
}
