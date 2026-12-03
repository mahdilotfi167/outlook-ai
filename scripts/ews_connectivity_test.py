#!/usr/bin/env python3
"""Read-only connectivity test for Microsoft Exchange Web Services (EWS).

Designed for the on-premises Exchange Server at email.bluteam.ir, but works
against any Exchange server that exposes EWS.

Safety:
  * Read-only by default.
  * Never sends, replies, forwards or deletes user mail.
  * `--allow-write` creates and deletes ONLY its own test drafts and folder.
  * Stops immediately after the first 401 to avoid locking the account.
  * Credentials come from the environment or stdin, never from argv.

Usage:
  uv run python scripts/ews_connectivity_test.py --preflight-only
  uv run python scripts/ews_connectivity_test.py
  uv run python scripts/ews_connectivity_test.py --allow-write
"""

from __future__ import annotations

import argparse
import getpass
import ipaddress
import json
import os
import re
import secrets
import socket
import ssl
import sys
import time
import traceback
from collections import Counter
from collections.abc import Callable
from dataclasses import asdict, dataclass, field
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

try:
    import requests
    import urllib3
except ImportError:  # pragma: no cover - dependency error path
    print("ERROR: missing dependencies. Run: uv sync", file=sys.stderr)
    raise SystemExit(2)

try:
    from exchangelib import (
        BASIC,
        DELEGATE,
        DIGEST,
        GSSAPI,
        IMPERSONATION,
        NTLM,
        SSPI,
        Account,
        Build,
        CalendarItem,
        Configuration,
        Credentials,
        Folder,
        Mailbox,
        Message,
        NoVerifyHTTPAdapter,
        Version,
    )
    from exchangelib.errors import (
        ErrorAccessDenied,
        ErrorFolderNotFound,
        ErrorImpersonateUserDenied,
        ErrorInvalidOperation,
        ErrorItemNotFound,
        ErrorNonExistentMailbox,
        ErrorServerBusy,
        RateLimitError,
        UnauthorizedError,
    )
    from exchangelib.protocol import BaseProtocol
except ImportError:  # pragma: no cover - dependency error path
    print("ERROR: exchangelib is not installed. Run: uv sync", file=sys.stderr)
    raise SystemExit(2)

TOOL_VERSION = "0.1.0"
DEFAULT_SERVER = "email.bluteam.ir"
USER_AGENT = f"outlook-ai-ews-connectivity-test/{TOOL_VERSION}"

AUTH_CHOICES = ("ntlm", "kerberos", "sspi", "basic", "digest")
AUTH_CONST = {
    "ntlm": NTLM,
    "kerberos": GSSAPI,
    "sspi": SSPI,
    "basic": BASIC,
    "digest": DIGEST,
}
AUTH_LABEL = {
    "ntlm": "NTLM",
    "kerberos": "Kerberos (GSSAPI)",
    "sspi": "Negotiate (SSPI, Windows)",
    "basic": "Basic",
    "digest": "Digest",
}

COLORS = {
    "PASS": "\033[32m",
    "WARN": "\033[33m",
    "FAIL": "\033[31m",
    "SKIP": "\033[2m",
}
RESET = "\033[0m"

# Passwords are registered here so error text can be scrubbed before printing.
_SECRETS: list[str] = []


class ConfigError(Exception):
    """Invalid invocation or missing configuration."""


class CheckSkipped(Exception):
    """A check is not applicable."""


class CheckWarned(Exception):
    """A check completed with a warning."""


class AuthAbort(Exception):
    """Authentication failed; stop all further authenticated checks."""


@dataclass
class Check:
    name: str
    status: str
    detail: str = ""
    ms: int | None = None
    critical: bool = False


@dataclass
class Reporter:
    color: bool = False
    verbose: bool = False
    checks: list[Check] = field(default_factory=list)

    def add(
        self,
        name: str,
        status: str,
        detail: str = "",
        ms: int | None = None,
        critical: bool = False,
    ) -> Check:
        check = Check(name=name, status=status, detail=detail, ms=ms, critical=critical)
        self.checks.append(check)
        tag = f"{status:<4}"
        if self.color and status in COLORS:
            tag = f"{COLORS[status]}{tag}{RESET}"
        line = f"{tag} {name}"
        if detail:
            line += f" — {detail}"
        if ms is not None:
            line += f" ({ms} ms)"
        print(line, flush=True)
        return check

    def skip(self, name: str, reason: str) -> None:
        self.add(name, "SKIP", reason)

    @property
    def counts(self) -> Counter:
        return Counter(c.status for c in self.checks)

    def failed_critical(self) -> list[Check]:
        return [c for c in self.checks if c.critical and c.status == "FAIL"]


def scrub(text: str) -> str:
    for secret in _SECRETS:
        if secret:
            text = text.replace(secret, "***")
    return text


def one_line(text: str, limit: int = 400) -> str:
    text = scrub(" ".join(str(text).split()))
    return text if len(text) <= limit else text[: limit - 1] + "…"


def printable_text(text: str, limit: int = 80) -> str:
    """Strip control characters from untrusted text before displaying it."""
    cleaned = "".join(char for char in str(text) if char.isprintable())
    return cleaned[:limit]


def same_instant(left: Any, right: Any) -> bool:
    """Compare datetimes by instant, not by their formatted timezone string."""
    try:
        return int(left.timestamp()) == int(right.timestamp())
    except Exception:  # noqa: BLE001 - date-only values have no timestamp
        return str(left) == str(right)


