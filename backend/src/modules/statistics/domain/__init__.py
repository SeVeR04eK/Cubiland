"""Framework-independent Statistics domain model."""

from src.modules.statistics.domain.averages import (
    METRIC_RULES,
    Metric,
    MetricCalculator,
    MetricResult,
    MetricRule,
    Result,
    mean_ms,
)

__all__ = [
    "METRIC_RULES",
    "Metric",
    "MetricCalculator",
    "MetricResult",
    "MetricRule",
    "Result",
    "mean_ms",
]
