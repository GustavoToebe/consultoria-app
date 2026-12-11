# Modal da foto de perfil na ficha do aluno

Situação: Pronto para commit (11/12/2026) · Onde: branch `front/foto-de-perfil-modal` (base `origin/main` 7642b3b0), sem commit · Atualizado: 11/12/2026

## Objetivo
Pedido do Gustavo (11/12/2026, fim da tarde): na ficha do aluno, clicar na foto de perfil (avatar ao lado do nome) abre
um modal com a foto grande e as opções que já existem no "Foto de perfil" (Escolher da galeria, Remover foto). Não muda
regra de upload, tamanho nem onde a foto é salva. Itens do pedido:
1. Modal "Foto de perfil": foto grande no centro, redonda como o avatar, no maior tamanho que caiba sem ampliar além do
   original; clicar fora ou Esc fecha. Ações: "Trocar foto" (o "Escolher da galeria" de hoje, com o nome ajustado) e
   "Remover foto" (vermelho, com a confirmação de hoje). Sem foto: iniciais grandes e só "Escolher da galeria". Foto
   nova: abre o ajuste de foto (zoom, posição, girar) com recorte no formato do avatar, se o módulo já estiver na main.
   Enviando: carregando na própria foto; erro com a mensagem de hoje.
2. Permissões como hoje: quem edita o cadastro vê as ações; quem só vê abre só a foto.
3. Câmera sobre o avatar continua como dica; cursor de mão, foco por teclado (Enter abre), aria-label "Ver foto de perfil".
4. Nada de URL da foto ou nome de arquivo em log.
5. No componente de avatar da ficha (e onde o mesmo avatar grande aparecer na ficha).
6. Temas claro, escuro e areia; tokens; "sem faixa vazia" verde em 1280, 1366, 1920, 2560 e 3440.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Módulo de ajuste | Já está na main (`ddaf36dc`, "Ajustar foto" do envio do aluno, `dominio/enquadramento` + `fotos/QuadroAjustavel` + `fotos/ControlesDoEnquadramento`). A foto nova abre o "Ajustar foto de perfil" (`treinador/FolhaAjustarFotoDePerfil`), composto com essas peças sem alterá-las: quadro quadrado com máscara redonda, zoom de 1 a 3 (sem faixa), girar e restaurar | Claude, 11/12 |
| D2 | Recorte | Regra pura `recorteDoAvatar`/`limitarNoAvatar` em `dominio/fotoDePerfil.ts` (jest): foto não quadrada sai quadrada (centro) mesmo sem ajuste; aplicado no aparelho (`treinador/recortarFotoDePerfil`) com os limites da foto de perfil (512 px, 300 KB), antes da mesma chamada de envio | Claude, 11/12 |
| D3 | Peça do modal | `Folha` de `ui/` (diálogo com nome, Esc, fundo, foco preso e devolvido ao avatar), ações no rodapé (P1): "Remover foto" `perigo` à esquerda, "Trocar foto"/"Escolher da galeria" principal à direita; "Tirar foto" continua só no celular nativo | Claude, 11/12 |
| D4 | Confirmação de remover | A de hoje (`PainelConfirmacao` "Remover a foto de perfil?"), agora dentro do modal para abrir por cima dele; nenhuma confirmação nova | Claude, 11/12 |
| D5 | Modal durante o envio | Na web o modal fica aberto e o indicador aparece na foto grande (e no avatar); depois do sucesso mostra a foto nova, e depois de remover, as iniciais. No celular nativo o modal fecha antes do seletor (limitação do iOS já documentada no código) e o indicador fica no avatar, como hoje | Claude, 11/12 |
| D6 | Quem só vê e aluno sem foto | O avatar não vira botão (as iniciais não abrem nada, como na `FotoDoColega` da Comunidade); com foto, abre o modal sem ações | Claude, 11/12 |
| D7 | Permissão | A mesma de hoje (`fotoNaFicha`: `ALUNO_ALTERAR` e aluno não anonimizado); nenhuma regra nova | Pedido |
| D8 | Avatar grande no Resumo | Não existe (o spec `foto-perfil-equipe` já afirma "sem foto grande no Resumo"); o avatar de 24 px do topo dos editores (`TopoPlano`, `TopoDoTreino`) é de outras frentes e não mudou | Claude, 11/12 |
| D9 | Iniciais no modal | No máximo 240 px (a foto vai até o tamanho dela, 512 px): iniciais de 512 px gritavam mais que a ação "Escolher da galeria" | Claude, 11/12 |

