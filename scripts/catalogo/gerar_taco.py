"""Gera a migration V002 (catálogo de alimentos da TACO), a V089 (fibra do catálogo), a V161 (leitura direta) e o
relatório da importação.

Fonte oficial: planilha do NEPA/UNICAMP em dados/fontes/taco/. O PDF da mesma edição só serve para
conferir os valores. Valor ausente nunca vira zero: o alimento sai do catálogo e vai para o relatório.
Só `Tr` e `NA` viram 0, e ficam registrados.
A fibra (V089) segue as mesmas regras de `Tr` e `NA`, mas nunca tira o alimento do catálogo: sem análise, a fibra fica nula.
A V161 corrige a regra (Gustavo): `Tr` = 0 com a marca em `tracos`; `NA` e o campo vazio = nulo, nunca 0; `*` nunca
entra. Ela anula os 0 que a V002/V089 gravaram por `NA`, grava o sódio e insere os dois itens que a regra nova aceita.
A V002 e a V089 continuam saindo exatamente como estão (migration publicada não muda).

Uso (na raiz do repositório): python scripts/catalogo/gerar_taco.py
"""
import re
import shutil
import subprocess
import sys
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import comum  # noqa: E402

PLANILHA = comum.RAIZ / "dados/fontes/taco/Taco-4a-Edicao.xlsx"
PDF = comum.RAIZ / "dados/fontes/taco/taco_4_edicao_ampliada_e_revisada.pdf"
SQL = comum.RAIZ / "api/src/main/resources/db/migration/V002__catalogo_taco.sql"
SQL_FIBRA = comum.RAIZ / "api/src/main/resources/db/migration/V089__fibra_do_alimento.sql"
SQL_LEITURA_DIRETA = comum.RAIZ / "api/src/main/resources/db/migration/V161__taco_leitura_direta.sql"
RELATORIO = comum.RAIZ / "dados/relatorios/taco-importacao.md"

FONTE = "TACO 4ª ed. (2011), NEPA/UNICAMP"
CITACAO = ("NEPA/UNICAMP. Tabela Brasileira de Composição de Alimentos – TACO. 4. ed. rev. e ampl. "
           "Campinas: NEPA/UNICAMP, 2011.")

# nutriente -> coluna da planilha (aba "CMVCol taco3"), casas decimais impressas no PDF
NUTRIENTES = {
    "kcal": ("D", 0),
    "proteina": ("F", 1),
    "gordura": ("G", 1),
    "carboidrato": ("I", 1),
}
# Fibra alimentar: coluna J da planilha, 1 casa no PDF (oitava coluna da linha: umidade, kcal, kJ, proteína, lipídeos,
# colesterol, carboidrato, fibra). Fica fora de NUTRIENTES de propósito: os alimentos da V002 já estão decididos pelos
# quatro nutrientes e a fibra sem análise não descarta ninguém.
FIBRA = ("J", 1)
LIMITE_KCAL = Decimal("950")
LIMITE_MACRO = Decimal("100.05")  # g por 100 g; folga de arredondamento para óleos (100,0)
# O carboidrato da TACO é "por diferença" e sai da conta com resíduo negativo minúsculo (ex.: -0,027), que o
# PDF imprime como 0,0. Resíduo acima disto vira 0; abaixo, o valor é impossível e o alimento é descartado.
RESIDUO_NEGATIVO = Decimal("-0.05")
CASAS = Decimal("0.01")  # numeric(8,2)
# Nº do alimento -> número da nota de rodapé que a planilha colou no fim do nome (ver legenda "Teores alcoólicos").
NOTAS_DE_RODAPE = {472: "1", 474: "2"}
# Sódio (mg por 100 g): coluna R da planilha, 2 casas no banco (numeric(10,2)). Fica de fora da V002 e da V089.
SODIO = ("R", 2)
LIMITE_SODIO = Decimal("100000")  # 100 g de sódio em 100 g: acima disso o valor é impossível
TRACOS_MAXIMO = 60  # varchar(60) da V001
# Nome que a planilha traz errado, só na V161 (a V002 o descartou e não muda). O 540 veio só com "L"; o PDF da mesma
# edição (Tabela 1, "Nomes diferentes" do relatório) e o CSV do brolesi/taco (data/processed/taco/taco_composicao.csv,
# conferido em 17/12/2026, com os mesmos valores da planilha) trazem "Feijoada".
NOMES_CORRIGIDOS = {540: "Feijoada"}
# Fatores dos itens que a V161 insere, iguais a FatoresDeRendimento.estimar(nome, grupo, kcal, 100, "g") (como a V060 e a
# V130 fazem no catálogo; o Python não reimplementa a regra). TacoLeituraDiretaMigrationTest confere com o Java.
FATORES_DOS_NOVOS = {472: (Decimal("1.00"), Decimal("1.00")), 540: (Decimal("1.00"), Decimal("1.00"))}


