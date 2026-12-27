import ipaddress
from typing import Literal
from urllib.parse import urlsplit

from pydantic import AnyHttpUrl, Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

from src.core.database_url import validate_test_database_url
from src.core.paths import PROJECT_ROOT


def _is_blank_secret(value: SecretStr | None) -> bool:
    """Treat missing, empty, and whitespace-only secrets as not configured."""
    return value is None or not value.get_secret_value().strip()


class Settings(BaseSettings):
    """Application settings loaded from the environment and the project .env file."""

    environment: Literal["development", "production"] = "development"
    database_url: SecretStr
    test_database_url: SecretStr | None = None
    database_pool_size: int = Field(default=5, ge=1)
    database_max_overflow: int = Field(default=10, ge=0)
    database_pool_timeout: float = Field(default=30.0, gt=0)
    database_pool_recycle: int = Field(default=1800, gt=0)
    database_echo: bool = False

    redis_url: SecretStr | None = None
    trusted_proxy_ips: str = "127.0.0.1,::1"
    login_rate_limit: str = "5/minute"
    register_rate_limit: str = "3/hour"
    email_verification_rate_limit: str = "5/hour"
    refresh_rate_limit: str = "10/minute"
    password_reset_rate_limit: str = "3/hour"
    # The download reads everything that a user has.
    data_export_rate_limit: str = "10/hour"
    default_api_rate_limit: str = "100/minute"
    login_abuse_limit: int = Field(default=5, ge=2)
    login_abuse_window_seconds: int = Field(default=900, ge=60)
    login_abuse_hmac_key: SecretStr | None = None
    celery_broker_url: SecretStr | None = None
    celery_task_default_queue: str = Field(default="cubiland", min_length=1)

    jwt_secret_key: SecretStr | None = None
    jwt_issuer: str = "cubiland"
    jwt_audience: str = "cubiland-api"
    access_token_minutes: int = Field(default=15, ge=1)
    refresh_token_days: int = Field(default=30, ge=1)
    password_reset_token_minutes: int = Field(default=15, ge=1)
    argon2_time_cost: int = Field(default=3, ge=1)
    argon2_memory_cost: int = Field(default=65536, ge=1024)
    argon2_parallelism: int = Field(default=4, ge=1)
    refresh_cookie_name: str = "cubiland_refresh"

    resend_api_key: SecretStr | None = None
    email_from: str | None = None
    email_provider: Literal["console", "resend"] = "console"
    email_outbox_encryption_key: SecretStr | None = None
    frontend_url: str = "http://localhost:3000"
    # Both are optional. Without them, nobody is offered to sign in with Google.
    google_client_id: str | None = None
    google_client_secret: SecretStr | None = None
    # Both are optional. Without them, errors are only in the log.
    sentry_dsn: SecretStr | None = None
    heartbeat_url: SecretStr | None = None

    compromised_password_check_enabled: bool = True
    compromised_password_api_url: str = "https://api.pwnedpasswords.com/range/"
    compromised_password_timeout_seconds: float = Field(
        default=3.0,
        gt=0,
    )

    # Off until someone looks after what users write to each other.
    chat_enabled: bool = False

    # Off until someone has tried it with real timers and cubes.
    bluetooth_enabled: bool = False

    # Off until people can pay. Everything is free for everyone until then.
    premium_enabled: bool = False
    stripe_secret_key: SecretStr | None = None
    stripe_webhook_secret: SecretStr | None = None
    stripe_price_monthly: str | None = None
    stripe_price_yearly: str | None = None

    # Where uploaded pictures are stored. Without it, nobody can upload any.
    s3_endpoint: str | None = None
    s3_access_key_id: SecretStr | None = None
    s3_secret_access_key: SecretStr | None = None
    s3_bucket: str | None = None
    s3_region: str = "us-east-1"

    cors_origins: str = "http://localhost:3000,http://localhost:5173"

    model_config = SettingsConfigDict(
        env_file=PROJECT_ROOT / ".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
        hide_input_in_errors=True,
    )

    @field_validator("database_url")
    @classmethod
    def validate_database_url(cls, value: SecretStr) -> SecretStr:
        """Require a PostgreSQL URL compatible with the async database driver."""
        try:
            parsed_url = urlsplit(value.get_secret_value())
            hostname = parsed_url.hostname
        except ValueError:
            raise ValueError(
                "DATABASE_URL must be a valid PostgreSQL AsyncIO URL."
            ) from None

        if (
            parsed_url.scheme != "postgresql+asyncpg"
            or not hostname
            or not parsed_url.path.strip("/")
        ):
            raise ValueError("DATABASE_URL must be a valid PostgreSQL AsyncIO URL.")
        return value

    @field_validator(
        "s3_endpoint",
        "s3_access_key_id",
        "s3_secret_access_key",
        "s3_bucket",
        "google_client_id",
        "google_client_secret",
        "stripe_secret_key",
        "stripe_webhook_secret",
        "stripe_price_monthly",
        "stripe_price_yearly",
        mode="before",
    )
    @classmethod
    def treat_blank_as_missing(cls, value: object) -> object:
        """A copied template leaves the lines empty instead of out."""
        return None if isinstance(value, str) and not value.strip() else value

    @model_validator(mode="after")
    def validate_object_storage(self) -> "Settings":
        """Half a configuration would only fail at the first upload."""
        needed = (
            self.s3_endpoint,
            self.s3_access_key_id,
            self.s3_secret_access_key,
            self.s3_bucket,
        )
        if any(needed) and not all(needed):
            raise ValueError(
                "S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY "
                "belong together: set all of them, or none."
            )
        return self

    @model_validator(mode="after")
    def validate_google_sign_in(self) -> "Settings":
        """With half of it, Google would refuse everyone who comes back from there."""
        if (self.google_client_id is None) != (self.google_client_secret is None):
            raise ValueError(
                "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET belong together: "
                "set both of them, or none."
            )
        return self

    @property
    def google_sign_in_enabled(self) -> bool:
        return self.google_client_id is not None

    @model_validator(mode="after")
    def validate_payments(self) -> "Settings":
        """Nobody should reach a page where they cannot pay, or pay for nothing."""
        needed = (
            self.stripe_secret_key,
            self.stripe_webhook_secret,
            self.stripe_price_monthly,
            self.stripe_price_yearly,
        )
        if (any(needed) or self.premium_enabled) and not all(needed):
            raise ValueError(
                "PREMIUM_ENABLED=true needs STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, "
                "STRIPE_PRICE_MONTHLY and STRIPE_PRICE_YEARLY. They belong together: "
                "set all of them, or none."
            )
        return self

    @field_validator("cors_origins")
    @classmethod
    def validate_cors_origins(cls, value: str) -> str:
        """Validate comma-separated HTTP origins without paths or credentials."""
        origins = [origin.strip() for origin in value.split(",")]
        if not value.strip():
            return value

        for origin in origins:
            if not origin:
                raise ValueError("CORS_ORIGINS must contain valid HTTP origins.")
            try:
                parsed_origin = urlsplit(origin)
                _ = parsed_origin.port
            except ValueError:
                raise ValueError(
                    "CORS_ORIGINS must contain valid HTTP origins."
                ) from None
            if (
                parsed_origin.scheme not in {"http", "https"}
                or not parsed_origin.netloc
                or not parsed_origin.hostname
                or parsed_origin.username is not None
                or parsed_origin.password is not None
                or parsed_origin.path
                or parsed_origin.query
                or parsed_origin.fragment
                or "?" in origin
                or "#" in origin
            ):
                raise ValueError("CORS_ORIGINS must contain valid HTTP origins.")
        return value

    @field_validator("compromised_password_api_url")
    @classmethod
    def validate_compromised_password_api_url(cls, value: str) -> str:
        parsed = urlsplit(value)
        if (
            parsed.scheme != "https"
            or not parsed.netloc
            or parsed.username
            or parsed.password
            or parsed.query
            or parsed.fragment
        ):
            raise ValueError(
                "COMPROMISED_PASSWORD_API_URL must be an HTTPS provider range URL."
            )
        if not value.endswith("/"):
            raise ValueError("COMPROMISED_PASSWORD_API_URL must end with '/'.")
        return value

    @field_validator("frontend_url")
    @classmethod
    def validate_frontend_url(cls, value: str) -> str:
        try:
            parsed = urlsplit(value)
            _ = parsed.port
        except ValueError:
            raise ValueError("FRONTEND_URL must be a valid HTTP(S) origin.") from None
        if (
            parsed.scheme not in {"http", "https"}
            or not parsed.netloc
            or not parsed.hostname
            or parsed.username is not None
            or parsed.password is not None
            or parsed.path not in {"", "/"}
            or parsed.query
            or parsed.fragment
            or "?" in value
            or "#" in value
        ):
            raise ValueError("FRONTEND_URL must be a valid HTTP(S) origin.")
        return value.rstrip("/")

    @field_validator("trusted_proxy_ips")
    @classmethod
    def validate_trusted_proxy_ips(cls, value: str) -> str:
        """Require every trusted proxy entry to be an IP address or CIDR network."""
        entries = [entry.strip() for entry in value.split(",")]
        if not value.strip() or any(not entry for entry in entries):
            raise ValueError(
                "TRUSTED_PROXY_IPS must contain only IP addresses or CIDR networks."
            )
        for entry in entries:
            try:
                ipaddress.ip_network(entry, strict=False)
            except ValueError:
                raise ValueError(
                    "TRUSTED_PROXY_IPS must contain only valid IP addresses "
                    "or CIDR networks."
                ) from None
        return value

    @model_validator(mode="after")
    def validate_test_database_target(self) -> "Settings":
        if self.test_database_url is not None:
            validate_test_database_url(
                self.test_database_url.get_secret_value(),
                self.database_url.get_secret_value(),
            )

        return self

    @model_validator(mode="after")
    def validate_production_secrets(self) -> "Settings":
        if self.email_provider == "console" and self.environment != "development":
            raise ValueError("EMAIL_PROVIDER=console is available only in development.")
        if self.email_provider == "resend":
            if self.resend_api_key is None:
                raise ValueError(
                    "RESEND_API_KEY is required for EMAIL_PROVIDER=resend."
                )
            api_key = self.resend_api_key.get_secret_value().strip().lower()
            if not api_key or api_key.startswith(("re_your", "change_this")):
                raise ValueError(
                    "RESEND_API_KEY must contain a configured provider credential."
                )
            if not self.email_from:
                raise ValueError("EMAIL_FROM is required for EMAIL_PROVIDER=resend.")
        if self.environment == "production":
            if (
                "frontend_url" not in self.model_fields_set
                or urlsplit(self.frontend_url).scheme != "https"
            ):
                raise ValueError(
                    "FRONTEND_URL must be explicitly configured with HTTPS in production."
                )
            self._validate_production_cors_origins()
            outbox_key = (
                self.email_outbox_encryption_key.get_secret_value()
                if self.email_outbox_encryption_key is not None
                else ""
            )
            if len(outbox_key) < 32 or outbox_key.lower().startswith("change_this"):
                raise ValueError(
                    "EMAIL_OUTBOX_ENCRYPTION_KEY must be configured with a secure "
                    "production value of at least 32 characters."
                )
            if "trusted_proxy_ips" not in self.model_fields_set:
                raise ValueError(
                    "TRUSTED_PROXY_IPS must be explicitly configured in production."
                )
            secret = (
                self.jwt_secret_key.get_secret_value()
                if self.jwt_secret_key is not None
                else ""
            )
            if len(secret) < 32 or secret.lower().startswith("change_this"):
                raise ValueError(
                    "JWT_SECRET_KEY must be configured with a secure production value."
                )
            if _is_blank_secret(self.redis_url):
                raise ValueError(
                    "REDIS_URL must be configured in production for rate limiting."
                )
            if _is_blank_secret(self.login_abuse_hmac_key):
                raise ValueError(
                    "LOGIN_ABUSE_HMAC_KEY must be configured in production."
                )
            if _is_blank_secret(self.celery_broker_url):
                raise ValueError("CELERY_BROKER_URL must be configured in production.")
        return self

    def _validate_production_cors_origins(self) -> None:
        # Refresh and logout accept only these origins. With a wrong list, users
        # can sign in, but lose their session on the next refresh.
        origins = self.cors_origin_list
        if "cors_origins" not in self.model_fields_set or not origins:
            raise ValueError(
                "CORS_ORIGINS must be explicitly configured in production."
            )
        if any(urlsplit(origin).scheme != "https" for origin in origins):
            raise ValueError(
                "CORS_ORIGINS must contain only HTTPS origins in production."
            )
        # As browsers send it: in lowercase, with Punycode for other alphabets, and
        # without the default port. AnyHttpUrl follows the same standard.
        if str(AnyHttpUrl(self.frontend_url)).rstrip("/") not in origins:
            raise ValueError(
                "CORS_ORIGINS must contain the origin of FRONTEND_URL in production, "
                "in the form that browsers send: in lowercase, with Punycode, and "
                "without the default port."
            )

    @property
    def cors_origin_list(self) -> list[str]:
        """Return configured CORS origins as a list for Starlette middleware."""
        if not self.cors_origins.strip():
            return []
        return [origin.strip() for origin in self.cors_origins.split(",")]


settings = Settings()  # type: ignore[call-arg]  # Loaded from environment variables.
