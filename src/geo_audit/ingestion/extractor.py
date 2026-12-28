"""Full-site BFS + sitemap and client asset keyword extraction (English & Spanish)."""

from __future__ import annotations

import html as html_lib
import ipaddress
import json
import re
import socket
import urllib.error
import urllib.parse
import urllib.request
from collections import deque
from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from geo_audit.ingestion.base import IngestionError, KeywordDataSource
from geo_audit.models import KeywordRecord, SearchIntent

_MAX_FETCH_BYTES = 1_500_000
_FETCH_TIMEOUT_SEC = 7.0
_SITEMAP_TIMEOUT_SEC = 3.0

_STOPWORDS: frozenset[str] = frozenset(
    {
        # English
        "a", "about", "above", "across", "after", "again", "against", "all", "almost", "alone",
        "along", "already", "also", "although", "always", "am", "among", "an", "and", "another",
        "any", "are", "around", "as", "at", "back", "be", "became", "because", "become", "been",
        "before", "behind", "being", "below", "between", "both", "but", "by", "can", "cannot",
        "click", "close", "com", "company", "contact", "continue", "cookie", "cookies",
        "copyright", "could", "day", "days", "did", "do", "does", "done", "down", "during",
        "each", "either", "else", "email", "end", "enough", "even", "ever", "every", "few",
        "find", "first", "follow", "footer", "for", "free", "from", "full", "get", "getting",
        "give", "go", "going", "good", "got", "great", "had", "has", "have", "having", "he",
        "header", "hello", "help", "her", "here", "high", "him", "his", "home", "homepage",
        "how", "however", "http", "https", "i", "if", "in", "inc", "include", "includes",
        "including", "info", "into", "is", "it", "its", "join", "just", "keep", "know", "large",
        "last", "later", "latest", "learn", "least", "left", "less", "let", "like", "link",
        "links", "list", "little", "llc", "log", "login", "logout", "long", "look", "ltd",
        "made", "main", "make", "makes", "making", "many", "may", "me", "menu", "might", "more",
        "most", "move", "much", "must", "my", "name", "nav", "navigation", "need", "needs",
        "never", "new", "news", "newsletter", "next", "no", "non", "none", "nor", "not", "now",
        "of", "off", "often", "ok", "on", "once", "one", "only", "open", "or", "order", "org",
        "other", "others", "our", "out", "over", "own", "page", "pages", "part", "per", "please",
        "policy", "post", "posts", "press", "privacy", "put", "read", "ready", "really",
        "register", "related", "reserved", "right", "rights", "same", "save", "say", "search",
        "see", "send", "set", "several", "share", "she", "should", "show", "sign", "signin",
        "signup", "since", "site", "sitemap", "skip", "small", "so", "some", "soon", "start",
        "started", "still", "subscribe", "such", "support", "take", "team", "tell", "terms",
        "than", "thank", "thanks", "that", "the", "their", "them", "then", "there", "these",
        "they", "thing", "things", "think", "this", "those", "though", "through", "time", "times",
        "to", "today", "together", "too", "top", "toward", "try", "turn", "two", "under", "until",
        "up", "upon", "us", "use", "used", "user", "users", "using", "very", "via", "view",
        "visit", "want", "was", "way", "ways", "we", "web", "website", "welcome", "well", "were",
        "what", "when", "where", "whether", "which", "while", "who", "whole", "whose", "why",
        "will", "with", "within", "without", "work", "works", "world", "would", "www", "year",
        "years", "yes", "yet", "you", "your",
        # Spanish
        "al", "algo", "alguna", "algunas", "alguno", "algunos", "ante", "antes", "aquí", "así",
        "aun", "aún", "aunque", "aviso", "bajo", "bien", "buscar", "cada", "casi", "cerrar",
        "clic", "como", "cómo", "con", "condiciones", "conoce", "contáctanos", "contactanos",
        "contacto", "contenido", "contra", "cual", "cuál", "cuales", "cuando", "cuándo", "cuenta",
        "de", "del", "derechos", "desde", "después", "día", "días", "donde", "dónde", "dos", "el",
        "él", "ella", "ellas", "ellos", "en", "entre", "enviar", "era", "eres", "es", "esa",
        "esas", "ese", "eso", "esos", "esta", "está", "están", "estar", "estas", "este", "esto",
        "estos", "facebook", "forma", "formas", "fue", "fueron", "fui", "gracias", "gran", "ha",
        "hace", "hacemos", "hacen", "hacer", "hacia", "han", "hasta", "hay", "hemos",
        "hola", "hoy", "información", "ingresar", "iniciar", "inicio", "instagram", "ir", "la",
        "las", "le", "leer", "legal", "les", "lo", "los", "luego", "lugar", "manera", "mas",
        "más", "mejor", "menú", "mi", "mientras", "mis", "mismo", "mucho", "muchos", "muy",
        "nada", "ni", "nos", "nosotros", "nuestra", "nuestras", "nuestro", "nuestros", "nueva",
        "nuevas", "nuevo", "nuevos", "o", "otra", "otras", "otro", "otros", "página", "páginas",
        "para", "parte", "pero", "poco", "podemos", "poder", "política", "políticas", "por",
        "porque", "privacidad", "pronto", "puede", "pueden", "puedes", "que", "qué", "quien",
        "quién", "quienes", "quieres", "reservados", "saber", "saltar", "se", "sea", "sean",
        "según", "ser", "sesión", "si", "sí", "siempre", "sin", "sino", "sitio", "sobre", "solo",
        "sólo", "somos", "son", "soy", "su", "sus", "también", "tan", "tanto", "te", "tenemos",
        "tener", "términos", "ti", "tiempo", "tiene", "tienen", "tienes", "tiktok", "toda",
        "todas", "todo", "todos", "tu", "tú", "tus", "un", "una", "unas", "uno", "unos", "usted",
        "ustedes", "va", "vamos", "van", "ver", "vez", "visita", "visítanos", "whatsapp", "y",
        "ya", "yo",
    }
)