def normalizar_marcador(bruto):
    """Devolve ('numero', Decimal) | ('traco',) | ('na',) | ('ausente', motivo)."""
    if bruto is None:
        return ("ausente", "campo vazio na planilha (análise não solicitada)")
    if isinstance(bruto, float):
        return ("numero", Decimal(repr(bruto)))
    texto = bruto.strip()
    chave = texto.lower()
    if chave == "tr":
        return ("traco",)
    if chave == "na":
        return ("na",)
    if re.fullmatch(r"-?\d+(,\d+)?", texto):
        return ("numero", Decimal(texto.replace(",", ".")))
    if texto == "*":
        return ("ausente", "'*' (análise sendo reavaliada, segundo a legenda)")
    return ("ausente", f"valor não numérico '{texto}'")


def ler_alimentos(linhas):
    """Percorre a planilha e devolve a lista de alimentos com os valores brutos."""
    grupo = None
    alimentos = []
    for numero_linha in sorted(linhas):
        celulas = linhas[numero_linha]
        codigo = celulas.get("A")
        nome = celulas.get("B")
        if isinstance(codigo, float) and float(codigo).is_integer() and isinstance(nome, str):
            nome = re.sub(r"\s+", " ", nome).strip()
            nota = NOTAS_DE_RODAPE.get(int(codigo))
            if nota and nome.endswith(" " + nota):
                nome = nome[: -len(nota)].strip()
            alimentos.append({
                "linha": numero_linha,
                "codigo": int(codigo),
                "nome": nome,
                "grupo": grupo,
                "brutos": {n: celulas.get(col) for n, (col, _) in NUTRIENTES.items()},
                "fibra_bruta": celulas.get(FIBRA[0]),
                "sodio_bruto": celulas.get(SODIO[0]),
            })
        elif isinstance(codigo, str) and nome is None and len(celulas) == 1:
            if not codigo.startswith(("Número", "Alimento")):
                grupo = codigo
    return alimentos


def arredondar(valor):
    return valor.quantize(CASAS, rounding=ROUND_HALF_UP)


def tratar_fibra(bruto):
    """Fibra como os macros tratam `Tr`/`NA` (0; `Tr` fica marcado), mas sem descartar o alimento: o que não tem
    valor possível devolve `valor` None (fica nulo no banco, nunca zero) e o `motivo` vai ao relatório."""
    lido = normalizar_marcador(bruto)
    if lido[0] == "numero":
        if 0 <= lido[1] <= LIMITE_MACRO:
            return {"valor": arredondar(lido[1]), "marca": None, "motivo": None}
        return {"valor": None, "marca": None, "motivo": f"valor fora do possível ({lido[1].quantize(Decimal('0.01'))})"}
    if lido[0] in ("traco", "na"):
        return {"valor": Decimal("0.00"), "marca": lido[0], "motivo": None}
    return {"valor": None, "marca": None, "motivo": lido[1]}


def montar(alimentos):
    """Aplica as regras de docs/catalogo.md. Devolve (aceitos, descartados, contagem de marcadores)."""
    aceitos, descartados = [], []
    vistos = {}
    contagem = {"traco": {n: 0 for n in NUTRIENTES}, "na": {n: 0 for n in NUTRIENTES}}
    for a in alimentos:
        valores, tracos, nas, motivos, residuos = {}, [], [], [], []
        if len(re.sub(r"[^\w]", "", a["nome"])) < 3:
            motivos.append(f"nome inválido na planilha ('{a['nome']}'); fica de fora")
        for nome_nutriente, bruto in a["brutos"].items():
            lido = normalizar_marcador(bruto)
            tipo = lido[0]
            if tipo == "numero":
                valor = lido[1]
                limite = LIMITE_KCAL if nome_nutriente == "kcal" else LIMITE_MACRO
                if RESIDUO_NEGATIVO < valor < 0:
                    valores[nome_nutriente] = Decimal("0.00")
                    residuos.append(f"{nome_nutriente} {valor.quantize(Decimal('0.0001'))}")
                elif valor < 0 or valor > limite:
                    motivos.append(f"{nome_nutriente}: valor fora do possível ({valor.quantize(Decimal('0.01'))})")
                else:
                    valores[nome_nutriente] = arredondar(valor)
            elif tipo == "traco":
                valores[nome_nutriente] = Decimal("0.00")
                tracos.append(nome_nutriente)
            elif tipo == "na":
                valores[nome_nutriente] = Decimal("0.00")
                nas.append(nome_nutriente)
            else:
                motivos.append(f"{nome_nutriente}: {lido[1]}")
        if motivos:
            descartados.append({**a, "motivo": "; ".join(motivos)})
            continue
        chave = comum.normalizar(a["nome"])
        if chave in vistos:
            descartados.append({**a, "motivo": f"nome duplicado do alimento {vistos[chave]}"})
            continue
        vistos[chave] = a["codigo"]
        for n in tracos:
            contagem["traco"][n] += 1
        for n in nas:
            contagem["na"][n] += 1
        aceitos.append({**a, "valores": valores, "tracos": tracos, "nas": nas, "residuos": residuos,
                        "fibra": tratar_fibra(a.get("fibra_bruta"))})
    return aceitos, descartados, contagem


