"""Framework-independent Statistics domain model."""

from src.modules.statistics.domain.averages import (
    METRIC_RULES,
    Metric,
    MetricCalculator,
    MetricResult,
    MetricRule,
    Result,
    SolveRange,
    left_out,
    mean_ms,
    result_of,
)
from src.modules.statistics.domain.distribution import (
    TimeDistribution,
    TimeRange,
    distribute,
)
from src.modules.statistics.domain.months import month_starts

__all__ = [
    "METRIC_RULES",
    "Metric",
    "MetricCalculator",
    "MetricResult",
    "MetricRule",
    "Result",
    "SolveRange",
    "TimeDistribution",
    "TimeRange",
    "distribute",
    "left_out",
    "mean_ms",
    "month_starts",
    "result_of",
]