def describe_error(exc: Exception) -> str:
    """Human-readable, actionable error without leaking secrets."""
    message = one_line(str(exc), 240)
    if isinstance(exc, UnauthorizedError):
        return (
            "401 Unauthorized. Check username format (DOMAIN\\user or UPN), password, domain, "
            "and whether EWS is enabled for this mailbox. Not retried (lockout guard)."
        )
    if isinstance(exc, ErrorNonExistentMailbox):
        return "Mailbox not found. Check EWS_EMAIL and the mailbox address."
    if isinstance(exc, ErrorImpersonateUserDenied):
        return (
            "Impersonation denied. The account needs the ApplicationImpersonation management role "
            "and an EWS policy that allows impersonation."
        )
    if isinstance(exc, ErrorAccessDenied):
        return f"Access denied (permissions or EWS policy). {message}"
    if isinstance(exc, RateLimitError):
        wait = getattr(exc, "wait", None)
        return f"Exchange throttled the request; wait {wait or 'a few minutes'} and retry. {message}"
    if isinstance(exc, ErrorServerBusy):
        backoff = getattr(exc, "back_off", None)
        return f"Exchange is busy; requested back-off {backoff or 'unknown'} seconds. Retry later."
    if isinstance(exc, ErrorItemNotFound):
        return "Item not found (it may have moved or been deleted)."
    if isinstance(exc, ErrorFolderNotFound):
        return "Folder not found."
    if isinstance(exc, ErrorInvalidOperation):
        return f"Exchange rejected the operation. {message}"
    if isinstance(exc, requests.exceptions.SSLError):
        return (
            "TLS verification failed. Confirm the certificate chain and CA trust. "
            "Use --insecure only for local diagnosis, never in production."
        )
    if isinstance(exc, requests.exceptions.ConnectionError):
        return (
            "Connection failed. Confirm you are on the internal network/VPN and that the host "
            "and port are reachable."
        )
    if isinstance(exc, requests.exceptions.Timeout):
        return "Request timed out. The server may be slow, throttling, or unreachable."
    if isinstance(exc, ssl.SSLCertVerificationError):
        return f"TLS certificate verification failed: {message}"
    if isinstance(exc, (socket.timeout, TimeoutError)):
        return "Network operation timed out."
    name = type(exc).__name__
    return f"{name}: {message}" if message else name


def timed_call(fn: Callable[[], Any]) -> tuple[Any, int]:
    started = time.perf_counter()
    result = fn()
    return result, int((time.perf_counter() - started) * 1000)


def run_check(
    reporter: Reporter,
    name: str,
    fn: Callable[[], Any],
    *,
    critical: bool = False,
) -> str:
    """Run one check, print a row, and return its status.

    Functions may return a plain detail string or a (status, detail) tuple.
    Authentication errors are recorded and re-raised as AuthAbort so that the
    caller can stop before causing repeated failed logins.
    """
    started = time.perf_counter()
    try:
        result = fn()
        if isinstance(result, tuple):
            status, detail = result
        else:
            status, detail = "PASS", str(result or "")
    except CheckSkipped as exc:
        status, detail = "SKIP", str(exc)
    except CheckWarned as exc:
        status, detail = "WARN", str(exc)
    except UnauthorizedError as exc:
        ms = int((time.perf_counter() - started) * 1000)
        reporter.add(name, "FAIL", describe_error(exc), ms, critical)
        raise AuthAbort("authentication failed") from exc
    except ErrorNonExistentMailbox as exc:
        ms = int((time.perf_counter() - started) * 1000)
        reporter.add(name, "FAIL", describe_error(exc), ms, critical)
        raise AuthAbort("mailbox not found") from exc
    except Exception as exc:  # noqa: BLE001 - each check reports its own failure
        status, detail = "FAIL", describe_error(exc)
    ms = int((time.perf_counter() - started) * 1000)
    reporter.add(name, status, detail, ms, critical)
    return status


# ---------------------------------------------------------------------------
# Identity helpers
# ---------------------------------------------------------------------------


def mask_email(address: str) -> str:
    local, _, domain = address.partition("@")
    if not domain:
        return f"{address[:2]}***"
    return f"{local[:2]}***@{domain}"


def mask_username(username: str) -> str:
    if "\\" in username:
        domain, user = username.split("\\", 1)
        return f"{domain}\\{user[:2]}***"
    if "@" in username:
        return mask_email(username)
    return f"{username[:2]}***"


def load_env_file(path: Path) -> bool:
    """Load KEY=VALUE lines from a local .env without shell evaluation.

    Existing environment variables win. Values are taken literally (no variable
    expansion), so passwords containing $, #, spaces or backslashes survive.
    """
    if not path.is_file():
        return False
    try:
        content = path.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return False
    for raw in content.splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        if line.startswith("export "):
            line = line[7:].lstrip()
        key, value = line.split("=", 1)
        key, value = key.strip(), value.strip()
        if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", key):
            continue
        if len(value) >= 2 and value[0] == value[-1] and value[0] in ('"', "'"):
            value = value[1:-1]
        os.environ.setdefault(key, value)
    return True


def normalize_ews_url(server: str, explicit_url: str | None) -> str:
    if explicit_url:
        url = explicit_url.strip()
    else:
        value = server.strip().rstrip("/")
        if value.lower().startswith("http://"):
            raise ConfigError("EWS requires HTTPS. Use https:// or just the hostname.")
        if "://" in value:
            value = value.split("://", 1)[1]
        value = value.split("/", 1)[0]
        url = f"https://{value}/EWS/Exchange.asmx"
    if not url.lower().startswith("https://"):
        raise ConfigError("EWS requires HTTPS. Refusing to send credentials over plain HTTP.")
    if not urlsplit(url).hostname:
        raise ConfigError(f"Invalid EWS URL: {url!r}")
    return url


def resolve_host(host: str) -> list[str]:
    infos = socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)
    addresses: list[str] = []
    for info in infos:
        ip = info[4][0]
        if ip not in addresses:
            addresses.append(ip)
    return addresses


def address_note(address: str) -> str:
    try:
        ip = ipaddress.ip_address(address)
    except ValueError:
        return address
    scope = "private" if ip.is_private else "public"
    if ip.is_loopback:
        scope = "loopback"
    return f"{address} ({scope})"


def describe_build(version: str | None) -> str:
    if not version:
        return "unknown"
    parts = [int(p) for p in version.split(".") if p.isdigit()]
    if len(parts) < 3:
        return version
    major, minor, build = parts[0], parts[1], parts[2]
    if (major, minor) == (15, 2) and build >= 2000:
        return f"{version} (Exchange Server SE)"
    if (major, minor) == (15, 2) and build == 1748:
        return f"{version} (Exchange 2019 CU15)"
    if (major, minor) == (15, 1):
        return f"{version} (Exchange 2016)"
    if (major, minor) == (15, 0):
        return f"{version} (Exchange 2013)"
    return version


