// O desenho dos posts (`node scripts/arte/gerar-desenho-do-post.mjs`). Edite SÓ o JSON da API; o script copia para o app, que
// não alcança arquivo fora de app/ (Metro e imagem Docker da web). `post.test.ts` e `ArteDoPostTest` falham se os dois divergirem.
//
// Formato: ESTILO → TIPO DE PÁGINA (ou "*", todos) → chaves do desenho, em px da arte (largura 1080). O desenho de uma página é
// a soma, chave por chave (cada chave troca a anterior inteira): MINIMALISTA."*" → MINIMALISTA.<TIPO> → <ESTILO>."*" →
// <ESTILO>.<TIPO>. Estilo sem entrada sai igual ao minimalista. É aqui que se desenha cada estilo novo.
//
//   margem               topo e pé
//   formatos.<FORMATO>   troca chaves inteiras do desenho naquele formato (QUADRADO, FEED, STORIES)
//   cores / noDestaque   papel usado nos blocos (fundo, texto, enfeite) → cor do post (fundo, texto, destaque, sobreDestaque)
//   marca                lugar da logo ou do nome, no pé (null = sem); `espaco` é o vão até o resto; `tamanhos.PEQUENA|GRANDE`
//                        troca x, largura, altura, recuoX, recuoY e nome (MEDIA e SO_NOME usam os da base)
//   painel               atrás da pilha quando há imagem; `alturaMaxima` é o % da área que ela pode tomar
//   autor                bloco "autor" no alto da pilha (null = sem): foto ou logo num círculo de `altura`, nome e @ ao lado
//   pilha                de cima para baixo, com `espaco` entre os blocos
// Blocos (x e largura em px; fonte POST = a do post; `alinhar` ESQUERDA ou DIREITA, sem ele no centro; `linhas` = máximo):
//   forma    x, largura, altura, raio, cor; `se` (titulo ou texto) a esconde quando o campo está vazio
//   texto    campo (titulo ou texto), fonte, cor, maximo, minimo, linhas; some se o campo estiver vazio
//   lista    os itens da página, um embaixo do outro, todos no mesmo tamanho: fonte, cor, maximo, minimo, linhas (por item),
//            vao entre itens, `marcador` (diâmetro da bolinha, cor enfeite)
//   colunas  as duas colunas lado a lado, com `entre` no meio: o mesmo de "lista" para os itens, `titulo` {fonte, cor, maximo,
//            minimo, linhas, alinhar} do cabeçalho e `rotulos` (dois, usados quando a coluna não tem título)
//   autor    altura (avatar), vao (do avatar ao texto), `nome` e `arroba` como o `titulo` de "colunas"
// Texto, lista e colunas repartem a altura que sobra, na ordem.
import { copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('../../', import.meta.url));
copyFileSync(`${RAIZ}/api/src/main/resources/arte/desenho-do-post.json`, `${RAIZ}/app/src/dominio/desenhoDoPost.json`);
