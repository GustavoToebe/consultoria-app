"""Gera a classificação de alérgenos da API e a consulta de impacto a partir da planilha revisada (que não vai ao git).

Só os "Sim" saem da planilha: "Não", "Não sei" e sem linha têm o mesmo efeito no app ("Não conferido"), então nada aqui
permite dizer que um alimento não contém. As colunas "Revisado por" e "Observação" não são copiadas: a revisão foi por IA.

Uso: python scripts/catalogo/gerar_alergenos.py capturas/alergenos/revisao-de-alergenos-revisado.xlsx
"""
import json
import re
import sys
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
ARQUIVO = RAIZ / "api/src/main/resources/alergenos/classificacao.json"
CONSULTA = RAIZ / "scripts/manutencao/impacto-alergenos.sql"
VERSAO = "2026-12-30"

# Cabeçalho da planilha -> código (CuidadoSaude.Alergeno).
COLUNAS = {
    "Trigo": "TRIGO", "Centeio": "CENTEIO", "Cevada": "CEVADA", "Aveia": "AVEIA", "Crustáceos": "CRUSTACEOS",
    "Ovos": "OVOS", "Peixes": "PEIXES", "Amendoim": "AMENDOIM", "Soja": "SOJA", "Leite": "LEITE", "Amêndoa": "AMENDOA",
    "Avelã": "AVELA", "Castanha-de-caju": "CASTANHA_DE_CAJU", "Castanha-do-pará": "CASTANHA_DO_PARA",
    "Macadâmia": "MACADAMIA", "Nozes": "NOZES", "Pecã": "PECA", "Pistache": "PISTACHE", "Pinoli": "PINOLI",
    "Castanha-portuguesa": "CASTANHA_PORTUGUESA", "Gergelim": "GERGELIM", "Tremoço": "TREMOCO", "Mostarda": "MOSTARDA",
    "Aipo": "AIPO", "Moluscos": "MOLUSCOS", "Trigo-sarraceno": "TRIGO_SARRACENO", "Lactose": "LACTOSE", "Glúten": "GLUTEN",
}

# A planilha revisada traz este nome sem as vírgulas do catálogo (V027); sem a troca, o alimento ficaria sem alerta.
NOMES = {"Queijo parmesão ralado": "Queijo, parmesão, ralado"}

M = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
RID = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"


def _coluna(ref):
    n = 0
    for letra in re.match(r"[A-Z]+", ref).group(0):
        n = n * 26 + ord(letra) - 64
    return n - 1


def abas(caminho):
    """Cada aba como lista de linhas ({coluna: texto}). Só a biblioteca padrão."""
    with zipfile.ZipFile(caminho) as z:
        textos = []
        if "xl/sharedStrings.xml" in z.namelist():
            textos = ["".join(t.text or "" for t in si.iter(M + "t"))
                      for si in ET.fromstring(z.read("xl/sharedStrings.xml")).findall(M + "si")]
        rels = {r.get("Id"): r.get("Target") for r in ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))}
        for aba in ET.fromstring(z.read("xl/workbook.xml")).find(M + "sheets"):
            alvo = rels[aba.get(RID)].lstrip("/")
            linhas = []
            for linha in ET.fromstring(z.read(alvo if alvo.startswith("xl/") else "xl/" + alvo)).iter(M + "row"):
                celulas = {}
                for c in linha.findall(M + "c"):
                    v = c.find(M + "v")
                    if c.get("t") == "inlineStr":
                        valor = "".join(t.text or "" for t in c.iter(M + "t"))
                    elif v is None:
                        continue
                    else:
                        valor = textos[int(v.text)] if c.get("t") == "s" else v.text
                    celulas[_coluna(c.get("r"))] = valor
                linhas.append(celulas)
            yield linhas


