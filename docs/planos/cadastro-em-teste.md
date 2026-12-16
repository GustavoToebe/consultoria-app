# Cadastro de treinador em teste: Interessado "Em teste" e selo da contagem

Situação: Em andamento (A1 e A2 prontos para PR; C1-C5 com registro pendente neste plano; A3 implementado localmente) · Onde: branch `lote/cadastro-em-teste` / `hotfix/cadastro-em-teste` (app) e worktree novo de `GustavoToebe/central` (Central) · Atualizado: 16/12/2026

**Regra do Gustavo (15/12): nada de push nem PR sem a frase "PUSH AUTORIZADO".** Mudança na Central só por PR com os 7 checks. Migration só aditiva (Blue-Green). Ninguém mexe na VPS.

## Objetivo
O cadastro de treinador (teste grátis) passa a coletar os dados de cobrança em 3 passos e entra na Central como **Interessado "Em teste"**, não como Cliente. Quem está em teste vê, no app, um selo discreto com a contagem dos 7 dias.

## Estado encontrado (15/12, `origin/main` do app `ef6147f58` e da Central `f2fdeed`)
- App: o cadastro (`app/src/app/cadastro.tsx`, `dominio/cadastroDeTreinador.ts`) pede o mínimo e já tem Turnstile. `TesteGratisNoCadastro` grava os direitos locais (`vigenteAte` = dia do cadastro + 6, inclusive; o acesso fecha no dia 8) e o pedido `TESTE_REGISTRAR` em `central_saida` (V157). O corpo do contrato 6.8 leva só `idExterno`, `adminNome`, `adminEmail`, `nomeInstancia`, `slugInstancia`, `cadastradoEm` e os termos. `TREINOS_INTEGRACAO_BLOQUEIO_ATIVO=false`; o cadastro segue fechado em produção.
- App: a API já tem `cep/CepCliente` (ViaCEP, com BrasilAPI de reserva); **não entra serviço externo novo**. Falta conferir se existe rota pública para o cadastro usar.
- Central: `TesteAutoatendimentoService` cria numa transação um **Cliente sem documento** (veio de "Cadastro pelo app") e uma **Contratação `TRIAL`** presa a ele; `Contratacao` exige `Cliente`. `Interessado` só tem nome, organização, WhatsApp, e-mail, cidade, UF, origem e situação (`NOVO, EM_CONTATO, EM_NEGOCIACAO, CONVERTIDO, PERDIDO`); **não tem tipo, CPF/CNPJ nem endereço**; `Cliente` tem tudo isso.
- Central: o "converter em teste" e o teste de autoatendimento já estão na `main` (V016 `teste_autoatendimento`).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Modelo na Central | **Cliente escondido + Interessado como cara**: a Contratação continua presa a um Cliente com situação "Em teste", fora da lista de Clientes; o Interessado ganha a etapa "Em teste" e aponta para ele. Nada do faturamento muda | Gustavo (15/12) |
| 2 | Fim do teste no selo | Segue a regra atual, por dia: popover "Seu teste vai até 21/12." (último dia, inclusive); no último dia o cronômetro vai até a meia-noite de Brasília, que é quando o acesso fecha; hora do servidor, não do aparelho. A regra do 8º dia e o `BLOQUEIO_ATIVO` não mudam | Gustavo (15/12) |
| 3 | Complemento do endereço | Opcional (o pedido deixou aberto; o Gustavo avisa se quiser obrigatório) | Claude (padrão) |
| 4 | CEP | Reaproveita o `CepCliente` do servidor; digitar à mão se falhar | Claude (sem serviço novo) |
| 5 | Nome do contato | Preenchido com "Seu nome" e marcado como contato principal; em PF, o nome completo também vem de "Seu nome", editável | Gustavo (pedido) |
| 6 | Origem | Gravada sozinha: "Cadastro pelo site" | Gustavo (pedido) |
| 8 | Quem já usou o teste (15/12) | Também vira Interessado "Em teste" encerrado; chip âmbar "Teste já usado · tentou de novo hoje" com dica da data do primeiro teste; **não libera teste novo**. Na tela do cadastro: "Você já usou seu teste grátis. Fale com a gente para continuar." + botão do WhatsApp com "Oi! Já usei o teste do Overtraining e quero continuar." (sem erro seco) | Gustavo (15/12) |
| 3b | Complemento | Confirmado opcional | Gustavo (15/12) |
| 7 | Conversão | Ao ativar plano pago (ou na primeira cobrança paga, pela regra que já existir): Interessado → Convertidos e Cliente ativado com os dados do cadastro | Gustavo (pedido) |

