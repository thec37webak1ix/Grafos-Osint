#!/usr/bin/env python3
"""Lanzador local para Grafos OSINT (modo offline estricto o proxy local anti-SSRF)."""

import argparse
import base64
import functools
import http.server
import ipaddress
import json
import os
import socket
import socketserver
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
MAX_RESPONSE_BYTES = 5 * 1024 * 1024  # 5 MiB

ALLOWED_PROXY_HOSTS = {
    # Crypto
    "api.etherscan.io",
    "api.bscscan.com",
    "api.routescan.io",
    "eth.blockscout.com",
    "polygon.blockscout.com",
    "base.blockscout.com",
    "arbitrum.blockscout.com",
    "optimism.blockscout.com",
    "bsc-dataseed.binance.org",
    "bsc-rpc.publicnode.com",
    "ethereum-rpc.publicnode.com",
    "1rpc.io",
    "bsc-mainnet.nodereal.io",
    "eth-mainnet.nodereal.io",
    "deep-index.moralis.io",
    "bnb-mainnet.g.alchemy.com",
    "eth-mainnet.g.alchemy.com",
    "polygon-mainnet.g.alchemy.com",
    "arb-mainnet.g.alchemy.com",
    "base-mainnet.g.alchemy.com",
    "opt-mainnet.g.alchemy.com",
    "coins.llama.fi",
    "api.openchain.xyz",
    "mempool.space",
    "blockstream.info",
    # Infraestructura & Red
    "cloudflare-dns.com",
    "dns.google",
    "rdap.org",
    "crt.sh",
    "stat.ripe.net",
    "ipwho.is",
    "internetdb.shodan.io",
    "api.shodan.io",
    "ipinfo.io",
    "onionoo.torproject.org",
    # Web, Archivo & Threat Intel
    "web.archive.org",
    "urlscan.io",
    "www.virustotal.com",
    "api.abuseipdb.com",
    "cve.circl.lu",
    "threatfox-api.abuse.ch",
    "mb-api.abuse.ch",
    "urlhaus-api.abuse.ch",
    "feodotracker.abuse.ch",
    "keys.openpgp.org",
    "haveibeenpwned.com",
    # Social, Geo & Transporte
    "api.github.com",
    "public.api.bsky.app",
    "www.reddit.com",
    "www.gravatar.com",
    "nominatim.openstreetmap.org",
    "opensky-network.org",
}

ALLOWED_FORWARD_HEADERS = {
    "content-type",
    "accept",
    "x-api-key",
    "x-apikey",
    "key",
    "hibp-api-key",
    "api-key",
    "auth-key",
    "authorization",
}

UPSTREAM_PROXY_URL = ""


def is_loopback_host(host):
    h = (host or "").strip().lower()
    if not h:
        return False
    if h in ("localhost", "localhost.localdomain"):
        return True
    try:
        return ipaddress.ip_address(h).is_loopback
    except ValueError:
        return False


def is_public_ip(ip_str):
    try:
        ip = ipaddress.ip_address(ip_str)
    except ValueError:
        return False
    return bool(
        ip.is_global
        and not ip.is_private
        and not ip.is_loopback
        and not ip.is_link_local
        and not ip.is_multicast
        and not ip.is_reserved
        and not ip.is_unspecified
    )


def validate_public_hostname(hostname):
    host = (hostname or "").strip().lower()
    if not host or host in ("localhost", "localhost.localdomain"):
        return False, "Host local bloqueado"
    try:
        # Check if literal IP first
        ipaddress.ip_address(host)
        if not is_public_ip(host):
            return False, f"IP privada o reservada bloqueada: {host}"
        return True, ""
    except ValueError:
        pass

    try:
        infos = socket.getaddrinfo(host, None, type=socket.SOCK_STREAM)
    except socket.gaierror as exc:
        return False, f"No se pudo resolver DNS para {host}: {exc}"

    if not infos:
        return False, f"Sin registros IP para {host}"

    for info in infos:
        addr = info[4][0]
        if not is_public_ip(addr):
            return False, f"Resolución DNS a IP privada/reservada bloqueada ({addr})"
    return True, ""