def gerar_sql(aceitos, sha):
    linhas = [
        "-- Catálogo público de alimentos: TACO 4ª edição.",
        f"-- GERADO por scripts/catalogo/gerar_taco.py a partir de dados/fontes/taco/{PLANILHA.name}",
        f"-- (sha256 {sha}). Não editar à mão.",
        f"-- Fonte: {CITACAO}",
        "-- Valores por 100 g de parte comestível. `Tr` e `NA` da tabela viram 0 (o nutriente `Tr` fica em `tracos`).",
        "-- Alimento com valor sem análise não entra (ver dados/relatorios/taco-importacao.md).",
        "",
    ]
    for bloco in comum.blocos(aceitos, 200):
        linhas.append("insert into catalogo_alimento (id, nome, base_quantidade, base_unidade, kcal, proteina, "
                      "carboidrato, gordura, gramas_por_unidade, fonte, grupo, codigo_fonte, tracos, nome_busca) values")
        valores = []
        for a in bloco:
            v = a["valores"]
            tracos = ",".join(a["tracos"]) if a["tracos"] else None
            valores.append(
                f"  (md5('catalogo-alimento:taco:{a['codigo']}')::uuid, {comum.sql_texto(a['nome'])}, 100, 'g', "
                f"{v['kcal']}, {v['proteina']}, {v['carboidrato']}, {v['gordura']}, null, {comum.sql_texto(FONTE)}, "
                f"{comum.sql_texto(a['grupo'])}, {comum.sql_texto(str(a['codigo']))}, {comum.sql_texto(tracos)}, "
                f"{comum.sql_texto(comum.normalizar(a['nome']))})")
        linhas.append(",\n".join(valores) + ";")
        linhas.append("")
    return "\n".join(linhas)


DDL_FIBRA = """-- Fibra (g por 100 g) do alimento da biblioteca e do catálogo. Nula = sem dado ("—" na tela), nunca zero.
ALTER TABLE alimento ADD COLUMN fibra numeric(8,2);
ALTER TABLE catalogo_alimento ADD COLUMN fibra numeric(8,2);
"""

# Mesma regra da V038 (nome sem diferença de caixa e espaços nas pontas, uma única correspondência no catálogo), só
# para o alimento vindo do catálogo e ainda sem fibra: nunca sobrescreve o que o treinador digitou.
BIBLIOTECA_FIBRA = """-- Os alimentos da biblioteca que vieram do catálogo ganham a fibra do item de mesmo nome, só quando há exatamente
-- um item correspondente com fibra. Não sobrescreve nada (a coluna é nova, mas o filtro deixa a regra explícita).
update alimento as a
set fibra = c.fibra
from catalogo_alimento as c
where a.origem = 'CATALOGO'
  and a.fibra is null
  and c.fibra is not null
  and lower(btrim(a.nome)) = lower(btrim(c.nome))
  and (select count(*) from catalogo_alimento as c2 where lower(btrim(c2.nome)) = lower(btrim(a.nome))) = 1;
"""


def tracos_com_fibra(a):
    """`tracos` do alimento com a fibra no fim, quando ela é `Tr` (a ordem dos demais é a da V002)."""
    return ",".join(a["tracos"] + ["fibra"]) if a["fibra"]["marca"] == "traco" else None


