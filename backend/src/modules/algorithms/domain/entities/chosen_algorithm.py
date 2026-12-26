import re
from dataclasses import dataclass
from datetime import datetime

from src.modules.algorithms.domain.cases import CASE_IDS
from src.modules.algorithms.domain.exceptions import InvalidChosenAlgorithmError
from src.shared.domain import UserId

MAX_MOVES_LENGTH = 120
_MOVE = "[URFDLBMESurfdlbxyz][2']?"
MOVES_PATTERN = rf"^{_MOVE}( {_MOVE})*$"


@dataclass(frozen=True, slots=True, kw_only=True)
class ChosenAlgorithm:
    """The moves with which a user solves a case.

    They are kept as moves and not as a number, so that they mean the same
    after the list of algorithms has changed.
    """

    user_id: UserId
    case_id: str
    moves: str
    chosen_at: datetime

    def __post_init__(self) -> None:
        if self.case_id not in CASE_IDS:
            raise InvalidChosenAlgorithmError("There is no such case.")
        if len(self.moves) > MAX_MOVES_LENGTH or not re.fullmatch(
            MOVES_PATTERN, self.moves
        ):
            raise InvalidChosenAlgorithmError("These are not moves of a cube.")
        if self.chosen_at.utcoffset() is None:
            raise InvalidChosenAlgorithmError("Timestamps must be timezone-aware.")
