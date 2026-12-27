package com.aitrend.gateway.filter;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.core.io.buffer.DataBuffer;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;
import java.util.List;

/**
 * Edge JWT verification filter for API Gateway.
 * Rejects missing, expired, or invalid JWT tokens on protected routes,
 * enforces ROLE_ADMIN on admin intelligence endpoints, and injects
 * X-Internal-Service-Token when forwarding to ai-intelligence-service.
 */
@Component
public class JwtEdgeAuthFilter implements GlobalFilter, Ordered {

    private static final Logger log = LoggerFactory.getLogger(JwtEdgeAuthFilter.class);
    private static final String BEARER_PREFIX = "Bearer ";
    private static final String INTERNAL_TOKEN_HEADER = "X-Internal-Service-Token";

    private final SecretKey secretKey;
    private final String internalServiceToken;

    public JwtEdgeAuthFilter(
            @Value("${jwt.secret}") String secret,
            @Value("${internal.service.token:dev-internal-service-token-change-in-prod}") String internalServiceToken) {
        this.secretKey = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        this.internalServiceToken = internalServiceToken;
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        ServerHttpRequest request = exchange.getRequest();

        if (isPublicRoute(request)) {
            ServerHttpRequest sanitized = request.mutate()
                    .headers(headers -> headers.remove(INTERNAL_TOKEN_HEADER))
                    .build();
            return chain.filter(exchange.mutate().request(sanitized).build());
        }

        String authHeader = request.getHeaders().getFirst(HttpHeaders.AUTHORIZATION);
        if (authHeader == null || !authHeader.startsWith(BEARER_PREFIX)) {
            return reject(exchange, HttpStatus.UNAUTHORIZED, "Unauthorized", "Missing or invalid Authorization header");
        }

        String token = authHeader.substring(BEARER_PREFIX.length());
        try {
            Claims claims = Jwts.parser()
                    .verifyWith(secretKey)
                    .build()
                    .parseSignedClaims(token)
                    .getPayload();

            if (claims.getExpiration() != null && claims.getExpiration().before(new Date())) {
                return reject(exchange, HttpStatus.UNAUTHORIZED, "Unauthorized", "JWT token expired");
            }

            String path = request.getPath().value();
            if (path.startsWith("/api/v1/intelligence/index") && !hasRole(claims, "ROLE_ADMIN")) {
                return reject(exchange, HttpStatus.FORBIDDEN, "Forbidden", "Admin role required for indexing");
            }

            ServerHttpRequest.Builder mutated = request.mutate();
            if (path.startsWith("/api/v1/intelligence")) {
                mutated.header(INTERNAL_TOKEN_HEADER, internalServiceToken);
            } else {
                mutated.headers(headers -> headers.remove(INTERNAL_TOKEN_HEADER));
            }
            return chain.filter(exchange.mutate().request(mutated.build()).build());
        } catch (JwtException | IllegalArgumentException e) {
            log.warn("Edge JWT validation failed for {}: {}", request.getPath(), e.getMessage());
            return reject(exchange, HttpStatus.UNAUTHORIZED, "Unauthorized", "Invalid JWT token");
        }
    }

    private boolean hasRole(Claims claims, String requiredRole) {
        Object rolesObj = claims.get("roles");
        if (rolesObj instanceof List<?> roles) {
            return roles.stream().anyMatch(role -> requiredRole.equals(String.valueOf(role)));
        }
        return false;
    }

    private boolean isPublicRoute(ServerHttpRequest request) {
        if (request.getMethod() == HttpMethod.OPTIONS) {
            return true;
        }

        String path = request.getPath().value();
        if (path.startsWith("/actuator") || path.startsWith("/v3/api-docs")) {
            return true;
        }
        if (path.equals("/api/v1/auth/login")
                || path.equals("/api/v1/auth/register")
                || path.equals("/api/v1/auth/refresh")) {
            return true;
        }
        return request.getMethod() == HttpMethod.GET && path.startsWith("/api/v1/trends");
    }

    private Mono<Void> reject(ServerWebExchange exchange, HttpStatus status, String error, String message) {
        exchange.getResponse().setStatusCode(status);
        exchange.getResponse().getHeaders().setContentType(MediaType.APPLICATION_JSON);
        byte[] bytes = ("{\"status\":" + status.value() + ",\"error\":\"" + error + "\",\"message\":\"" + message + "\"}")
                .getBytes(StandardCharsets.UTF_8);
        DataBuffer buffer = exchange.getResponse().bufferFactory().wrap(bytes);
        return exchange.getResponse().writeWith(Mono.just(buffer));
    }

    @Override
    public int getOrder() {
        return -100;
    }
}
