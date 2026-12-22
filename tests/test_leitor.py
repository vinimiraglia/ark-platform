"""Leitura de anúncios: mesmas regras do navegador, página montada em JavaScript e IA conferida."""
import json
import os
import sys
import unittest
from pathlib import Path
from unittest import mock

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ))

import ark_leitor as leitor  # noqa: E402
import test_servidor  # noqa: E402,F401  (prepara o banco de teste antes de importar o servidor)
import server  # noqa: E402

LINK = (
    "https://www.chavesnamao.com.br/lancamento/lancamento-na-av-portugal-proximo-ao-shopping-abc-"
    "apartamentos-de-150-a-343-m-com-ate-4-suites-e-6-vagas/id-48257576/"
)
PAGINA = """<html><head><title>Lan&ccedil;amento na Av. Portugal | Apartamentos de 150 a 343 m&sup2; | Chaves na M&atilde;o</title>
<meta name="description" content="Comprar Apartamento na Avenida Portugal, 740, Centro em Santo Andr&#xE9; por R$ 2.225.000 com 3 a 4 quartos e 150 m²"></head>
<body><h1>Apartamentos de 150 a 343 m²</h1><p>a partir de</p><p>R$ 2.225.000</p><p>Similar R$ 1.980.000</p></body></html>""" + " " * 400
VAZIA = "<html><head><title>Carregando</title></head><body><div id='root'></div></body></html>" + " " * 400


class Leitor(unittest.TestCase):
    def test_casos_iguais_aos_do_navegador(self):
        for c in json.loads((RAIZ / "tests" / "casos_leitura.json").read_text(encoding="utf-8")):
            with self.subTest(c["nome"]):
                area, area_max = leitor.ler_area(c["texto"])
                self.assertEqual(leitor.ler_preco(c["texto"]) or None, c["preco"])
                self.assertEqual(area or None, c["area"])
                if c.get("areaMax"):
                    self.assertEqual(area_max, c["areaMax"])

    def _ler(self, pagina, env=None, firecrawl=None):
        with mock.patch.dict(os.environ, env or {}), \
                mock.patch.object(server.seg, "ler_link", return_value=pagina.encode()), \
                mock.patch.object(server, "_fetch_via_firecrawl", return_value=firecrawl) as fc, \
                mock.patch.object(server, "_fetch_osm_pois", return_value={"pois": [], "source": "teste", "walkScore": 0, "walkLabel": ""}):
            dados = server._get_insights_cached()
            return server._extract_generic_realestate_page(LINK, dados["bairros"], dados["emps"]), fc

    def test_anuncio_de_lancamento(self):
        p, _ = self._ler(PAGINA)
        self.assertEqual((p["preco"], p["m2Min"], p["m2Max"]), (2225000, 150, 343))
        self.assertTrue(p["qa"]["verified"])

    def test_pagina_montada_em_javascript_pede_a_versao_pronta(self):
        p, fc = self._ler(VAZIA, {"FIRECRAWL_API_KEY": "x"}, {"html": PAGINA, "markdown": ""})
        fc.assert_called_once()
        self.assertEqual((p["preco"], p["m2Min"]), (2225000, 150))
        _, fc = self._ler(PAGINA, {"FIRECRAWL_API_KEY": "x"})
        fc.assert_not_called()

    def test_sem_dados_nao_vira_preco_verificado(self):
        p, _ = self._ler(VAZIA)
        self.assertFalse(p["qa"]["verified"])

    def test_ia_nao_inventa_numero(self):
        texto = "Apartamento à venda por R$ 1,2 milhão com 88 m² e 3 quartos no Jardim. " * 2
        resposta = {"price": 1200000, "area": 95, "bedrooms": 3, "condo": 900, "neighborhood": "Jardim", "city": None}
        with mock.patch.object(leitor, "gemini_json", return_value=resposta):
            self.assertEqual(leitor.interpretar_com_ia("https://x.com", texto), {"price": 1200000, "bedrooms": 3, "neighborhood": "Jardim"})


if __name__ == "__main__":
    unittest.main()
