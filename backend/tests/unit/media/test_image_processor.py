from io import BytesIO

import pytest
from PIL import ExifTags, Image

from src.modules.media.application.exceptions import InvalidImageError
from src.modules.media.domain import MediaKind
from src.modules.media.infrastructure import image_processor
from src.modules.media.infrastructure.image_processor import PillowImageProcessor
from tests.unit.media.images import picture


def _process(data: bytes, kind: MediaKind = MediaKind.PROFILE_PICTURE) -> Image.Image:
    result = Image.open(BytesIO(PillowImageProcessor().process(data, kind)))
    assert result.format == "WEBP"
    return result


@pytest.mark.parametrize("image_format", ["JPEG", "PNG", "WEBP"])
def test_a_profile_picture_becomes_a_square_from_the_middle(image_format: str) -> None:
    image = _process(picture(1200, 600, image_format=image_format))

    assert image.size == (384, 384)
    red, _, blue = image.convert("RGB").getpixel((40, 192))
    assert red > 200 and blue < 60
    red, _, blue = image.convert("RGB").getpixel((344, 192))
    assert red < 60 and blue > 200


def test_a_small_picture_is_not_made_larger() -> None:
    assert _process(picture(100, 80)).size == (80, 80)


def test_a_lesson_image_keeps_its_shape() -> None:
    assert _process(picture(3200, 800), MediaKind.LESSON_IMAGE).size == (1600, 400)
    assert _process(picture(300, 200), MediaKind.LESSON_IMAGE).size == (300, 200)


def test_a_photo_is_turned_upright_and_loses_what_the_camera_wrote() -> None:
    exif = Image.Exif()
    exif[ExifTags.Base.Orientation] = 6
    exif[ExifTags.Base.Make] = "SecretCamera"
    data = picture(600, 400, exif=exif)
    assert b"SecretCamera" in data

    result = PillowImageProcessor().process(data, MediaKind.LESSON_IMAGE)
    image = Image.open(BytesIO(result))

    assert image.size == (400, 600)
    assert b"SecretCamera" not in result
    assert not image.getexif()


def test_transparency_is_kept() -> None:
    data = BytesIO()
    Image.new("RGBA", (64, 64), (255, 0, 0, 0)).save(data, "PNG")

    assert _process(data.getvalue()).mode == "RGBA"


@pytest.mark.parametrize(
    "data",
    [
        b"",
        b"hello",
        b'<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>',
        picture()[:2000],
        picture(image_format="GIF"),
        picture(31, 400),
    ],
    ids=["empty", "text", "svg", "cut off", "gif", "too narrow"],
)
def test_everything_else_is_refused(data: bytes) -> None:
    with pytest.raises(InvalidImageError):
        PillowImageProcessor().process(data, MediaKind.PROFILE_PICTURE)


def test_an_image_with_too_many_pixels_is_not_unpacked(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(image_processor, "MAX_PIXELS", 600 * 400 - 1)

    with pytest.raises(InvalidImageError, match="too many pixels"):
        PillowImageProcessor().process(picture(), MediaKind.PROFILE_PICTURE)
