package com.aitrend.trend.adapter.in.web;

import com.aitrend.trend.adapter.in.web.dto.AnalyzeTrendResponse;
import com.aitrend.trend.adapter.in.web.dto.UpdateAiMetadataRequest;
import com.aitrend.trend.application.port.in.*;
import com.aitrend.trend.domain.model.Trend;
import com.aitrend.trend.infrastructure.openapi.api.TrendsApi;
import com.aitrend.trend.infrastructure.openapi.dto.*;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.ZoneOffset;
import java.util.List;

@RestController
@RequestMapping("/api/v1/trends")
public class TrendController implements TrendsApi {

    private final TrendUseCase trendUseCase;
    private final IngestTrendsUseCase ingestTrendsUseCase;
    private final RequestTrendAnalysisUseCase requestTrendAnalysisUseCase;

    public TrendController(
            TrendUseCase trendUseCase,
            IngestTrendsUseCase ingestTrendsUseCase,
            RequestTrendAnalysisUseCase requestTrendAnalysisUseCase
    ) {
        this.trendUseCase = trendUseCase;
        this.ingestTrendsUseCase = ingestTrendsUseCase;
        this.requestTrendAnalysisUseCase = requestTrendAnalysisUseCase;
    }

    @Override
    @GetMapping
    public ResponseEntity<PagedResultTrendResponseDto> getTrends(
            @RequestParam(required = false) SourceType source,
            @RequestParam(required = false) String language,
            @RequestParam(required = false, name = "q") String q,
            @RequestParam(defaultValue = "0") Integer page,
            @RequestParam(defaultValue = "20") Integer size,
            @RequestParam(defaultValue = "stars") String sortBy,
            @RequestParam(defaultValue = "desc") String sortDir,
            @RequestParam(defaultValue = "false") Boolean includeArchived
    ) {
        com.aitrend.trend.domain.model.SourceType domainSource = source != null ?
                com.aitrend.trend.domain.model.SourceType.valueOf(source.getValue()) : null;

        GetTrendsQuery query = new GetTrendsQuery(
                domainSource, language, q, page != null ? page : 0, size != null ? size : 20,
                sortBy, sortDir, Boolean.TRUE.equals(includeArchived)
        );
        PagedResult<Trend> domainResult = trendUseCase.getTrends(query);

        List<TrendResponseDto> dtos = domainResult.content().stream().map(this::toResponseDto).toList();

        PagedResultTrendResponseDto result = new PagedResultTrendResponseDto()
                .content(dtos)
                .pageNumber(domainResult.pageNumber())
                .pageSize(domainResult.pageSize())
                .totalElements(domainResult.totalElements())
                .totalPages(domainResult.totalPages())
                .last(domainResult.last());

        return ResponseEntity.ok(result);
    }

    @Override
    @GetMapping("/{id}")
    public ResponseEntity<TrendResponseDto> getTrendById(@PathVariable Long id) {
        Trend domain = trendUseCase.getTrendById(id);
        return ResponseEntity.ok(toResponseDto(domain));
    }

    @Override
    @PostMapping
    public ResponseEntity<TrendResponseDto> createTrend(@Valid @RequestBody CreateTrendRequestDto request) {
        com.aitrend.trend.domain.model.SourceType domainSource = request.getSource() != null ?
                com.aitrend.trend.domain.model.SourceType.valueOf(request.getSource().getValue()) : null;

        CreateTrendCommand command = new CreateTrendCommand(
                request.getTitle(),
                request.getDescription(),
                request.getRepositoryUrl(),
                domainSource,
                request.getStars(),
                request.getForks(),
                request.getLanguage(),
                request.getTopics(),
                request.getTrendScore(),
                request.getAiCategory(),
                request.getAiSummary()
        );
        Trend domain = trendUseCase.createTrend(command);
        return ResponseEntity.status(HttpStatus.CREATED).body(toResponseDto(domain));
    }

    @PatchMapping("/{id}/ai-metadata")
    public ResponseEntity<TrendResponseDto> updateAiMetadata(
            @PathVariable Long id,
            @Valid @RequestBody UpdateAiMetadataRequest request
    ) {
        Trend domain = trendUseCase.updateAiMetadata(id, request.aiCategory(), request.aiSummary());
        return ResponseEntity.ok(toResponseDto(domain));
    }

    @PostMapping("/{id}/analyze")
    public ResponseEntity<AnalyzeTrendResponse> requestTrendAnalysis(
            @PathVariable Long id,
            @RequestParam(defaultValue = "false") boolean force,
            Authentication authentication
    ) {
        if (force) {
            boolean isAdmin = authentication != null && authentication.getAuthorities().stream()
                    .anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
            if (!isAdmin) {
                throw new AccessDeniedException("Only ADMIN users can force re-analysis");
            }
        }

        RequestTrendAnalysisUseCase.AnalysisRequestStatus status =
                requestTrendAnalysisUseCase.requestAnalysis(id, force);

        return switch (status) {
            case ALREADY_ANALYZED -> ResponseEntity.ok(
                    new AnalyzeTrendResponse(id, "ALREADY_ANALYZED", "Using existing AI analysis (fresh within 24 hours)"));
            case ALREADY_QUEUED -> ResponseEntity.accepted().body(
                    new AnalyzeTrendResponse(id, "ALREADY_QUEUED", "AI analysis already queued recently"));
            case QUEUED -> ResponseEntity.accepted().body(
                    new AnalyzeTrendResponse(id, "QUEUED", "AI analysis request queued"));
        };
    }

    @Override
    @PostMapping("/ingest")
    public ResponseEntity<IngestionResultDto> ingestTrends() {
        IngestionResult result = ingestTrendsUseCase.ingestTrends();
        IngestionResultDto dto = new IngestionResultDto()
                .totalIngested(result.totalIngested())
                .githubCount(result.githubCount())
                .huggingFaceCount(result.huggingFaceCount())
                .timestamp(result.timestamp().atOffset(ZoneOffset.UTC));
        return ResponseEntity.ok(dto);
    }

    private TrendResponseDto toResponseDto(Trend trend) {
        TrendResponseDto dto = new TrendResponseDto()
                .id(trend.getId())
                .title(trend.getTitle())
                .description(trend.getDescription())
                .repositoryUrl(trend.getRepositoryUrl())
                .source(trend.getSource() != null ? SourceType.fromValue(trend.getSource().name()) : null)
                .stars(trend.getStars())
                .forks(trend.getForks())
                .language(trend.getLanguage())
                .topics(trend.getTopics())
                .trendScore(trend.getTrendScore())
                .aiCategory(trend.getAiCategory())
                .aiSummary(trend.getAiSummary())
                .trendStatus(TrendResponseDto.TrendStatusEnum.fromValue(trend.getTrendStatus().name()))
                .lastSeenAt(trend.getLastSeenAt().atOffset(ZoneOffset.UTC));

        if (trend.getCreatedAt() != null) {
            dto.setCreatedAt(trend.getCreatedAt().atOffset(ZoneOffset.UTC));
        }
        if (trend.getUpdatedAt() != null) {
            dto.setUpdatedAt(trend.getUpdatedAt().atOffset(ZoneOffset.UTC));
        }
        if (trend.getArchivedAt() != null) {
            dto.setArchivedAt(trend.getArchivedAt().atOffset(ZoneOffset.UTC));
        }
        return dto;
    }
}
