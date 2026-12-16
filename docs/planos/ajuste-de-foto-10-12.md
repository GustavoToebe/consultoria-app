# Ajuste de foto: modal "Gerar imagem" (A) e ajuste no envio da atualização (B)

Situação: Em andamento · Onde: branch `front/ajuste-de-foto` (base `origin/main` 410d63e9) · Atualizado: 11/12/2026

## Objetivo
(A) Reorganizar o modal "Gerar imagem" da comparação de fotos (treinador): prévia grande à esquerda, controles em três
grupos à direita, grade só durante o gesto, rodapé com a autorização e o aviso. O arquivo gerado não muda.
(B) O aluno ajusta (enquadra, aproxima, gira) cada foto da atualização antes de enviar; o recorte é feito no aparelho e
só o que ficou no quadro sai do celular.

## Portão da Parte B (conferido em 10/12, base 410d63e9)
| Item | Achado | Onde |
| --- | --- | --- |
| Como o aluno envia hoje | Galeria (várias de uma vez, até as vagas; com `lugares`, uma por toque) e câmera (só no celular); até 6 por pergunta (`FOTOS_POR_PERGUNTA`); os lugares (frente, lado, costas…) são da pergunta, definidos pelo treinador | `aluno/atualizacao/fotos/CampoFotos.tsx`, `useFotosDoFormulario.ts`, `dominio/fotosAtualizacao.ts` |
| Biblioteca de cortar/girar | `expo-image-manipulator ~57.0.23` desde 16/10/2026 (commit 0557598b), já usada no `prepararFoto`; `crop`, `rotate` e `resize` são do mesmo módulo nativo (sem plugin no `app.json`) | `app/package.json:43`, `prepararFoto.ts:1` |
| EXIF/GPS removido antes do envio | Sim. Quem remove é o reencode JPEG pelo manipulador (`saveAsync`, sai sem EXIF); o `exif: false` do seletor só não devolve o EXIF ao JS, não limpa o arquivo; a cópia do seletor é apagada; o servidor limpa de novo (`JpegSemMetadados`) | `prepararFoto.ts:36-61,88,96-99`, `AGENTS.md` (Fotos da atualização) |

Conclusão: nenhum módulo nativo novo, nenhum pacote novo; vai por OTA (o fingerprint não muda).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Módulo compartilhado do ajuste | `dominio/enquadramento.ts` (já era a conta do servidor) ganha o modo "quadro = a própria foto" (`girarNoFormato`, `recorteFinal`) | Claude, 10/12 |
| D2 | Formato da prévia na Parte B | O da própria foto (girada): sem ajuste, a foto sai como hoje; aproximar recorta na mesma proporção; girar troca retrato/paisagem | Claude, 10/12; confirmada pelo Gustavo em 11/12 |
| D3 | Onde o recorte é aplicado | Sobre a foto já reduzida e sem EXIF (a do `prepararFoto`), depois reduzida de novo pelas mesmas regras de lado/qualidade/bytes | Claude, 10/12 |
| D4 | "Ajustar" de foto já ajustada | Abre a versão atual (o que foi cortado já não existe no aparelho); foto já enviada é baixada, ajustada, enviada de novo no mesmo lugar e a antiga removida (conta no limite diário) | Claude, 10/12 |
| D5 | "Os dois" no modal | Duas prévias lado a lado (Stories e Feed) na imagem única; no carrossel continua a prévia do Stories | Claude, 10/12 |
| D6 | Largura da coluna de controles | Acompanha a largura da prévia (sem vazio ao lado dela): trocar o formato pode mover os controles na horizontal, nunca na vertical; no PC o lugar da prévia tem sempre a altura do Stories, então a folha e a ação não mudam de lugar | Claude, 11/12 |
| D7 | Fila de fotos no envio | Várias escolhidas de uma vez abrem o ajuste uma por vez; fechar (X/Esc) descarta só a foto aberta; "Trocar foto" só para foto nova; a reaberta já enviada sobe antes de a antiga ser removida (falha na subida = a antiga fica) | Claude, 11/12 |

## Passos
- [x] A1. `dominio/enquadramento` com os casos novos e jest (44 casos verdes, 11/12) — commit: —
- [x] A2. Controles do enquadramento (zoom deslizante, girar, restaurar) e modal reorganizado (`fotos/FolhaGerar.tsx`, `fotos/ControlesDoEnquadramento.tsx`) — commit: —
- [x] A3. e2e `comparacao-de-fotos.spec.ts` atualizado (miniatura, prévia, zoom, girar, restaurar, "Os dois", baixar): 36 verdes, 11/12 — commit: —
- [x] B1. Folha "Ajustar foto" no envio, "Ajustar" na lista, recorte no aparelho (`aplicarAjuste.ts` + jest) — commit: —
- [x] B2. e2e `ajustar-foto.spec.ts` (recorte/rotação aplicados, sem EXIF, reabrir a enviada) 3 verdes; `fotos-guiadas` e `anamnese-link-publico` verdes; `sem-faixa-vazia` verde nas 5 resoluções (55 pulados = exceções declaradas); fingerprint igual ao da base (e06196b9), 11/12 — commit: —

## Fora do escopo
- Anamnese pelo link público (`publico/anamnese`): hook próprio, segue sem o ajuste.

## O que ficou para trás
- Pinça e arrasto no aparelho (Android/iOS) não conferidos: o e2e roda na web (botões, roda e teclado).
- Sem capturas (dispensadas no pedido): quebra de linha e rolagem do "Ajustar foto" em 390 px e o contraste nos temas só foram vistos pelo e2e, não a olho.

### Palco no celular (16/12/2026)

O palco ocupa o espaço entre cabeçalho, ferramentas e ações. A foto cabe inteira e fica centralizada. A edição também ocupa a janela em paisagem baixa, usa a última medição válida enquanto a janela gira e recalcula a posição da foto e das tarjas quando o novo espaço é medido. A nota da tarja diz «A tarja é pintada aqui no aparelho e não é enviada.».
