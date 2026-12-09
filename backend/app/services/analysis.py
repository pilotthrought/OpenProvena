"""
Service d'analyse de confiance pour OpenProvena
Analyse les URLs et domaines pour déterminer leur score de confiance.

Principes :
- une seule requête HTTP par page analysée (en-têtes, contenu et détection IA
  partagent la même réponse) ;
- les libellés renvoyés dépendent de la langue demandée (`lang`) ;
- les URLs privées, locales ou réservées sont refusées (protection SSRF).
"""

import asyncio
import ipaddress
import json
import logging
import socket
import ssl
from datetime import datetime
from typing import Optional
from urllib.parse import urljoin, urlparse

import httpx
import redis.asyncio as aioredis
import whois

from app.core.config import settings

try:  # dnspython est déclaré dans requirements, mais reste optionnel à l'exécution
    import dns.asyncresolver
    import dns.exception
except ImportError:  # pragma: no cover
    dns = None  # type: ignore[assignment]

logger = logging.getLogger(__name__)

SUPPORTED_LANGS = ("fr", "en")

# Libellés des signaux
SIGNAL_NAMES = {
    "fr": {
        "domain_age": "Âge du domaine",
        "https": "HTTPS activé",
        "ssl": "Qualité SSL",
        "dns": "Configuration DNS",
        "headers": "En-têtes de sécurité",
        "content": "Qualité du contenu",
        "reputation": "Réputation du domaine",
        "ai": "Détection de contenu IA",
    },
    "en": {
        "domain_age": "Domain age",
        "https": "HTTPS enabled",
        "ssl": "SSL quality",
        "dns": "DNS configuration",
        "headers": "Security headers",
        "content": "Content quality",
        "reputation": "Domain reputation",
        "ai": "AI content detection",
    },
}