def ler(caminho):
    """{nome do alimento: [códigos com "Sim"]}, só de quem tem algum."""
    saida = {}
    for linhas in abas(caminho):
        inicio = next((i for i, l in enumerate(linhas) if l.get(0) == "Alimento"), None)
        if inicio is None:
            continue
        cabecalho = {texto: i for i, texto in linhas[inicio].items()}
        faltam = set(COLUNAS) - set(cabecalho)
        if faltam:
            sys.exit(f"Colunas que faltam na planilha: {sorted(faltam)}")
        for l in linhas[inicio + 1:]:
            nome = (l.get(0) or "").strip()
            nome = NOMES.get(nome, nome)
            if not nome:
                continue
            sim = {codigo for titulo, codigo in COLUNAS.items() if (l.get(cabecalho[titulo]) or "").strip() == "Sim"}
            if sim:
                sim |= set(saida.get(nome, []))  # nome repetido: vale a união, o lado que avisa mais
                saida[nome] = [c for c in COLUNAS.values() if c in sim]
    return saida


def _sql(texto):
    return "'" + texto.replace("'", "''") + "'"


def consulta(alimentos):
    valores = ",\n        ".join(
        f"({_sql(nome.lower())}, {_sql(codigo)})" for nome, codigos in sorted(alimentos.items()) for codigo in codigos)
    return f"""-- GERADO por scripts/catalogo/gerar_alergenos.py (revisão por IA, versão {VERSAO}). Não edite à mão.
-- Impacto dos alertas de alérgenos ANTES de ligar: quantos alunos receberiam aviso na dieta em uso.
-- Só leitura, só totais: sem nome, sem id, sem consultoria. Usa só tabelas que já existem antes deste deploy.
BEGIN TRANSACTION READ ONLY;

WITH classificacao (nome, alergeno) AS (
    VALUES
        {valores}
),
-- Alergia e intolerância que entram no cruzamento (CuidadoSaude ativo, fora "Só informar").
cuidado AS (
    SELECT consultoria_id, aluno_id, codigo, alimento_id, catalogo_alimento_id, grupo_do_alimento, nome_do_alimento
    FROM cuidado_saude
    WHERE tipo IN ('ALERGIA_ALIMENTAR', 'INTOLERANCIA')
      AND situacao IN ('INFORMADO', 'CONFIRMADO')
      AND coalesce(nivel, '') <> 'SO_INFORMAR'
),
-- A dieta que o aluno vê hoje.
vigente AS (
    SELECT p.consultoria_id, p.aluno_id, v.conteudo
    FROM plano_dieta p
    JOIN plano_dieta_versao v ON v.consultoria_id = p.consultoria_id AND v.plano_id = p.id AND v.numero = p.versao_liberada
    WHERE p.ativo AND p.versao_liberada > 0 AND p.aluno_id IS NOT NULL
),
-- Itens e substitutos (raiz e variações), com o id do alimento e o nome mostrado.
item AS (
    SELECT d.consultoria_id, d.aluno_id, (i ->> 'alimentoId')::uuid AS alimento_id, lower(btrim(i ->> 'nome')) AS nome
    FROM vigente d
    CROSS JOIN LATERAL jsonb_path_query(d.conteudo, 'strict $.** ? (@.type() == "object" && @.alimentoId.type() == "string")') AS i
),
-- Alimento do sistema: item do catálogo, cópia dele ou suplemento, com o nome igual ao da classificação.
alimento_do_item AS (
    SELECT i.consultoria_id, i.aluno_id, i.alimento_id, lower(coalesce(a.nome, k.nome)) AS nome,
           coalesce(a.grupo, k.grupo) AS grupo,
           (k.id IS NOT NULL OR a.origem = 'CATALOGO' OR a.tipo = 'SUPLEMENTO') AS do_sistema,
           i.nome = lower(btrim(coalesce(a.nome, k.nome))) AS nome_igual
    FROM item i
    LEFT JOIN alimento a ON a.consultoria_id = i.consultoria_id AND a.id = i.alimento_id
    LEFT JOIN catalogo_alimento k ON a.id IS NULL AND k.id = i.alimento_id
),
contem AS (
    SELECT DISTINCT c.consultoria_id, c.aluno_id, c.codigo, x.nome
    FROM cuidado c
    JOIN alimento_do_item x ON x.consultoria_id = c.consultoria_id AND x.aluno_id = c.aluno_id
    JOIN classificacao k ON k.nome = x.nome AND k.alergeno = c.codigo
    WHERE x.do_sistema AND x.nome_igual
    UNION
    SELECT DISTINCT c.consultoria_id, c.aluno_id, 'ALIMENTO_OU_GRUPO', x.nome
    FROM cuidado c
    JOIN alimento_do_item x ON x.consultoria_id = c.consultoria_id AND x.aluno_id = c.aluno_id
    WHERE x.alimento_id IN (c.alimento_id, c.catalogo_alimento_id)
       OR x.grupo = c.grupo_do_alimento
       OR (x.do_sistema AND (c.alimento_id IS NOT NULL OR c.catalogo_alimento_id IS NOT NULL) AND x.nome = lower(c.nome_do_alimento))
),
alunos AS (
    SELECT DISTINCT consultoria_id, aluno_id FROM cuidado
),
com_dieta AS (
    SELECT DISTINCT a.consultoria_id, a.aluno_id FROM alunos a JOIN vigente d USING (consultoria_id, aluno_id)
)
SELECT 'alunos com alergia ou intolerância que entra no cruzamento' AS medida, count(*) AS alunos FROM alunos
UNION ALL
SELECT 'deles, com dieta em uso (veem algum aviso)', count(*) FROM com_dieta
UNION ALL
SELECT 'receberiam "Contém"', count(*) FROM (SELECT DISTINCT consultoria_id, aluno_id FROM contem) t
UNION ALL
SELECT 'receberiam só "Não conferido"', count(*) FROM com_dieta d
    WHERE NOT EXISTS (SELECT 1 FROM contem c WHERE c.consultoria_id = d.consultoria_id AND c.aluno_id = d.aluno_id)
UNION ALL
SELECT 'receberiam "Contém" só por peito de frango grelhado ou tilápia (Batel Grill)', count(*) FROM (
    SELECT consultoria_id, aluno_id FROM contem GROUP BY consultoria_id, aluno_id
    HAVING bool_and(nome IN ('peito de frango grelhado', 'tilápia') AND codigo IN ('LEITE', 'LACTOSE'))) t
UNION ALL
SELECT 'com cuidado sem alerta automático (só texto escrito)', count(*) FROM (
    SELECT DISTINCT consultoria_id, aluno_id FROM cuidado
    WHERE codigo IS NULL AND alimento_id IS NULL AND catalogo_alimento_id IS NULL AND grupo_do_alimento IS NULL) t
UNION ALL
SELECT 'receberiam "Contém": ' || codigo, count(*) FROM (SELECT DISTINCT consultoria_id, aluno_id, codigo FROM contem) t
    GROUP BY codigo;

COMMIT;
"""


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    alimentos = ler(sys.argv[1])
    ARQUIVO.parent.mkdir(parents=True, exist_ok=True)
    linhas = ",\n".join(f"    {json.dumps(n, ensure_ascii=False)}: {json.dumps(c)}" for n, c in sorted(alimentos.items()))
    ARQUIVO.write_text(
        '{\n  "versao": "' + VERSAO + '",\n  "origem": "Revisão por IA, sem nutricionista",\n  "alimentos": {\n'
        + linhas + "\n  }\n}\n", encoding="utf-8", newline="\n")
    CONSULTA.write_text(consulta(alimentos), encoding="utf-8", newline="\n")
    print(f"{len(alimentos)} alimentos com algum Sim")


if __name__ == "__main__":
    main()
