package com.aitrend.trend.adapter.in.web.dto;

public record AnalyzeTrendResponse(
        Long trendId,
        String status,
        String message
) {
}