def version_from_string(value: str | None) -> Version | None:
    if not value:
        return None
    parts = [int(p) for p in re.findall(r"\d+", value)]
    if len(parts) < 3:
        return None
    while len(parts) < 4:
        parts.append(0)
    try:
        return Version(build=Build(*parts[:4]))
    except Exception:  # noqa: BLE001 - malformed --ews-version
        return None


# ---------------------------------------------------------------------------
# Preflight (no credentials)
# ---------------------------------------------------------------------------


def tls_probe(host: str, timeout: float, verify: bool) -> dict[str, Any]:
    context = ssl.create_default_context()
    if verify:
        context.check_hostname = True
        context.verify_mode = ssl.CERT_REQUIRED
    else:
        context.check_hostname = False
        context.verify_mode = ssl.CERT_NONE

    with (
        socket.create_connection((host, 443), timeout=timeout) as raw,
        context.wrap_socket(raw, server_hostname=host) as tls,
    ):
        cert = tls.getpeercert()
        info: dict[str, Any] = {
            "verified": verify,
            "tls_version": tls.version(),
            "cipher": tls.cipher()[0] if tls.cipher() else None,
        }

    if cert:
        subject = ", ".join(f"{key}={value}" for rdn in cert.get("subject", ()) for key, value in rdn)
        issuer = ", ".join(f"{key}={value}" for rdn in cert.get("issuer", ()) for key, value in rdn)
        sans = [value for kind, value in cert.get("subjectAltName", ()) if kind == "DNS"]
        expires = datetime.fromtimestamp(ssl.cert_time_to_seconds(cert["notAfter"]), tz=UTC)
        days_left = (expires - datetime.now(UTC)).days
        info.update(
            subject=subject,
            issuer=issuer,
            expires=expires.date().isoformat(),
            days_left=days_left,
            sans=sans,
        )
    return info


def preflight(args: argparse.Namespace, reporter: Reporter, info: dict[str, Any]) -> bool:
    host = info["host"]
    verify = not args.insecure
    info["verify"] = verify
    session = requests.Session()
    session.headers["User-Agent"] = USER_AGENT

    def fetch(url: str, *, allow_redirects: bool = False) -> requests.Response:
        return session.get(
            url,
            timeout=args.timeout,
            verify=verify,
            allow_redirects=allow_redirects,
        )

    def check_dns() -> tuple[str, str]:
        addresses = resolve_host(host)
        info["addresses"] = addresses
        labels = ", ".join(address_note(a) for a in addresses)
        note = (
            " — internal network/VPN required"
            if any(ipaddress.ip_address(a).is_private for a in addresses if _is_ip(a))
            else ""
        )
        return "PASS", labels + note

    def check_tcp() -> str:
        socket.create_connection((host, 443), timeout=args.timeout).close()
        return "TCP 443 reachable"

    def check_tls() -> tuple[str, str]:
        details = tls_probe(host, args.timeout, verify)
        info["tls"] = details
        if not details.get("verified"):
            return "WARN", "certificate verification is disabled (--insecure); do not use in production"
        expiry = details.get("expires", "unknown")
        days = details.get("days_left")
        sans = details.get("sans", [])
        detail = (
            f"{details.get('subject', 'certificate')}; expires {expiry}"
            f"{f' ({days} days)' if days is not None else ''}; "
            f"{details.get('tls_version')}; {len(sans)} SAN(s)"
        )
        if days is not None and days < 30:
            return "WARN", detail + " — certificate expires soon"
        return "PASS", detail

    def check_owa_version() -> tuple[str, str]:
        try:
            response = fetch(f"https://{host}/owa/")
            version = response.headers.get("x-owa-version")
            if not version:
                response = fetch(f"https://{host}/owa/auth/logon.aspx")
                version = response.headers.get("x-owa-version")
        except Exception as exc:  # noqa: BLE001 - version is informational
            return "WARN", f"OWA version probe failed: {one_line(describe_error(exc), 160)}"
        if not version:
            return "WARN", f"OWA responded HTTP {response.status_code} without X-OWA-Version"
        info["owa_version"] = version
        info["version_obj"] = version_from_string(version)
        return "PASS", describe_build(version)

    def check_ews_endpoint() -> tuple[str, str]:
        response = fetch(info["ews_url"])
        try:
            challenges = response.raw.headers.getlist("WWW-Authenticate")
        except Exception:  # noqa: BLE001 - fall back to the combined header
            challenges = [response.headers.get("WWW-Authenticate", "")]
        schemes = sorted(
            {
                item.strip()
                for value in challenges
                for item in re.split(r",\s*", value or "")
                if item.strip()
            }
        )
        info["auth_schemes"] = schemes
        feserver = response.headers.get("x-feserver")
        suffix = f"; front-end {feserver}" if feserver else ""
        if response.status_code == 401:
            advertised = ", ".join(schemes) or "none"
            detail = f"HTTP 401 (auth required); advertised: {advertised}{suffix}"
            if "NTLM" not in schemes and "Negotiate" not in schemes:
                return "WARN", detail + " — NTLM/Negotiate not advertised; try --auth basic"
            return "PASS", detail
        if response.status_code == 200:
            return "WARN", f"HTTP 200 without authentication (unexpected){suffix}"
        return "FAIL", f"HTTP {response.status_code} (expected 401){suffix}"

    def check_autodiscover() -> tuple[str, str]:
        domain = info.get("email_domain")
        if not domain:
            raise CheckSkipped("no email domain; set EWS_EMAIL or --email")
        ad_host = f"autodiscover.{domain}"
        try:
            addresses = resolve_host(ad_host)
        except socket.gaierror:
            return "WARN", f"DNS {ad_host} did not resolve"
        info["autodiscover"] = {"host": ad_host, "addresses": addresses}
        try:
            response = fetch(f"https://{ad_host}/autodiscover/autodiscover.xml")
        except Exception as exc:  # noqa: BLE001 - autodiscover is optional
            return "WARN", f"{ad_host} -> {', '.join(addresses)}; probe failed: {one_line(describe_error(exc), 120)}"
        if response.status_code not in (200, 302, 401):
            return "WARN", f"{ad_host} responded HTTP {response.status_code}"
        return "PASS", (
            f"{ad_host} -> {', '.join(addresses)}; endpoint HTTP {response.status_code}"
        )

    def check_mail_ports() -> tuple[str, str]:
        ports = (25, 143, 587, 993, 995)
        results = []
        open_ports = []
        for port in ports:
            with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
                sock.settimeout(min(args.timeout, 2.0))
                reachable = sock.connect_ex((host, port)) == 0
            results.append(f"{port}:{'open' if reachable else 'closed'}")
            if reachable:
                open_ports.append(port)
        detail = ", ".join(results)
        if not open_ports:
            detail += " — IMAP/POP/SMTP submission unavailable; EWS is the viable path"
        return "PASS", detail

    dns_status = run_check(reporter, f"DNS {host}", check_dns, critical=True)
    if dns_status == "FAIL":
        return False

    tcp_status = run_check(reporter, "TCP 443", check_tcp, critical=True)
    if tcp_status == "FAIL":
        return False

    tls_status = run_check(reporter, "TLS certificate", check_tls, critical=True)
    if tls_status == "FAIL":
        return False
    run_check(reporter, "OWA version", check_owa_version)
    ews_status = run_check(reporter, "EWS endpoint", check_ews_endpoint, critical=True)
    if ews_status == "FAIL":
        return False
    run_check(reporter, "Autodiscover", check_autodiscover)
    if args.check_mail_ports:
        run_check(reporter, "Mail ports (info)", check_mail_ports)
    return True