def gerar_sql_fibra(aceitos, sha):
    linhas = [
        "-- Fibra do alimento (g por 100 g) e fibra do catálogo da TACO 4ª edição.",
        f"-- GERADO por scripts/catalogo/gerar_taco.py a partir de dados/fontes/taco/{PLANILHA.name}",
        f"-- (sha256 {sha}). Não editar à mão.",
        f"-- Fonte: {CITACAO}",
        "-- Coluna \"Fibra\" da planilha. `Tr` e `NA` viram 0 como nos demais nutrientes (o `Tr` entra em `tracos`).",
        "-- Fibra sem análise fica nula e não aparece aqui (ver dados/relatorios/taco-importacao.md).",
        "",
        DDL_FIBRA,
    ]
    com_fibra = [a for a in aceitos if a["fibra"]["valor"] is not None]
    for bloco in comum.blocos(com_fibra, 200):
        linhas.append("update catalogo_alimento as c set fibra = v.fibra, tracos = coalesce(v.tracos, c.tracos)")
        linhas.append("from (values")
        valores = [f"  (md5('catalogo-alimento:taco:{a['codigo']}')::uuid, {a['fibra']['valor']}, "
                   f"{comum.sql_texto(tracos_com_fibra(a))})" for a in bloco]
        linhas.append(",\n".join(valores))
        linhas.append(") as v(id, fibra, tracos)")
        linhas.append("where c.id = v.id;")
        linhas.append("")
    linhas.append(BIBLIOTECA_FIBRA)
    return "\n".join(linhas)


# ---- leitura direta (V161) ----

NUTRIENTES_DIRETOS = ("kcal", "proteina", "gordura", "carboidrato", "fibra", "sodio")  # ordem de `tracos`


def classificar(bruto, limite):
    """Regra da V161: ('numero', Decimal) | ('traco', 0) | ('nulo', None) para `NA` ou campo vazio (sem dado, nunca 0)
    | ('fora', motivo) para `*`, texto ou valor impossível."""
    if bruto is None:
        return ("nulo", None)
    lido = normalizar_marcador(bruto)
    if lido[0] == "numero":
        valor = lido[1]
        if RESIDUO_NEGATIVO < valor < 0:
            return ("numero", Decimal("0.00"))
        if valor < 0 or valor > limite:
            return ("fora", f"valor fora do possível ({valor.quantize(Decimal('0.01'))})")
        return ("numero", arredondar(valor))
    if lido[0] == "traco":
        return ("traco", Decimal("0.00"))
    if lido[0] == "na":
        return ("nulo", None)
    return ("fora", lido[1])


def ler_direto(a):
    """Valores do alimento pela regra da V161. Macros `fora` tiram o alimento; fibra e sódio `fora` ficam nulos."""
    brutos = {**a["brutos"], "fibra": a.get("fibra_bruta"), "sodio": a.get("sodio_bruto")}
    limites = {"kcal": LIMITE_KCAL, "fibra": LIMITE_MACRO, "sodio": LIMITE_SODIO}
    valores, tracos, motivos = {}, [], []
    for n in NUTRIENTES_DIRETOS:
        tipo, valor = classificar(brutos[n], limites.get(n, LIMITE_MACRO))
        if tipo == "fora":
            if n in NUTRIENTES:
                motivos.append(f"{n}: {valor}")
            valor = None
        elif tipo == "traco":
            tracos.append(n)
        valores[n] = valor
    texto = ",".join(tracos) or None
    assert texto is None or len(texto) <= TRACOS_MAXIMO, a["codigo"]
    return {"valores": valores, "tracos": texto, "motivos": motivos}


def montar_leitura_direta(alimentos, aceitos):
    """Aplica a V161 à planilha. Devolve {novos, fora, nulos, diretos}:
    - novos: os que a V002 descartou e agora entram (nome corrigido, nunca com `*`), com os valores diretos;
    - fora: os que continuam de fora, com o motivo;
    - nulos: {nutriente: [alimento da V002]} cujo 0 gravado pela V002/V089 era `NA` ou vazio e vira nulo;
    - diretos: {codigo: valores diretos} dos aceitos da V002 (sódio e `tracos` completo)."""
    da_v002 = {a["codigo"]: a for a in aceitos}
    vistos = {comum.normalizar(a["nome"]) for a in aceitos}
    novos, fora, diretos = [], [], {}
    nulos = {n: [] for n in NUTRIENTES_DIRETOS if n != "sodio"}
    for a in alimentos:
        direto = ler_direto(a)
        if a["codigo"] in da_v002:
            v002 = da_v002[a["codigo"]]
            assert not direto["motivos"], a["codigo"]  # a V002 já aceitou: a regra nova não pode tirá-lo
            for n in nulos:
                gravado = v002["fibra"]["valor"] if n == "fibra" else v002["valores"][n]
                if direto["valores"][n] is None and gravado is not None:
                    nulos[n].append(a)
            diretos[a["codigo"]] = direto
            continue
        nome = NOMES_CORRIGIDOS.get(a["codigo"], a["nome"])
        motivos = list(direto["motivos"])
        if len(re.sub(r"[^\w]", "", nome)) < 3:
            motivos.append(f"nome inválido na planilha ('{nome}')")
        elif comum.normalizar(nome) in vistos:
            motivos.append("nome duplicado")
        if motivos:
            fora.append({**a, "motivo": "; ".join(motivos)})
            continue
        vistos.add(comum.normalizar(nome))
        novos.append({**a, "nome": nome, "nome_planilha": a["nome"], **direto})
    return {"novos": novos, "fora": fora, "nulos": nulos, "diretos": diretos}