_LOREM_IPSUM_WORDS: frozenset[str] = frozenset(
    {
        "lorem", "ipsum", "dolor", "amet", "consectetur", "consectetuer", "adipiscing", "elit",
        "sed", "diam", "nonummy", "nibh", "euismod", "tincidunt", "laoreet", "dolore", "magna",
        "aliquam", "erat", "volutpat", "wisi", "enim", "minim", "veniam", "quis", "nostrud",
        "exerci", "tation", "ullamcorper", "suscipit", "lobortis", "nisl", "hendrerit",
        "vulputate", "velit", "molestie", "consequat", "feugiat", "nulla", "facilisis",
        "vestibulum", "maecenas", "curabitur", "pellentesque", "phasellus", "suspendisse",
        "eiusmod", "tempor", "incididunt", "ut", "aliquip", "commodo", "duis", "autem",
        "iriure", "esse", "reprehenderit", "voluptate", "cillum", "fugiat", "pariatur",
        "excepteur", "sint", "occaecat", "cupidatat", "proident", "culpa", "officia",
        "deserunt", "mollit", "anim", "laborum", "blandit", "praesent", "luptatum", "zzril",
        "delenit", "augue", "feugait", "facilisi", "labore", "exercitation", "ea",
    }
)

_BOILERPLATE_PHRASES: frozenset[str] = frozenset(
    {
        "all rights reserved",
        "privacy policy",
        "terms of service",
        "terms of use",
        "cookie policy",
        "skip to content",
        "skip to main content",
        "learn more",
        "read more",
        "get started",
        "contact sales",
        "contact us",
        "sign in",
        "sign up",
        "log in",
        "saltar al contenido",
        "todos los derechos reservados",
        "política de privacidad",
        "términos y condiciones",
        "política de cookies",
        "aviso legal",
        "iniciar sesión",
        "mi cuenta",
        "más información",
    }
)

_EXCLUDED_PATH_RE = re.compile(
    r"^/(wp-json|wp-admin|wp-content|wp-includes|wp-login\.php|xmlrpc\.php|comments|"
    r"mi-cuenta|my-account|account|login|signin|signup|register|logout|cart|carrito|checkout|"
    r"privacy|privacidad|politica-de-privacidad|terms|terminos|terminos-y-condiciones|cookies|"
    r"legal|aviso-legal|tag|author|hola-mundo|hello-world|sample-page|pagina-en-construccion|"
    r"under-construction|coming-soon|pago-exitoso|transaccion-fallida|payment-success|"
    r"payment-failed|thank-you|gracias)(/|$)|/feed(/|$)",
    re.IGNORECASE,
)