def _is_ip(value: str) -> bool:
    try:
        ipaddress.ip_address(value)
        return True
    except ValueError:
        return False


# ---------------------------------------------------------------------------
# Authenticated checks
# ---------------------------------------------------------------------------


def build_account(
    args: argparse.Namespace,
    password: str,
    version: Version | None,
    mailbox: str,
) -> Account:
    credentials = Credentials(username=args.username, password=password)
    access_type = IMPERSONATION if args.impersonate else DELEGATE

    if args.autodiscover:
        return Account(
            primary_smtp_address=mailbox,
            credentials=credentials,
            autodiscover=True,
            access_type=access_type,
        )

    config = Configuration(
        service_endpoint=args.ews_url,
        credentials=credentials,
        auth_type=AUTH_CONST[args.auth],
        version=version,
        max_connections=2,
    )
    return Account(
        primary_smtp_address=mailbox,
        config=config,
        autodiscover=False,
        access_type=access_type,
    )


def check_authentication(account: Account, args: argparse.Namespace) -> str:
    # The first real request. A 401 here stops the run in run_check().
    inbox_count = account.inbox.total_count
    version = account.version
    endpoint = getattr(account.protocol, "service_endpoint", args.ews_url)
    who = f"impersonating {mask_email(args.impersonate)}" if args.impersonate else mask_email(args.email)
    return (
        f"mailbox opened as {who}; {inbox_count} inbox items; "
        f"EWS build {version.build}; {endpoint}"
    )


def check_folders(account: Account) -> tuple[str, str]:
    folders = {
        "Inbox": account.inbox,
        "Drafts": account.drafts,
        "Sent": account.sent,
        "Deleted": account.trash,
        "Junk": account.junk,
    }
    parts: list[str] = []
    errors: list[str] = []
    for label, folder in folders.items():
        try:
            parts.append(f"{label}={folder.total_count} ({folder.unread_count} unread)")
        except UnauthorizedError:
            raise
        except Exception as exc:  # noqa: BLE001 - report per-folder failures
            errors.append(f"{label}: {one_line(describe_error(exc), 80)}")
    detail = ", ".join(parts)
    if errors:
        return "WARN", detail + "; errors: " + "; ".join(errors)
    return "PASS", detail


def check_folder_tree(account: Account) -> tuple[str, str]:
    children = list(account.msg_folder_root.children)
    names = [str(folder.name) for folder in children]
    shown = ", ".join(names[:12])
    if len(names) > 12:
        shown += f", … (+{len(names) - 12})"
    return "PASS", f"{len(names)} top-level folders: {shown}" if names else "no top-level folders"


def check_recent_items(
    account: Account, reporter: Reporter, args: argparse.Namespace, info: dict[str, Any]
) -> tuple[str, str]:
    items = list(
        account.inbox.all()
        .only(
            "subject",
            "datetime_received",
            "sender",
            "is_read",
            "categories",
            "message_id",
        )
        .order_by("-datetime_received")[: args.limit]
    )
    if not items:
        return "PASS", "inbox is empty"

    samples: list[dict[str, Any]] = []
    non_ascii = 0
    unread = 0
    with_categories = 0
    for item in items:
        subject = item.subject or ""
        received = item.datetime_received.isoformat() if item.datetime_received else None
        if any(ord(char) > 127 for char in subject):
            non_ascii += 1
        if not item.is_read:
            unread += 1
        if item.categories:
            with_categories += 1
        sender = getattr(item.sender, "email_address", None) if item.sender else None
        domain = str(sender).partition("@")[2] if sender else None
        preview = printable_text(subject) if not args.redact else "[redacted]"
        samples.append(
            {
                "received": received,
                "unread": not item.is_read,
                "categories": list(item.categories or []),
                "sender_domain": domain,
                "subject_preview": preview[:80],
            }
        )
        if "_search_term" not in info:
            tokens = [token for token in re.split(r"[^\w\u0600-\u06FF]+", subject) if len(token) >= 3]
            if tokens:
                info["_search_term"] = tokens[0][:40]
        if reporter.verbose:
            domain_text = f" @{domain}" if domain else ""
            print(f"       · {received or '?'}{domain_text}: {preview[:80]}")

    info["samples"] = samples
    newest = samples[0]["received"] if samples else None
    detail = (
        f"{len(items)} items; newest {newest or 'unknown'}; {unread} unread; "
        f"{non_ascii} with non-ASCII subject; {with_categories} with categories"
    )
    return "PASS", detail


def check_search(account: Account, args: argparse.Namespace, info: dict[str, Any]) -> tuple[str, str]:
    term = (args.search or "").strip()
    derived = False
    if not term:
        term = (info.get("_search_term") or "test").strip()
        derived = True

    results = list(account.inbox.filter(subject__contains=term).only("subject")[:5])
    if derived and args.redact:
        shown = "[derived from sample]"
    elif derived:
        shown = f"{term!r} (derived from a sample subject)"
    else:
        shown = f"{term!r}"
    return "PASS", f"FindItem executed with {shown}; {len(results)} match(es)"