## Passos
- [x] 1. Regra do recorte quadrado e `abre` em `dominio/fotoDePerfil.ts` + jest — commit: —
- [x] 2. Modal (`treinador/ModalFotoDePerfil`), ajuste (`treinador/FolhaAjustarFotoDePerfil`, `treinador/recortarFotoDePerfil`) e avatar (`treinador/FotoDePerfilEditavel`) — commit: —
- [x] 3. e2e `foto-de-perfil-modal.spec.ts` (novo) e `foto-perfil-equipe.spec.ts` (contrato novo), guarda sem faixa vazia, tsc, lint e jest — commit: —

## Evidência (11/12/2026, árvore local sem commit sobre 7642b3b0; web exportada com `expo export --clear`, porta 8671)
- jest `dominio/fotoDePerfil.test.ts`: 13 verdes (6 novos: `abre`, recorte quadrado, zoom mínimo 1, giro, arredondamento).
- tsc e eslint dos arquivos tocados: sem erro.
- e2e `foto-de-perfil-modal.spec.ts` (14) e `foto-perfil-equipe.spec.ts` (6): 20 verdes, em 390 e 1280. Cobrem os 7 casos do pedido (abrir com a foto grande sem ampliar; Esc e fundo fecham com o foco de volta no avatar; trocar com o ajuste, subindo um quadrado, e o avatar atualizando; remover com a confirmação e voltar às iniciais; sem foto, iniciais e só "Escolher da galeria"; só leitura sem ações; Tab + Enter), mais 422 com a mensagem de hoje, quem só vê sem foto e nada da foto no console.
- `sem-faixa-vazia.spec.ts --grep "Ficha ·"`: 40 verdes (8 rotas da ficha × 1280, 1366, 1920, 2560 e 3440, menu aberto e recolhido).
- Conferido a olho (capturas só na pasta temporária, não guardadas): modal com foto em claro (390 e 1280), escuro (1280) e areia (390 e 1280); ajuste em claro (1280), escuro (390) e areia (390); envio em claro e escuro (1280); foco no avatar em escuro (1280); modal sem foto em claro (390 e 1280). As demais combinações só pelo e2e.
- Defeito achado na revisão e corrigido: para quem só vê, o círculo trocava de `View` para `Pressable` ao saber que há foto, e a foto era montada e baixada de novo (2 GETs, conferido no build anterior pelo caso novo do spec). Um `Pressable` só com o papel condicional não bastou (na web o papel de botão troca o elemento `div` → `button`, conferido: 2 GETs). Ficou o padrão da `FotoDoColega`: a foto sempre no mesmo lugar e o botão "Ver foto de perfil" como camada por cima; o caso "perfil só leitura" confere 1 GET. No `foto-perfil-equipe.spec.ts`, o `hover()` na foto virou mover o mouse para o centro dela (a camada intercepta o ponteiro; a intenção do caso, mouse em cima da foto sem câmera, é a mesma).
- Asserção do spec novo ajustada antes da entrega: a foto de 400 px media 398 na imagem (a borda de 1 px fica dentro do círculo de 400); passou a aceitar ≥ 398 no PC.

## Asserções do `foto-perfil-equipe.spec.ts` que mudaram (contrato pedido em 11/12, não para passar)
- O nome do círculo: "Trocar foto" → "Ver foto de perfil".
- Escolher a foto ganha o passo "Usar foto" do ajuste.
- Depois de salvar e de remover, o modal continua aberto: Esc antes de seguir.
- Sem `ALUNO_ALTERAR` o círculo agora abre a foto: o caso confere que não há câmera nem ações no modal (antes: que não havia botão).
- Anonimizado no meio: a edição some do modal e do círculo (antes: o botão sumia); com foto, ver continua.

## Fora do escopo
- Avatar do app do aluno (Conta, Início) e da Comunidade: o pedido é a ficha do aluno.

## O que ficou para trás
- Celular nativo (iOS/Android) não conferido: o modal fecha antes do seletor (D5) e a pinça do ajuste só foi vista pela web.
- Tema contraste alto não conferido a olho (as peças são as de `ui/`, já medidas nos testes de contraste).
- `docs/design-e-front.md` não cita o modal; se o Gustavo quiser, a 4.6 P4 pode ganhar o "Ajustar foto de perfil" como variante do "Ajustar foto".
