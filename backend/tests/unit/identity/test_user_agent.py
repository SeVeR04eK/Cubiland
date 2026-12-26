import pytest

from src.modules.identity.domain.exceptions import InvalidUserStateError
from src.modules.identity.domain.value_objects.device import Device
from src.modules.identity.presentation.user_agent import device_from_user_agent

WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"
ANDROID = "Mozilla/5.0 (Linux; Android 10; K)"
IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X)"
MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)"
BLINK = "AppleWebKit/537.36 (KHTML, like Gecko)"
WEBKIT = "AppleWebKit/605.1.15 (KHTML, like Gecko)"


@pytest.mark.parametrize(
    ("user_agent", "browser", "system"),
    [
        (f"{WINDOWS} {BLINK} Chrome/143.0.0.0 Safari/537.36", "Chrome", "Windows"),
        (
            f"{WINDOWS} {BLINK} Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0",
            "Edge",
            "Windows",
        ),
        (
            f"{MAC} {BLINK} Chrome/143.0.0.0 Safari/537.36 OPR/125.0.0.0",
            "Opera",
            "Mac",
        ),
        (
            f"{ANDROID} {BLINK} SamsungBrowser/29.0 Chrome/136.0.0.0 "
            "Mobile Safari/537.36",
            "Samsung Internet",
            "Android",
        ),
        (
            f"{ANDROID} {BLINK} Chrome/143.0.0.0 Mobile Safari/537.36",
            "Chrome",
            "Android",
        ),
        (
            "Mozilla/5.0 (X11; Linux x86_64; rv:146.0) Gecko/20100101 Firefox/146.0",
            "Firefox",
            "Linux",
        ),
        (f"{MAC} {WEBKIT} Version/26.1 Safari/605.1.15", "Safari", "Mac"),
        (
            f"{IPHONE} {WEBKIT} Version/26.1 Mobile/15E148 Safari/604.1",
            "Safari",
            "iPhone",
        ),
        (
            f"{IPHONE} {WEBKIT} CriOS/143.0.0.0 Mobile/15E148 Safari/604.1",
            "Chrome",
            "iPhone",
        ),
        (f"{IPHONE} {WEBKIT} FxiOS/146.0 Mobile/15E148", "Firefox", "iPhone"),
        ("curl/8.18.0", None, None),
        ("", None, None),
        (None, None, None),
    ],
)
def test_device_is_named_after_its_browser_and_system(
    user_agent: str | None, browser: str | None, system: str | None
) -> None:
    assert device_from_user_agent(user_agent) == Device(browser, system)


@pytest.mark.parametrize("name", ["", "x" * 41])
def test_name_of_a_device_has_a_limit(name: str) -> None:
    with pytest.raises(InvalidUserStateError):
        Device(browser=name)