def check_rules(account: Account) -> tuple[str, str]:
    rules = list(account.rules)
    enabled = sum(1 for rule in rules if getattr(rule, "is_enabled", False))
    return "PASS", f"{len(rules)} inbox rule(s), {enabled} enabled"


def check_oof(account: Account) -> tuple[str, str]:
    settings = account.oof_settings
    state = getattr(settings, "state", None) or "unknown"
    return "PASS", f"automatic replies state: {state}"


def check_calendar_folder(account: Account) -> tuple[str, str]:
    calendar = account.calendar
    total = calendar.total_count
    children = list(calendar.children)
    names = [printable_text(folder.name, 40) for folder in children]
    detail = f"{total} item(s); {len(children)} subfolder(s)"
    if names:
        detail += ": " + ", ".join(names[:8]) + (" …" if len(names) > 8 else "")
    return "PASS", detail


def check_calendar_window(
    account: Account, reporter: Reporter, args: argparse.Namespace
) -> tuple[str, str]:
    timezone = account.default_timezone
    start = datetime.now(timezone)
    end = start + timedelta(days=14)
    items = list(
        account.calendar.view(start=start, end=end, max_items=50).only(
            "subject",
            "start",
            "end",
            "is_recurring",
            "type",
            "location",
            "required_attendees",
            "optional_attendees",
            "reminder_is_set",
            "categories",
        )
    )
    if not items:
        return "PASS", "CalendarView executed; 0 events in the next 14 days"

    recurring = sum(1 for item in items if item.is_recurring)
    meetings = sum(1 for item in items if item.required_attendees or item.optional_attendees)
    reminders = sum(1 for item in items if item.reminder_is_set)
    with_categories = sum(1 for item in items if item.categories)
    types = Counter(str(item.type or "unknown") for item in items)
    type_text = ", ".join(f"{name}={count}" for name, count in types.items())
    first = items[0].start or "unknown"
    detail = (
        f"CalendarView expanded {len(items)} event(s) over 14 days; "
        f"{recurring} recurring; {meetings} with attendees; {reminders} with reminders; "
        f"{with_categories} categorized; first {first}"
    )
    if type_text:
        detail += f"; types: {type_text}"
    if reporter.verbose:
        for item in items[:5]:
            subject = "[redacted]" if args.redact else printable_text(item.subject, 60)
            meeting = "meeting" if item.required_attendees or item.optional_attendees else "personal"
            print(f"       · {item.start} → {item.end} [{item.type or '?'}; {meeting}] {subject}")
    return "PASS", detail


def check_free_busy(account: Account) -> tuple[str, str]:
    timezone = account.default_timezone
    start = datetime.now(timezone)
    end = start + timedelta(days=7)
    try:
        views = list(
            account.protocol.get_free_busy_info(
                accounts=[(account.primary_smtp_address, "Organizer", False)],
                start=start,
                end=end,
            )
        )
    except ErrorAccessDenied as exc:
        raise CheckWarned(f"free/busy access denied: {one_line(describe_error(exc), 120)}") from exc
    if not views:
        raise CheckWarned("GetUserAvailability returned no views")
    view = views[0]
    events = list(view.calendar_events or [])
    merged = view.merged or ""
    non_free = sum(1 for code in merged if code != "0")
    return "PASS", (
        f"GetUserAvailability view={view.view_type}; {len(events)} calendar event(s); "
        f"{non_free} non-free interval(s) in 7 days"
    )


def check_calendar_write(account: Account) -> tuple[str, str]:
    timezone = account.default_timezone
    start = datetime(2035, 1, 2, 3, 0, tzinfo=timezone)
    end = start + timedelta(minutes=15)
    marker = f"[AI-CAL-CONNTEST] {datetime.now(UTC):%Y%m%d-%H%M%S} {secrets.token_hex(3)}"
    event = CalendarItem(
        account=account,
        folder=account.calendar,
        subject=marker,
        start=start,
        end=end,
        location="AI connectivity test",
        body=(
            "Temporary calendar item created by the EWS connectivity test. "
            "It has no attendees and is deleted immediately. No invitations are sent."
        ),
        reminder_is_set=True,
        reminder_minutes_before_start=10,
        categories=["AI-ConnTest"],
        legacy_free_busy_status="Free",
        is_response_requested=False,
    )
    event.save()
    event_id = event.id
    cleanup_error: Exception | None = None
    try:
        fetched = account.calendar.get(id=event.id, changekey=event.changekey)
        if fetched.subject != marker:
            raise CheckWarned("calendar item re-read returned a different subject")
        if not same_instant(fetched.start, start) or not same_instant(fetched.end, end):
            raise CheckWarned(
                "calendar item re-read returned a different time window "
                f"(expected {start} → {end}, got {fetched.start} → {fetched.end})"
            )
        if fetched.location != "AI connectivity test":
            raise CheckWarned("calendar item re-read returned a different location")
        if not fetched.reminder_is_set or fetched.reminder_minutes_before_start != 10:
            raise CheckWarned("calendar item re-read lost its reminder")
        if "AI-ConnTest" not in (fetched.categories or []):
            raise CheckWarned("calendar item re-read lost its category")

        event.subject = marker + " updated"
        event.location = "AI connectivity test (updated)"
        event.save(update_fields=["subject", "location"])
        updated = account.calendar.get(id=event.id, changekey=event.changekey)
        if updated.subject != marker + " updated":
            raise CheckWarned("calendar item update did not persist the subject")
        if updated.location != "AI connectivity test (updated)":
            raise CheckWarned("calendar item update did not persist the location")
    finally:
        try:
            event.delete()
        except ErrorItemNotFound:
            pass
        except Exception as exc:  # noqa: BLE001 - cleanup is best effort
            cleanup_error = exc

    if cleanup_error is not None:
        raise CheckWarned(
            "calendar item created, updated and re-read, but cleanup failed "
            f"({one_line(describe_error(cleanup_error), 100)}); delete event {marker!r} manually"
        )

    deleted = False
    try:
        account.calendar.get(id=event_id)
    except ErrorItemNotFound:
        deleted = True
    except Exception as exc:  # verification is best effort
        raise CheckWarned(
            "calendar item CRUD passed, but post-delete verification failed: "
            f"{one_line(describe_error(exc), 100)}"
        ) from exc
    if not deleted:
        raise CheckWarned(f"calendar item CRUD passed, but event {marker!r} still exists")
    return "PASS", (
        "event created (no attendees), re-read with change key, updated, re-read, "
        "hard-deleted, absence verified"
    )