def make_opener(allow_dynamic_host=False):
    class SafeRedirectHandler(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, req, fp, code, msg, headers, newurl):
            parsed = urllib.parse.urlparse(newurl)
            host = (parsed.hostname or "").lower()
            if parsed.scheme != "https" or not host:
                raise urllib.error.HTTPError(newurl, 403, "Redirección fuera de HTTPS bloqueada", headers, fp)
            if not allow_dynamic_host and host not in ALLOWED_PROXY_HOSTS:
                raise urllib.error.HTTPError(newurl, 403, f"Redirección a host no permitido: {host}", headers, fp)
            if allow_dynamic_host:
                ok, reason = validate_public_hostname(host)
                if not ok:
                    raise urllib.error.HTTPError(newurl, 403, reason, headers, fp)
            return super().redirect_request(req, fp, code, msg, headers, newurl)

    handlers = [SafeRedirectHandler()]
    if UPSTREAM_PROXY_URL:
        handlers.append(urllib.request.ProxyHandler({"http": UPSTREAM_PROXY_URL, "https": UPSTREAM_PROXY_URL}))
    return urllib.request.build_opener(*handlers)


class ReusableThreadingTCPServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
    allow_reuse_address = True
    daemon_threads = True


class ReusableThreadingTCPServerIPv6(ReusableThreadingTCPServer):
    address_family = socket.AF_INET6


class GrafosHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass

    def end_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Frame-Options", "SAMEORIGIN")
        super().end_headers()

    def _send_json(self, status, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/api/health":
            self._send_json(
                200,
                {
                    "ok": True,
                    "proxy": True,
                    "antiSsrf": True,
                    "upstreamProxy": bool(UPSTREAM_PROXY_URL),
                    "hosts": sorted(ALLOWED_PROXY_HOSTS),
                },
            )
            return
        super().do_GET()

    def do_POST(self):
        if self.path != "/api/proxy":
            self._send_json(404, {"error": "Endpoint no encontrado"})
            return

        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            self._send_json(400, {"error": "Content-Length inválido"})
            return

        if length <= 0 or length > 131072:
            self._send_json(400, {"error": "Cuerpo de petición inválido"})
            return

        try:
            raw = self.rfile.read(length)
            data = json.loads(raw.decode("utf-8"))
            target_url = str(data.get("url", "")).strip()
            method = str(data.get("method", "GET")).strip().upper()
            fwd_body = data.get("body", None)
            fwd_headers = data.get("headers", {}) or {}
            allow_dynamic = bool(data.get("allowDynamicHost", False))
            response_mode = str(data.get("responseMode", "raw")).strip().lower()
        except Exception:
            self._send_json(400, {"error": "JSON inválido"})
            return

        if method not in ("GET", "POST"):
            self._send_json(405, {"error": "Método no permitido en proxy"})
            return

        parsed = urllib.parse.urlparse(target_url)
        host = (parsed.hostname or "").lower()
        if parsed.scheme != "https" or not host:
            self._send_json(403, {"error": f"Solo se permiten URLs HTTPS válidas: {target_url}"})
            return

        if host not in ALLOWED_PROXY_HOSTS:
            if not allow_dynamic:
                self._send_json(403, {"error": f"Host no permitido en proxy local: {host}"})
                return
            ok, reason = validate_public_hostname(host)
            if not ok:
                self._send_json(403, {"error": reason})
                return

        req_headers = {
            "User-Agent": "GrafosOSINT/1.0 (+https://localhost)",
            "Accept": "application/json, text/plain, */*",
        }
        if isinstance(fwd_headers, dict):
            for hk, hv in fwd_headers.items():
                if str(hk).lower() in ALLOWED_FORWARD_HEADERS and hv is not None:
                    req_headers[str(hk)] = str(hv)

        body_bytes = None
        if method == "POST" and fwd_body is not None:
            body_bytes = fwd_body.encode("utf-8") if isinstance(fwd_body, str) else json.dumps(fwd_body).encode("utf-8")
            req_headers.setdefault("Content-Type", "application/json")

        req = urllib.request.Request(
            target_url,
            data=body_bytes,
            method=method,
            headers=req_headers,
        )
        opener = make_opener(allow_dynamic_host=allow_dynamic)
        try:
            with opener.open(req, timeout=22) as resp:
                resp_body = resp.read(MAX_RESPONSE_BYTES + 1)
                if len(resp_body) > MAX_RESPONSE_BYTES:
                    self._send_json(413, {"error": "Respuesta remota demasiado grande (>5 MB)"})
                    return
                ctype = resp.headers.get("Content-Type", "application/json; charset=utf-8")
                if response_mode == "base64":
                    mime = ctype.split(";")[0].strip() or "application/octet-stream"
                    b64 = base64.b64encode(resp_body).decode("ascii")
                    self._send_json(200, {"status": resp.status, "contentType": mime, "dataUrl": f"data:{mime};base64,{b64}"})
                    return
                if response_mode == "text":
                    sel_headers = {k.lower(): v for k, v in resp.headers.items() if k.lower() in ("server", "x-powered-by", "content-type", "location", "strict-transport-security", "x-frame-options")}
                    self._send_json(
                        200,
                        {
                            "status": resp.status,
                            "contentType": ctype,
                            "finalUrl": resp.geturl(),
                            "headers": sel_headers,
                            "text": resp_body.decode("utf-8", errors="replace"),
                        },
                    )
                    return

                self.send_response(resp.status)
                self.send_header("Content-Type", ctype)
                self.send_header("Content-Length", str(len(resp_body)))
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                self.wfile.write(resp_body)
        except urllib.error.HTTPError as exc:
            err_body = exc.read(MAX_RESPONSE_BYTES)
            if response_mode in ("text", "base64"):
                self._send_json(
                    exc.code,
                    {
                        "error": f"HTTP {exc.code} desde {host}",
                        "status": exc.code,
                        "text": err_body.decode("utf-8", errors="replace"),
                    },
                )
                return
            self.send_response(exc.code)
            self.send_header("Content-Type", exc.headers.get("Content-Type", "application/json; charset=utf-8"))
            self.send_header("Content-Length", str(len(err_body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(err_body)
        except Exception as exc:
            self._send_json(502, {"error": f"Error al conectar con {host}: {exc}"})


def main():
    global UPSTREAM_PROXY_URL
    parser = argparse.ArgumentParser(description="Lanzador local para Grafos OSINT")
    parser.add_argument("--host", type=str, default="127.0.0.1", help="Dirección local de escucha (por defecto: 127.0.0.1)")
    parser.add_argument("--port", type=int, default=0, help="Puerto local (0 = aleatorio)")
    parser.add_argument("--proxy", type=str, default=os.environ.get("HTTPS_PROXY", ""), help="Proxy HTTP saliente opcional (p. ej. http://127.0.0.1:8118)")
    args = parser.parse_args()
    UPSTREAM_PROXY_URL = (args.proxy or "").strip()

    bind_host = (args.host or "").strip()
    if not is_loopback_host(bind_host):
        shown_host = bind_host or "0.0.0.0 (todas las interfaces)"
        print(
            f"ADVERTENCIA DE SEGURIDAD: Grafos OSINT escuchará en una interfaz no-loopback ({shown_host}). "
            "Otros equipos de la red podrían acceder a la aplicación y al proxy /api/proxy. "
            "Usa --host 127.0.0.1 para restringir el acceso únicamente a tu equipo."
        )

    server_cls = ReusableThreadingTCPServer
    try:
        if bind_host and ipaddress.ip_address(bind_host).version == 6:
            server_cls = ReusableThreadingTCPServerIPv6
    except ValueError:
        pass

    os.chdir(ROOT)
    handler = functools.partial(GrafosHandler, directory=str(ROOT))
    with server_cls((bind_host, args.port), handler) as httpd:
        port = httpd.server_address[1]
        display_host = "127.0.0.1" if bind_host in ("", "0.0.0.0", "::") else bind_host
        url_host = f"[{display_host}]" if ":" in display_host else display_host
        url = f"http://{url_host}:{port}/index.html"
        print(f"Grafos OSINT ejecutándose localmente en: {url}")
        print("Proxy local anti-SSRF activo en /api/proxy (solo se usa si activas Modo Online).")
        if UPSTREAM_PROXY_URL:
            print(f"Túnel saliente configurado vía: {UPSTREAM_PROXY_URL}")
        print("Pulsa Ctrl+C para salir.")
        try:
            webbrowser.open(url)
        except Exception:
            pass
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nCerrando servidor local.")


if __name__ == "__main__":
    main()
