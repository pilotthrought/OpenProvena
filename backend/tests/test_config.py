"""Tests de la validation de configuration."""

import pytest
from pydantic import ValidationError

from app.core.config import INSECURE_SECRET_KEYS, MIN_SECRET_KEY_LENGTH, Settings

VALID_KEY = "a" * 40


class TestSecretKey:
    def test_default_key_is_rejected_in_production(self) -> None:
        with pytest.raises(ValidationError, match="SECRET_KEY"):
            Settings(_env_file=None, secret_key="change-me-in-production")

    def test_empty_key_is_rejected(self) -> None:
        with pytest.raises(ValidationError, match="SECRET_KEY"):
            Settings(_env_file=None, secret_key="")

    def test_short_key_is_rejected(self) -> None:
        with pytest.raises(ValidationError, match="au moins"):
            Settings(_env_file=None, secret_key="a" * (MIN_SECRET_KEY_LENGTH - 1))

    def test_strong_key_is_accepted(self) -> None:
        assert Settings(_env_file=None, secret_key=VALID_KEY).secret_key == VALID_KEY

    def test_debug_mode_tolerates_default_key(self) -> None:
        settings = Settings(_env_file=None, debug=True, secret_key="change-me-in-production")
        assert settings.secret_key in INSECURE_SECRET_KEYS

    def test_key_comes_from_environment(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setenv("SECRET_KEY", "b" * 64)
        assert Settings(_env_file=None).secret_key == "b" * 64


class TestEnvironmentParsing:
    def test_debug_string_is_coerced(self) -> None:
        assert Settings(_env_file=None, secret_key=VALID_KEY, debug="true").debug is True
        assert Settings(_env_file=None, secret_key=VALID_KEY, debug="False").debug is False

    def test_cors_origins_accepts_comma_separated_list(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setenv("CORS_ORIGINS", "https://a.example,https://b.example")
        settings = Settings(_env_file=None, secret_key=VALID_KEY)
        assert settings.cors_origins == ["https://a.example", "https://b.example"]
