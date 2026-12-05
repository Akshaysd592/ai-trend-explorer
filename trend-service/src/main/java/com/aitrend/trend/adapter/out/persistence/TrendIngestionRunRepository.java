package com.aitrend.trend.adapter.out.persistence;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface TrendIngestionRunRepository extends JpaRepository<TrendIngestionRunJpaEntity, Long> {}
