"""Atualização mensal: grava a base do mapa nos dois formatos e nunca mexe no index.html."""
import base64
import gzip
import json
import sys
import tempfile
import unittest
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ))
import base_3d  # noqa: E402
import build_insights_data  # noqa: E402
import etl_seguranca_bairros  # noqa: E402

BASE = {"bairros": [{"slug": str(i)} for i in range(10)], "empreendimentos_reais": []}


class Base3D(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.pagina = Path(self.tmp.name) / "p.html"

    def _embutida(self):
        b64 = base64.b64encode(gzip.compress(json.dumps(BASE).encode())).decode()
        self.pagina.write_text(f"<b>antes</b>const PACKED_DATA_B64 = '{b64}';<i>depois</i>")

    def _externa(self):
        (self.pagina.parent / "b.js").write_text("window.ARK_3D_BASE=" + json.dumps(BASE) + ";\n")
        self.pagina.write_text("<link href=\"b.js?v=0123456789\">const BASE_3D_SRC = 'b.js?v=0123456789';")

    def test_ida_e_volta(self):
        for montar in (self._embutida, self._externa):
            with self.subTest(montar.__name__):
                montar()
                self.assertEqual(base_3d.ler_base(self.pagina), BASE)
                novo = {**BASE, "city": {"nome": "Santo André"}}
                base_3d.gravar_base(novo, self.pagina)
                self.assertEqual(base_3d.ler_base(self.pagina), novo)
                texto = self.pagina.read_text()
                base_3d.gravar_base(novo, self.pagina)
                self.assertEqual(self.pagina.read_text(), texto)
        self.assertNotIn("0123456789", texto)

    def test_nao_grava_base_encolhida(self):
        self._embutida()
        with self.assertRaises(RuntimeError):
            base_3d.gravar_base({"bairros": BASE["bairros"][:3]}, self.pagina)
        self.assertEqual(base_3d.ler_base(self.pagina), BASE)

    def test_ark_data_esta_em_dia_com_a_base(self):
        publicado = json.loads((RAIZ / "assets" / "ark-data.json").read_text(encoding="utf-8"))
        self.assertEqual(json.loads(json.dumps(build_insights_data.build_insights_payload())), publicado)

    def test_todo_bairro_tem_preco_com_fonte(self):
        dados = json.loads((RAIZ / "assets" / "ark-data.json").read_text(encoding="utf-8"))
        for b in dados["bairros"]:
            with self.subTest(b["name"]):
                self.assertGreater(b["pm2"], 1000)
                self.assertIn(b["pm2Tipo"], ("apartamento", "casa", "anuncio"))
                self.assertGreaterEqual(b["pm2N"], 1)
                self.assertTrue(b["pm2Fonte"])
        self.assertGreater(len({b["pm2"] for b in dados["bairros"]}), 45)
        self.assertLessEqual(dados["fipezap"]["serie"][-1][0], dados["fipezap"]["ultimo"]["ym"])

    def test_todo_bairro_tem_ocorrencias(self):
        dados = json.loads((RAIZ / "assets" / "ark-data.json").read_text(encoding="utf-8"))
        for b in dados["bairros"]:
            with self.subTest(b["name"]):
                self.assertGreater(b["regN"], 0)
                self.assertGreater(b["regMil"], 0)
                self.assertTrue(1 <= b["regPos"] <= len(dados["bairros"]))

    def test_seguranca_pode_rodar_de_novo_sem_mudar_a_base(self):
        dados = base_3d.ler_base()
        antes = json.dumps(dados, sort_keys=True)
        etl_seguranca_bairros.aplicar(dados)
        self.assertEqual(json.dumps(dados, sort_keys=True), antes)

    def test_rotinas_nao_citam_index_html(self):
        for nome in ("atualizar_base_imobiliaria.py", "enriquecer_dados_santo_andre.py", "build_insights_data.py"):
            self.assertNotIn("index.html", (RAIZ / nome).read_text(encoding="utf-8"), nome)


if __name__ == "__main__":
    unittest.main()
