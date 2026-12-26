from io import BytesIO

from PIL import Image, ImageOps, UnidentifiedImageError

from src.modules.media.application.exceptions import InvalidImageError
from src.modules.media.domain import MediaKind

FORMATS = ("JPEG", "PNG", "WEBP")
# A few hundred kilobytes can unpack to gigabytes. The website sends far smaller
# pictures, and this many take about 100 megabytes of memory.
MAX_PIXELS = 16_000_000
MIN_SIDE = 32
# Twice the largest size on the page, which is 184 pixels, for sharp screens.
PROFILE_PICTURE_SIDE = 384
# Twice the width of the text of a lesson.
LESSON_IMAGE_SIDE = 1600


class PillowImageProcessor:
    """Draws every uploaded image anew.

    So the file that others download is certain to be an image and nothing else,
    and what a camera writes into it, such as the place, is gone.
    """

    def process(self, data: bytes, kind: MediaKind) -> bytes:
        try:
            with Image.open(BytesIO(data), formats=FORMATS) as image:
                # Known from the head of the file, before anything is unpacked.
                if image.width * image.height > MAX_PIXELS:
                    raise InvalidImageError("The image has too many pixels.")
                if min(image.size) < MIN_SIDE:
                    raise InvalidImageError("The image is too small.")
                # Phones store how the picture was held instead of turning it.
                upright = ImageOps.exif_transpose(image)
                pixels = upright.convert(
                    "RGBA" if upright.has_transparency_data else "RGB"
                )
        # Pillow raises whatever the broken part of the file leads to.
        except (
            UnidentifiedImageError,
            Image.DecompressionBombError,
            OSError,
            SyntaxError,
            ValueError,
        ) as error:
            raise InvalidImageError("The file is no readable image.") from error

        if kind is MediaKind.PROFILE_PICTURE:
            side = min(PROFILE_PICTURE_SIDE, *pixels.size)
            pixels = ImageOps.fit(pixels, (side, side), Image.Resampling.LANCZOS)
        else:
            pixels.thumbnail(
                (LESSON_IMAGE_SIDE, LESSON_IMAGE_SIDE), Image.Resampling.LANCZOS
            )
        result = BytesIO()
        # Only the pixels: Pillow writes no metadata that it is not given.
        pixels.save(result, "WEBP", quality=85)
        return result.getvalue()
