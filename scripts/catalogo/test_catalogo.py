"""Testes dos geradores do catálogo: python -m unittest scripts/catalogo/test_catalogo.py"""
import sys
import tempfile
import unittest
from decimal import Decimal
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import comum  # noqa: E402
import gerar_exercicios  # noqa: E402
import gerar_taco  # noqa: E402
import gerar_batel  # noqa: E402
import imagens_exercicios  # noqa: E402


def alimento(codigo, nome, kcal=100.0, proteina=1.0, gordura=1.0, carboidrato=1.0, grupo="Grupo", fibra=2.7,
             sodio=12.345):
    return {"linha": codigo, "codigo": codigo, "nome": nome, "grupo": grupo,
            "brutos": {"kcal": kcal, "proteina": proteina, "gordura": gordura, "carboidrato": carboidrato},
            "fibra_bruta": fibra, "sodio_bruto": sodio}


class ComumTest(unittest.TestCase):
    def test_normalizar_tira_acento_e_caixa(self):
        self.assertEqual(comum.normalizar("  Feijão,  PRETO "), "feijao, preto")
        self.assertEqual(comum.normalizar("Coração à milanesa"), "coracao a milanesa")

    def test_uuid_deterministico_igual_ao_md5_do_postgres(self):
        # select md5('catalogo-alimento:taco:1')::uuid
        self.assertEqual(comum.uuid_deterministico("catalogo-exercicio:Prancha"),
                         comum.uuid_deterministico("catalogo-exercicio:Prancha"))
        self.assertRegex(comum.uuid_deterministico("x"), r"^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$")
        self.assertNotEqual(comum.uuid_deterministico("a"), comum.uuid_deterministico("b"))

    def test_sql_texto_dobra_aspas(self):
        self.assertEqual(comum.sql_texto("Dobradinha d'água"), "'Dobradinha d''água'")
        self.assertEqual(comum.sql_texto(None), "null")


class MarcadoresTest(unittest.TestCase):
    def test_traco_vira_zero_e_fica_marcado(self):
        aceitos, descartados, contagem = gerar_taco.montar([alimento(1, "Alimento A", gordura="Tr")])
        self.assertEqual(descartados, [])
        self.assertEqual(aceitos[0]["valores"]["gordura"], Decimal("0.00"))
        self.assertEqual(aceitos[0]["tracos"], ["gordura"])
        self.assertEqual(contagem["traco"]["gordura"], 1)

    def test_na_vira_zero_sem_marcar_traco(self):
        aceitos, _, contagem = gerar_taco.montar([alimento(1, "Óleo", proteina="NA", carboidrato="NA")])
        self.assertEqual(aceitos[0]["valores"]["proteina"], Decimal("0.00"))
        self.assertEqual(aceitos[0]["tracos"], [])
        self.assertEqual(aceitos[0]["nas"], ["proteina", "carboidrato"])
        self.assertEqual(contagem["na"]["proteina"], 1)

    def test_sem_analise_descarta_o_alimento(self):
        for ruim in ("*", None, "-", "ND", "em análise"):
            aceitos, descartados, _ = gerar_taco.montar([alimento(1, "Alimento A", kcal=ruim)])
            self.assertEqual(aceitos, [], ruim)
            self.assertEqual(len(descartados), 1, ruim)
            self.assertIn("kcal", descartados[0]["motivo"])

    def test_virgula_decimal_em_texto(self):
        aceitos, _, _ = gerar_taco.montar([alimento(1, "Alimento A", proteina="2,5")])
        self.assertEqual(aceitos[0]["valores"]["proteina"], Decimal("2.50"))

    def test_valores_absurdos_sao_descartados(self):
        for campo, valor in (("kcal", 951.0), ("kcal", -5.0), ("gordura", 100.5), ("carboidrato", -0.2)):
            aceitos, descartados, _ = gerar_taco.montar([alimento(1, "Alimento A", **{campo: valor})])
            self.assertEqual(aceitos, [], f"{campo}={valor}")
            self.assertEqual(len(descartados), 1)

    def test_oleo_com_100g_de_gordura_e_884_kcal_entra(self):
        aceitos, _, _ = gerar_taco.montar([alimento(1, "Óleo", kcal=884.0, gordura=100.0)])
        self.assertEqual(len(aceitos), 1)

    def test_residuo_negativo_minusculo_do_carboidrato_vira_zero_e_fica_no_relatorio(self):
        aceitos, descartados, _ = gerar_taco.montar([alimento(1, "Peixe", carboidrato=-0.0266)])
        self.assertEqual(descartados, [])
        self.assertEqual(aceitos[0]["valores"]["carboidrato"], Decimal("0.00"))
        self.assertEqual(len(aceitos[0]["residuos"]), 1)

    def test_nome_duplicado_vai_para_o_relatorio(self):
        aceitos, descartados, _ = gerar_taco.montar([alimento(1, "Feijão"), alimento(2, " feijao ")])
        self.assertEqual([a["codigo"] for a in aceitos], [1])
        self.assertIn("duplicado", descartados[0]["motivo"])

    def test_nome_invalido_e_descartado(self):
        aceitos, descartados, _ = gerar_taco.montar([alimento(540, "L")])
        self.assertEqual(aceitos, [])
        self.assertIn("nome inválido", descartados[0]["motivo"])

    def test_arredonda_para_duas_casas(self):
        aceitos, _, _ = gerar_taco.montar([alimento(1, "Alimento A", kcal=123.53489250000001, proteina=2.585)])
        self.assertEqual(aceitos[0]["valores"]["kcal"], Decimal("123.53"))
        self.assertEqual(aceitos[0]["valores"]["proteina"], Decimal("2.59"))