def check_archive(account: Account) -> tuple[str, str]:
    try:
        folder = account.archive_inbox
        count = folder.total_count
    except UnauthorizedError:
        raise
    except (ErrorFolderNotFound, ErrorInvalidOperation, ErrorAccessDenied) as exc:
        raise CheckSkipped(f"online archive not available: {one_line(describe_error(exc), 120)}") from exc
    except Exception as exc:
        raise CheckSkipped(f"online archive not available: {one_line(describe_error(exc), 120)}") from exc
    return "PASS", f"online archive present ({count} archive inbox items)"


def check_pull_subscription(account: Account) -> tuple[str, str]:
    subscription_id = None
    try:
        subscription_id, _watermark = account.inbox.subscribe_to_pull(timeout=5)
        if not subscription_id:
            raise CheckWarned("Exchange returned no subscription id")
    finally:
        if subscription_id:
            try:
                account.unsubscribe(subscription_id)
            except Exception as exc:
                raise CheckWarned(
                    "pull subscription was created but unsubscribe failed "
                    f"({one_line(describe_error(exc), 100)}); it expires automatically"
                ) from exc
    return "PASS", (
        "pull subscription created and removed; event types include "
        "NewMail, Created, Modified, Moved, Copied, Deleted"
    )


def check_draft_write(account: Account) -> tuple[str, str]:
    marker = f"[AI-EWS-CONNTEST] {datetime.now(UTC):%Y%m%d-%H%M%S} {secrets.token_hex(3)}"
    draft = Message(
        account=account,
        folder=account.drafts,
        subject=marker,
        body=(
            "Temporary draft created by the EWS connectivity test. "
            "It is deleted immediately by the test. No mail is sent."
        ),
        to_recipients=[Mailbox(email_address=account.primary_smtp_address)],
    )
    draft.save()
    cleanup_error: Exception | None = None
    try:
        draft.categories = ["AI-ConnTest"]
        draft.save(update_fields=["categories"])
        fetched = account.drafts.get(id=draft.id, changekey=draft.changekey)
        if fetched.subject != marker:
            raise CheckWarned("draft re-read returned a different subject")
        if "AI-ConnTest" not in (fetched.categories or []):
            raise CheckWarned("draft re-read did not contain the written category")
    finally:
        try:
            draft.delete()
        except Exception as exc:  # noqa: BLE001 - cleanup is best effort
            cleanup_error = exc

    if cleanup_error is not None:
        raise CheckWarned(
            "draft created, categorized and re-read, but cleanup failed "
            f"({one_line(describe_error(cleanup_error), 100)}); delete draft {marker!r} manually"
        )
    return "PASS", "draft created, category written, re-read with change key, hard-deleted"


def check_folder_move_write(account: Account) -> tuple[str, str]:
    folder_name = f"AI-ConnTest-{secrets.token_hex(4)}"
    marker = f"[AI-EWS-CONNTEST] {datetime.now(UTC):%Y%m%d-%H%M%S} {secrets.token_hex(3)}"
    folder = Folder(parent=account.msg_folder_root, name=folder_name)
    folder.save()
    item = Message(
        account=account,
        folder=folder,
        subject=marker,
        body="Temporary item for the EWS connectivity test. No mail is sent.",
        to_recipients=[Mailbox(email_address=account.primary_smtp_address)],
    )
    item.save()
    old_id = item.id
    moved_id = None
    cleanup_errors: list[str] = []
    try:
        item.move(account.drafts)
        moved_id = item.id
        fetched = account.drafts.get(id=item.id, changekey=item.changekey)
        if fetched.subject != marker:
            raise CheckWarned("moved item re-read returned a different subject")
    finally:
        try:
            if item.id:
                item.delete()
        except Exception as exc:  # noqa: BLE001 - cleanup is best effort
            cleanup_errors.append(f"draft: {one_line(describe_error(exc), 80)}")
        try:
            if folder.id and str(folder.name).startswith("AI-ConnTest-"):
                folder.delete()
        except Exception as exc:  # noqa: BLE001 - cleanup is best effort
            cleanup_errors.append(f"folder {folder_name}: {one_line(describe_error(exc), 80)}")

    if cleanup_errors:
        raise CheckWarned(
            "folder created, item moved and re-read, but cleanup failed ("
            + "; ".join(cleanup_errors)
            + "); remove the test folder/draft manually"
        )
    id_changed = old_id != moved_id if moved_id else False
    return "PASS", (
        "folder created; item saved, moved to Drafts, re-read with change key, "
        f"cleaned up (item id {'changed' if id_changed else 'unchanged'} on move)"
    )


def run_calendar_reads(reporter: Reporter, account: Account, args: argparse.Namespace) -> None:
    run_check(reporter, "Calendar folder", lambda: check_calendar_folder(account))
    run_check(
        reporter,
        "Calendar window (14 days)",
        lambda: check_calendar_window(account, reporter, args),
    )
    run_check(reporter, "Free/busy", lambda: check_free_busy(account))


def run_calendar_write(reporter: Reporter, account: Account) -> None:
    run_check(reporter, "Write: calendar event", lambda: check_calendar_write(account))


