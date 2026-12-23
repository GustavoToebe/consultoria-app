# Decisões de 23/12: inscrição, vitrine, fotos, Comparar e envio

Situação: Em andamento · Onde: branch `decisoes-publico-23-12` · Atualizado: 23/12/2026

## Objetivo
Pendências abertas que o Gustavo decidiu em 23/12, num lote só. Sem migration.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Consultoria suspensa e o link de inscrição | Não recebe; o mesmo 404 do link encerrado (`InscricaoBusca`, `suspensaSql`) | Gustavo |
| 2 | `/consultorias` nos buscadores | Meta `noindex` enquanto a lista não tem ninguém; sem atalho (nenhuma tela nem o site levam para lá) | Gustavo |
| 3 | Baixar e excluir foto de evolução | Equipe, na foto aberta. Baixar: quem vê a foto. Excluir: também `FOTO_HISTORICA_ALTERAR` ("Fotos antigas") e alterar o módulo de origem (anamnese: `ANAMNESE_ALTERAR`; atualização: `ATUALIZACAO_RESPONDER`), com painel. Auditoria `FOTO_BAIXADA`/`FOTO_EXCLUIDA`, texto fixo | Gustavo (o quê); sessão (qual permissão, a confirmar) |
| 4 | Avaliação física | Comparar volta a aceitar 3 ou 4 datas | Gustavo |
| 5 | "Trazer pronto" no PC | A lista sobe para junto da área de envio (200 px); a sobra da janela fica no fim | Gustavo |
| 6 | "Adicionar fotos antigas" | "JPG, PNG ou HEIC · fotos grandes são reduzidas automaticamente" | Gustavo |
| 7 | "Ficha 360 do aluno" | Encerrada, não fazer | Gustavo |
| 8 | Área das fotos no celular | A frase nova tem duas linhas e a área fica com 218 px (a do arquivo segue 200); botão no mesmo lugar | sessão (consequência do 6) |

## Passos
- [ ] 1. Itens 1 a 6 com testes — commit/run: —

## Fora do escopo
- O vão equivalente do "Trazer pronto" no celular (entrada de 336 px) não mudou.

## O que ficou para trás
- Nada.
