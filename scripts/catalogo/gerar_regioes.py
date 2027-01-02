"""Gera api/src/main/resources/regioes/classificacao.json a partir da classificação técnica do catálogo.

Uso: python scripts/catalogo/gerar_regioes.py <classificacao-do-catalogo.json>
Leva só o nome do exercício, as regiões principais e de apoio e as marcas (nada de observações).
"""
import json
import pathlib
import sys

REGIOES = {"Ombro": "OMBRO", "Cotovelo": "COTOVELO", "Punho": "PUNHO", "Cervical": "CERVICAL", "Torácica": "TORACICA",
           "Lombar": "LOMBAR", "Quadril": "QUADRIL", "Joelho": "JOELHO", "Tornozelo": "TORNOZELO", "Pé": "PE"}
MARCAS = {"Impacto": "IMPACTO", "Acima da cabeça": "ACIMA_DA_CABECA", "Carga na coluna": "CARGA_NA_COLUNA"}

origem = json.loads(pathlib.Path(sys.argv[1]).read_text(encoding="utf-8"))
exercicios, vistos = {}, set()
for item in origem["exercicios"]:
    chave = item["nome"].strip().lower()
    assert chave not in vistos, f"nome repetido: {item['nome']}"
    vistos.add(chave)
    exercicios[item["nome"]] = {"principais": [REGIOES[r] for r in item["principais"]],
                                "apoio": [REGIOES[r] for r in item["apoio"]],
                                "marcas": [MARCAS[m] for m in item["marcas"]]}
saida = pathlib.Path(__file__).resolve().parents[2] / "api/src/main/resources/regioes/classificacao.json"
linhas = ",\n".join(f"    {json.dumps(n, ensure_ascii=False)}: {json.dumps(v, separators=(',', ':'))}"
                    for n, v in sorted(exercicios.items()))
saida.write_text(f'{{\n  "versao": {json.dumps(origem["versao"])},\n  "origem": "classificação técnica",\n'
                 f'  "exercicios": {{\n{linhas}\n  }}\n}}\n', encoding="utf-8", newline="\n")
print(len(exercicios), "exercícios")
