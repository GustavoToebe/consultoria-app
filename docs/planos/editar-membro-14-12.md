# Modal "Editar membro" (Configurações › Equipe › Membros)

Situação: Concluída em 14/12/2026 · Onde: main (branch `front/editar-membro`) · Atualizado: 14/12/2026

## Objetivo
Deixar o modal "Editar membro" mais claro sem mudar regra nenhuma: quem é o membro no topo, perfis em cartões (cabem os
personalizados), interruptor de ativo com o efeito real, limite de alunos com o número de hoje e o aviso quando o limite
fica abaixo dele, rodapé com o estado das alterações e "Sair sem salvar?". Só o app: nenhuma rota nova, nada muda no que é
salvo (`PUT /usuarios/{id}` e `PUT /usuarios/{id}/limite-de-alunos`).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Escopo | Primeiro lote só "Editar membro"; em 15/12 o Gustavo decidiu que o "Convidar membro" usa os mesmos cartões (`EscolhaDoPerfil`, rótulo "Perfil"). O e2e da tela larga passou a conferir a grade (largura dos campos, 2 colunas iguais, o 5º na linha toda, nomes sem corte) | Gustavo, 15/12 |
| D9 | Texto com limite 0 | "Ele já tem N alunos; com o limite 0, não recebe aluno novo." | Gustavo, 15/12 |
| D10 | Interruptor desabilitado | `InterruptorComMotivo` (Equipe, Interessados, Vitrine) sem a opacidade de 0,5: o próprio Switch já fica no cinza único (`ui/interruptor`) | Gustavo, 15/12 |
| D11 | Parte de baixo (lote 3) | "Acesso" e "Limite de alunos · opcional" em duas seções com título de bloco; na folha de 800 px ficam lado a lado com a divisória fina vertical (no celular, uma embaixo da outra, com a divisória horizontal). "0: não recebe aluno novo" e "Baixar o limite…" sempre à vista, com vão de lista (`ListaComIcones compacta`, prop nova e opcional); "Conta só alunos ativos…" e "Em branco: sem limite" em "Como funciona ˅", na linha do título do limite | Gustavo, 15/12 (lado a lado: leitura da sessão) |
| D12 | Cartões de perfil | Mesma altura (a do mais alto, medida); "Ver permissões" no canto da linha do nome, e o resumo usa a largura toda (uma linha); o Administrador ("Acesso total") fica com a mesma altura e o conteúdo centralizado | Gustavo, 15/12 |
| D13 | 1366×768 | Folha de 800 px (`LARGURA_FOLHA_LARGA`), identificação e "Nome do membro" lado a lado: o modal aberto cabe sem rolar (660 px de 662). Com o aviso âmbar de limite abaixo do atual, ou com "Como funciona" aberto, o corpo passa da altura e rola (o rodapé segue à vista): o "sempre que possível" do pedido | sessão |
| D2 | Grade dos perfis | `ui/Grade` com 2 colunas quando cada cartão tem ≥ 240 px, senão 1; `ultimaLinha="esticar"`: com número ímpar o último ocupa a linha toda (2 colunas como pedido e sem buraco, a regra de 11/12; o `GradeDeOpcoes` poria 5 perfis um por linha) | sessão |
| D3 | Seleção | Borda de 2 px na cor de ação, fundo tingido e ✓ (a exceção tonal da 4.1, mesma do `EscolhaEmCartoes`), não a seleção neutra | pedido do Gustavo |
| D4 | Resumo do cartão | `acessoTotal` = "Acesso total"; senão "N permissões" + " · vê dados sensíveis" com `ALUNO_SENSIVEL_LER` (`resumoDoPerfil` em `dominio/perfilEquipe.ts`). Sem buscar o catálogo | sessão |
| D5 | "Ver permissões" | Link fora do rádio, só na web (`<a target="_blank">`) e só quando a página do perfil mostraria as permissões: `PERFIL_ALTERAR` e `podeEditarPerfil` (perfil do sistema e perfil acima do teto dão a tela "Não dá para editar") | sessão (a confirmar) |
| D6 | "Hoje: N alunos" | `GET /alunos?situacao=ATIVO&responsavel=<id>&tamanho=1` → `total` (a mesma conta do limite: ativos com ele como responsável; vale também para membro inativo, que os Números não listam). Só para o Administrador (quem vê o limite). Falhou: a linha e o aviso somem, nunca "0" | sessão |
| D7 | Efeito de desativar | Texto do código: encerra a sessão na hora, não entra até ser reativado; os alunos continuam com ele como responsável (a ficha mostra "Membro inativo") | conferido no código |
| D8 | E-mail | Só leitura com cadeado e dica. Não existe rota para trocar o e-mail de um membro: sem link "Alterar e-mail" | conferido no código |

## Passos
- [x] 1. Regra pura (`resumoDoPerfil` em `dominio/perfilEquipe.ts`; `FRASES_DO_LIMITE`, `textoDosAlunosDeHoje` e `avisoDoLimiteAbaixo` em `dominio/limiteDeAlunos.ts`) com jest — commit: este lote
- [x] 2. Modal (`treinador/equipe/UsuariosEquipe.tsx` e `EscolhaDoPerfil.tsx`): topo, cartões de perfil, interruptor (`InterruptorComMotivo` da vitrine, que tem o desabilitado), limite com "Hoje", rodapé com "● Alterações não salvas" e `useFecharComAviso` — commit: este lote
- [x] 3. e2e `editar-membro.spec.ts` (novo, 15 casos em 390 e 1280) e `supervisao-da-equipe.spec.ts` (caixa "Membro ativo" virou `switch`; mock do `GET /alunos`) — commit: este lote

## Verificações (14/12)
- ✅ typecheck, eslint dos arquivos tocados, jest (`limiteDeAlunos`, `perfilEquipe`, `treinador/equipe`: 4 suítes, 50 testes).
- ✅ e2e `editar-membro` + `supervisao-da-equipe` (29 passaram); `convite-equipe-link-e-codigo`, `tela-larga-equipe-ajuda-ajustes` e `permissoes-da-equipe-01-12`: 33 passaram, 2 falharam por carga (editor de mobilidade ficou em "Carregando") e passaram isolados (3 de 3): intermitência, fora desta mudança.
- Não conferido: celular nativo (tela cheia, interruptor) e leitor de tela de verdade.

## Fora do escopo
- Rota para trocar o e-mail de um membro.

## O que ficou para trás
- Com limite 0 o aviso diz "com o limite 0, não recebe aluno novo" (o texto pedido terminaria em "menos de 0").
- Lote 2 (15/12): D1 (convite com cartões), D9 e D10.
- Lote 3 (15/12): D11, D12 e D13. Com o aviso âmbar visível o modal rola um pouco em 1366×768 (não coube junto); o e2e confere "sem rolar" no modal como abre e "rodapé à vista" com o aviso.