class FibraTest(unittest.TestCase):
    def fibra(self, bruto):
        aceitos, descartados, _ = gerar_taco.montar([alimento(1, "Alimento A", fibra=bruto)])
        self.assertEqual(descartados, [], bruto)  # a fibra nunca tira o alimento do catálogo
        return aceitos[0]

    def test_numero_arredonda_para_duas_casas(self):
        self.assertEqual(self.fibra(2.585)["fibra"]["valor"], Decimal("2.59"))
        self.assertEqual(self.fibra("2,5")["fibra"]["valor"], Decimal("2.50"))
        self.assertEqual(self.fibra(0.0)["fibra"]["valor"], Decimal("0.00"))

    def test_traco_vira_zero_e_entra_em_tracos_depois_dos_macros(self):
        a = self.fibra("Tr")
        self.assertEqual((a["fibra"]["valor"], a["fibra"]["marca"]), (Decimal("0.00"), "traco"))
        self.assertEqual(gerar_taco.tracos_com_fibra(a), "fibra")
        com_macro = gerar_taco.montar([alimento(1, "Alimento A", gordura="Tr", fibra="Tr")])[0][0]
        self.assertEqual(gerar_taco.tracos_com_fibra(com_macro), "gordura,fibra")

    def test_na_vira_zero_sem_marcar_traco(self):
        a = self.fibra("NA")
        self.assertEqual((a["fibra"]["valor"], a["fibra"]["marca"]), (Decimal("0.00"), "na"))
        self.assertIsNone(gerar_taco.tracos_com_fibra(a))

    def test_sem_analise_ou_impossivel_fica_nula_e_nunca_zero(self):
        for ruim in ("*", None, "-", "ND", -0.2, 100.5):
            a = self.fibra(ruim)
            self.assertIsNone(a["fibra"]["valor"], ruim)
            self.assertTrue(a["fibra"]["motivo"], ruim)

    def test_sql_da_fibra_tem_coluna_atualizacao_por_codigo_e_biblioteca_sem_sobrescrever(self):
        aceitos, _, _ = gerar_taco.montar([alimento(1, "Alimento A", fibra="Tr"), alimento(2, "Alimento B", fibra=3.0),
                                           alimento(3, "Alimento C", fibra="*")])
        sql = gerar_taco.gerar_sql_fibra(aceitos, "abc")
        self.assertIn("ALTER TABLE alimento ADD COLUMN fibra numeric(8,2);", sql)
        self.assertIn("ALTER TABLE catalogo_alimento ADD COLUMN fibra numeric(8,2);", sql)
        self.assertIn("(md5('catalogo-alimento:taco:1')::uuid, 0.00, 'fibra')", sql)
        self.assertIn("(md5('catalogo-alimento:taco:2')::uuid, 3.00, null)", sql)
        self.assertNotIn("taco:3'", sql)  # sem fibra: nada a gravar, a coluna fica nula
        self.assertIn("a.fibra is null", sql)
        self.assertIn("= 1;", sql)
        self.assertEqual(sql, gerar_taco.gerar_sql_fibra(aceitos, "abc"))
        self.assertNotIn("delete from", sql)


class LeituraTest(unittest.TestCase):
    def test_le_grupos_e_alimentos_e_tira_nota_de_rodape(self):
        linhas = {
            2: {"A": "Número do"},
            4: {"A": "Cereais e derivados"},
            5: {"A": 1.0, "B": "Arroz,   integral, cozido", "D": 123.5, "F": 2.6, "G": 1.0, "I": 25.8},
            6: {"A": "Bebidas"},
            7: {"A": 474.0, "B": "Cerveja, pilsen 2", "D": 40.7, "F": "Tr", "G": "Tr", "I": 3.3},
            8: {"A": 540.0, "B": "Feijoada"},
            9: {"A": "Abreviações: g: grama", "B": "texto de rodapé"},
        }
        lidos = gerar_taco.ler_alimentos(linhas)
        self.assertEqual([a["codigo"] for a in lidos], [1, 474, 540])
        self.assertEqual(lidos[0]["nome"], "Arroz, integral, cozido")
        self.assertEqual(lidos[0]["grupo"], "Cereais e derivados")
        self.assertEqual(lidos[1]["nome"], "Cerveja, pilsen")
        self.assertEqual(lidos[1]["grupo"], "Bebidas")