TEXTS = {
    "fr": {
        "unknown_registration": "Inconnue",
        "unknown_owner": "Inconnu",
        "whois_no_date": "Date de création non disponible dans le WHOIS",
        "whois_failed": "Impossible de déterminer l'âge du domaine",
        "whois_age": "Domaine enregistré il y a {days} jours",
        "https_ok": "Connexion HTTPS sécurisée disponible",
        "https_failed": "Aucune connexion HTTPS sécurisée disponible",
        "ssl_ok": "SSL/TLS configuré avec {cipher}",
        "ssl_failed": "Impossible de vérifier la configuration SSL",
        "dns_resolved": "{count} adresse(s) IP résolue(s)",
        "dns_unresolved": "Résolution DNS impossible",
        "dns_no_mx": "Aucun enregistrement MX (messagerie) détecté",
        "dns_mx": "{count} enregistrement(s) MX détecté(s)",
        "dns_dmarc": "Politique DMARC présente",
        "headers_count": "{count} en-têtes de sécurité présents",
        "headers_failed": "Impossible de vérifier les en-têtes de sécurité",
        "content_done": "Analyse du contenu terminée",
        "content_basic": "Analyse basée sur des métriques de base",
        "reputation_done": "Vérification de réputation terminée",
        "ai_probability": "Probabilité de contenu généré par IA : {value}%",
        "explanation_very_high": (
            "Ce domaine montre d'excellents indicateurs de fiabilité : ancienneté, "
            "pratiques de sécurité et qualité du contenu sont solides."
        ),
        "explanation_high": (
            "Ce domaine présente de bons indicateurs de fiabilité, avec un historique "
            "établi et des mesures de sécurité appropriées."
        ),
        "explanation_medium": (
            "Ce domaine présente des indicateurs mixtes. Certaines pratiques de sécurité "
            "sont en place, mais des améliorations restent possibles."
        ),
        "explanation_low": (
            "Ce domaine présente des indicateurs de fiabilité limités. Une vérification "
            "complémentaire est recommandée avant de s'appuyer sur cette source."
        ),
        "explanation_very_low": (
            "Ce domaine présente plusieurs signaux d'alerte. Vérifiez attentivement les "
            "informations provenant de cette source."
        ),
        "rec_security": "Améliorer la sécurité ({name})",
        "rec_content": "Améliorer la qualité du contenu ({name})",
        "rec_infrastructure": "Vérifier les informations du domaine ({name})",
        "rec_reputation": "Consolider la réputation du domaine ({name})",
        "rec_ai": "Vérifier l'origine du contenu ({name})",
        "rec_ok": (
            "Ce domaine semble fiable. Continuez à recouper les informations importantes "
            "avec d'autres sources."
        ),
        "error_empty": "Veuillez fournir une URL ou un domaine à analyser",
        "error_invalid": "URL ou domaine invalide",
        "error_private": "L'analyse des adresses privées ou locales n'est pas autorisée",
    },
    "en": {
        "unknown_registration": "Unknown",
        "unknown_owner": "Unknown",
        "whois_no_date": "Creation date not available in WHOIS",
        "whois_failed": "Unable to determine domain age",
        "whois_age": "Domain registered {days} days ago",
        "https_ok": "Secure HTTPS connection available",
        "https_failed": "No secure HTTPS connection available",
        "ssl_ok": "SSL/TLS configured with {cipher}",
        "ssl_failed": "Unable to verify the SSL configuration",
        "dns_resolved": "{count} IP address(es) resolved",
        "dns_unresolved": "DNS resolution failed",
        "dns_no_mx": "No MX (mail) record detected",
        "dns_mx": "{count} MX record(s) detected",
        "dns_dmarc": "DMARC policy present",
        "headers_count": "{count} security headers present",
        "headers_failed": "Unable to check security headers",
        "content_done": "Content analysis completed",
        "content_basic": "Analysis based on basic metrics",
        "reputation_done": "Reputation check completed",
        "ai_probability": "AI-generated content probability: {value}%",
        "explanation_very_high": (
            "This domain shows excellent reliability indicators: age, security "
            "practices and content quality are all strong."
        ),
        "explanation_high": (
            "This domain shows good reliability indicators, with an established "
            "history and appropriate security measures."
        ),
        "explanation_medium": (
            "This domain shows mixed indicators. Some security practices are in "
            "place, but improvements are still possible."
        ),
        "explanation_low": (
            "This domain shows limited reliability indicators. Additional checking "
            "is recommended before relying on this source."
        ),
        "explanation_very_low": (
            "This domain shows several warning signs. Carefully verify information "
            "coming from this source."
        ),
        "rec_security": "Improve security ({name})",
        "rec_content": "Improve content quality ({name})",
        "rec_infrastructure": "Verify domain information ({name})",
        "rec_reputation": "Strengthen domain reputation ({name})",
        "rec_ai": "Verify content origin ({name})",
        "rec_ok": (
            "This domain looks reliable. Keep cross-checking important information "
            "with other sources."
        ),
        "error_empty": "Please provide a URL or a domain to analyze",
        "error_invalid": "Invalid URL or domain",
        "error_private": "Analyzing private or local addresses is not allowed",
    },
}

# Domaines dont la réputation est établie (liste interne, à remplacer par une API)
TRUSTED_DOMAINS = (
    "wikipedia.org", ".gov", ".edu", ".org", "lemonde.fr", "lefigaro.fr",
    "mediapart.fr", "afp.com", "reuters.com", "bbc.com", "bbc.co.uk", "cnn.com",
    "nytimes.com", "theguardian.com", "apnews.com", "france24.com", "rfi.fr",
)

SECURITY_HEADERS = (
    "content-security-policy",
    "x-content-type-options",
    "x-frame-options",
    "strict-transport-security",
    "x-xss-protection",
    "referrer-policy",
)

AI_PHRASES = (
    "in conclusion", "en conclusion", "it is important to note",
    "il est important de noter", "furthermore", "de plus", "in summary",
    "en résumé", "it is worth noting", "il convient de noter",
)

MAX_PAGE_BYTES = 250_000
MAX_REDIRECTS = 5
USER_AGENT = "OpenProvenaBot/1.0 (+https://openprovena.org)"


class InvalidTargetError(ValueError):
    """Cible d'analyse invalide ou interdite (message déjà localisé)."""


