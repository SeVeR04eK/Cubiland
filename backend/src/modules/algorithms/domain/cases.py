"""The cases that have an algorithm.

Their moves, groups and pictures are content of the frontend. The ids are known
here too, because a time for a case that does not exist would never be shown.
"""

_PLL_NAMES = (
    *("ua", "ub", "h", "z"),
    *("aa", "ab", "e"),
    *("t", "f", "ja", "jb", "ra", "rb"),
    *("ga", "gb", "gc", "gd"),
    *("y", "v", "na", "nb"),
)
_OLL_COUNT = 57
_F2L_COUNT = 41

PLL_CASE_IDS = frozenset(f"pll-{name}" for name in _PLL_NAMES)
OLL_CASE_IDS = frozenset(f"oll-{number}" for number in range(1, _OLL_COUNT + 1))
F2L_CASE_IDS = frozenset(f"f2l-{number}" for number in range(1, _F2L_COUNT + 1))
CASE_IDS = PLL_CASE_IDS | OLL_CASE_IDS | F2L_CASE_IDS