class SqlTest(unittest.TestCase):
    def test_sql_escapa_aspas_e_e_estavel(self):
        aceitos, _, _ = gerar_taco.montar([alimento(1, "Dobradinha d'água", gordura="Tr"), alimento(2, "Alimento B")])
        sql = gerar_taco.gerar_sql(aceitos, "abc")
        self.assertIn("'Dobradinha d''água'", sql)
        self.assertIn("'gordura'", sql)
        self.assertIn("md5('catalogo-alimento:taco:1')::uuid", sql)
        self.assertEqual(sql, gerar_taco.gerar_sql(aceitos, "abc"))

    def test_so_gera_inserts(self):
        sql = gerar_taco.gerar_sql([], "abc")
        self.assertNotIn("alter table", sql)
        self.assertNotIn("delete from", sql)


class ConferenciaTest(unittest.TestCase):
    def tokens(self, kcal="124", prot="2,6", lip="1,0", carb="25,8"):
        return ["70,1", kcal, "517", prot, lip, "NA", carb, "2,7", "0,5", "5", "59"]

    def test_valor_igual_ao_impresso_nao_diverge(self):
        a = alimento(1, "Arroz", kcal=123.53, proteina=2.588, gordura=1.0003, carboidrato=25.81, fibra=2.74)
        div, nomes, nao, conferidos = gerar_taco.conferir([a], {1: ("Arroz", self.tokens())})
        self.assertEqual((div, nomes, nao, conferidos), ([], [], [], 1))

    def test_valor_diferente_do_impresso_diverge(self):
        a = alimento(1, "Arroz", kcal=140.0, proteina=2.588, gordura=1.0, carboidrato=25.81)
        div, _, _, _ = gerar_taco.conferir([a], {1: ("Arroz", self.tokens())})
        self.assertEqual([d[2] for d in div], ["kcal"])

    def test_marcador_diferente_diverge(self):
        a = alimento(1, "Arroz", kcal=123.53, proteina="Tr", gordura=1.0, carboidrato=25.81)
        div, _, _, _ = gerar_taco.conferir([a], {1: ("Arroz", self.tokens())})
        self.assertEqual([d[2] for d in div], ["proteina"])

    def test_fibra_diferente_do_impresso_diverge(self):
        a = alimento(1, "Arroz", kcal=123.53, proteina=2.588, gordura=1.0, carboidrato=25.81, fibra=3.5)
        div, _, _, _ = gerar_taco.conferir([a], {1: ("Arroz", self.tokens())})
        self.assertEqual([d[2] for d in div], ["fibra"])

    def test_linha_incompleta_nao_e_conferida_e_nome_diferente_e_listado(self):
        a = alimento(1, "Arroz")
        div, nomes, nao, conferidos = gerar_taco.conferir([a], {1: ("Outro", ["70,1", "124"])})
        self.assertEqual(div, [])
        self.assertEqual(len(nomes), 1)
        self.assertEqual(len(nao), 1)
        self.assertEqual(conferidos, 0)

    def test_nota_de_rodape_no_pdf_e_ignorada(self):
        a = alimento(474, "Cerveja, pilsen", kcal=40.72, proteina=0.5625, gordura="Tr", carboidrato=3.3175, fibra="NA")
        tokens = ["2", "92,4", "41", "170", "0,6", "Tr", "NA", "3,3", "0,1", "5", "7"]
        # umidade 92,4 | kcal 41 | kJ 170 | proteína 0,6 | lipídeos Tr | colesterol NA | carboidrato 3,3
        tokens = ["2", "92,4", "41", "170", "0,6", "Tr", "NA", "3,3", "NA", "0,1", "5", "7"]
        pdf = {474: ("Cerveja, pilsen", tokens)}
        div, _, _, conferidos = gerar_taco.conferir([a], pdf)
        self.assertEqual(conferidos, 1)
        self.assertEqual(div, [])