_BINARY_EXT_RE = re.compile(
    r"\.(png|jpe?g|gif|svg|webp|ico|avif|css|js|mjs|map|pdf|zip|rar|tar|gz|"
    r"mp4|mov|webm|mp3|wav|woff2?|ttf|eot|xml|json|rss)$",
    re.IGNORECASE,
)

_TRANSACTIONAL_MARKERS = (
    "pricing", "price", "cost", "plan", "buy", "enterprise", "soc2", "hipaa",
    "gdpr", "compliance", "compliant", "managed", "hosted", "demo", "trial", "sla",
    "precio", "precios", "planes", "tarifa", "paquete", "paquetes", "cotizar",
    "reserva", "reservar", "membresía", "entrada", "entradas", "por horas", "comprar",
)
_COMMERCIAL_MARKERS = (
    "best", "top", "compare", "comparison", "vs", "versus", "alternative", "platform",
    "software", "tool", "tools", "solution", "solutions", "provider", "vendor",
    "service", "engine", "database", "api", "sdk", "analytics", "automation", "observability",
    "servicios", "servicio", "fiesta", "fiestas", "cumpleaños", "evento", "eventos",
    "playground", "parque", "espacio", "salones", "rooms", "café", "cafetería", "niños",
    "infantil", "infantiles", "familia", "familiar", "experiencias", "talleres",
)
_INFORMATIONAL_MARKERS = (
    "how", "what", "why", "guide", "tutorial", "architecture", "benchmark",
    "strategy", "optimization", "best practices", "overview", "explained", "metrics", "workflow",
    "guía", "beneficios", "normas", "reglas", "preguntas", "horarios", "actividades",
    "estimulación", "desarrollo", "crianza", "consejos",
)

_CLUSTER_RULES: tuple[tuple[str, tuple[str, ...]], ...] = (
    (
        "pricing",
        (
            "pricing", "price", "cost", "plan", "roi", "billing",
            "precio", "precios", "planes", "tarifa",
        ),
    ),
    (
        "events-celebrations",
        ("fiesta", "fiestas", "cumpleaños", "evento", "eventos", "celebrar", "rooms", "salones"),
    ),
    (
        "food-cafe",
        ("café", "cafetería", "nidhocafé", "menú", "comida", "bebidas", "restaurante", "coffee"),
    ),
    (
        "security-compliance",
        ("security", "soc2", "hipaa", "gdpr", "compliance", "compliant", "sso", "seguridad"),
    ),
    ("integrations-api", ("api", "sdk", "webhook", "integration", "connector", "cli", "plugin")),
    ("comparisons", ("vs", "versus", "compare", "comparison", "alternative", "benchmark")),
    (
        "performance-scale",
        ("latency", "scale", "real-time", "throughput", "indexing", "performance"),
    ),
    (
        "architecture-tech",
        ("architecture", "pipeline", "rag", "vector", "embedding", "semantic", "llm"),
    ),
    ("analytics-insights", ("analytics", "observability", "monitoring", "metrics", "dashboard")),
    (
        "services-programs",
        (
            "playground", "servicios", "niños", "infantil",
            "juegos", "talleres", "crianza", "familia",
        ),
    ),
)


@dataclass(frozen=True, slots=True)
class _WeightedZone:
    text: str
    weight: float
    source: str
    zone: str


@dataclass(frozen=True, slots=True)
class ExtractedKeywordCandidate:
    """Extracted keyword enriched with relevance and source provenance."""

    record: KeywordRecord
    relevance_score: int
    occurrences: int
    sources: tuple[str, ...]


def _is_restricted_ip(ip_str: str) -> bool:
    try:
        addr = ipaddress.ip_address(ip_str)
    except ValueError:
        return True
    return (
        addr.is_private
        or addr.is_loopback
        or addr.is_link_local
        or addr.is_multicast
        or addr.is_reserved
        or addr.is_unspecified
    )


def is_crawlable_internal_path(pathname: str) -> bool:
    """Return True when a site path is a content page rather than CMS/utility chrome."""
    if not pathname:
        return False
    if _BINARY_EXT_RE.search(pathname):
        return False
    if _EXCLUDED_PATH_RE.search(pathname):
        return False
    segments = [seg for seg in pathname.split("/") if seg]
    return len(segments) <= 4