def gerar_sql_leitura_direta(aceitos, direta, sha):
    linhas = [
        "-- TACO 4ª edição como base de leitura direta: NA e vazio = nulo, sódio e os itens que faltavam.",
        f"-- GERADO por scripts/catalogo/gerar_taco.py a partir de dados/fontes/taco/{PLANILHA.name}",
        f"-- (sha256 {sha}). Não editar à mão.",
        f"-- Fonte: {CITACAO}",
        "-- Regra: `Tr` = 0 com a marca em `tracos`; `NA` e o campo vazio = nulo (sem dado), nunca 0; `*` nunca entra.",
        "-- Só as linhas da TACO mudam; nada em `alimento` nem nas dietas (ver dados/relatorios/taco-importacao.md).",
        "",
        "-- Sem dado de energia (o sal): a kcal do catálogo passa a aceitar nulo. Sódio em mg por 100 g; nulo = sem dado.",
        "ALTER TABLE catalogo_alimento ALTER COLUMN kcal DROP NOT NULL;",
        "ALTER TABLE catalogo_alimento ADD COLUMN sodio numeric(10,2);",
        "",
        "-- O 0 que a V002 e a V089 gravaram por `NA` vira nulo.",
    ]
    for n, lista in direta["nulos"].items():
        if not lista:
            continue
        codigos = ", ".join(comum.sql_texto(str(a["codigo"])) for a in lista)
        linhas.append(f"update catalogo_alimento set {n} = null where fonte = {comum.sql_texto(FONTE)} "
                      f"and codigo_fonte in ({codigos}) and {n} = 0;")
    linhas.append("")
    linhas.append("-- Sódio (`Tr` = 0 e `sodio` no fim de `tracos`); sem dado, fica nulo e não aparece aqui.")
    com_sodio = [a for a in aceitos if direta["diretos"][a["codigo"]]["valores"]["sodio"] is not None]
    for bloco in comum.blocos(com_sodio, 200):
        linhas.append("update catalogo_alimento as c set sodio = v.sodio, tracos = coalesce(v.tracos, c.tracos)")
        linhas.append("from (values")
        valores = []
        for a in bloco:
            d = direta["diretos"][a["codigo"]]
            tracos = d["tracos"] if "sodio" in (d["tracos"] or "").split(",") else None
            valores.append(f"  (md5('catalogo-alimento:taco:{a['codigo']}')::uuid, {d['valores']['sodio']}, "
                           f"{comum.sql_texto(tracos)})")
        linhas.append(",\n".join(valores))
        linhas.append(") as v(id, sodio, tracos)")
        linhas.append("where c.id = v.id;")
        linhas.append("")
    if direta["novos"]:
        linhas.append("-- Itens que a V002 descartou e a regra nova aceita (valor sem dado fica nulo).")
        linhas.append("insert into catalogo_alimento (id, nome, base_quantidade, base_unidade, kcal, proteina, carboidrato, "
                      "gordura, fibra, sodio, gramas_por_unidade, fonte, grupo, codigo_fonte, tracos, nome_busca, "
                      "fator_correcao, fator_coccao) values")
        valores = []
        for a in direta["novos"]:
            v = a["valores"]
            fc, fcc = FATORES_DOS_NOVOS[a["codigo"]]
            valores.append(
                f"  (md5('catalogo-alimento:taco:{a['codigo']}')::uuid, {comum.sql_texto(a['nome'])}, 100, 'g', "
                f"{comum.sql_numero(v['kcal'])}, {comum.sql_numero(v['proteina'])}, {comum.sql_numero(v['carboidrato'])}, "
                f"{comum.sql_numero(v['gordura'])}, {comum.sql_numero(v['fibra'])}, {comum.sql_numero(v['sodio'])}, null, "
                f"{comum.sql_texto(FONTE)}, {comum.sql_texto(a['grupo'])}, {comum.sql_texto(str(a['codigo']))}, "
                f"{comum.sql_texto(a['tracos'])}, {comum.sql_texto(comum.normalizar(a['nome']))}, {fc}, {fcc})")
        linhas.append(",\n".join(valores))
        linhas.append("on conflict (id) do nothing;")
        linhas.append("")
    return "\n".join(linhas)


