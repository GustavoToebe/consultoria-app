"""Gera api/src/main/resources/regioes/classificacao.json a partir da classificação técnica do catálogo.

Uso: python scripts/catalogo/gerar_regioes.py <classificacao-do-catalogo.json>
Leva só o nome do exercício e do movimento de mobilidade, as regiões principais e de apoio e as marcas (nada de observações).
"""
import json
import pathlib
import sys

REGIOES = {"Ombro": "OMBRO", "Cotovelo": "COTOVELO", "Punho": "PUNHO", "Cervical": "CERVICAL", "Torácica": "TORACICA",
           "Lombar": "LOMBAR", "Quadril": "QUADRIL", "Joelho": "JOELHO", "Tornozelo": "TORNOZELO", "Pé": "PE"}
MARCAS = {"Impacto": "IMPACTO", "Acima da cabeça": "ACIMA_DA_CABECA", "Carga na coluna": "CARGA_NA_COLUNA"}

origem = json.loads(pathlib.Path(sys.argv[1]).read_text(encoding="utf-8"))


def por_nome(itens):
    saida, vistos = {}, set()
    for item in itens:
        chave = item["nome"].strip().lower()
        assert chave not in vistos, f"nome repetido: {item['nome']}"
        vistos.add(chave)
        saida[item["nome"]] = {"principais": [REGIOES[r] for r in item["principais"]],
                               "apoio": [REGIOES[r] for r in item["apoio"]],
                               "marcas": [MARCAS[m] for m in item["marcas"]]}
    return saida


def linhas(itens):
    return ",\n".join(f"    {json.dumps(n, ensure_ascii=False)}: {json.dumps(v, separators=(',', ':'))}"
                      for n, v in sorted(itens.items()))


exercicios, mobilidade = por_nome(origem["exercicios"]), por_nome(origem["mobilidade"])
saida = pathlib.Path(__file__).resolve().parents[2] / "api/src/main/resources/regioes/classificacao.json"
saida.write_text(f'{{\n  "versao": {json.dumps(origem["versao"])},\n  "origem": "classificação técnica",\n'
                 f'  "exercicios": {{\n{linhas(exercicios)}\n  }},\n  "mobilidade": {{\n{linhas(mobilidade)}\n  }}\n}}\n',
                 encoding="utf-8", newline="\n")
print(len(exercicios), "exercícios,", len(mobilidade), "movimentos")
