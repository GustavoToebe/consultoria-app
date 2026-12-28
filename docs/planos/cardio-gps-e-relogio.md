# Cardio C3: GPS no Android e leitura do Health Connect

Situação: Planejando (só plano; nenhum código, biblioteca ou APK sem o ok do dono) · Onde: — · Atualizado: 27/12/2026

Depende da [C1](cardio-registro-e-imagem.md) na `main`. **O que este arquivo diz sobre bibliotecas, permissões, regras do Google
Play, do Health Connect e do Strava está "a confirmar", salvo os itens de "Já conferido".** O Context7 não estava disponível;
conferir o resto (bibliotecas na versão do `package.json`, documentação oficial para as regras de loja) antes de aprovar.

## Já conferido em 27/12/2026
| Fato | Fonte |
| --- | --- |
| A partir do Android 14, serviço em primeiro plano declara o tipo; o de localização usa `FOREGROUND_SERVICE_LOCATION` | developer.android.com, "Foreground service types" |
| Sem `ACCESS_BACKGROUND_LOCATION`, o serviço de localização não pode ser criado com o app em segundo plano (criado com o app aberto, pode) | idem |
| No Android 14+, o Health Connect é parte do sistema; no 13 ou anterior depende do app Health Connect | developer.android.com, "Get started with Health Connect" |
| `expo-location` para o SDK 57 é a linha `57.0.x`; o plugin tem `isAndroidForegroundServiceEnabled` e `isAndroidBackgroundLocationEnabled`; rastreio em segundo plano exige tarefa do `expo-task-manager` definida no topo do módulo | npm e docs.expo.dev (v57) |
| `react-native-health-connect` 6.0.0 exige `react-native` 0.89 ou mais; o projeto usa 0.86.3. Só a linha 5.x (5.2.0) serve sem trocar de SDK | npm |

Atenção: a documentação do Expo diz que, no Android, o rastreio em segundo plano pede as duas permissões (primeiro e segundo
plano). A prova de conceito (C3-00) precisa mostrar que `startLocationUpdatesAsync` com serviço em primeiro plano funciona só com a
de primeiro plano; se não funcionar, a D6 cai e entram as exigências de localização em segundo plano.

## Objetivo
No Android, o aluno grava corrida, caminhada e bike com GPS (mapa do percurso, ritmo ao vivo, parciais por km, pausa automática)
ou traz um exercício do relógio pelo Health Connect. As duas coisas num APK só. O registro continua sendo o da C1.

## Antes de tudo: decisão anterior em contrário
Em 23/12 o dono registrou "sem nenhuma integração com relógios, Apple Health ou Health Connect: não implementar, não preparar e não
deixar pendência" (`videos-plano-unico-23-12.md`, decisão 2, repetida como definitiva). O pedido de 27/12 volta a pedir o Health
Connect em forma de plano. **Precisa confirmar que a decisão de 23/12 caiu.** Se não caiu, ficam só os passos de GPS.

## Decisões (propostas; dono confirma)

| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Plataforma | Só Android. iOS e web continuam com a C1 (web não importa módulo nativo: arquivos `.web.ts`) | Pedido |
| D2 | Mapa | Traçado do percurso em SVG, **sem mapa de fundo**: custo zero, funciona offline, nenhuma coordenada vai a terceiro | Sugestão |
| D3 | Começo e fim | Escondidos por padrão: apagar todo ponto a menos de 200 m do primeiro e do último ponto (por raio, para pegar volta que passa em casa). Ligar o percurso inteiro é escolha do aluno | Padrão: pedido; 200 m: sugestão |
| D4 | Onde corta | **No aparelho, antes de enviar**: o servidor nunca recebe os pontos escondidos. Distância, tempo e parciais são calculados antes do corte. Exceção se o aluno ligar o percurso inteiro | Sugestão |
| D5 | Quem vê | Só o aluno vê o traçado. O treinador vê totais e parciais; o percurso só se o aluno compartilhar aquele registro | Sugestão |
| D6 | Localização em segundo plano | Serviço em primeiro plano com notificação, iniciado com o app aberto, sem pedir "permitir o tempo todo" (o Android permite; com o `expo-location` falta a prova, ver acima) | Sugestão |
| D7 | Health Connect | Só leitura, só quando o aluno toca "Trazer do relógio" e escolhe um exercício; preenche o resumo e o aluno confirma. Nada automático nem em lote | Sugestão, seguindo "nunca gravado sem confirmar" |
| D8 | Imagem | Sem percurso por padrão. Se entrar, só o traçado já cortado | Sugestão |
| D9 | Strava | Sem integração com a API. Segundo o pedido, as regras deles só permitem mostrar o dado ao próprio aluno e proíbem uso com IA (a confirmar) | Pedido |
| D10 | Over | Não recebe coordenadas | Sugestão |

