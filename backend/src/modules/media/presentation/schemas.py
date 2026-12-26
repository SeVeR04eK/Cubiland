from pydantic import BaseModel, Field


class LessonImageResponse(BaseModel):
    src: str = Field(description="The `src` of an image block in a lesson.")
