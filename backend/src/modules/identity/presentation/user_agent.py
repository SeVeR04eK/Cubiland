from src.modules.identity.domain.value_objects.device import Device

# The first match counts. Most browsers also name the ones they are built on,
# so Chrome comes after them and Safari last.
_BROWSERS = (
    ("Edg", "Edge"),
    ("OPR/", "Opera"),
    ("SamsungBrowser/", "Samsung Internet"),
    ("Firefox/", "Firefox"),
    ("FxiOS/", "Firefox"),
    ("CriOS/", "Chrome"),
    ("Chrome/", "Chrome"),
    ("Safari/", "Safari"),
)
# Android names Linux as well.
_SYSTEMS = (
    ("iPhone", "iPhone"),
    ("iPad", "iPad"),
    ("Android", "Android"),
    ("Windows", "Windows"),
    ("Macintosh", "Mac"),
    ("CrOS", "ChromeOS"),
    ("Linux", "Linux"),
)


def device_from_user_agent(user_agent: str | None) -> Device:
    """Name the browser and the system. The header itself is not kept."""
    header = user_agent or ""
    return Device(
        browser=next((name for mark, name in _BROWSERS if mark in header), None),
        system=next((name for mark, name in _SYSTEMS if mark in header), None),
    )
