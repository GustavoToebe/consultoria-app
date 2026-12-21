"""Valida porções fictícias sem depender da planilha local."""
import unittest

from gerar_medidas_taco import medida


class MedidasTacoTest(unittest.TestCase):
    def test_medida_simples_mantem_peso_e_descricao(self):
        self.assertEqual(medida("1 colher de servir cheia", 45), {
            "nome": "colher de servir cheia", "quantidade": 45, "padrao": True,
            "descricao": "1 colher de servir cheia",
        })

    def test_compostas_nao_dividem_nem_arredondam_o_peso(self):
        for rotulo in ("2 colheres de sopa", "½ unidade média", "1 colher / ½ xícara", "3 unidades (6 metades)"):
            with self.subTest(rotulo=rotulo):
                self.assertEqual(medida(rotulo, 37.25), {
                    "nome": "porção", "quantidade": 37.25, "padrao": True, "descricao": rotulo,
                })

    def test_recusa_peso_ausente_invalido_e_nome_longo(self):
        for peso in (0, -1, "NaN", "Infinity", 10000, 1.001):
            with self.subTest(peso=peso), self.assertRaises(ValueError):
                medida("1 colher", peso)
        with self.assertRaises(ValueError):
            medida("1 " + "a" * 41, 10)


if __name__ == "__main__":
    unittest.main()
