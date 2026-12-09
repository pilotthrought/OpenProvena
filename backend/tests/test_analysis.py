"""Tests unitaires du service d'analyse (sans réseau ni base de données)."""

import asyncio

import pytest

from app.services.analysis import SUPPORTED_LANGS, TEXTS, InvalidTargetError, TrustAnalyzer


@pytest.fixture()
def analyzer() -> TrustAnalyzer:
    return TrustAnalyzer()


class TestTargetParsing:
    def test_adds_https_scheme(self) -> None:
        url, host = TrustAnalyzer._parse_target("example.com")
        assert url == "https://example.com"
        assert host == "example.com"

    def test_keeps_existing_scheme(self) -> None:
        url, host = TrustAnalyzer._parse_target("http://example.com/page")
        assert url == "http://example.com/page"
        assert host == "example.com"

    @pytest.mark.parametrize("target", ["", "   ", "file:///etc/passwd", "javascript:alert(1)"])
    def test_rejects_unsupported_targets(self, target: str) -> None:
        with pytest.raises(InvalidTargetError):
            TrustAnalyzer._parse_target(target)

    def test_rejects_host_without_dot(self) -> None:
        with pytest.raises(InvalidTargetError):
            TrustAnalyzer._parse_target("intranet")


class TestSsrfGuards:
    @pytest.mark.parametrize(
        "ip",
        ["127.0.0.1", "10.1.2.3", "192.168.0.1", "172.16.5.4", "169.254.169.254", "::1", "0.0.0.0"],
    )
    def test_blocks_private_addresses(self, ip: str) -> None:
        import ipaddress

        assert TrustAnalyzer._is_blocked_ip(ipaddress.ip_address(ip))

    @pytest.mark.parametrize("ip", ["8.8.8.8", "1.1.1.1", "93.184.216.34"])
    def test_allows_public_addresses(self, ip: str) -> None:
        import ipaddress

        assert not TrustAnalyzer._is_blocked_ip(ipaddress.ip_address(ip))

    def test_localhost_resolves_to_private(self) -> None:
        assert asyncio.run(TrustAnalyzer._resolve_host("localhost")) == "private"

    def test_literal_ip_is_classified_without_dns(self) -> None:
        assert asyncio.run(TrustAnalyzer._resolve_host("169.254.169.254")) == "private"


class TestScoring:
    def test_weights_are_positive_and_bounded(self) -> None:
        # Le score final est une moyenne pondérée normalisée par la somme des
        # poids des signaux réellement calculés : aucun poids ne doit écraser
        # les autres.
        for name, weight in TrustAnalyzer.WEIGHTS.items():
            assert 0 < weight <= 0.2, name

    @pytest.mark.parametrize(
        "score,level",
        [(100, "very_high"), (85, "very_high"), (84, "high"), (70, "high"),
         (69, "medium"), (50, "medium"), (49, "low"), (30, "low"), (29, "very_low"), (0, "very_low")],
    )
    def test_trust_level_boundaries(self, score: int, level: str) -> None:
        assert TrustAnalyzer._get_trust_level(score) == level

    def test_confidence_caps_at_100(self, analyzer: TrustAnalyzer) -> None:
        signals = [{"id": f"x{i}", "value": 1} for i in range(20)]
        assert analyzer._calc_confidence(signals) == 100

    def test_signal_value_uses_default_when_missing(self, analyzer: TrustAnalyzer) -> None:
        assert analyzer._signal_value([], "content", 65) == 65
        assert analyzer._signal_value([{"id": "content-1", "value": 80}], "content", 65) == 80

    def test_category_detection(self) -> None:
        assert TrustAnalyzer._detect_category("https://www.lemonde.fr/article") == "news"
        assert TrustAnalyzer._detect_category("https://service-public.gouv.fr") == "government"
        assert TrustAnalyzer._detect_category("https://twitter.com/x") == "social"
        assert TrustAnalyzer._detect_category("https://example.org") == "other"


class TestLocalization:
    def test_both_locales_share_the_same_keys(self) -> None:
        reference = set(TEXTS["fr"])
        for lang in SUPPORTED_LANGS:
            assert set(TEXTS[lang]) == reference

    def test_unknown_language_falls_back_to_french(self) -> None:
        assert TrustAnalyzer.normalize_lang("de") == "fr"
        assert TrustAnalyzer.normalize_lang(None) == "fr"
        assert TrustAnalyzer.normalize_lang("en") == "en"

    def test_explanation_is_translated(self, analyzer: TrustAnalyzer) -> None:
        assert analyzer._generate_explanation("fr", "medium") != analyzer._generate_explanation(
            "en", "medium"
        )

    def test_no_empty_translation(self) -> None:
        for lang, values in TEXTS.items():
            for key, value in values.items():
                assert str(value).strip(), f"{lang}.{key} is empty"
