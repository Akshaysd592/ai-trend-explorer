package com.aitrend.trend.infrastructure.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.List;

/**
 * Authenticates internal service-to-service requests (e.g. from ai-analysis-service)
 * via the X-Internal-Service-Token header, granting ROLE_INTERNAL.
 */
@Component
public class InternalServiceAuthFilter extends OncePerRequestFilter {

    public static final String HEADER_NAME = "X-Internal-Service-Token";

    private final byte[] expectedTokenBytes;
    private final boolean tokenConfigured;

    public InternalServiceAuthFilter(
            @Value("${internal.service-token:}") String expectedToken
    ) {
        this.tokenConfigured = expectedToken != null && !expectedToken.isBlank();
        this.expectedTokenBytes = this.tokenConfigured
                ? expectedToken.getBytes(StandardCharsets.UTF_8)
                : new byte[0];
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        if (tokenConfigured && SecurityContextHolder.getContext().getAuthentication() == null) {
            String providedToken = request.getHeader(HEADER_NAME);
            if (providedToken != null && !providedToken.isBlank()) {
                byte[] providedBytes = providedToken.getBytes(StandardCharsets.UTF_8);
                if (MessageDigest.isEqual(expectedTokenBytes, providedBytes)) {
                    UsernamePasswordAuthenticationToken auth = new UsernamePasswordAuthenticationToken(
                            "internal-service",
                            null,
                            List.of(new SimpleGrantedAuthority("ROLE_INTERNAL"))
                    );
                    SecurityContextHolder.getContext().setAuthentication(auth);
                }
            }
        }

        filterChain.doFilter(request, response);
    }
}
