// O desenho dos posts (`node scripts/arte/gerar-desenho-do-post.mjs`). Edite SÓ o JSON da API; o script copia para o app, que
// não alcança arquivo fora de app/ (Metro e imagem Docker da web). `post.test.ts` e `ArteDoPostTest` falham se os dois divergirem.
//
// Formato: ESTILO → TIPO DE PÁGINA (ou "*", todos) → chaves do desenho, em px da arte (largura 1080). O desenho de uma página é
// a soma, chave por chave (cada chave troca a anterior inteira): MINIMALISTA."*" → MINIMALISTA.<TIPO> → <ESTILO>."*" →
// <ESTILO>.<TIPO>. Estilo sem entrada sai igual ao minimalista. É aqui que se desenha cada estilo.
//
//   margem               topo e pé do conteúdo; `pe` é o da marca, quando ela fica em outra altura
//   formatos.<FORMATO>   troca chaves inteiras do desenho naquele formato (QUADRADO, FEED, STORIES); também se soma camada a
//                        camada, e vence as chaves sem formato de qualquer camada
//   cores / noDestaque   papel usado nos blocos (fundo, texto, enfeite) → cor do post (fundo, texto, destaque, sobreDestaque). Deles saem
//                        sozinhos: suave (fundo com um pouco do texto) e sobreSuave; apagado (texto de apoio); sobreEnfeite
//                        (branco ou preto sobre o enfeite); vivo (o enfeite, ou o texto se ele não contrastar: só letra grande).
//                        Do Neon, no lugar das cores do post: noite (fundo quase preto), claro (texto), brilho (o destaque
//                        ajustado) e noiteViva (noite com um pouco do brilho)
//   enfeites             formas atrás de tudo: x, largura, raio, cor e a altura por `topo`, `base` e `altura` (duas bastam);
//                        `acimaDaMarca` mede a `base` a partir do fim do conteúdo, e não da página; `menosNaUltima` a tira da última
//                        página do post (a seta para passar). Com `halo` (% de opacidade no meio), em vez da forma sai uma luz difusa
//                        na elipse do lugar
//   marca                lugar da logo ou do nome, no pé (null = sem); `espaco` é o vão até o resto; `tamanhos.PEQUENA|GRANDE`
//                        troca x, largura, altura, recuoX, recuoY e nome (MEDIA e SO_NOME usam os da base); `alinhar` encosta num lado (sobre a foto
//                        inteira fica no centro da tarja); `noAlto` põe a marca em cima (`pe` conta do alto) e o conteúdo começa depois dela
//   painel               atrás da pilha quando há imagem; `alturaMaxima` é o % da área que ela pode tomar;
//                        `semFundo` quando cada texto traz a própria caixa
//   foto                 a imagem numa parte da página, e não atrás de tudo: x, largura, raio, `topo` e `base` (até onde vai do
//                        lado dela) e `vao` até o texto; `meio` (TOPO ou BASE) diz onde o texto fica quando a pessoa pede o meio
//   autor                bloco "autor" no alto da pilha (null = sem): foto ou logo num círculo de `altura`, nome e @ ao lado
//   brilho               num texto (ou no `titulo` das colunas): {cor, raio, camadas, opacidade} = contornos empilhados em
//                        volta das letras, cada um com a opacidade em %, o mais largo passando `raio` px delas
//   pilha                de cima para baixo, com `espaco` entre os blocos (`depois` num bloco troca o vão até o próximo)
// Blocos (x e largura em px; fonte POST = a do post; `alinhar` ESQUERDA ou DIREITA, sem ele no centro; `linhas` = máximo;
// `entrelinha` em % da letra, 115 sem ela):
//   forma    x, largura, altura, raio, cor; `se` (titulo ou texto) a esconde quando o campo está vazio
//   texto    campo (titulo ou texto), fonte, cor, maximo, minimo, linhas; some se o campo estiver vazio;
//            `maiusculas`; `fixo` escreve sempre a mesma coisa (aspas) se o campo tiver algo; `caixa` {forma, cor, recuoX,
//            recuoY, raio, borda} pinta atrás: BLOCO (a largura toda), JUSTA (a linha mais larga) ou LINHAS (cada linha);
//            com `borda`, só o contorno
//   lista    os itens da página, um embaixo do outro, todos no mesmo tamanho: fonte, cor, maximo, minimo, linhas (por item),
//            vao entre itens, `marcador` (diâmetro da bolinha, cor enfeite) ou `numeros` {fonte, cor, escala e
//            largura em % da letra, vao, circulo = cor atrás}; `cartao` {cor, recuoX, recuoY, raio} por item; `divisa`
//            {altura, cor} no meio do vão
//   colunas  as duas colunas lado a lado, com `entre` no meio: o mesmo de "lista" para os itens, `titulo` {fonte, cor, maximo,
//            minimo, linhas, alinhar} do cabeçalho e `rotulos` (dois, usados quando a coluna não tem título); `cartoes` (dois, {fundo, titulo, texto,
//            enfeite}) com `recuo` e `raio`; `cheia` = até o fim do espaço; `divisoria` {largura, cor} no meio
//   autor    altura (avatar), vao (do avatar ao texto), `nome` e `arroba` como o `titulo` de "colunas"; `circulo` = cor atrás da
//            logo; `inicial` = a letra do nome quando não há foto nem logo
// Texto, lista e colunas repartem a altura que sobra, na ordem.
import { copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('../../', import.meta.url));
copyFileSync(`${RAIZ}/api/src/main/resources/arte/desenho-do-post.json`, `${RAIZ}/app/src/dominio/desenhoDoPost.json`);
