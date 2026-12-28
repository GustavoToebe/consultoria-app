// O desenho dos posts (`node scripts/arte/gerar-desenho-do-post.mjs`). Edite SÓ o JSON da API; o script copia para o app, que
// não alcança arquivo fora de app/ (Metro e imagem Docker da web). `post.test.ts` e `ArteDoPostTest` falham se os dois divergirem.
//
// Formato: estilo → tipo de página → desenho, em px da arte (largura 1080).
//   margem               topo e pé
//   formatos.<FORMATO>   troca chaves inteiras do desenho naquele formato (QUADRADO, FEED, STORIES)
//   cores / noDestaque   papel usado nos blocos (fundo, texto, enfeite) → cor do post (fundo, texto, destaque, sobreDestaque)
//   marca                lugar da logo ou do nome, no pé; `espaco` é o vão até o resto
//   painel               atrás da pilha quando há imagem; `alturaMaxima` é o % da área que ela pode tomar
//   pilha                de cima para baixo, com `espaco` entre os blocos; "forma" some se o campo `se` estiver vazio, "texto"
//                        se o `campo` estiver vazio, e os textos repartem a altura que sobra, na ordem. Fonte POST = a do post.
import { copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('../../', import.meta.url));
copyFileSync(`${RAIZ}/api/src/main/resources/arte/desenho-do-post.json`, `${RAIZ}/app/src/dominio/desenhoDoPost.json`);
