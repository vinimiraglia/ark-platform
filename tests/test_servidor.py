"""Servidor: histórico por visitante, links bloqueados, limites e comparáveis reais."""
import os
import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ))
_tmp = tempfile.TemporaryDirectory()
os.environ["ARK_DB_PATH"] = str(Path(_tmp.name) / "teste.sqlite3")
os.environ["ARK_ADMIN_TOKEN"] = "segredo"

# Banco de uma versão antiga, com itens sem dono
with sqlite3.connect(os.environ["ARK_DB_PATH"]) as c:
    c.execute("CREATE TABLE url_history (id TEXT PRIMARY KEY, url TEXT, nome TEXT, cidade TEXT, bairro TEXT, preco INTEGER, score REAL, property_json TEXT, created_at REAL)")
    c.execute("INSERT INTO url_history VALUES ('velho','u','n','c','b',1,1,'{}',1)")

from fastapi.testclient import TestClient  # noqa: E402

import ark_seguranca as seg  # noqa: E402
import server  # noqa: E402

A, B, C = ({"X-Ark-Visitor": x * 32} for x in "abc")


class Servidor(unittest.TestCase):
    def setUp(self):
        seg.limitador = seg.Limitador()
        self.c = TestClient(server.app)

    def test_historico_e_de_cada_visitante(self):
        server.save_url_history({"url": "https://x.com/1", "nome": "Casa"}, "a" * 32)
        itens = self.c.get("/api/history", headers=A).json()["items"]
        self.assertEqual(len(itens), 1)
        self.assertEqual(self.c.get("/api/history", headers=B).json()["items"], [])
        self.assertEqual(self.c.get("/api/history").json()["items"], [])
        self.c.delete(f"/api/history/{itens[0]['id']}", headers=B)
        self.c.delete(f"/api/history/{itens[0]['id']}")
        self.assertEqual(len(self.c.get("/api/history", headers=A).json()["items"]), 1)
        self.c.delete(f"/api/history/{itens[0]['id']}", headers=A)
        self.assertEqual(self.c.get("/api/history", headers=A).json()["items"], [])

    def test_sem_codigo_nada_e_guardado(self):
        antes = server.cache_stats()["history_count"]
        server.save_url_history({"url": "https://x.com/2", "nome": "Casa"}, "")
        self.assertEqual(server.cache_stats()["history_count"], antes)

    def test_vistoria_e_de_cada_visitante(self):
        server.save_vistoria_feature({"properties": {"id_vistoria": "v1"}}, "a" * 32)
        self.assertIn("v1", self.c.get("/api/vistoria", headers=A).text)
        self.assertNotIn("v1", self.c.get("/api/vistoria", headers=B).text)

    def test_links_internos_sao_recusados(self):
        for url in ("http://127.0.0.1/x", "http://169.254.169.254/latest", "http://[::1]/", "http://10.0.0.1/", "http://localhost/", "http://nao-existe.invalid/"):
            r = self.c.post("/api/analyze-url", json={"url": url})
            self.assertEqual(r.status_code, 400, url)
        for url in ("file:///etc/passwd", "ftp://a.com/x", "http://8.8.8.8:22/", "http://u:s@8.8.8.8/"):
            with self.assertRaises(OSError):
                seg.ler_link(url, {}, 1, 10)

    def test_redirecionamento_para_dentro_e_recusado(self):
        req = seg.urllib.request.Request("http://8.8.8.8/")
        novo = seg.urllib.request.HTTPRedirectHandler().redirect_request(req, None, 302, "", {}, "http://127.0.0.1/")
        with self.assertRaises(OSError):
            seg._abridor.open(novo, timeout=1)

    def test_limite_por_pessoa_e_por_dia(self):
        lim = seg.Limitador()
        maximo, _ = seg.LIMITES["/api/vision-audit"]
        for _ in range(maximo):
            self.assertEqual(lim.espera("/api/vision-audit", "1.1.1.1", 1000), 0)
        self.assertGreater(lim.espera("/api/vision-audit", "1.1.1.1", 1000), 0)
        self.assertEqual(lim.espera("/api/vision-audit", "2.2.2.2", 1000), 0)
        self.assertEqual(lim.espera("/api/vision-audit", "1.1.1.1", 1000 + seg.JANELA_S), 0)
        with mock.patch.dict(seg.LIMITES, {"/api/vision-audit": (100, 2)}):
            lim = seg.Limitador()
            self.assertEqual([lim.espera("/api/vision-audit", str(i), 1000) > 0 for i in range(3)], [False, False, True])

    def test_resposta_429(self):
        with mock.patch.dict(seg.LIMITES, {"/api/analyze-url": (1, 9)}):
            self.c.post("/api/analyze-url", json={"url": "http://127.0.0.1/"})
            r = self.c.post("/api/analyze-url", json={"url": "http://127.0.0.1/"})
        self.assertEqual(r.status_code, 429)
        self.assertIn("retry-after", r.headers)

    def test_rota_de_administrador(self):
        u = "/api/gmaps/sync-bairro"
        self.assertEqual(self.c.post(u).status_code, 403)
        self.assertEqual(self.c.post(u, headers={"Authorization": "Bearer errado"}).status_code, 403)
        self.assertNotEqual(self.c.post(u, headers={"Authorization": "Bearer segredo"}).status_code, 403)

    def test_cors_aceita_o_codigo_do_visitante(self):
        r = self.c.options("/api/history", headers={"Origin": "https://a.com", "Access-Control-Request-Method": "GET", "Access-Control-Request-Headers": "x-ark-visitor"})
        self.assertEqual(r.status_code, 200)

    def test_comparaveis_so_do_catalogo(self):
        emps = server._get_insights_cached()["emps"]
        nomes = {e["nome"] for e in emps}
        alvo = next(e for e in emps if e["geo"] == "exata_osm")
        r = server._find_nearby_comparables(alvo["lat"], alvo["lng"], "Santo André", alvo["slug"], 70, 9000, alvo["nome"], emps)
        self.assertTrue(r)
        for c in r:
            self.assertIn(c["nome"], nomes - {alvo["nome"]})
            self.assertTrue(c["distM"] is None or c["distM"] <= 1500)
        self.assertEqual(server._find_nearby_comparables(-23.56, -46.69, "São Paulo", "pinheiros", 70, 9000, "X", emps), [])

    def test_anuncio_lido_de_ponta_a_ponta(self):
        html = """<html><head><title>Apto Teste | Portal</title><meta property="og:title" content="Apto Teste">
        </head><body>Apartamento em Santo André, Vila Assunção. Venda R$ 650.000. 72 m², 2 quartos, 1 vaga.</body></html>""" + " " * 3000
        with mock.patch.object(seg, "conferir_link"), mock.patch.object(seg, "ler_link", return_value=html.encode()), \
             mock.patch.object(server, "_fetch_osm_pois", return_value={"source": "x", "walkScore": 0, "walkLabel": "", "pois": []}):
            r = self.c.post("/api/analyze-url", json={"url": "https://portal.com/apto?id=1"}, headers=C)
        self.assertEqual(r.status_code, 200, r.text[:300])
        self.assertNotIn("escritura ITBI em", r.text)
        self.assertIsNone(server.list_url_history("c" * 32)[0]["property"]["qa"]["daysListed"])

    def test_paginas_abrem(self):
        for u in ("/", "/insights", "/santo-andre-3d", "/api/insights-data", "/health", "/assets/ark-regras.js", "/sw.js"):
            self.assertEqual(self.c.get(u).status_code, 200, u)


if __name__ == "__main__":
    unittest.main()