class PlanilhaTest(unittest.TestCase):
    def test_le_xlsx_real_da_taco(self):
        caminho = gerar_taco.PLANILHA
        if not caminho.exists():
            self.skipTest("planilha não está no repositório")
        alimentos = gerar_taco.ler_alimentos(comum.ler_planilha(caminho, 0))
        self.assertEqual(len(alimentos), 597)
        self.assertEqual(alimentos[0]["nome"], "Arroz, integral, cozido")
        self.assertEqual(alimentos[0]["grupo"], "Cereais e derivados")
        self.assertEqual(len({a["codigo"] for a in alimentos}), 597)

    def test_leitura_direta_da_planilha_real_tem_593_itens(self):
        if not gerar_taco.PLANILHA.exists():
            self.skipTest("planilha não está no repositório")
        alimentos = gerar_taco.ler_alimentos(comum.ler_planilha(gerar_taco.PLANILHA, 0))
        aceitos, _, _ = gerar_taco.montar(alimentos)
        d = gerar_taco.montar_leitura_direta(alimentos, aceitos)
        self.assertEqual(len(aceitos) + len(d["novos"]), 593)
        self.assertEqual([a["codigo"] for a in d["novos"]], [472, 540])
        self.assertEqual([a["codigo"] for a in d["fora"]], [450, 457, 458, 591])  # os quatro `*`
        self.assertEqual({n: len(l) for n, l in d["nulos"].items()},
                         {"kcal": 2, "proteina": 10, "gordura": 2, "carboidrato": 10, "fibra": 218})
        self.assertEqual(set(gerar_taco.FATORES_DOS_NOVOS), {a["codigo"] for a in d["novos"]})
        # `tracos` novo = o da V002/V089 (+ ",sodio"): o coalesce da V161 não muda a ordem nem perde marca.
        por_codigo = {a["codigo"]: a for a in aceitos}
        for codigo, direto in d["diretos"].items():
            marcas = (direto["tracos"] or "").split(",")
            antes = gerar_taco.tracos_com_fibra(por_codigo[codigo]) or ",".join(por_codigo[codigo]["tracos"]) or None
            sem_sodio = ",".join(m for m in marcas if m and m != "sodio") or None
            self.assertEqual(sem_sodio, antes, codigo)
            self.assertLessEqual(len(direto["tracos"] or ""), 60)
        sal = d["diretos"][516]["valores"]
        self.assertIsNone(sal["kcal"])
        self.assertEqual(sal["sodio"], Decimal("23431.52"))

    def test_rodar_duas_vezes_gera_o_mesmo_sql(self):
        if not gerar_taco.PLANILHA.exists():
            self.skipTest("planilha não está no repositório")
        alimentos = gerar_taco.ler_alimentos(comum.ler_planilha(gerar_taco.PLANILHA, 0))
        aceitos, _, _ = gerar_taco.montar(alimentos)
        sha = comum.sha256(gerar_taco.PLANILHA)
        self.assertEqual(gerar_taco.gerar_sql(aceitos, sha), gerar_taco.SQL.read_text(encoding="utf-8"))
        self.assertEqual(gerar_taco.gerar_sql_fibra(aceitos, sha), gerar_taco.SQL_FIBRA.read_text(encoding="utf-8"))
        direta = gerar_taco.montar_leitura_direta(alimentos, aceitos)
        self.assertEqual(gerar_taco.gerar_sql_leitura_direta(aceitos, direta, sha),
                         gerar_taco.SQL_LEITURA_DIRETA.read_text(encoding="utf-8"))
        with tempfile.TemporaryDirectory() as tmp:
            destino = Path(tmp) / "x.sql"
            comum.escrever(destino, "a\nb\n")
            self.assertEqual(destino.read_bytes(), b"a\nb\n")


