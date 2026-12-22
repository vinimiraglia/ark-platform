"""Proteções do servidor: leitura segura de links, limites de uso e código anônimo do visitante."""

from __future__ import annotations

import http.client
import ipaddress
import os
import re
import socket
import ssl
import threading
import time
import urllib.parse
import urllib.request
from collections import deque
from typing import Any, Deque, Dict, List, Optional, Tuple

from fastapi import Request

VISITANTE_RE = re.compile(r"^[a-f0-9]{32}$")
MAX_PAGINA = 6 * 1024 * 1024
MAX_IMAGEM = 6 * 1024 * 1024


# ---------------------------------------------------------------------------
# LEITURA DE LINKS ENVIADOS POR VISITANTES
# ---------------------------------------------------------------------------

class DestinoNaoPermitido(OSError):
    """O link aponta para um endereço interno, inexistente ou para uma porta incomum."""


def _ips_publicos(host: str, porta: int) -> List[str]:
    if porta not in (80, 443):
        raise DestinoNaoPermitido("porta não permitida")
    try:
        infos = socket.getaddrinfo(host, porta, type=socket.SOCK_STREAM)
    except (OSError, UnicodeError) as exc:
        raise DestinoNaoPermitido("endereço não encontrado") from exc
    ips = [info[4][0] for info in infos]
    for ip in ips:
        addr = ipaddress.ip_address(ip.split("%")[0])
        addr = getattr(addr, "ipv4_mapped", None) or addr
        if not addr.is_global or addr.is_multicast:
            raise DestinoNaoPermitido("endereço interno")
    if not ips:
        raise DestinoNaoPermitido("endereço não encontrado")
    return ips


def _conectar(conn: http.client.HTTPConnection) -> socket.socket:
    # Conecta no mesmo IP que foi conferido: o DNS não pode trocar de resposta entre a checagem e o acesso.
    erro: Optional[OSError] = None
    for ip in _ips_publicos(conn.host, conn.port):
        try:
            return socket.create_connection((ip, conn.port), conn.timeout)
        except OSError as exc:
            erro = exc
    raise erro or DestinoNaoPermitido("sem conexão")


class _HTTPSegura(http.client.HTTPConnection):
    def connect(self) -> None:
        self.sock = _conectar(self)


class _HTTPSSegura(http.client.HTTPSConnection):
    def connect(self) -> None:
        self.sock = ssl.create_default_context().wrap_socket(_conectar(self), server_hostname=self.host)


class _HandlerHTTP(urllib.request.HTTPHandler):
    def http_open(self, req):
        return self.do_open(_HTTPSegura, req)


class _HandlerHTTPS(urllib.request.HTTPSHandler):
    def https_open(self, req):
        return self.do_open(_HTTPSSegura, req)


# Sem proxy do ambiente e sem file:// ou ftp://. Cada redirecionamento passa pela mesma conferência.
_abridor = urllib.request.OpenerDirector()
for _h in (
    _HandlerHTTP, _HandlerHTTPS, urllib.request.HTTPRedirectHandler,
    urllib.request.HTTPDefaultErrorHandler, urllib.request.HTTPErrorProcessor, urllib.request.UnknownHandler,
):
    _abridor.add_handler(_h())


def conferir_link(url: str) -> None:
    """Levanta DestinoNaoPermitido se o link não for http(s) público."""
    p = urllib.parse.urlsplit(url)
    if p.scheme not in ("http", "https") or not p.hostname or p.username or p.password:
        raise DestinoNaoPermitido("link inválido")
    try:
        porta = p.port or (443 if p.scheme == "https" else 80)
    except ValueError as exc:
        raise DestinoNaoPermitido("porta inválida") from exc
    _ips_publicos(p.hostname, porta)


def ler_link(url: str, headers: Dict[str, str], timeout: float, limite: int) -> bytes:
    """Baixa um link público, com tamanho máximo."""
    conferir_link(url)
    with _abridor.open(urllib.request.Request(url, headers=headers), timeout=timeout) as resp:
        corpo = resp.read(limite + 1)
    if len(corpo) > limite:
        raise OSError("resposta grande demais")
    return corpo


# ---------------------------------------------------------------------------
# VISITANTE E LIMITES DE USO
# ---------------------------------------------------------------------------

def visitante(request: Request) -> str:
    """Código anônimo criado pelo navegador (cabeçalho X-Ark-Visitor), ou vazio se ausente ou inválido."""
    valor = (request.headers.get("x-ark-visitor") or "").strip().lower()
    return valor if VISITANTE_RE.match(valor) else ""


def ip_cliente(request: Request) -> str:
    """IP de quem chama. ARK_PROXY_HOPS diz quantos proxies confiáveis ficam na frente do servidor."""
    saltos = int(os.getenv("ARK_PROXY_HOPS", "0") or 0)
    if saltos > 0:
        cadeia = [x.strip() for x in (request.headers.get("x-forwarded-for") or "").split(",") if x.strip()]
        if len(cadeia) >= saltos:
            return cadeia[-saltos]
    return request.client.host if request.client else "desconhecido"


# prefixo da rota -> (chamadas por pessoa em 10 minutos, chamadas de todos por dia)
LIMITES: Dict[str, Tuple[int, int]] = {
    "/api/analyze-url": (20, 1500),
    "/api/vision-audit": (10, 300),
    "/api/ocr/": (10, 300),
    "/api/gmaps/": (30, 500),
    "/api/isochrone": (30, 500),
    "/api/osm-pois": (60, 5000),
    "/api/block-3d": (30, 3000),
}
JANELA_S = 600


class Limitador:
    """Contagem em memória, por processo."""

    def __init__(self) -> None:
        self._trava = threading.Lock()
        self._por_pessoa: Dict[Tuple[str, str], Deque[float]] = {}
        self._por_dia: Dict[str, List[Any]] = {}

    def espera(self, caminho: str, ip: str, agora: Optional[float] = None) -> int:
        """0 se a chamada pode seguir; senão, em quantos segundos tentar de novo."""
        prefixo = next((p for p in LIMITES if caminho.startswith(p)), None)
        if prefixo is None:
            return 0
        agora = time.time() if agora is None else agora
        pessoa, dia_max = LIMITES[prefixo]
        with self._trava:
            if len(self._por_pessoa) > 20000:
                self._por_pessoa = {k: v for k, v in self._por_pessoa.items() if v and v[-1] > agora - JANELA_S}
            fila = self._por_pessoa.setdefault((prefixo, ip), deque())
            while fila and fila[0] <= agora - JANELA_S:
                fila.popleft()
            if len(fila) >= pessoa:
                return max(1, int(fila[0] + JANELA_S - agora))
            hoje = int(agora // 86400)
            dia = self._por_dia.get(prefixo)
            if not dia or dia[0] != hoje:
                dia = self._por_dia[prefixo] = [hoje, 0]
            if dia[1] >= dia_max:
                return int((hoje + 1) * 86400 - agora) + 1
            fila.append(agora)
            dia[1] += 1
        return 0


limitador = Limitador()