# ---- conferência com o PDF ----

_TOKEN = r"(?:\d+(?:,\d+)?[a-z]?|Tr|NA|\*)"
_LINHA_PDF = re.compile(rf"^\s*(\d{{1,3}})\s+([^\W\d].*?)\s+({_TOKEN}(?:\s+{_TOKEN})*)\s*$")


def ler_pdf(caminho):
    """Texto do PDF por `pdftotext -raw` (uma linha por alimento). Devolve {codigo: (nome, [tokens])} ou None."""
    if not shutil.which("pdftotext") or not Path(caminho).exists():
        return None
    saida = subprocess.run(
        ["pdftotext", "-enc", "UTF-8", "-raw", "-f", "29", "-l", "68", str(caminho), "-"],
        capture_output=True, check=True).stdout.decode("utf-8", errors="replace")
    achados = {}
    for linha in saida.splitlines():
        m = _LINHA_PDF.match(linha)
        if m:
            achados.setdefault(int(m.group(1)), (m.group(2).strip(), m.group(3).split()))
    return achados


def _mostrar(bruto):
    return f"{bruto:.4f}" if isinstance(bruto, float) else bruto


def conferir(alimentos, pdf):
    """Compara os 4 valores e o nome. Devolve (divergencias, nomes_diferentes, nao_conferidos, conferidos)."""
    divergencias, nomes, nao_conferidos, conferidos = [], [], [], 0
    for a in alimentos:
        achado = pdf.get(a["codigo"])
        if achado is None:
            nao_conferidos.append((a, "linha não encontrada no PDF"))
            continue
        nome_pdf, tokens = achado
        nota = NOTAS_DE_RODAPE.get(a["codigo"])
        if nota and tokens and tokens[0] == nota:
            tokens = tokens[1:]  # a nota de rodapé do nome, lida como se fosse uma coluna
        if comum.normalizar(nome_pdf) != comum.normalizar(a["nome"]):
            nomes.append((a["codigo"], a["nome"], nome_pdf))
        # linha completa: umidade, kcal, kJ, proteína, lipídeos, colesterol, carboidrato, ...
        if len(tokens) < 11:
            nao_conferidos.append((a, "linha do PDF com colunas em branco; posição dos valores incerta"))
            continue
        pdf_valores = {"kcal": tokens[1], "proteina": tokens[3], "gordura": tokens[4], "carboidrato": tokens[6],
                       "fibra": tokens[7]}
        conferidos += 1
        for nutriente, (_, casas) in {**NUTRIENTES, "fibra": FIBRA}.items():
            bruto = a.get("fibra_bruta") if nutriente == "fibra" else a["brutos"][nutriente]
            lido = normalizar_marcador(bruto)
            esperado = pdf_valores[nutriente]
            if lido[0] == "numero":
                if not re.fullmatch(r"\d+(,\d+)?", esperado):
                    divergencias.append((a["codigo"], a["nome"], nutriente, _mostrar(bruto), esperado))
                    continue
                unidade = Decimal(1).scaleb(-casas)
                arredondado = lido[1].quantize(unidade, rounding=ROUND_HALF_UP)
                if arredondado != Decimal(esperado.replace(",", ".")):
                    divergencias.append((a["codigo"], a["nome"], nutriente, _mostrar(bruto), esperado))
            else:
                esperado_marca = {"traco": "Tr", "na": "NA"}.get(lido[0], "*")
                if esperado != esperado_marca:
                    divergencias.append((a["codigo"], a["nome"], nutriente, _mostrar(bruto), esperado))
    return divergencias, nomes, nao_conferidos, conferidos


def _tabela(cabecalho, linhas):
    if not linhas:
        return "_Nenhum._\n"
    saida = ["| " + " | ".join(cabecalho) + " |", "|" + "---|" * len(cabecalho)]
    for linha in linhas:
        saida.append("| " + " | ".join(str(c).replace("|", "\\|") for c in linha) + " |")
    return "\n".join(saida) + "\n"