def run_authenticated(
    args: argparse.Namespace,
    reporter: Reporter,
    info: dict[str, Any],
    password: str,
) -> None:
    mailbox = args.impersonate or args.email
    try:
        account = build_account(args, password, info.get("version_obj"), mailbox)
    except Exception as exc:
        raise ConfigError(f"could not configure the EWS client: {describe_error(exc)}") from exc

    try:
        run_check(
            reporter,
            "EWS authentication",
            lambda: check_authentication(account, args),
            critical=True,
        )
        if args.calendar_only:
            run_calendar_reads(reporter, account, args)
            if args.allow_write:
                run_calendar_write(reporter, account)
            else:
                reporter.skip(
                    "Calendar write",
                    "read-only; pass --allow-write to test event create/update/delete",
                )
            return

        run_check(reporter, "Mailbox folders", lambda: check_folders(account), critical=True)
        run_check(reporter, "Folder tree", lambda: check_folder_tree(account))
        run_check(
            reporter,
            "Recent inbox items",
            lambda: check_recent_items(account, reporter, args, info),
            critical=True,
        )
        run_check(reporter, "Search (FindItem)", lambda: check_search(account, args, info))
        run_check(reporter, "Inbox rules", lambda: check_rules(account))
        run_check(reporter, "Automatic replies", lambda: check_oof(account))
        run_calendar_reads(reporter, account, args)
        run_check(reporter, "Online archive", lambda: check_archive(account))
        if args.skip_subscriptions:
            reporter.skip("Pull subscription", "disabled with --skip-subscriptions")
        else:
            run_check(reporter, "Pull subscription", lambda: check_pull_subscription(account))
        if args.allow_write:
            run_check(reporter, "Write: draft + category", lambda: check_draft_write(account))
            run_check(reporter, "Write: folder + move", lambda: check_folder_move_write(account))
            run_calendar_write(reporter, account)
        else:
            reporter.skip("Write tests", "read-only; pass --allow-write to test drafts/folders/events")
    except AuthAbort:
        reporter.skip(
            "Remaining authenticated checks",
            "not run after an authentication or mailbox error (lockout guard)",
        )


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Read-only EWS connectivity test for an on-premises Exchange Server.",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=(
            "Examples:\n"
            "  %(prog)s --preflight-only\n"
            "  %(prog)s\n"
            "  %(prog)s --search 'قرارداد' --verbose\n"
            "  %(prog)s --calendar-only\n"
            "  %(prog)s --calendar-only --allow-write\n"
            "  %(prog)s --allow-write\n\n"
            "Credentials are read from EWS_USERNAME / EWS_PASSWORD, or prompted.\n"
            "No password is accepted on the command line.\n"
        ),
    )
    parser.add_argument("--server", default=os.environ.get("EWS_SERVER", DEFAULT_SERVER), help="Exchange host")
    parser.add_argument("--ews-url", default=os.environ.get("EWS_URL"), help="full EWS endpoint URL")
    parser.add_argument("--email", default=os.environ.get("EWS_EMAIL"), help="mailbox SMTP address")
    parser.add_argument(
        "--username",
        default=os.environ.get("EWS_USERNAME"),
        help="EWS login (DOMAIN\\user or user@domain)",
    )
    parser.add_argument("--domain", default=os.environ.get("EWS_DOMAIN"), help="optional NTLM domain")
    parser.add_argument(
        "--auth",
        choices=AUTH_CHOICES,
        default=os.environ.get("EWS_AUTH", "ntlm"),
        help="authentication type (default: ntlm)",
    )
    parser.add_argument(
        "--impersonate",
        default=os.environ.get("EWS_IMPERSONATE"),
        help="mailbox to open with impersonation (service account required)",
    )
    parser.add_argument(
        "--autodiscover",
        action="store_true",
        default=os.environ.get("EWS_AUTODISCOVER", "").lower() in ("1", "true", "yes"),
        help="use Autodiscover instead of the explicit EWS URL",
    )
    parser.add_argument(
        "--allow-write",
        action="store_true",
        help="create and delete only test drafts/folders/events (never sends mail)",
    )
    parser.add_argument(
        "--calendar-only",
        action="store_true",
        help="after login, run only the calendar checks",
    )
    parser.add_argument(
        "--skip-subscriptions",
        action="store_true",
        help="do not create the temporary pull subscription",
    )
    parser.add_argument("--search", help="subject substring for the FindItem test")
    parser.add_argument("--limit", type=int, default=3, help="recent inbox items to read (default: 3)")
    parser.add_argument("--timeout", type=float, default=15.0, help="network timeout in seconds")
    parser.add_argument(
        "--insecure",
        action="store_true",
        help="disable TLS verification (diagnosis only; never in production)",
    )
    parser.add_argument(
        "--check-mail-ports",
        action="store_true",
        help="also probe ports 25/143/587/993/995",
    )
    parser.add_argument("--json", type=Path, help="write a machine-readable report")
    parser.add_argument(
        "--include-samples",
        action="store_true",
        help="include subject previews in the JSON report",
    )
    parser.add_argument("--redact", action="store_true", help="hide subject previews in console output")
    parser.add_argument("--verbose", action="store_true", help="print per-item details")
    parser.add_argument("--debug", action="store_true", help="print tracebacks on failure")
    parser.add_argument("--no-color", action="store_true", help="disable ANSI colors")
    parser.add_argument(
        "--password-stdin",
        action="store_true",
        help="read the password from stdin (first line); env EWS_PASSWORD is preferred",
    )
    parser.add_argument("--preflight-only", action="store_true", help="network/TLS checks only; no login")
    parser.add_argument("--version", action="version", version=f"%(prog)s {TOOL_VERSION}")
    return parser.parse_args(argv)


def resolve_identity(args: argparse.Namespace) -> tuple[str, str, str]:
    username = (args.username or "").strip()
    if not username:
        if sys.stdin.isatty():
            username = input("EWS username (DOMAIN\\user or user@domain): ").strip()
        if not username:
            raise ConfigError("EWS_USERNAME is required (or pass --username).")
    if args.domain and "\\" not in username and "@" not in username:
        username = f"{args.domain}\\{username}"
    args.username = username

    email = (args.email or "").strip()
    if not email:
        if "@" in username and "\\" not in username:
            email = username
        else:
            raise ConfigError(
                "EWS_EMAIL is required when the username is DOMAIN\\user (or pass --email)."
            )
    args.email = email
    domain = email.partition("@")[2]
    return username, email, domain


def read_password(args: argparse.Namespace) -> str:
    if args.auth in ("kerberos", "sspi"):
        return ""
    password = os.environ.get("EWS_PASSWORD", "")
    if password:
        return password
    if args.password_stdin:
        password = sys.stdin.readline().rstrip("\r\n")
        if not password:
            raise ConfigError("empty password on stdin")
        return password
    if sys.stdin.isatty():
        password = getpass.getpass("EWS password: ")
        if password:
            return password
    raise ConfigError("EWS_PASSWORD is not set. Export it or use --password-stdin.")


