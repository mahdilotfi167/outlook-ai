import os
from typing import Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from dotenv import load_dotenv
from pydantic import BaseModel, SecretStr, field_validator


class ExchangeSettings(BaseModel):
    server: str
    email: str
    username: str
    password: SecretStr
    auth: Literal["ntlm", "basic"] = "ntlm"
    timezone: str = "Asia/Tehran"
    verify_tls: bool = True
    ca_bundle: str | None = None

    @field_validator("timezone")
    @classmethod
    def valid_timezone(cls, value: str) -> str:
        try:
            ZoneInfo(value)
        except ZoneInfoNotFoundError:
            raise ValueError("Use an IANA time zone, e.g. Asia/Tehran") from None
        return value


def load_settings() -> ExchangeSettings | None:
    load_dotenv()
    fields = ("server", "email", "username", "password", "auth", "timezone", "verify_tls", "ca_bundle")
    values = {field: os.environ[key] for field in fields if (key := f"EWS_{field.upper()}") in os.environ}
    if not all(values.get(field) for field in fields[:4]):
        return None
    return ExchangeSettings.model_validate(values)