def _secao_fibra(aceitos):
    """Fibra (V089): quantos receberam valor, `Tr`, `NA` e quais ficam sem fibra (nula, nunca zero)."""
    com_valor = [a for a in aceitos if a["fibra"]["valor"] is not None]
    tr = [a for a in com_valor if a["fibra"]["marca"] == "traco"]
    na = [a for a in com_valor if a["fibra"]["marca"] == "na"]
    sem = [a for a in aceitos if a["fibra"]["valor"] is None]
    return ["## Fibra (V089)", "",
            "Coluna \"Fibra\" da planilha, em g por 100 g. `Tr` e `NA` seguem os demais nutrientes (viram 0; o `Tr` entra em "
            "`tracos`), mas a fibra sem análise **não descarta** o alimento: fica nula (\"—\" na tela), nunca zero.", "",
            f"- Alimentos do catálogo com fibra gravada: **{len(com_valor)}** de {len(aceitos)}, sendo `Tr`: **{len(tr)}** "
            f"e `NA`: **{len(na)}** (gravados como 0).",
            f"- Sem fibra (nula): **{len(sem)}**.", "",
            _tabela(["Nº", "Alimento", "Motivo"], [(a["codigo"], a["nome"], a["fibra"]["motivo"]) for a in sem])]


def _secao_leitura_direta(aceitos, direta):
    """Leitura direta (V161): reconciliação, `NA` que viraram nulo, nome corrigido, sódio e a regra."""
    novos, fora, nulos = direta["novos"], direta["fora"], direta["nulos"]
    sodios = [d["valores"]["sodio"] for d in direta["diretos"].values()] + [a["valores"]["sodio"] for a in novos]
    sodio_tr = sum(1 for d in list(direta["diretos"].values()) + novos if "sodio" in (d["tracos"] or "").split(","))
    sem_sodio = [a for a in aceitos if direta["diretos"][a["codigo"]]["valores"]["sodio"] is None]
    sem_sodio += [a for a in novos if a["valores"]["sodio"] is None]
    corrigidos = [(a["codigo"], a["nome_planilha"], a["nome"]) for a in novos if a["nome"] != a["nome_planilha"]]
    r = ["## Leitura direta (V161)", "",
         "Regra (Gustavo): `Tr` = 0 com a marca em `tracos`; `NA` e o campo vazio = **nulo** (sem dado, \"—\" na tela), "
         "nunca 0; `*` (análise sendo reavaliada) nunca entra. A V002 e a V089 gravaram `NA` como 0: a V161 anula esses "
         "zeros só nas linhas da TACO, grava o sódio e insere os itens que a regra nova aceita. Nada muda em `alimento` "
         "nem nas dietas.", "",
         f"- Reconciliação: **{len(aceitos)}** na V002 + **{len(novos)}** novos = **{len(aceitos) + len(novos)}** itens "
         f"da TACO. Continuam de fora: **{len(fora)}**.", "",
         "### Novos", "",
         _tabela(["Nº", "Alimento", "Grupo", "Sem dado (nulo)"],
                 [(a["codigo"], a["nome"], a["grupo"],
                   ", ".join(n for n in NUTRIENTES_DIRETOS if a["valores"][n] is None) or "—") for a in novos]),
         "### Continuam de fora", "",
         _tabela(["Nº", "Alimento", "Motivo"], [(a["codigo"], a["nome"], a["motivo"]) for a in fora]),
         "### Nome corrigido", "",
         _tabela(["Nº", "Planilha", "Catálogo"], corrigidos),
         "Conferido no PDF da mesma edição (Tabela 1) e no CSV do brolesi/taco (`data/processed/taco/taco_composicao.csv`).", "",
         "### `NA` gravado como 0 que vira nulo", "",
         _tabela(["Nutriente", "Itens", "Nº"], [(n, len(lista), ", ".join(str(a["codigo"]) for a in lista) or "—")
                                                for n, lista in nulos.items()]),
         "### Sódio", "",
         f"Coluna \"Sódio\" da planilha, em mg por 100 g. Com valor: **{sum(1 for s in sodios if s is not None)}** "
         f"(sendo `Tr`: **{sodio_tr}**, gravados como 0 e marcados em `tracos`). Sem dado (nulo): **{len(sem_sodio)}**.", "",
         _tabela(["Nº", "Alimento"], [(a["codigo"], a["nome"]) for a in sem_sodio])]
    return r