## Bibliotecas (candidatas; nada instalado; todas a confirmar para Expo SDK 57)

| Uso | Candidata | Observação |
| --- | --- | --- |
| GPS | `expo-location` + `expo-task-manager` | Pontos em segundo plano com serviço em primeiro plano; config plugin no `app.json` |
| Traçado | `react-native-svg` | Já instalado |
| Mapa de fundo (só se D2 cair) | `@maplibre/maplibre-react-native` ou `react-native-maps` | Exige provedor de tiles ou chave do Google |
| Health Connect | `react-native-health-connect` 5.x (da comunidade) | A 6.0.0 não serve no SDK 57; ver manutenção da 5.x, config plugin e `minSdkVersion`, ou fazer junto da troca de SDK |

Instalação só com `npx expo install` (regra do projeto) e com aviso de biblioteca nova ao dono.

## Permissões Android (a confirmar)
- GPS: `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_LOCATION`, `POST_NOTIFICATIONS`.
  Evitar `ACCESS_BACKGROUND_LOCATION` (D6).
- Health Connect: `android.permission.health.READ_EXERCISE`, `READ_DISTANCE`, `READ_HEART_RATE`, `READ_TOTAL_CALORIES_BURNED`.
  Percurso gravado pelo relógio tem permissão à parte; não pedir na primeira versão.
- Pedir cada uma só no primeiro toque na função, com tela própria explicando antes; recusa não quebra o cardio manual.

## Exigências do Google Play (a confirmar, uma a uma, na documentação atual)
- Aviso destacado no app antes de pedir localização, dizendo o que se coleta, para quê e que continua com a tela apagada.
- Declaração do tipo de serviço em primeiro plano (localização) no Play Console, possivelmente com vídeo.
- Se entrar localização em segundo plano: formulário próprio e análise mais rígida.
- Formulário de apps de saúde e declaração de cada tipo de dado do Health Connect, com justificativa; há análise e prazo.
- Tela de justificativa que o Health Connect abre, com link para a política de privacidade.
- Seção "Segurança dos dados" atualizada com localização precisa e dados de saúde.
- Política de privacidade pública citando localização, Health Connect, uso, retenção e exclusão.

Prazo de análise não está sob nosso controle: enviar as declarações antes de prometer data.

## GPS: regras puras (`dominio/`, com teste, antes de qualquer tela)
- Descartar ponto com precisão ruim e salto impossível; distância pela soma dos trechos válidos.
- Pausa automática por velocidade abaixo de um limiar por tipo durante alguns segundos, com histerese; dá para desligar.
- Ritmo ao vivo suavizado (janela dos últimos segundos); parciais a cada km fechado.
- Corte de começo e fim (D3) e simplificação da linha antes de guardar.
- Sinal perdido: mostrar "Sem sinal de GPS", sem inventar trecho.

## Bateria
Um ponto a cada poucos metros ou 1 a 2 s; parar a coleta na pausa manual; não redesenhar com a tela apagada; gravar em blocos.
Fabricantes que matam serviço em segundo plano são risco real: testar em 2 ou 3 marcas e mostrar como liberar. Medir o consumo de
1 h em aparelho antes de publicar.