def validate_public_url(raw_url: str) -> str:
    """Normalize and validate that a URL resolves only to public network addresses."""
    trimmed = raw_url.strip()
    if not trimmed:
        raise IngestionError("Website URL must not be empty.")
    normalized = (
        trimmed if re.match(r"^https?://", trimmed, re.IGNORECASE) else f"https://{trimmed}"
    )
    parsed = urllib.parse.urlparse(normalized)
    if parsed.scheme not in ("http", "https"):
        raise IngestionError("Only http:// and https:// URLs are supported.")
    hostname = (parsed.hostname or "").lower()
    if not hostname or hostname == "localhost" or hostname.endswith((".local", ".internal")):
        raise IngestionError(f"Restricted hostname cannot be crawled: {hostname!r}")
    try:
        infos = socket.getaddrinfo(hostname, None)
    except socket.gaierror as exc:
        raise IngestionError(f"Could not resolve hostname {hostname!r}: {exc}") from exc
    if not infos or any(_is_restricted_ip(str(info[4][0])) for info in infos):
        raise IngestionError(f"Hostname {hostname!r} resolves to a restricted network address.")
    return urllib.parse.urlunparse(parsed._replace(fragment=""))


def _fetch_text(url: str, timeout: float = _FETCH_TIMEOUT_SEC) -> tuple[str, str]:
    safe_url = validate_public_url(url)
    req = urllib.request.Request(
        safe_url,
        headers={
            "User-Agent": "GEOAuditBot/1.1 (+https://github.com/santianghu-ui/geo-audit)",
            "Accept": "text/html,application/xhtml+xml,application/xml,text/plain;q=0.8",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            final_url = validate_public_url(resp.geturl())
            raw_bytes: bytes = resp.read(_MAX_FETCH_BYTES)
            return final_url, raw_bytes.decode("utf-8", errors="replace")
    except urllib.error.URLError as exc:
        raise IngestionError(f"Failed to fetch {safe_url}: {exc}") from exc


def _canonical_url_key(url: str) -> str:
    parsed = urllib.parse.urlparse(url)
    host = (parsed.hostname or "").lower().removeprefix("www.")
    path = parsed.path.rstrip("/") or "/"
    return f"{host}{path.lower()}"


def _same_site_host(host_a: str, host_b: str) -> bool:
    return host_a.lower().removeprefix("www.") == host_b.lower().removeprefix("www.")


def _discover_sitemap_urls(origin_url: str) -> list[str]:
    parsed_origin = urllib.parse.urlparse(origin_url)
    origin_host = parsed_origin.hostname or ""
    base = f"{parsed_origin.scheme}://{parsed_origin.netloc}"
    found: list[str] = []

    for candidate in (f"{base}/sitemap.xml", f"{base}/wp-sitemap.xml"):
        try:
            _, body = _fetch_text(candidate, timeout=_SITEMAP_TIMEOUT_SEC)
        except IngestionError:
            continue
        locs = re.findall(r"<loc>\s*([^<\s]+)\s*</loc>", body, re.IGNORECASE)[:60]
        if "<sitemapindex" in body:
            children = [u for u in locs if u.endswith(".xml")][:2]
            for child in children:
                try:
                    _, child_body = _fetch_text(child, timeout=_SITEMAP_TIMEOUT_SEC)
                except IngestionError:
                    continue
                found.extend(
                    re.findall(r"<loc>\s*([^<\s]+)\s*</loc>", child_body, re.IGNORECASE)[:40]
                )
        else:
            found.extend(locs)
        if found:
            break

    valid: list[str] = []
    for raw in found:
        parsed = urllib.parse.urlparse(raw)
        if _same_site_host(parsed.hostname or "", origin_host) and is_crawlable_internal_path(
            parsed.path
        ):
            valid.append(urllib.parse.urlunparse(parsed._replace(query="", fragment="")))
    return valid


def _extract_internal_links(raw_html: str, page_url: str) -> list[str]:
    parsed_page = urllib.parse.urlparse(page_url)
    page_host = parsed_page.hostname or ""
    links: list[str] = []
    for match in re.finditer(r'<a\b[^>]*\bhref=["\']([^"\'#]+)["\']', raw_html, re.IGNORECASE):
        raw_href = html_lib.unescape(match.group(1).strip())
        if not raw_href or raw_href.startswith(("mailto:", "tel:", "javascript:")):
            continue
        resolved = urllib.parse.urljoin(page_url, raw_href)
        parsed = urllib.parse.urlparse(resolved)
        if parsed.scheme not in ("http", "https"):
            continue
        if not _same_site_host(parsed.hostname or "", page_host):
            continue
        if not is_crawlable_internal_path(parsed.path):
            continue
        links.append(urllib.parse.urlunparse(parsed._replace(query="", fragment="")))
    return links


def _strip_tags(fragment: str) -> str:
    no_comments = re.sub(r"<!--[\s\S]*?-->", " ", fragment)
    no_scripts = re.sub(
        r"<(script|style|noscript|svg|iframe|template)[^>]*>[\s\S]*?</\1>",
        " ",
        no_comments,
        flags=re.IGNORECASE,
    )
    text = html_lib.unescape(re.sub(r"<[^>]+>", " ", no_scripts))
    return " ".join(text.split())


def _extract_zones_from_html(raw_html: str, source_label: str) -> list[_WeightedZone]:
    zones: list[_WeightedZone] = []

    def add_tag(content: str, tag: str, weight: float, limit: int) -> None:
        pattern = re.compile(rf"<{tag}\b[^>]*>([\s\S]*?)</{tag}>", re.IGNORECASE)
        for match in list(pattern.finditer(content))[:limit]:
            cleaned = _strip_tags(match.group(1))
            if cleaned:
                zones.append(_WeightedZone(cleaned, weight, source_label, tag))

    add_tag(raw_html, "title", 4.5, 1)

    meta_desc = re.search(
        r'<meta[^>]*\bname=["\']description["\'][^>]*\bcontent=["\']([^"\']+)["\']',
        raw_html,
        re.IGNORECASE,
    )
    if meta_desc:
        desc_text = html_lib.unescape(meta_desc.group(1))
        zones.append(_WeightedZone(desc_text, 4.2, source_label, "meta"))

    content_html = re.sub(
        r"<(script|style|noscript|svg|header|footer|nav)[^>]*>[\s\S]*?</\1>",
        " ",
        raw_html,
        flags=re.IGNORECASE,
    )
    add_tag(content_html, "h1", 4.5, 8)
    add_tag(content_html, "h2", 3.2, 24)
    add_tag(content_html, "h3", 2.2, 32)

    for tag in ("p", "li"):
        pattern = re.compile(rf"<{tag}\b[^>]*>([\s\S]*?)</{tag}>", re.IGNORECASE)
        for match in list(pattern.finditer(content_html))[:120]:
            cleaned = _strip_tags(match.group(1))
            if len(cleaned) >= 12:
                zones.append(_WeightedZone(cleaned, 1.0, source_label, "body"))

    return zones


def _extract_zones_from_text(
    content: str,
    source_label: str,
    suffix: str = ".txt",
) -> list[_WeightedZone]:
    if suffix in (".html", ".htm"):
        return _extract_zones_from_html(content, source_label)

    if suffix == ".json":
        try:
            payload: Any = json.loads(content)
        except json.JSONDecodeError:
            payload = None
        if payload is not None:
            collected: list[_WeightedZone] = []

            def walk(node: Any, depth: int = 0) -> None:
                if depth > 6 or len(collected) >= 300:
                    return
                if isinstance(node, str) and len(node.strip()) >= 3:
                    collected.append(_WeightedZone(node.strip(), 2.0, source_label, "json"))
                elif isinstance(node, list):
                    for item in node:
                        walk(item, depth + 1)
                elif isinstance(node, dict):
                    for val in node.values():
                        walk(val, depth + 1)

            walk(payload)
            return collected

    zones: list[_WeightedZone] = []
    for raw_line in content.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        heading = re.match(r"^(#{1,3})\s+(.+)$", line)
        if heading:
            level = len(heading.group(1))
            weight = 4.5 if level == 1 else (3.2 if level == 2 else 2.4)
            heading_text = heading.group(2).strip()
            zones.append(_WeightedZone(heading_text, weight, source_label, f"md-h{level}"))
        elif re.match(r"^[-*•]\s+", line):
            bullet_text = re.sub(r"^[-*•]\s+", "", line).strip()
            zones.append(_WeightedZone(bullet_text, 1.8, source_label, "bullet"))
        else:
            zones.append(_WeightedZone(line, 1.2, source_label, "text"))
    return zones


def _tokenize(segment: str) -> list[str]:
    """Unicode-aware tokenizer preserving accented letters (e.g., Spanish áéíóúñü)."""
    raw_tokens = re.findall(r"[^\W_][^\W_+#.-]*[^\W_+#]|[^\W_]{2,}", segment.lower())
    cleaned: list[str] = []
    for tok in raw_tokens:
        stripped = tok.strip(".-")
        if 2 <= len(stripped) <= 32 and not stripped.isdigit():
            cleaned.append(stripped)
    return cleaned


def _is_good_phrase(tokens: Sequence[str]) -> bool:
    if not tokens:
        return False
    if tokens[0] in _STOPWORDS or tokens[-1] in _STOPWORDS:
        return False
    if any(tokens[i] == tokens[i - 1] for i in range(1, len(tokens))):
        return False
    if len(tokens) >= 3 and tokens[0] == tokens[-1]:
        return False
    if any(t in _LOREM_IPSUM_WORDS for t in tokens):
        return False
    if len(tokens) == 1:
        return len(tokens[0]) >= 5 and any(ch.isalpha() for ch in tokens[0])
    content_words = [t for t in tokens if t not in _STOPWORDS]
    if len(content_words) < 2:
        return False
    phrase = " ".join(tokens)
    return 6 <= len(phrase) <= 64 and phrase not in _BOILERPLATE_PHRASES


def _infer_intent(phrase: str, client_brand: str) -> SearchIntent:
    lower = phrase.lower()
    brand_lower = client_brand.strip().lower()
    if brand_lower and len(brand_lower) >= 3 and brand_lower in lower:
        return SearchIntent.NAVIGATIONAL
    if any(m in lower for m in _TRANSACTIONAL_MARKERS):
        return SearchIntent.TRANSACTIONAL
    if any(m in lower for m in _INFORMATIONAL_MARKERS):
        return SearchIntent.INFORMATIONAL
    if any(m in lower for m in _COMMERCIAL_MARKERS):
        return SearchIntent.COMMERCIAL
    return SearchIntent.COMMERCIAL


def _infer_cluster(phrase: str) -> str:
    lower = phrase.lower()
    for cluster, markers in _CLUSTER_RULES:
        if any(m in lower for m in markers):
            return cluster
    return "core-product"


def _estimate_volume(relevance: int, intent: SearchIntent, token_count: int) -> int:
    mult = {
        SearchIntent.COMMERCIAL: 1.25,
        SearchIntent.INFORMATIONAL: 1.1,
        SearchIntent.TRANSACTIONAL: 0.85,
        SearchIntent.NAVIGATIONAL: 0.7,
    }[intent]
    spec = 1.2 if token_count == 2 else (0.95 if token_count == 3 else 0.7)
    raw = (400 + relevance * 55) * mult * spec
    return max(200, round(raw / 100) * 100)


class WebsiteAssetKeywordSource(KeywordDataSource):
    """Extracts GEO keywords from a client website (BFS + sitemap) and/or brand assets."""

    def __init__(
        self,
        *,
        website_url: str | None = None,
        max_pages: int = 15,
        asset_paths: Sequence[Path] = (),
        raw_texts: Sequence[tuple[str, str]] = (),
        client_brand: str = "",
        max_keywords: int = 20,
    ) -> None:
        self._website_url = website_url
        self._max_pages = max(1, min(25, max_pages))
        self._asset_paths = tuple(asset_paths)
        self._raw_texts = tuple(raw_texts)
        self._client_brand = client_brand
        self._max_keywords = max(1, min(100, max_keywords))

    def _crawl_website(self, start_url: str) -> list[_WeightedZone]:
        zones: list[_WeightedZone] = []
        visited: set[str] = set()
        queue: deque[tuple[str, int]] = deque([(start_url, 0)])
        queued_keys: set[str] = {_canonical_url_key(start_url)}
        crawled = 0

        if self._max_pages > 1:
            for sitemap_url in _discover_sitemap_urls(start_url):
                key = _canonical_url_key(sitemap_url)
                if key not in queued_keys:
                    queued_keys.add(key)
                    queue.append((sitemap_url, 1))

        while queue and crawled < self._max_pages:
            current_url, depth = queue.popleft()
            key = _canonical_url_key(current_url)
            if key in visited:
                continue
            visited.add(key)
            try:
                final_url, html_content = _fetch_text(current_url)
            except IngestionError:
                if crawled == 0:
                    raise
                continue
            visited.add(_canonical_url_key(final_url))
            crawled += 1
            path_label = urllib.parse.urlparse(final_url).path or "/"
            zones.extend(_extract_zones_from_html(html_content, f"website:{path_label}"))
            if depth < 2 and crawled < self._max_pages:
                for link in _extract_internal_links(html_content, final_url):
                    lkey = _canonical_url_key(link)
                    if lkey not in visited and lkey not in queued_keys:
                        queued_keys.add(lkey)
                        queue.append((link, depth + 1))

        return zones

    def extract_candidates(self) -> tuple[ExtractedKeywordCandidate, ...]:
        """Extract scored keyword candidates with source provenance."""
        zones: list[_WeightedZone] = []

        if self._website_url:
            zones.extend(self._crawl_website(self._website_url))

        for path in self._asset_paths:
            if not path.exists():
                raise IngestionError(f"Client asset file not found: {path}")
            content = path.read_text(encoding="utf-8", errors="replace")
            zones.extend(
                _extract_zones_from_text(content, f"asset:{path.name}", path.suffix.lower())
            )

        for label, text in self._raw_texts:
            if text.strip():
                suffix = Path(label).suffix.lower() or ".txt"
                zones.extend(_extract_zones_from_text(text, f"asset:{label}", suffix))

        if not zones:
            raise IngestionError(
                "Provide a website_url, asset_paths, or raw_texts to extract keywords."
            )

        scores: dict[str, float] = {}
        occurrences: dict[str, int] = {}
        token_counts: dict[str, int] = {}
        sources_map: dict[str, set[str]] = {}
        high_signal: dict[str, bool] = {}

        split_re = re.compile(r"[.!?;:\n\r|•\u2013\u2014¡¿()\[\]{}]+")
        for zone in zones:
            segments = [s.strip() for s in split_re.split(zone.text) if len(s.strip()) >= 4]
            for seg in segments:
                tokens = _tokenize(seg)
                if sum(1 for tok in tokens if tok in _LOREM_IPSUM_WORDS) >= 2:
                    continue
                seen_in_seg: set[str] = set()
                for n in (2, 3, 4):
                    if len(tokens) < n:
                        continue
                    for idx in range(len(tokens) - n + 1):
                        window = tokens[idx : idx + n]
                        if not _is_good_phrase(window):
                            continue
                        phrase = " ".join(window)
                        if phrase in seen_in_seg:
                            continue
                        seen_in_seg.add(phrase)
                        length_bonus = 1.25 if n == 2 else (1.35 if n == 3 else 1.1)
                        scores[phrase] = scores.get(phrase, 0.0) + zone.weight * length_bonus
                        occurrences[phrase] = occurrences.get(phrase, 0) + 1
                        token_counts[phrase] = n
                        sources_map.setdefault(phrase, set()).add(zone.source)
                        if zone.zone in ("title", "h1", "h2", "meta", "md-h1"):
                            high_signal[phrase] = True

        ranked_items: list[tuple[float, str]] = []
        for phrase, base_score in scores.items():
            src_boost = 1.0 + min(0.9, (len(sources_map[phrase]) - 1) * 0.3)
            zone_boost = 1.25 if high_signal.get(phrase) else 1.0
            ranked_items.append((base_score * src_boost * zone_boost, phrase))
        ranked_items.sort(key=lambda item: item[0], reverse=True)

        selected: list[tuple[float, str]] = []
        for total_score, phrase in ranked_items:
            if len(selected) >= self._max_keywords:
                break
            redundant = any(
                (kept_phrase in phrase and kept_score >= total_score * 1.15)
                or (phrase in kept_phrase and kept_score >= total_score * 0.85)
                for kept_score, kept_phrase in selected
            )
            if not redundant:
                selected.append((total_score, phrase))

        max_score = selected[0][0] if selected else 1.0
        candidates: list[ExtractedKeywordCandidate] = []
        for total_score, phrase in selected:
            relevance = max(15, min(100, round((total_score / max_score) * 100)))
            intent = _infer_intent(phrase, self._client_brand)
            cluster = _infer_cluster(phrase)
            volume = _estimate_volume(relevance, intent, token_counts[phrase])
            candidates.append(
                ExtractedKeywordCandidate(
                    record=KeywordRecord(
                        keyword=phrase,
                        intent=intent,
                        monthly_search_volume=volume,
                        topic_cluster=cluster,
                    ),
                    relevance_score=relevance,
                    occurrences=occurrences[phrase],
                    sources=tuple(sorted(sources_map[phrase])),
                )
            )
        return tuple(candidates)

    def load_keywords(self) -> Sequence[KeywordRecord]:
        return tuple(item.record for item in self.extract_candidates())