def gerar_relatorio(alimentos, aceitos, descartados, contagem, sha, conferencia, sha_pdf, direta=None):
    r = [
        "# Importação da TACO — relatório",
        "",
        "GERADO por `scripts/catalogo/gerar_taco.py`. Não editar à mão.",
        "",
        f"- Fonte: {CITACAO}",
        f"- Planilha: `dados/fontes/taco/{PLANILHA.name}` (sha256 `{sha}`).",
        f"- Alimentos na planilha: **{len(alimentos)}**. Entram no catálogo: **{len(aceitos)}**. "
        f"Descartados: **{len(descartados)}**.",
        "",
        "## Marcadores gravados como 0",
        "",
        "`Tr` (traço) e `NA` (não aplicável) viram 0; `Tr` fica registrado em `tracos` e a tela mostra \"Tr\".",
        "",
        _tabela(["Nutriente", "Tr", "NA"], [(n, contagem["traco"][n], contagem["na"][n]) for n in NUTRIENTES]),
    ]
    na_kcal = [a for a in aceitos if "kcal" in a["nas"]]
    if na_kcal:
        r += ["Alimentos com a energia `NA` (gravada como 0 kcal, conforme a legenda da planilha): "
              + ", ".join(f"{a['codigo']} {a['nome']}" for a in na_kcal) + ".", ""]
    r += _secao_fibra(aceitos)
    com_residuo = [a for a in aceitos if a["residuos"]]
    r += ["## Resíduos negativos gravados como 0", "",
          "O carboidrato é calculado por diferença e, em alguns alimentos, sobra um resíduo negativo minúsculo "
          "(até -0,05 g). O PDF imprime 0,0; gravamos 0. Abaixo de -0,05 o alimento seria descartado.", "",
          _tabela(["Nº", "Alimento", "Valor na planilha"],
                  [(a["codigo"], a["nome"], ", ".join(a["residuos"])) for a in com_residuo]),
          "## Descartados", "",
          "Valor sem análise, em branco ou impossível: o alimento fica fora do catálogo (nunca vira zero).", "",
          _tabela(["Nº", "Alimento", "Grupo", "Motivo"],
                  [(a["codigo"], a["nome"], a["grupo"], a["motivo"]) for a in descartados])]
    r += ["## Conferência com o PDF oficial", ""]
    if conferencia is None:
        r += ["**Não feita**: `pdftotext` ou o PDF (`dados/fontes/taco/taco_4_edicao_ampliada_e_revisada.pdf`) "
              "não estavam disponíveis. A planilha oficial vale; nenhum valor foi comparado.", ""]
    else:
        divergencias, nomes, nao_conferidos, conferidos = conferencia
        r += [f"PDF: sha256 `{sha_pdf}` (TACO 4ª ed., 2011, Tabela 1). Compara energia, proteína, lipídeos, "
              "carboidrato e fibra de cada alimento: o valor da planilha, arredondado como o PDF imprime (kcal inteiro, "
              "gramas com 1 casa; a fibra entra na conferência), precisa ser igual ao impresso; `Tr`/`NA`/`*` precisam coincidir. "
              "Nada foi corrigido: a planilha oficial vale e o Gustavo decide.", "",
              f"- Alimentos com a linha inteira lida do PDF e conferidos: **{conferidos}**.",
              f"- Divergências: **{len(divergencias)}**.",
              f"- Não conferidos por leitura do PDF: **{len(nao_conferidos)}** (ver abaixo).",
              f"- Nomes diferentes entre planilha e PDF: **{len(nomes)}**.", "",
              "### Divergências", "",
              _tabela(["Nº", "Alimento", "Nutriente", "Planilha", "PDF"], divergencias),
              "### Nomes diferentes", "",
              _tabela(["Nº", "Planilha", "PDF"], nomes),
              "### Não conferidos", "",
              _tabela(["Nº", "Alimento", "Motivo"], [(a["codigo"], a["nome"], m) for a, m in nao_conferidos])]
    if direta is not None:
        r += _secao_leitura_direta(aceitos, direta)
    return "\n".join(r) + "\n"


def main():
    linhas = comum.ler_planilha(PLANILHA, 0)
    alimentos = ler_alimentos(linhas)
    aceitos, descartados, contagem = montar(alimentos)
    sha = comum.sha256(PLANILHA)
    comum.escrever(SQL, gerar_sql(aceitos, sha))
    comum.escrever(SQL_FIBRA, gerar_sql_fibra(aceitos, sha))
    direta = montar_leitura_direta(alimentos, aceitos)
    comum.escrever(SQL_LEITURA_DIRETA, gerar_sql_leitura_direta(aceitos, direta, sha))
    pdf = ler_pdf(PDF)
    conferencia = conferir(alimentos, pdf) if pdf else None
    sha_pdf = comum.sha256(PDF) if pdf else None
    comum.escrever(RELATORIO, gerar_relatorio(alimentos, aceitos, descartados, contagem, sha, conferencia, sha_pdf,
                                              direta))
    print(f"{len(alimentos)} na planilha, {len(aceitos)} no catálogo, {len(descartados)} descartados; "
          f"leitura direta: {len(aceitos) + len(direta['novos'])} itens ({len(direta['novos'])} novos)")
    if conferencia:
        print(f"conferência: {conferencia[3]} conferidos, {len(conferencia[0])} divergências, "
              f"{len(conferencia[2])} não conferidos, {len(conferencia[1])} nomes diferentes")


if __name__ == "__main__":
    main()