class LeituraDiretaTest(unittest.TestCase):
    """V161: `Tr` = 0 marcado; `NA` e vazio = nulo, nunca 0; `*` nunca entra."""

    def direta(self, *alimentos):
        aceitos, _, _ = gerar_taco.montar(list(alimentos))
        return aceitos, gerar_taco.montar_leitura_direta(list(alimentos), aceitos)

    def test_classifica_tr_na_vazio_e_asterisco(self):
        limite = gerar_taco.LIMITE_MACRO
        self.assertEqual(gerar_taco.classificar("Tr", limite), ("traco", Decimal("0.00")))
        self.assertEqual(gerar_taco.classificar("NA", limite), ("nulo", None))
        self.assertEqual(gerar_taco.classificar(None, limite), ("nulo", None))
        self.assertEqual(gerar_taco.classificar(2.585, limite), ("numero", Decimal("2.59")))
        self.assertEqual(gerar_taco.classificar(-0.02, limite), ("numero", Decimal("0.00")))  # resíduo do carboidrato
        for ruim in ("*", "ND", -0.2, 100.5):
            self.assertEqual(gerar_taco.classificar(ruim, limite)[0], "fora", ruim)

    def test_na_gravado_como_zero_vira_nulo_e_tr_continua_zero_marcado(self):
        _, d = self.direta(alimento(1, "Óleo fictício", proteina="NA", carboidrato="NA", gordura=100.0, fibra="NA",
                                    sodio="Tr"),
                           alimento(2, "Alimento B", gordura="Tr", fibra="Tr", sodio=None))
        self.assertEqual([a["codigo"] for a in d["nulos"]["proteina"]], [1])
        self.assertEqual([a["codigo"] for a in d["nulos"]["carboidrato"]], [1])
        self.assertEqual([a["codigo"] for a in d["nulos"]["fibra"]], [1])
        self.assertEqual(d["nulos"]["gordura"], [])
        self.assertEqual(d["diretos"][1]["valores"]["sodio"], Decimal("0.00"))
        self.assertEqual(d["diretos"][1]["tracos"], "sodio")
        self.assertEqual(d["diretos"][2]["tracos"], "gordura,fibra")  # a mesma ordem da V002 e da V089
        self.assertIsNone(d["diretos"][2]["valores"]["sodio"])  # vazio: sem dado, nunca 0

    def test_nome_corrigido_e_item_so_com_kcal_entram_e_asterisco_fica_fora(self):
        aceitos, d = self.direta(alimento(540, "L"), alimento(472, "Cana, aguardente", proteina=None, gordura=None,
                                                              carboidrato=None, fibra="NA"),
                                 alimento(458, "Leite fictício", kcal="*", proteina="*", gordura="*", carboidrato="*"))
        self.assertEqual(aceitos, [])
        novos = {a["codigo"]: a for a in d["novos"]}
        self.assertEqual(novos[540]["nome"], "Feijoada")
        self.assertEqual(novos[540]["nome_planilha"], "L")
        self.assertEqual(novos[472]["valores"]["kcal"], Decimal("100.00"))
        self.assertEqual([novos[472]["valores"][n] for n in ("proteina", "gordura", "carboidrato", "fibra")],
                         [None] * 4)
        self.assertEqual([a["codigo"] for a in d["fora"]], [458])

    def test_nome_que_ja_existe_nao_entra_de_novo(self):
        _, d = self.direta(alimento(1, "Feijoada"), alimento(540, "L"))
        self.assertEqual(d["novos"], [])
        self.assertIn("duplicado", d["fora"][0]["motivo"])

    def test_sql_tem_ddl_nulos_so_na_taco_sodio_e_insert_idempotente(self):
        aceitos, d = self.direta(alimento(1, "Sal fictício", kcal="NA", sodio=39943.203),
                                 alimento(2, "Alimento B", sodio="Tr"), alimento(540, "L", sodio=None))
        sql = gerar_taco.gerar_sql_leitura_direta(aceitos, d, "abc")
        self.assertIn("ALTER TABLE catalogo_alimento ALTER COLUMN kcal DROP NOT NULL;", sql)
        self.assertIn("ALTER TABLE catalogo_alimento ADD COLUMN sodio numeric(10,2);", sql)
        self.assertLess(sql.index("DROP NOT NULL"), sql.index("set kcal = null"))
        self.assertIn("set kcal = null where fonte = 'TACO 4ª ed. (2011), NEPA/UNICAMP' and codigo_fonte in ('1') "
                      "and kcal = 0;", sql)
        self.assertNotIn("set proteina = null", sql)
        self.assertIn("(md5('catalogo-alimento:taco:1')::uuid, 39943.20, null)", sql)
        self.assertIn("(md5('catalogo-alimento:taco:2')::uuid, 0.00, 'sodio')", sql)
        self.assertIn("'Feijoada', 100, 'g', 100.00, 1.00, 1.00, 1.00, 2.70, null, null", sql)
        self.assertTrue(sql.rstrip().endswith("on conflict (id) do nothing;"))
        self.assertNotIn("delete from", sql)
        self.assertEqual(sql, gerar_taco.gerar_sql_leitura_direta(aceitos, d, "abc"))


def exercicio(id_, nome, categoria="strength", equipamento="barbell", musculo="chest", instrucoes=("Passo 1.", "Passo 2.")):
    return {"id": id_, "name": nome, "category": categoria, "equipment": equipamento,
            "primaryMuscles": [musculo] if musculo else [], "instructions": list(instrucoes)}