def validate_runtime(args: argparse.Namespace) -> None:
    if args.limit < 1 or args.limit > 20:
        raise ConfigError("--limit must be between 1 and 20")
    if args.timeout <= 0:
        raise ConfigError("--timeout must be positive")
    if args.preflight_only:
        return
    if args.auth == "sspi" and os.name != "nt":
        raise ConfigError("--auth sspi only works on Windows; use ntlm or kerberos on Linux")
    if args.auth == "kerberos":
        try:
            import requests_gssapi  # noqa: F401
        except ImportError as exc:
            raise ConfigError(
                "Kerberos needs requests-gssapi and a valid ticket (kinit). "
                "Install with: uv sync --extra kerberos"
            ) from exc


def write_report(
    path: Path,
    reporter: Reporter,
    info: dict[str, Any],
    args: argparse.Namespace,
    started_at: datetime,
    duration_ms: int,
) -> None:
    counts = reporter.counts
    payload = {
        "tool": "ews-connectivity-test",
        "version": TOOL_VERSION,
        "generated_at": datetime.now(UTC).isoformat(timespec="seconds"),
        "started_at": started_at.isoformat(timespec="seconds"),
        "duration_ms": duration_ms,
        "target": {
            "ews_url": info.get("ews_url"),
            "addresses": info.get("addresses", []),
            "exchange_build": describe_build(info.get("owa_version")),
            "auth_schemes": info.get("auth_schemes", []),
            "tls": info.get("tls", {}),
            "autodiscover": info.get("autodiscover", {}),
        },
        "identity": {
            "username": mask_username(args.username) if args.username else None,
            "mailbox": mask_email(args.impersonate or args.email) if args.email else None,
            "auth": args.auth,
            "autodiscover": args.autodiscover,
        },
        "checks": [asdict(check) for check in reporter.checks],
        "summary": {
            "pass": counts.get("PASS", 0),
            "warn": counts.get("WARN", 0),
            "fail": counts.get("FAIL", 0),
            "skip": counts.get("SKIP", 0),
        },
        "samples": info.get("samples", []) if args.include_samples else [],
        "notes": [
            "Read-only unless --allow-write was used.",
            "No mail is sent, replied, forwarded or deleted by this tool.",
            "Write tests touch only test drafts/folders created by the tool.",
        ],
    }
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def main(argv: list[str] | None = None) -> int:
    load_env_file(Path(".env"))
    args = parse_args(argv)
    started_at = datetime.now(UTC)
    start = time.perf_counter()

    color = sys.stdout.isatty() and not args.no_color and not os.environ.get("NO_COLOR")
    reporter = Reporter(color=color, verbose=args.verbose)

    try:
        validate_runtime(args)
        args.ews_url = normalize_ews_url(args.server, args.ews_url)
        info: dict[str, Any] = {
            "host": urlsplit(args.ews_url).hostname,
            "ews_url": args.ews_url,
        }
        if args.preflight_only:
            mode = "preflight only (no credentials)"
        elif args.calendar_only:
            mode = f"calendar-only, {AUTH_LABEL[args.auth]}"
        else:
            mode = AUTH_LABEL[args.auth]
        print(f"EWS connectivity test {TOOL_VERSION}")
        print(f"Target: {args.ews_url}")
        print(f"Mode: {mode}")
        print(flush=True)

        if args.insecure:
            urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)
            BaseProtocol.HTTP_ADAPTER_CLS = NoVerifyHTTPAdapter
            print("WARNING: TLS verification disabled. Use this for diagnosis only.\n")

        # Authenticated EWS calls can be slower than a simple TCP/TLS probe.
        BaseProtocol.TIMEOUT = max(args.timeout, 30.0)

        username = email = domain = None
        password = ""
        if args.preflight_only:
            if args.email and "@" in args.email:
                info["email_domain"] = args.email.partition("@")[2]
        else:
            username, email, domain = resolve_identity(args)
            info["email_domain"] = domain
            password = read_password(args)
            if password:
                _SECRETS.append(password)
            print(f"Identity: {mask_username(username)}")
            print(f"Mailbox:  {mask_email(args.impersonate or email)}")
            print(flush=True)

        preflight_ok = preflight(args, reporter, info)
        if args.preflight_only:
            pass
        elif not preflight_ok:
            reporter.skip("Authenticated checks", "preflight failed; no login attempted")
        else:
            run_authenticated(args, reporter, info, password)

    except ConfigError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2
    except AuthAbort as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        print("\nInterrupted.", file=sys.stderr)
        return 130
    except Exception as exc:  # noqa: BLE001 - last-resort error boundary
        print(f"ERROR: unexpected failure: {describe_error(exc)}", file=sys.stderr)
        if args.debug:
            traceback.print_exc()
        return 1

    duration_ms = int((time.perf_counter() - start) * 1000)
    counts = reporter.counts
    print()
    print(
        f"Summary: {counts.get('PASS', 0)} passed, {counts.get('WARN', 0)} warnings, "
        f"{counts.get('FAIL', 0)} failed, {counts.get('SKIP', 0)} skipped "
        f"({duration_ms / 1000:.1f} s)"
    )
    if counts.get("FAIL", 0):
        print("Result: FAILED — see the rows above.")
    elif counts.get("WARN", 0):
        print("Result: OK with warnings.")
    else:
        print("Result: OK.")
    if args.preflight_only:
        print("Preflight only: no credentials were used and no mailbox was opened.")
    elif args.calendar_only:
        print("Calendar-only mode: mailbox checks other than calendar were skipped.")
    if args.allow_write and not args.preflight_only:
        print("Write tests were enabled: only test drafts/folders/events were created and deleted. No mail was sent.")
    else:
        print("Read-only: no mailbox items were modified. No mail was sent.")

    if args.json:
        try:
            write_report(args.json, reporter, info, args, started_at, duration_ms)
            print(f"Report written to {args.json}")
        except OSError as exc:
            print(f"ERROR: could not write the JSON report: {exc}", file=sys.stderr)
            return 1

    return 1 if counts.get("FAIL", 0) else 0


if __name__ == "__main__":
    raise SystemExit(main())
