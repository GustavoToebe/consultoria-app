"""Gera V162 a partir apenas de Conversao_Porcoes da planilha fornecida, sem ler nutrientes.

Uso: python scripts/catalogo/gerar_medidas_taco.py <TACO_4a_Edicao_Porcoes_Convertidas.xlsx>
Mantém peso da porção exato. Porções compostas ficam como porção + descrição original.
"""
import json
import re
import sys
from decimal import Decimal
from pathlib import Path

import comum


def medida(rotulo, peso):
    if not isinstance(rotulo, str) or not rotulo.strip():
        raise ValueError("Medida ausente")
    peso = Decimal(str(peso))
    if not peso.is_finite() or not 0 < peso <= Decimal("9999.99") or peso.as_tuple().exponent < -2:
        raise ValueError("Peso inválido")
    # Só o singular inequívoco; alternativas e múltiplos mantêm a porção inteira.
    simples = rotulo.startswith("1 ") and " / " not in rotulo
    nome = rotulo[2:] if simples else "porção"
    if len(nome) > 40 or len(rotulo) > 120:
        raise ValueError("Nome/descrição acima do limite")
    return {"nome": nome, "quantidade": float(peso), "padrao": True, "descricao": rotulo}


def gerar(fonte):
    import xml.etree.ElementTree as ET
    import zipfile
    with zipfile.ZipFile(fonte) as z:
        abas = ET.fromstring(z.read("xl/workbook.xml")).findall("m:sheets/m:sheet", comum.NS)
    indice = next(i for i, aba in enumerate(abas) if aba.get("name") == "Conversao_Porcoes")
    linhas = comum.ler_planilha(fonte, indice)
    # Conferência com os nomes/códigos publicados (sem ler outra aba da fonte de porções).
    sql = (comum.RAIZ / "api/src/main/resources/db/migration/V002__catalogo_taco.sql").read_text(encoding="utf-8")
    sql += (comum.RAIZ / "api/src/main/resources/db/migration/V161__taco_leitura_direta.sql").read_text(encoding="utf-8")
    catalogo = {int(c): n.replace("''", "'") for c, n in re.findall(r"md5\('catalogo-alimento:taco:(\d+)'\)::uuid, '((?:[^']|'')*)'", sql)}
    vistos, valores = set(), []
    for linha, r in linhas.items():
        codigo = r.get("A")
        if not isinstance(codigo, (int, float)):
            continue
        if int(codigo) != codigo or int(codigo) in vistos:
            raise ValueError(f"Código inválido/duplicado na linha {linha}")
        codigo = int(codigo)
        vistos.add(codigo)
        if codigo not in catalogo:
            if codigo not in {450, 457, 458, 591}:
                raise ValueError(f"Código fora do catálogo na linha {linha}")
            continue
        nome = re.sub(r"\s+", " ", r.get("C", "")).strip()
        nome = re.sub(r" [12]$", "", nome) if codigo in {472, 474} else nome
        if codigo == 540 and nome == "L":
            nome = "Feijoada"
        if comum.normalizar(nome) != comum.normalizar(catalogo[codigo]):
            raise ValueError(f"Nome divergente na linha {linha}, código {codigo}")
        m = medida(r.get("D"), r.get("E"))
        valores.append(f"  ('{codigo}', {comum.sql_texto(json.dumps(m, ensure_ascii=False))}::jsonb)")
    if len(vistos) != 597 or len(valores) != 593:
        raise ValueError("Cobertura inesperada da fonte")
    return """-- Medidas da planilha fornecida: Conversao_Porcoes, D/E. Nenhum nutriente alterado.
-- Fonte SHA256: """ + comum.sha256(fonte) + """
CREATE TABLE catalogo_alimento_medidas (
    id uuid PRIMARY KEY,
    consultoria_id uuid NOT NULL REFERENCES consultoria(id),
    catalogo_alimento_id uuid NOT NULL REFERENCES catalogo_alimento(id),
    medidas_caseiras jsonb NOT NULL CHECK (jsonb_typeof(medidas_caseiras) = 'array'),
    versao uuid NOT NULL,
    UNIQUE (consultoria_id, catalogo_alimento_id)
);

-- A medida da fonte vem primeiro. Peso diferente com mesmo nome preserva a curadoria com rótulo próprio.
-- Cópias importadas e snapshots de dieta não são tocados.
UPDATE catalogo_alimento c
SET medidas_caseiras = jsonb_build_array(v.medida) || COALESCE((
    SELECT jsonb_agg(CASE WHEN lower(m->>'nome') = lower(v.medida->>'nome')
        THEN jsonb_set(m - 'padrao', '{nome}', to_jsonb((m->>'nome') || ' (curadoria)')) ELSE m - 'padrao' END)
    FROM jsonb_array_elements(COALESCE(c.medidas_caseiras, '[]'::jsonb)) m
    WHERE lower(m->>'nome') <> lower(v.medida->>'nome') OR m->'quantidade' <> v.medida->'quantidade'
), '[]'::jsonb)
FROM (VALUES
""" + ",\n".join(valores) + "\n) AS v(codigo, medida)\nWHERE c.codigo_fonte = v.codigo AND c.fonte = 'TACO 4ª ed. (2011), NEPA/UNICAMP';\n"


if __name__ == "__main__":
    comum.escrever(comum.RAIZ / "api/src/main/resources/db/migration/V162__medidas_da_taco_por_consultoria.sql", gerar(Path(sys.argv[1])))