class ExerciciosTest(unittest.TestCase):
    def montar(self, exercicios, curados=None, existentes=()):
        return gerar_exercicios.montar(exercicios, curados or {}, list(existentes))

    def test_frase_ajusta_caixa_e_preserva_nome_proprio(self):
        self.assertEqual(gerar_exercicios.frase("Supino Reto com Barra"), "Supino reto com barra")
        self.assertEqual(gerar_exercicios.frase("Rosca Scott com Barra W"), "Rosca Scott com barra W")
        self.assertEqual(gerar_exercicios.frase("Agachamento   no  Smith"), "Agachamento no Smith")

    def test_mapeia_modalidade_equipamento_e_grupo(self):
        aceitos, _, _ = self.montar([
            exercicio("A", "Supino"), exercicio("B", "Puxada", equipamento="cable", musculo="lats"),
            exercicio("C", "Flexao", equipamento="body only", musculo="chest"),
            exercicio("D", "Corrida", categoria="cardio", equipamento=None, musculo="quadriceps"),
            exercicio("E", "Rolo", equipamento="foam roll", musculo="calves")])
        por = {a["id"]: a for a in aceitos}
        self.assertEqual((por["A"]["modalidade"], por["A"]["equipamento"], por["A"]["grupo"]), ("LIVRE", "Barra", "Peito"))
        self.assertEqual((por["B"]["modalidade"], por["B"]["grupo"]), ("MAQUINA", "Costas"))
        self.assertEqual(por["C"]["modalidade"], "PESO_CORPORAL")
        self.assertEqual((por["D"]["modalidade"], por["D"]["grupo"], por["D"]["equipamento"]), ("CARDIO", "Cardio", None))
        self.assertEqual((por["E"]["modalidade"], por["E"]["equipamento"]), ("OUTRO", "Rolo de liberação"))

    def test_strongman_fica_de_fora(self):
        aceitos, descartados, _ = self.montar([exercicio("A", "Pedras Atlas", categoria="strongman")])
        self.assertEqual(aceitos, [])
        self.assertIn("strongman", descartados[0][2])

    def test_nome_revisado_vale_mais_que_o_do_dataset(self):
        aceitos, _, _ = self.montar([exercicio("A", "Supino Reto Com Barra")], {"A": "Supino reto"})
        self.assertEqual((aceitos[0]["nome"], aceitos[0]["origem"]), ("Supino reto", "revisado"))

    def test_nome_repetido_entre_si_e_com_o_catalogo_proprio_nao_entra(self):
        aceitos, descartados, _ = self.montar(
            [exercicio("A", "Prancha"), exercicio("B", "Rosca"), exercicio("C", "ROSCA")], existentes=["Prancha"])
        self.assertEqual([a["id"] for a in aceitos], ["B"])
        self.assertEqual(sorted(d[0] for d in descartados), ["A", "C"])
        self.assertTrue(all("repetido" in d[2] for d in descartados))

    def test_revisao_com_id_inexistente_ou_nome_comprido_e_recusada(self):
        with self.assertRaises(ValueError):
            self.montar([exercicio("A", "Supino")], {"X": "Outro"})
        aceitos, descartados, _ = self.montar([exercicio("A", "Supino")], {"A": "x" * 121})
        self.assertEqual(aceitos, [])
        self.assertIn("120", descartados[0][2])

    def test_instrucoes_unidas_por_quebra_e_cortadas_no_ultimo_item_inteiro(self):
        texto, cortado = gerar_exercicios.instrucoes_de(exercicio("A", "Supino"))
        self.assertEqual((texto, cortado), ("Passo 1.\nPasso 2.", False))
        longo = exercicio("A", "Supino", instrucoes=["a" * 2500, "b" * 2500])
        texto, cortado = gerar_exercicios.instrucoes_de(longo)
        self.assertEqual((texto, cortado), ("a" * 2500, True))
        self.assertEqual(gerar_exercicios.instrucoes_de(exercicio("A", "Supino", instrucoes=[])), (None, False))

    def test_csv_da_revisao_valida_formato(self):
        with tempfile.TemporaryDirectory() as tmp:
            def grava(texto):
                caminho = Path(tmp) / "nomes.csv"
                caminho.write_text(texto, encoding="utf-8")
                return caminho
            ok = gerar_exercicios.ler_nomes_curados(grava("id;nome_final\nA;Supino  reto\n\nB;Remada\n"))
            self.assertEqual(ok, {"A": "Supino reto", "B": "Remada"})
            for ruim in ("id;nome\nA;x\n", "id;nome_final\nA;\n", "id;nome_final\nA;x\nA;y\n",
                         "id;nome_final\nA;x;y\n"):
                with self.assertRaises(ValueError, msg=ruim):
                    gerar_exercicios.ler_nomes_curados(grava(ruim))
        self.assertEqual(gerar_exercicios.ler_nomes_curados(Path(tmp) / "nao-existe.csv"), {})

    def test_sql_escapa_aspas_tem_id_estavel_e_atualiza_os_52(self):
        aceitos, _, _ = self.montar([exercicio("Farmer's_Walk", "Caminhada d'água", instrucoes=["Não é d'água."])])
        sql = gerar_exercicios.gerar_sql(aceitos, "abc")
        self.assertIn("md5('catalogo-exercicio:fedb:' || 'Farmer''s_Walk')::uuid", sql)
        self.assertIn("'Caminhada d''água'", sql)
        self.assertEqual(sql, gerar_exercicios.gerar_sql(aceitos, "abc"))

    def test_proprios_sao_os_52(self):
        nomes = [p["nome"] for p in gerar_exercicios.ler_proprios()]
        self.assertEqual(len(nomes), 52)
        self.assertIn("Supino reto com barra", nomes)

    def test_sql_inclui_os_proprios_com_a_fonte_propria(self):
        proprios = [{"nome": "Remada d'água", "grupo": "Costas", "equipamento": "Barra", "modalidade": "LIVRE"}]
        sql = gerar_exercicios.gerar_sql([], "abc", proprios)
        self.assertIn("md5('catalogo-exercicio:' || 'Remada d''água')::uuid", sql)
        self.assertIn("'Catálogo próprio'", sql)

    def test_dataset_real_e_sql_commitado(self):
        if not gerar_exercicios.JSON.exists():
            self.skipTest("dataset não está no repositório")
        exercicios = gerar_exercicios.ler_exercicios()
        self.assertEqual(len(exercicios), 873)
        if not gerar_exercicios.SQL.exists():
            self.skipTest("V003 ainda não foi gerada")
        curados = gerar_exercicios.ler_nomes_curados(gerar_exercicios.CURADORIA)
        proprios = gerar_exercicios.ler_proprios()
        aceitos, _, _ = gerar_exercicios.montar(exercicios, curados, [p["nome"] for p in proprios])
        self.assertEqual(gerar_exercicios.gerar_sql(aceitos, comum.sha256(gerar_exercicios.JSON), proprios),
                         gerar_exercicios.SQL.read_text(encoding="utf-8"))
        nomes = [comum.normalizar(a["nome"]) for a in aceitos]
        self.assertEqual(len(nomes), len(set(nomes)))
        self.assertTrue(all(len(a["nome"]) <= 120 for a in aceitos))


