from io import BytesIO

from PIL import Image


def picture(
    width: int = 600,
    height: int = 400,
    *,
    image_format: str = "JPEG",
    mode: str = "RGB",
    exif: Image.Exif | None = None,
) -> bytes:
    """An image whose left half is red and whose right half is blue."""
    image = Image.new(mode, (width, height), "red")
    image.paste("blue", (width // 2, 0, width, height))
    result = BytesIO()
    image.save(result, image_format, exif=exif or Image.Exif())
    return result.getvalue()