class TrustAnalyzer:
    """Analyseur de confiance basé sur des signaux vérifiables."""

    # Les clés doivent correspondre à celles produites dans `analyze`
    WEIGHTS = {
        "domain_age": 0.15,
        "https": 0.12,
        "ssl": 0.10,
        "dns": 0.08,
        "headers": 0.08,
        "content": 0.12,
        "reputation": 0.15,
        "ai": 0.10,
    }

    def __init__(self) -> None:
        self._redis: Optional[aioredis.Redis] = None

    # ------------------------------------------------------------------
    # Internationalisation
    # ------------------------------------------------------------------
    @staticmethod
    def normalize_lang(lang: Optional[str]) -> str:
        return lang if lang in SUPPORTED_LANGS else "fr"

    def _t(self, lang: str, key: str, **values: object) -> str:
        template = TEXTS[lang][key]
        return template.format(**values) if values else template

    # ------------------------------------------------------------------
    # Redis : historique et cache
    # ------------------------------------------------------------------
    async def _get_redis(self) -> Optional[aioredis.Redis]:
        if self._redis is None:
            try:
                client = aioredis.from_url(
                    settings.redis_url, decode_responses=True, socket_connect_timeout=2
                )
                await client.ping()
                self._redis = client
            except Exception as exc:  # Redis est optionnel
                logger.warning("Redis unavailable, history and cache disabled: %s", exc)
                self._redis = None
        return self._redis

    async def _get_cached(self, key: str) -> Optional[dict]:
        redis = await self._get_redis()
        if redis is None:
            return None
        try:
            raw = await redis.get(key)
            return json.loads(raw) if raw else None
        except Exception:
            return None

    async def _set_cached(self, key: str, payload: dict) -> None:
        redis = await self._get_redis()
        if redis is None:
            return
        try:
            await redis.set(key, json.dumps(payload), ex=settings.redis_cache_ttl)
        except Exception as exc:
            logger.debug("Cache write failed: %s", exc)

    async def _save_and_get_history(self, domain: str, current_score: int) -> list:
        """Sauvegarde le score courant et retourne l'historique récent."""
        redis = await self._get_redis()
        if redis is None:
            return []

        key = f"history:{domain}"
        now = datetime.now()
        entry = json.dumps({"date": now.strftime("%Y-%m"), "score": current_score})

        try:
            existing = await redis.lrange(key, 0, 11)
            await redis.lpush(key, entry)
            await redis.ltrim(key, 0, 11)
            await redis.expire(key, 400 * 24 * 3600)
        except Exception as exc:
            logger.warning("History write failed: %s", exc)
            return []

        history = []
        for raw in existing:
            try:
                history.append(json.loads(raw))
            except (json.JSONDecodeError, TypeError):
                continue

        result = [{"date": now.strftime("%Y-%m"), "score": current_score, "change": 0}]
        previous = current_score
        for item in history:
            result.append(
                {"date": item["date"], "score": item["score"], "change": item["score"] - previous}
            )
            previous = item["score"]
        return result

    # ------------------------------------------------------------------
    # Validation des cibles (anti-SSRF)
    # ------------------------------------------------------------------
    @staticmethod
    def _parse_target(target: str) -> tuple[str, str]:
        """Retourne (url complète, hostname) après normalisation."""
        value = (target or "").strip()
        if not value:
            raise InvalidTargetError("empty")

        if not value.startswith(("http://", "https://")):
            value = f"https://{value}"

        parsed = urlparse(value)
        hostname = (parsed.hostname or "").strip(".")
        if not hostname or "." not in hostname and hostname != "localhost":
            raise InvalidTargetError("invalid")
        if parsed.scheme not in ("http", "https"):
            raise InvalidTargetError("invalid")

        return value, hostname

    @staticmethod
    async def _resolve_host(hostname: str) -> str:
        """Classe l'hôte : public, private (refusé) ou unresolved."""
        try:
            literal = ipaddress.ip_address(hostname)
            return "private" if TrustAnalyzer._is_blocked_ip(literal) else "public"
        except ValueError:
            pass

        try:
            infos = await asyncio.to_thread(socket.getaddrinfo, hostname, None)
        except socket.gaierror:
            return "unresolved"

        for info in infos:
            try:
                ip = ipaddress.ip_address(info[4][0])
            except ValueError:
                continue
            if TrustAnalyzer._is_blocked_ip(ip):
                return "private"
        return "public"

    @staticmethod
    def _is_blocked_ip(ip: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
        return (
            ip.is_private
            or ip.is_loopback
            or ip.is_link_local
            or ip.is_reserved
            or ip.is_multicast
            or ip.is_unspecified
        )

    # ------------------------------------------------------------------
    # Récupération de page (une seule requête, redirections vérifiées)
    # ------------------------------------------------------------------
    async def _fetch_page(self, url: str, lang: str) -> Optional[httpx.Response]:
        current = url
        headers = {"User-Agent": USER_AGENT, "Accept": "text/html,application/xhtml+xml"}

        async with httpx.AsyncClient(
            timeout=httpx.Timeout(8.0), follow_redirects=False, headers=headers
        ) as client:
            for _ in range(MAX_REDIRECTS + 1):
                _, hostname = self._parse_target(current)
                status = await self._resolve_host(hostname)
                if status == "private":
                    raise InvalidTargetError(self._t(lang, "error_private"))
                if status == "unresolved":
                    return None

                try:
                    response = await client.get(current)
                except httpx.HTTPError as exc:
                    logger.info("Page fetch failed for %s: %s", current, exc)
                    return None

                if response.status_code in (301, 302, 303, 307, 308):
                    location = response.headers.get("location")
                    if not location:
                        return response
                    current = urljoin(current, location)
                    continue

                return response

        return None

    # ------------------------------------------------------------------
    # Analyse principale
    # ------------------------------------------------------------------
    async def analyze(self, target: str, lang: Optional[str] = "fr") -> dict:
        lang = self.normalize_lang(lang)

        if not (target or "").strip():
            raise InvalidTargetError(self._t(lang, "error_empty"))
        try:
            url, domain = self._parse_target(target)
        except InvalidTargetError:
            raise InvalidTargetError(self._t(lang, "error_invalid"))

        # Validation avant tout accès réseau : on ne doit jamais contacter une
        # adresse privée, locale ou réservée, même via les checks TLS/DNS.
        host_status = await self._resolve_host(domain)
        if host_status == "private":
            raise InvalidTargetError(self._t(lang, "error_private"))

        cache_key = f"analysis:{lang}:{domain}"
        cached = await self._get_cached(cache_key)
        if cached:
            return cached

        logger.info("Analyzing domain=%s lang=%s", domain, lang)

        # Les vérifications réseau sur le domaine tournent en parallèle de la
        # récupération de la page.
        domain_future = asyncio.gather(
            self.check_domain_age(domain, lang),
            self.check_tls(domain, lang),
            self.check_dns(domain, lang),
            self.check_domain_reputation(domain, lang),
            return_exceptions=True,
        )

        page = await self._fetch_page(url, lang)
        domain_results = await domain_future

        signals: list[dict] = []
        total_score = 0.0
        total_weight = 0.0

        def add_signal(signal_type: str, result: dict) -> None:
            nonlocal total_score, total_weight
            weight = self.WEIGHTS.get(signal_type, 0.10)
            score = float(result.get("score", 50))
            signals.append(
                {
                    "id": f"{signal_type}-{datetime.now().timestamp()}",
                    "name": result.get("name", SIGNAL_NAMES[lang].get(signal_type, signal_type)),
                    "description": result.get("description", ""),
                    "value": round(score, 1),
                    "weight": weight,
                    "category": result.get("category", "general"),
                    "source": result.get("source", "internal"),
                    "timestamp": datetime.now().isoformat() + "Z",
                }
            )
            total_score += score * weight
            total_weight += weight

        # --- Résultats issus du réseau (domaine) ---
        age_result, tls_result, dns_result, reputation_result = domain_results

        if isinstance(age_result, Exception):
            logger.warning("domain_age check failed: %s", age_result)
        else:
            add_signal("domain_age", age_result)

        if isinstance(tls_result, Exception):
            logger.warning("tls check failed: %s", tls_result)
        else:
            add_signal("https", tls_result["https"])
            add_signal("ssl", tls_result["ssl"])

        if isinstance(dns_result, Exception):
            logger.warning("dns check failed: %s", dns_result)
        else:
            add_signal("dns", dns_result)

        if isinstance(reputation_result, Exception):
            logger.warning("reputation check failed: %s", reputation_result)
        else:
            add_signal("reputation", reputation_result)

        # --- Résultats issus de la page déjà récupérée ---
        ai_probability = self.detect_ai_content(page)
        add_signal("headers", self.check_headers(page, lang))
        add_signal("content", self.check_content(page, lang))
        add_signal(
            "ai",
            {
                "score": 100 - ai_probability,
                "name": SIGNAL_NAMES[lang]["ai"],
                "description": self._t(lang, "ai_probability", value=ai_probability),
                "category": "content",
                "source": "Heuristic",
            },
        )

        final_score = int(total_score / total_weight) if total_weight else 50
        trust_level = self._get_trust_level(final_score)
        whois_meta = age_result.get("meta", {}) if isinstance(age_result, dict) else {}

        result = {
            "id": f"analysis-{domain}-{datetime.now().timestamp()}",
            "url": url,
            "domain": domain,
            "score": final_score,
            "trust_level": trust_level,
            "category": self._detect_category(url),
            "domain_age": whois_meta.get("domain_age", 0),
            "registration_date": whois_meta.get(
                "registration_date", self._t(lang, "unknown_registration")
            ),
            "last_updated": datetime.now().isoformat() + "Z",
            "owner": whois_meta.get("owner", self._t(lang, "unknown_owner")),
            "ai_generated_probability": ai_probability,
            "content_quality": self._signal_value(signals, "content", 70),
            "fact_check_overlap": self._estimate_fact_check_overlap(signals),
            "citation_quality": round(self._signal_value(signals, "content", 70) * 0.9),
            "signals": signals,
            "related_domains": [],
            "historical_scores": await self._save_and_get_history(domain, final_score),
            "analyzed_at": datetime.now().isoformat() + "Z",
            "confidence": self._calc_confidence(signals),
            "explanation": self._generate_explanation(lang, trust_level),
            "recommendations": self._generate_recommendations(lang, signals),
            "lang": lang,
        }

        await self._set_cached(cache_key, result)
        return result

    # ------------------------------------------------------------------
    # Signaux réseau
    # ------------------------------------------------------------------
    async def check_domain_age(self, domain: str, lang: str) -> dict:
        base = {
            "name": SIGNAL_NAMES[lang]["domain_age"],
            "category": "infrastructure",
            "source": "WHOIS",
        }
        try:
            record = await asyncio.wait_for(
                asyncio.to_thread(whois.query, domain), timeout=5
            )
        except Exception as exc:
            logger.warning("WHOIS lookup failed for %s: %s", domain, exc)
            return {
                **base,
                "score": 50,
                "description": self._t(lang, "whois_failed"),
                "meta": {
                    "domain_age": 0,
                    "registration_date": self._t(lang, "unknown_registration"),
                    "owner": self._t(lang, "unknown_owner"),
                },
            }

        if not record:
            return {
                **base,
                "score": 50,
                "description": self._t(lang, "whois_failed"),
                "meta": {
                    "domain_age": 0,
                    "registration_date": self._t(lang, "unknown_registration"),
                    "owner": self._t(lang, "unknown_owner"),
                },
            }

        creation = getattr(record, "creation_date", None) or getattr(record, "created", None)
        if isinstance(creation, list):
            creation = creation[0] if creation else None

        if not creation:
            return {
                **base,
                "score": 50,
                "description": self._t(lang, "whois_no_date"),
                "meta": {
                    "domain_age": 0,
                    "registration_date": self._t(lang, "unknown_registration"),
                    "owner": self._t(lang, "unknown_owner"),
                },
            }

        age_days = max(0, (datetime.now() - creation).days)
        if age_days > 3650:
            score = 95
        elif age_days > 1825:
            score = 85
        elif age_days > 730:
            score = 70
        elif age_days > 365:
            score = 55
        else:
            score = 30

        owner = self._t(lang, "unknown_owner")
        for attribute in ("org", "organization", "name", "registrar"):
            value = getattr(record, attribute, None)
            if value:
                owner = str(value)
                break

        return {
            **base,
            "score": score,
            "description": self._t(lang, "whois_age", days=age_days),
            "meta": {
                "domain_age": age_days,
                "registration_date": creation.strftime("%Y-%m-%d"),
                "owner": owner,
            },
        }

    async def check_tls(self, domain: str, lang: str) -> dict:
        """Vérifie HTTPS et la qualité du certificat en une seule connexion."""
        https_result = {
            "name": SIGNAL_NAMES[lang]["https"],
            "category": "security",
            "source": "SSL/TLS",
        }
        ssl_result = {
            "name": SIGNAL_NAMES[lang]["ssl"],
            "category": "security",
            "source": "SSL/TLS",
        }

        def handshake() -> dict:
            context = ssl.create_default_context()
            with socket.create_connection((domain, 443), timeout=5) as sock:
                with context.wrap_socket(sock, server_hostname=domain) as tls_sock:
                    return {
                        "has_cert": bool(tls_sock.getpeercert()),
                        "cipher": tls_sock.cipher(),
                        "version": tls_sock.version(),
                    }

        try:
            info = await asyncio.to_thread(handshake)
        except Exception as exc:
            logger.info("TLS handshake failed for %s: %s", domain, exc)
            return {
                "https": {**https_result, "score": 30, "description": self._t(lang, "https_failed")},
                "ssl": {**ssl_result, "score": 40, "description": self._t(lang, "ssl_failed")},
            }

        score = 70
        if info["version"] == "TLSv1.3":
            score += 15
        if info["cipher"] and "ECDHE" in str(info["cipher"]):
            score += 10

        cipher_name = info["cipher"][0] if info["cipher"] else "unknown"
        return {
            "https": {**https_result, "score": 100, "description": self._t(lang, "https_ok")},
            "ssl": {
                **ssl_result,
                "score": min(100, score),
                "description": self._t(lang, "ssl_ok", cipher=cipher_name),
            },
        }

    async def check_dns(self, domain: str, lang: str) -> dict:
        base = {
            "name": SIGNAL_NAMES[lang]["dns"],
            "category": "infrastructure",
            "source": "DNS",
        }

        try:
            addresses = await asyncio.to_thread(socket.getaddrinfo, domain, None)
            unique_ips = {info[4][0] for info in addresses}
        except socket.gaierror:
            return {**base, "score": 20, "description": self._t(lang, "dns_unresolved")}

        score = 55 + min(15, len(unique_ips) * 3)
        description = self._t(lang, "dns_resolved", count=len(unique_ips))

        if dns is not None:
            resolver = dns.asyncresolver.Resolver()
            resolver.timeout = 3
            resolver.lifetime = 3

            try:
                mx_records = await resolver.resolve(domain, "MX")
                score += 10
                description = self._t(lang, "dns_mx", count=len(mx_records))
            except Exception:
                pass

            try:
                await resolver.resolve(f"_dmarc.{domain}", "TXT")
                score += 15
                description = f"{description} · {self._t(lang, 'dns_dmarc')}"
            except Exception:
                pass

        return {**base, "score": min(100, score), "description": description}

    async def check_domain_reputation(self, domain: str, lang: str) -> dict:
        lowered = domain.lower()
        score = 60
        if any(trusted in lowered for trusted in TRUSTED_DOMAINS):
            score = 85

        return {
            "score": score,
            "name": SIGNAL_NAMES[lang]["reputation"],
            "description": self._t(lang, "reputation_done"),
            "category": "reputation",
            "source": "Internal Database",
        }

    # ------------------------------------------------------------------
    # Signaux issus de la page
    # ------------------------------------------------------------------
    def check_headers(self, page: Optional[httpx.Response], lang: str) -> dict:
        base = {
            "name": SIGNAL_NAMES[lang]["headers"],
            "category": "security",
            "source": "HTTP Headers",
        }
        if page is None:
            return {**base, "score": 50, "description": self._t(lang, "headers_failed")}

        present = {key.lower() for key in page.headers.keys()}
        found = sum(1 for header in SECURITY_HEADERS if header in present)
        score = min(100, 50 + found * 8)
        return {
            **base,
            "score": score,
            "description": self._t(lang, "headers_count", count=found),
        }

    def check_content(self, page: Optional[httpx.Response], lang: str) -> dict:
        base = {
            "name": SIGNAL_NAMES[lang]["content"],
            "category": "content",
            "source": "Content Analysis",
        }
        if page is None:
            return {**base, "score": 50, "description": self._t(lang, "content_basic")}

        text = page.text.lower()
        score = 70
        for indicator, points in (
            ("contact", 5),
            ("about", 5),
            ("privacy", 5),
            ("terms", 5),
            ("©", 3),
            ("last modified", 3),
        ):
            if indicator in text:
                score += points

        return {**base, "score": min(100, score), "description": self._t(lang, "content_done")}

    def detect_ai_content(self, page: Optional[httpx.Response]) -> int:
        """Heuristique de probabilité de contenu généré par IA (0-100)."""
        if page is None:
            return 15

        text = page.text.lower()
        ai_score = 10
        ai_score += sum(8 for phrase in AI_PHRASES if phrase in text)

        if len(text) < 1500:
            ai_score += 15
        if len({char for char in text if char in "!?;:"}) < 5:
            ai_score += 10

        return min(100, ai_score)

    # ------------------------------------------------------------------
    # Calculs
    # ------------------------------------------------------------------
    @staticmethod
    def _get_trust_level(score: int) -> str:
        if score >= 85:
            return "very_high"
        if score >= 70:
            return "high"
        if score >= 50:
            return "medium"
        if score >= 30:
            return "low"
        return "very_low"

    @staticmethod
    def _detect_category(url: str) -> str:
        domain = url.lower()
        categories = {
            "news": ("lemonde", "lefigaro", "mediapart", "afp", "reuters", "bbc", "cnn",
                     "guardian", "nytimes", "20minutes", "huffpost"),
            "government": (".gov", "gouv", "assemblee-nationale", "senat"),
            "educational": (".edu", "university", "universite", "school"),
            "blog": ("medium.com", "wordpress", "blogspot", "over-blog"),
            "social": ("twitter", "x.com", "facebook", "linkedin", "instagram", "tiktok"),
            "forum": ("forum", "reddit", "discourse"),
        }
        for category, keywords in categories.items():
            if any(keyword in domain for keyword in keywords):
                return category
        return "other"

    @staticmethod
    def _signal_value(signals: list, signal_type: str, default: int) -> int:
        for signal in signals:
            if signal["id"].startswith(f"{signal_type}-"):
                return int(signal["value"])
        return default

    def _estimate_fact_check_overlap(self, signals: list) -> int:
        """
        Estimation indirecte en attendant une base de fact-checks : combine la
        qualité du contenu et la réputation, les deux signaux les plus corrélés
        à une couverture vérifiée.
        """
        content = self._signal_value(signals, "content", 65)
        reputation = self._signal_value(signals, "reputation", 60)
        return int(content * 0.4 + reputation * 0.6)

    @staticmethod
    def _calc_confidence(signals: list) -> int:
        expected = len(TrustAnalyzer.WEIGHTS)
        return min(100, int(len(signals) / expected * 100))

    def _generate_explanation(self, lang: str, trust_level: str) -> str:
        return self._t(lang, f"explanation_{trust_level}")

    def _generate_recommendations(self, lang: str, signals: list) -> list[str]:
        recommendations = []
        mapping = {
            "security": "rec_security",
            "content": "rec_content",
            "infrastructure": "rec_infrastructure",
            "reputation": "rec_reputation",
        }

        for signal in signals:
            if signal["value"] >= 60:
                continue
            if signal["id"].startswith("ai-"):
                recommendations.append(self._t(lang, "rec_ai", name=signal["name"]))
                continue
            key = mapping.get(signal["category"])
            if key:
                recommendations.append(self._t(lang, key, name=signal["name"]))

        if not recommendations:
            recommendations.append(self._t(lang, "rec_ok"))

        return recommendations[:3]


# Instance globale de l'analyseur
analyzer = TrustAnalyzer()