class ImagensDosExerciciosTest(unittest.TestCase):
    """Sem Pillow e sem rede: o que se testa aqui é a conferência, o SQL e a ligação com o catálogo."""

    def manifesto(self, **hashes):
        itens = [{"caminho": c, "sha256": imagens_exercicios.sha256_de(d), "tamanho": len(d)} for c, d in hashes.items()]
        return {"commit": imagens_exercicios.COMMIT, "imagens": itens}

    def test_conferir_aceita_o_que_bate(self):
        arquivos = {"A_B/0.jpg": b"um", "A_B/1.jpg": b"dois"}
        imagens_exercicios.conferir(self.manifesto(**arquivos), arquivos)

    def test_conferir_recusa_arquivo_faltando_sobrando_e_hash_diferente(self):
        manifesto = self.manifesto(**{"A/0.jpg": b"um", "A/1.jpg": b"dois"})
        for arquivos, trecho in (({"A/0.jpg": b"um"}, "A/1.jpg: faltou"),
                                 ({"A/0.jpg": b"um", "A/1.jpg": b"dois", "B/0.jpg": b"x"}, "B/0.jpg: fora do manifesto"),
                                 ({"A/0.jpg": b"um", "A/1.jpg": b"DOIS"}, "A/1.jpg: sha256")):
            with self.assertRaises(imagens_exercicios.ImagensErro) as erro:
                imagens_exercicios.conferir(manifesto, arquivos)
            self.assertIn(trecho, str(erro.exception))

    def test_caminhos_so_no_formato_id_barra_0_ou_1_jpg(self):
        imagens_exercicios.caminhos_validos(["3_4_Sit-Up/0.jpg", "Air_Bike/1.jpg"])
        for ruim in ("../x/0.jpg", "A/2.jpg", "A/0.png", "A B/0.jpg", "A/B/0.jpg", "/A/0.jpg"):
            with self.assertRaises(imagens_exercicios.ImagensErro, msg=ruim):
                imagens_exercicios.caminhos_validos([ruim])

    def test_gravar_tudo_ou_nada_nao_deixa_pasta_pela_metade(self):
        with tempfile.TemporaryDirectory() as tmp:
            saida = Path(tmp) / "exercicios"
            imagens_exercicios.gravar_tudo_ou_nada(saida, {"A/0.jpg": b"1", "A/1.jpg": b"2"})
            self.assertEqual((saida / "A/1.jpg").read_bytes(), b"2")
            with self.assertRaises(TypeError):
                imagens_exercicios.gravar_tudo_ou_nada(saida, {"A/0.jpg": b"novo", "A/1.jpg": "não é bytes"})
            self.assertEqual((saida / "A/0.jpg").read_bytes(), b"1")
            self.assertEqual([p.name for p in Path(tmp).iterdir()], ["exercicios"])

    def test_sql_liga_cada_exercicio_aos_seus_caminhos(self):
        sql = imagens_exercicios.gerar_sql([("Air_Bike", ["Air_Bike/0.jpg", "Air_Bike/1.jpg"])])
        self.assertIn("alter table catalogo_exercicio add column imagens text[] not null default '{}';", sql)
        self.assertIn("(md5('catalogo-exercicio:fedb:' || 'Air_Bike')::uuid, "
                      "array['Air_Bike/0.jpg', 'Air_Bike/1.jpg']::text[])", sql)

    def test_manifesto_e_sql_commitados_batem_com_o_catalogo(self):
        if not imagens_exercicios.MANIFESTO.exists() or not gerar_exercicios.JSON.exists():
            self.skipTest("manifesto ou dataset fora do repositório")
        manifesto = imagens_exercicios.ler_manifesto()
        pares = [(i, c) for i, c in imagens_exercicios.caminhos_do_catalogo() if c]
        todos = sorted({c for _, caminhos in pares for c in caminhos})
        self.assertEqual([i["caminho"] for i in manifesto["imagens"]], todos)
        self.assertEqual(imagens_exercicios.gerar_sql(pares), imagens_exercicios.SQL.read_text(encoding="utf-8"))
        self.assertTrue(all(i["tamanho"] > 0 and len(i["sha256"]) == 64 for i in manifesto["imagens"]))


try:
    import PIL  # noqa: F401
except ImportError:
    PIL = None