## Passos (cada um com os arquivos de escrita exclusivos definidos na hora de disparar)
Ordem: o contrato da Central vem antes do app, porque o app só manda campo novo depois que a Central o aceita.
- [ ] C1. Central, migration aditiva: etapa `EM_TESTE` no Interessado; colunas anuláveis de tipo, documento e endereço no Interessado; situação "Em teste" no Cliente — PR (7 checks): —
- [ ] C2. Central, contrato 6.8 estendido com campos **opcionais** (WhatsApp, tipo, documento, razão social/nome, endereço) e o `TesteAutoatendimentoService` criando/atualizando o Interessado "Em teste" (por e-mail ou WhatsApp) ligado ao Cliente escondido — PR: —
- [ ] C3. Central, conversão ao primeiro pagamento: Interessado → CONVERTIDO e Cliente ativado — PR: —
- [ ] C4. Central, painel (`central-api-front`): etapa "Em teste" no filtro e no Kanban com chip ("Faltam 3 dias" / "Teste acabou há 2 dias", âmbar quando acabou); Clientes não lista quem está em teste e a busca mostra "Em teste: ver em Interessados"; Contratações com o selo "Em teste" e o link — PR: —
- [ ] C5. Dados existentes: script/migração reversível que move para Interessados "Em teste" quem caiu em Clientes pelo teste (a Kamilly Evelyn Barros e outros). **Primeiro uma consulta só de leitura que lista quem seria movido; o Gustavo aprova a lista; só então roda.** — evidência: —
- [x] A1. App, API: `CadastroTreinadorRequest` com os campos novos, CPF/CNPJ com dígitos validados, CEP, nome do contato = "Seu nome", corpo 6.8 estendido (apagado ao entregar, como hoje); CPF/CNPJ, telefone, e-mail e endereço nunca em log — PR: em abertura (`hotfix/cadastro-em-teste`)
- [x] A2. App, tela "Criar conta de treinador" em 3 passos (Conta, Dados, Endereço), indicador "1 de 3", volta sem perder o digitado (só memória), lista com ícones "Quem recebe e por onde", termos + Turnstile no último passo; campos com máscara e sem `type=password` — PR: em abertura (`hotfix/cadastro-em-teste`)
- [x] A3. App, selo da contagem + popover: rodapé (canto inferior direito no web; faixa fina acima da navegação no celular), "Teste grátis · faltam N dias" com barra dos 7 dias, cronômetro no último dia, "Teste grátis terminou" depois; neutro, âmbar nos 2 últimos dias, vermelho com ícone ao acabar; reserva o espaço (padding), recolhe em "⏳ 5d" só em memória; nunca para aluno; para a equipe só com a permissão de dono/financeiro que já existir (reusar a regra do `CartaoAssinar`); popover com o componente de colisão; "Escolher plano" vai à tela de assinatura que já existe; some quando a contratação vira paga — Implementado localmente em 16/12. GET /eu fornece o fim e a hora do servidor à sessão com CONTA_LER; E2E da tarja verificado em seis larguras, incluindo o fim e a remoção quando o plano passa a pago.

## Contrato 6.8 estendido (campos opcionais no corpo, nomes planos; 15/12)
`whatsapp` (formatado como o telefone do contato), `tipoPessoa` (`PF`|`PJ`), `documento` (CPF ou CNPJ só com letras e dígitos, validado nos dois lados), `nomeCobranca` (razão social em PJ; nome completo em PF), `cep`, `logradouro`, `numero`, `complemento` (opcional), `bairro`, `cidade`, `uf`. Todos opcionais para a Central (cadastro antigo continua valendo); o app novo sempre manda. Nunca em log, em nenhum dos dois lados. A Central grava no Interessado (e no Cliente escondido só o que já existe nele).
Resposta da Central: `testeJaUsado` (já existe) volta ao app pelo entregador e fecha o teste local (decisão 8).

## Desvio de desenho (15/12) — aviso do teste já usado
O cadastro responde sempre o mesmo 202 (não revela se o e-mail tem conta) e a Central só diz "teste já usado" depois da confirmação, de forma assíncrona. Por isso o aviso não aparece no formulário (revelaria quem já usou). Fica em dois lugares: linha fixa para todos em "Confira seu e-mail" ("Já usou o teste antes? Fale com a gente" + WhatsApp com a mensagem pronta) e, dentro do app, o estado "Você já usou seu teste grátis. Fale com a gente para continuar." quando a Central confirmar.
O CEP do cadastro precisa de rota pública com limite por IP (a atual exige login), reaproveitando `CepCliente`.

## Testes pedidos
Cadastro com cada campo faltando bloqueado com mensagem clara; CPF/CNPJ inválido bloqueado; nome do contato = "Seu nome"; cadastro cria Interessado "Em teste" e não Cliente; conversão cria o Cliente com os dados; Clientes não mostra quem está em teste; selo em Contratações; selo com 7, 3, 1 dia, últimas horas, depois do fim, some ao virar pago, nunca para aluno, sem cobrir elemento, recolher/expandir; teste-guarda em 1280, 1366, 1920, 2560, 3440 e celular.

## Fora do escopo
- Ligar `BLOQUEIO_ATIVO`, mudar a regra do 8º dia ou abrir o cadastro em produção.
- Contratação sem Cliente (descartada na decisão 1).
- Mexer na VPS.

## O que ficou para trás / pontos a confirmar na execução
- Rota pública do CEP para o cadastro (existe ou precisa abrir, com limite de uso).
- Qual permissão libera o selo para a equipe: confirmar que a do `CartaoAssinar` cobre "dono ou financeiro".
- A Central tem outras sessões abertas (`central-crm`, `central-telefone`); conferir conflito de migration antes de numerar a do C1.
