package com.aitrend.trend.infrastructure.security;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

/**
 * Security configuration for trend-service.
 *
 * Access Rules:
 * - GET   /api/v1/trends/**               -> Public (catalog read)
 * - POST  /api/v1/trends/ingest           -> ADMIN role only
 * - PATCH /api/v1/trends/**               -> INTERNAL service role only (X-Internal-Service-Token)
 * - POST  /api/v1/trends/{id}/analyze     -> Authenticated users
 * - POST  /api/v1/trends                  -> Authenticated users
 * - Swagger UI / actuator                 -> Public
 */
@Configuration
@EnableWebSecurity
public class SecurityConfig {

    private final JwtAuthenticationFilter jwtAuthenticationFilter;
    private final InternalServiceAuthFilter internalServiceAuthFilter;

    public SecurityConfig(
            JwtAuthenticationFilter jwtAuthenticationFilter,
            InternalServiceAuthFilter internalServiceAuthFilter
    ) {
        this.jwtAuthenticationFilter = jwtAuthenticationFilter;
        this.internalServiceAuthFilter = internalServiceAuthFilter;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
            // Disable CSRF — stateless REST API uses JWT, not cookies
            .csrf(AbstractHttpConfigurer::disable)

            // Stateless session — no HttpSession created
            .sessionManagement(session ->
                session.sessionCreationPolicy(SessionCreationPolicy.STATELESS)
            )

            .authorizeHttpRequests(auth -> auth
                // Swagger UI & OpenAPI docs — always public
                .requestMatchers(
                    "/swagger-ui/**",
                    "/swagger-ui.html",
                    "/v3/api-docs/**",
                    "/v3/api-docs"
                ).permitAll()

                // Actuator health endpoint — always public
                .requestMatchers("/actuator/**").permitAll()

                // Read trends — public (frontend displays without login)
                .requestMatchers(HttpMethod.GET, "/api/v1/trends/**").permitAll()

                // Inter-service update for AI metadata — internal service token only
                .requestMatchers(HttpMethod.PATCH, "/api/v1/trends/**").hasRole("INTERNAL")

                // Ingestion trigger — ADMIN role only
                .requestMatchers(HttpMethod.POST, "/api/v1/trends/ingest").hasRole("ADMIN")

                // On-demand single-trend AI analysis — authenticated users
                .requestMatchers(HttpMethod.POST, "/api/v1/trends/*/analyze").authenticated()

                .requestMatchers(HttpMethod.POST, "/api/v1/trends").authenticated()

                // Everything else — require auth
                .anyRequest().authenticated()
            )

            // Register internal-service & JWT filters before UsernamePasswordAuthenticationFilter
            .addFilterBefore(internalServiceAuthFilter, UsernamePasswordAuthenticationFilter.class)
            .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }
}