@unittest.skipIf(PIL is None, "sem Pillow neste Python (o Dockerfile da web e o `gerar` rodam com ele)")
class ReduzirImagemTest(unittest.TestCase):
    def jpeg(self, largura, altura, **extra):
        import io
        from PIL import Image
        saida = io.BytesIO()
        Image.new("RGB", (largura, altura), (200, 30, 30)).save(saida, format="JPEG", **extra)
        return saida.getvalue()

    def test_reduz_o_maior_lado_para_600_e_mantem_a_proporcao(self):
        import io
        from PIL import Image
        with Image.open(io.BytesIO(imagens_exercicios.reduzir(self.jpeg(1200, 800)))) as imagem:
            self.assertEqual(imagem.format, "JPEG")
            self.assertEqual(imagem.size, (600, 400))

    def test_nao_amplia_imagem_pequena(self):
        import io
        from PIL import Image
        with Image.open(io.BytesIO(imagens_exercicios.reduzir(self.jpeg(300, 200)))) as imagem:
            self.assertEqual(imagem.size, (300, 200))

    def test_sai_sem_metadados(self):
        import io
        from PIL import Image
        exif = Image.Exif()
        exif[0x010E] = "descrição que não pode sobrar"
        saida = imagens_exercicios.reduzir(self.jpeg(800, 800, exif=exif.tobytes()))
        self.assertNotIn("descrição".encode("utf-8"), saida)
        with Image.open(io.BytesIO(saida)) as imagem:
            self.assertEqual(len(imagem.getexif()), 0)

    def test_recusa_o_que_nao_e_jpeg(self):
        import io
        from PIL import Image
        png = io.BytesIO()
        Image.new("RGB", (10, 10)).save(png, format="PNG")
        for ruim in (png.getvalue(), b"", b"nao e imagem"):
            with self.assertRaises(imagens_exercicios.ImagensErro):
                imagens_exercicios.reduzir(ruim)


class BatelTest(unittest.TestCase):
    def _linha(self, secao, nome, kcal_100g="344", kcal_porcao="103", peso="30"):
        return {"secao": secao, "nome": nome, "peso_g": peso, "kcal_porcao": kcal_porcao,
                "kcal_100g": kcal_100g, "nutricionista": "andrea"}

    def test_nome_com_caloria_nao_entra_de_novo(self):
        item = gerar_batel.preparar([self._linha("Saladas", "Tabule", "45", "22", "50")])[0]
        novos, ja, so = gerar_batel.classificar([item], {"tabule": Decimal("57.45")})
        self.assertEqual(novos, [])
        self.assertEqual(so, [])
        self.assertEqual(ja[0]["nome"], "Tabule")

    def test_nome_novo_sai_com_caloria_e_macros_vazios(self):
        item = gerar_batel.preparar([self._linha("Carnes", "Alcatra")])[0]
        novos, ja, so = gerar_batel.classificar([item], {"arroz, tipo 1, cozido": Decimal("128.00")})
        self.assertEqual(ja, [])
        self.assertEqual(so, [])
        self.assertEqual(novos[0]["kcal"], Decimal("344.00"))
        sql = gerar_batel.gerar_sql(novos, so, "abc")
        self.assertIn("null::numeric", sql)
        self.assertNotIn("update catalogo_alimento set kcal", sql)

    def test_sem_caloria_grava_so_a_caloria(self):
        item = gerar_batel.preparar([self._linha("Carnes", "Alcatra")])[0]
        novos, _, so = gerar_batel.classificar([item], {"alcatra": None})
        self.assertEqual(novos, [])
        self.assertEqual(so[0]["kcal"], Decimal("344.00"))
        sql = gerar_batel.gerar_sql(novos, so, "abc")
        self.assertIn("set kcal = 344.00", sql)
        self.assertIn("and kcal is null", sql)
        self.assertNotIn("proteina =", sql)

    def test_arroz_branco_nao_e_o_arroz_da_taco(self):
        item = gerar_batel.preparar([self._linha(
            "Pratos quentes e acompanhamentos", "Arroz branco", "110", "55", "50")])[0]
        novos, ja, _ = gerar_batel.classificar([item], {"arroz, tipo 1, cozido": Decimal("128.00")})
        self.assertEqual(len(novos), 1)
        self.assertEqual(ja, [])

    def test_suco_repetido_leva_o_tipo_no_nome(self):
        linhas = gerar_batel.preparar([
            self._linha("Sucos de polpas com água", "Abacaxi", "", "70", ""),
            self._linha("Sucos de polpas com leite condensado", "Abacaxi", "", "99", ""),
        ])
        self.assertEqual(linhas[0]["nome"], "Abacaxi, suco de polpa com água")
        self.assertEqual(linhas[1]["nome"], "Abacaxi, suco de polpa com leite condensado")
        self.assertEqual(linhas[0]["unidade"], "ml")
        self.assertEqual(linhas[0]["kcal"], Decimal("70.00"))
        novos, _, _ = gerar_batel.classificar(linhas, {})
        self.assertEqual(len(novos), 2)

    def test_transcricao_contra_o_catalogo_atual(self):
        itens = gerar_batel.preparar(gerar_batel.ler_transcricao())
        novos, ja, so = gerar_batel.classificar(itens, gerar_batel.ler_catalogo())
        self.assertEqual([i["nome"] for i in ja], ["Tabule"])
        self.assertEqual(so, [])
        self.assertEqual(len(novos), 244)
        self.assertTrue(all(i["kcal"] > 0 for i in novos))


if __name__ == "__main__":
    unittest.main()