## Offline
GPS funciona sem internet. Os pontos vão para o SQLite à medida que chegam (app morto não perde o que já gravou) e o registro
segue a fila da C1; o percurso cortado vai depois do registro aceito.

## Dados (rascunho)
- `percurso_cardio`: `consultoria_id` (`@TenantId`), `aluno_id`, `registro_cardio_id`, linha codificada já cortada, parciais,
  `compartilhado_com_treinador`. Migration aditiva, número no dia.
- `registro_cardio` ganha, só então, colunas nulas `origem` (manual, GPS, relógio) e `id_externo` (não importar duas vezes).

## Custo do mapa
Traçado sem fundo: zero. Com mapa de fundo: provedor de tiles cobra por uso acima de uma faixa gratuita e o servidor público do
OpenStreetMap não é para uso de aplicativo comercial em volume (a confirmar, com preços, antes de escolher).

## Privacidade (LGPD)
Percurso revela casa, trabalho e rotina; batimento é dado de saúde. Consentimento próprio e revogável; coleta só durante a
gravação; corte padrão (D3, D4); nada em log; entra na exportação; anonimização e exclusão **apagam** o percurso; dá para apagar o
percurso mantendo o registro. O aviso de privacidade muda e precisa de aprovação antes do APK.

## APK e atualização
`runtimeVersion` é `fingerprint`: módulo nativo novo muda a impressão digital, então o APK antigo deixa de receber as
atualizações OTA publicadas depois disso (a confirmar). Planejar: distribuir o APK novo antes, e decidir por quanto tempo publicar
também para o antigo. Com o módulo ausente, a função não aparece.

## Passos (só depois do ok)
- [ ] C3-00. Confirmar bibliotecas, permissões, regras do Play e do Health Connect, e a reversão de 23/12; prova de conceito em
  aparelho fora do repositório principal — commit/run: —
- [ ] C3-01. Regras puras de GPS e do relógio (`executor`): `app/src/dominio/{gravacaoGps,parciais,corteDoPercurso,
  exercicioDoRelogio}.ts` e testes — commit/run: —
- [ ] C3-02. API do percurso (`executor`): `api/.../cardio/*`, migration, exportação e anonimização — commit/run: —
- [ ] C3-03. Nativo e offline (`executor`): `app.json`, `package.json`, `app/src/offline/*` — commit/run: —
- [ ] C3-04. Telas (`executor-front`): `app/src/aluno/cardio/*`, rota de gravação, ficha do treinador — commit/run: —
- [ ] C3-05. Privacidade, declarações da loja, testes em aparelhos e APK (dono) — commit/run: —

Testes além dos unitários: trajeto real com tela apagada, modo avião, app encerrado no meio, permissão negada, bateria, corte do
percurso conferido no que chega ao servidor.

## Respostas do dono (28/12/2026)

GPS primeiro; o Health Connect vem depois, e antes dos passos dele falta confirmar se a decisão de 23/12 caiu. Só o traçado, sem mapa
de fundo (D2). O treinador vê o percurso só se o aluno compartilhar (D5). Esconder 200 m no começo e no fim (D3). Preparar para a
Play Store. Implementar exige APK novo: **perguntar antes de começar**.

## Perguntas para o dono
1. A decisão de 23/12 contra Health Connect caiu? Sugestão: decidir antes de qualquer passo; o GPS sozinho já entrega valor.
2. Mapa de fundo ou só o traçado? Sugestão: só o traçado.
3. O treinador vê o percurso? Sugestão: só se o aluno compartilhar.
4. 200 m escondidos no começo e no fim? Sugestão: sim.
5. Publicação pela Play Store ou só APK direto? Muda as exigências. Sugestão: preparar para a Play.

## Fora do escopo
iOS e Apple Health; aplicativo no relógio; segmentos, disputa por trecho ou percurso público; rotas sugeridas; API do Strava.

## O que ficou para trás
- Nada ainda.
