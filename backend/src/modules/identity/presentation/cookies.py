"""Names and paths of the cookies that the browser and the frontend rely on.

They are constants instead of settings, because none of them can be changed in
the backend alone.
"""

# The same names are in the frontend, in ``frontend/src/services/api/csrf.ts``.
CSRF_COOKIE_NAME = "cubiland_csrf"
CSRF_HEADER_NAME = "X-CSRF-Token"

# Has to match the prefix of the authentication routes: the browser sends the
# refresh cookie only to paths below it. So a proxy must not change that path.
REFRESH_COOKIE_PATH = "/api/v1/auth"
