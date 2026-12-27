from enum import StrEnum
from uuid import UUID


class Puzzle(StrEnum):
    """The cube that the solves of a session are made with."""

    CUBE_2 = "CUBE_2"
    CUBE_3 = "CUBE_3"
    CUBE_4 = "CUBE_4"


# Whose results to read: those of one session, or of all sessions with a cube.
# Results of different cubes are never put together, because they say nothing
# about each other.
type SolveSource = UUID | Puzzle
