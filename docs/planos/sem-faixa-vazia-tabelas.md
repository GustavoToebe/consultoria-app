# Sem faixa vazia: tabelas antes e depois (07/12/2026)

Guarda `app/e2e/sem-faixa-vazia.spec.ts` com a métrica final (`medida.ts`). Cada célula é "sobra à esquerda/sobra à direita" em px; em negrito, acima do limite (respiro + 16 px). "Antes" = código de `origin/main` 4a70104e; "depois" = esta branch.

## Antes

| Rota | 1920×1080 aberto | 1920×1080 recolh. | 2560×1080 aberto | 2560×1080 recolh. | 3440×1440 aberto | 3440×1440 recolh. |
| --- | --- | --- | --- | --- | --- | --- |
| Início | 0/16 | 0/16 | 0/16 | 28/48 | 28/48 | 28/48 |
| Alunos · Grupos | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Alunos · Por atraso | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Ficha · Resumo | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Ficha · Planos | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Ficha · Acompanhamento | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Ficha · Evolução | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Ficha · Dados | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Novo aluno | 28/28 | 28/28 | 28/28 | 48/48 | 48/48 | 48/48 |
| Tags dos alunos | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Atualizações · Para revisar | 16/17 | 16/17 | 16/17 | 48/49 | 48/49 | 48/49 |
| Atualizações · Atrasadas | 16/17 | 16/17 | 16/17 | 48/49 | 48/49 | 48/49 |
| Atualizações · Avisaram atraso | 16/17 | 16/17 | 16/17 | 48/49 | 48/49 | 48/49 |
| Atualizações · Próximas | 16/17 | 16/17 | 16/17 | 48/49 | 48/49 | 48/49 |
| Revisão · Respostas | **176/176** | **260/260** | **496/496** | **560/560** | **916/916** | **1000/1000** |
| Revisão · Evolução | **176/176** | **260/260** | **496/496** | **560/560** | **916/916** | **1000/1000** |
| Agenda · Dia | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Agenda · Semana | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Agenda · Mês | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Agenda · Ano | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Comunidade · Vídeos | 28/28 | 28/28 | 28/28 | 48/48 | 48/48 | 48/48 |
| Comunidade · Mural avisos | 28/28 | 28/28 | 28/28 | 48/48 | 48/48 | 48/48 |
| Comunidade · Mural alunos | 28/28 | 28/28 | 28/28 | 48/48 | 48/48 | 48/48 |
| Biblioteca · Exercícios | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Biblioteca · Alimentos | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Biblioteca · Suplementos | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Biblioteca · Outros | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Biblioteca · Catálogo | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Números | **112/112** | **196/196** | **432/432** | **516/516** | **872/872** | **956/956** |
| Perfil | **312/312** | **396/396** | **632/632** | **716/716** | **1072/1072** | **1156/1156** |
| Meus dados | **16/504** | **16/672** | **16/1144** | **48/1280** | **48/1992** | **48/2160** |
| Assinatura · Cadastro | 16/17 | 16/17 | 16/17 | 48/49 | 48/49 | 48/49 |
| Assinatura · Plano | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Assinatura · Faturas | 16/17 | 16/17 | 16/17 | 48/49 | 48/49 | 48/49 |
| Segurança | **16/1085** | **16/1253** | **16/1725** | **48/1861** | **48/2573** | **48/2741** |
| Aparência e preferências | 28/28 | 28/28 | 28/28 | 48/48 | 48/48 | 48/48 |
| Ajuda | 28/29 | 28/32 | 28/32 | 48/52 | 48/52 | 48/52 |
| Termos | **88/88** | **172/172** | **408/408** | **492/492** | **848/848** | **932/932** |
| Planejamento · Treino | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Planejamento · Dieta | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Planejamento · Pacotes | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Planejamento · Mobilidade | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Planejamento · Atualização | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Planejamento · Anamnese | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Planejamento · Inscrição | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Modelo · Semana de treino | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |
| Modelo · Dia de treino | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |
| Modelo · Receita de séries | **296/296** | **380/380** | **616/616** | **668/668** | **1024/1024** | **1108/1108** |
| Modelo · Metodologia | **296/296** | **380/380** | **616/616** | **668/668** | **1024/1024** | **1108/1108** |
| Modelo · Dieta | 2/0 | 2/0 | 2/0 | 2/0 | 2/0 | 2/0 |
| Modelo · Refeição | **296/296** | **380/380** | **616/616** | **668/668** | **1024/1024** | **1108/1108** |
| Modelo · Pacote | **296/296** | **380/380** | **616/616** | **668/668** | **1024/1024** | **1108/1108** |
| Modelo · Mobilidade | 2/0 | 2/0 | 2/0 | 2/0 | 2/0 | 2/0 |
| Questionário · Atualização | 0/0 | 0/0 | **0/264** | **0/368** | **0/1080** | **0/1248** |
| Questionário · Anamnese | 0/0 | 0/0 | **0/264** | **0/368** | **0/1080** | **0/1248** |
| Questionário · Inscrição | 0/0 | 0/0 | **0/264** | **0/368** | **0/1080** | **0/1248** |
| Plano · Treino | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |
| Plano · Dieta | 1/0 | 1/0 | 1/0 | 1/0 | 1/0 | 1/0 |
| Plano · Mobilidade | 1/0 | 1/0 | 1/0 | 1/0 | 1/0 | 1/0 |
| Financeiro · Visão geral | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Financeiro · Cobranças | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Financeiro · Planos | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Financeiro · Lançamentos | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Financeiro · Lembretes | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Financeiro · Recebimento | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Interessados · Lista | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Interessados · Kanban | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Interessados · Indicadores | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Vitrine | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| WhatsApp | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Equipe · Membros | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Equipe · Perfis | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Auditoria | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Contratos | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Documentos | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Documentos · Personalizar | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |
| Importação | 16/18 | 16/18 | 16/18 | 48/50 | 48/50 | 48/50 |
| Importação · Nova | **0/232** | **0/400** | **0/872** | **0/976** | **0/1688** | **0/1856** |
| Importação · Assistida | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Importação · Dicionário | **16/34** | **16/34** | **16/34** | **48/66** | **48/66** | **48/66** |
| Importação · Planilha completa | **192/192** | **276/276** | **512/512** | **596/596** | **952/952** | **1036/1036** |
| Config · Meus dados | **16/204** | **16/372** | **16/844** | **16/1012** | **48/1692** | **48/1860** |
| Config · Segurança | **16/785** | **16/953** | **16/1425** | **16/1593** | **48/2273** | **48/2441** |
| Config · Aparência e preferências | 28/28 | 28/28 | 28/28 | 28/28 | 48/48 | 48/48 |
| Config · Assinatura e faturas | 16/17 | 16/17 | 16/17 | 16/17 | 48/49 | 48/49 |
| Config · Marca | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Contato | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · WhatsApp oficial | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Editor de treino | **16/708** | **16/876** | **16/1348** | **16/1516** | **48/2196** | **48/2364** |
| Config · Documentos (PDF) | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Regras de atenção | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Membros e convites | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Perfis e permissões | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Auditoria | **16/388** | **16/535** | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Aviso para quem sumiu | **16/136** | **16/304** | **16/776** | **16/944** | **48/1624** | **48/1792** |
| Config · Padrões do acompanhamento | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Questionários de atualização | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Anamneses | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Perguntas da inscrição | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Metodologias | 16/18 | 16/18 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Tags dos alunos | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Contratos | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Planos comerciais | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Lembretes de cobrança | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Recebimento online | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Homologação e Conta de Repasse | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Importação | 16/18 | 16/18 | 16/18 | 16/18 | 48/50 | 48/50 |
| Config · Dicionário da importação | **16/34** | **16/34** | **16/34** | **16/34** | **48/66** | **48/66** |
| Config · Ajuda | 28/29 | 28/29 | 28/32 | 28/32 | 48/52 | 48/52 |
| Config · Termos e privacidade | 16/16 | 22/22 | **258/258** | **342/342** | **698/698** | **782/782** |
| Marca (rota inteira) | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |

Células além do limite (respiro + 16 px): 132. Cada célula é "sobra à esquerda/sobra à direita" em px; em negrito, acima do limite.

Exceções da regra 4:
- Receitas (redireciona): só redireciona para o Planejamento, que tem as próprias entradas
- Regras de atenção (rota inteira): no PC redireciona para o item de Configurações, medido em "Config · Regras de atenção"; só o celular usa a rota inteira

## Depois

| Rota | 1920×1080 aberto | 1920×1080 recolh. | 2560×1080 aberto | 2560×1080 recolh. | 3440×1440 aberto | 3440×1440 recolh. |
| --- | --- | --- | --- | --- | --- | --- |
| Início | 0/16 | 0/16 | 0/16 | 28/48 | 28/48 | 28/48 |
| Alunos · Grupos | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Alunos · Por atraso | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Ficha · Resumo | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Ficha · Planos | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Ficha · Acompanhamento | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Ficha · Evolução | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Ficha · Dados | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Novo aluno | 28/28 | 28/28 | 28/28 | 48/48 | 48/48 | 48/48 |
| Tags dos alunos | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Atualizações · Para revisar | 16/17 | 16/17 | 16/17 | 48/49 | 48/49 | 48/49 |
| Atualizações · Atrasadas | 16/17 | 16/17 | 16/17 | 48/49 | 48/49 | 48/49 |
| Atualizações · Avisaram atraso | 16/17 | 16/17 | 16/17 | 48/49 | 48/49 | 48/49 |
| Atualizações · Próximas | 16/17 | 16/17 | 16/17 | 48/49 | 48/49 | 48/49 |
| Revisão · Respostas | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Revisão · Evolução | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Agenda · Dia | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Agenda · Semana | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Agenda · Mês | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Agenda · Ano | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Comunidade · Vídeos | 28/28 | 28/28 | 28/28 | 48/48 | 48/48 | 48/48 |
| Comunidade · Mural avisos | 28/28 | 28/28 | 28/28 | 48/48 | 48/48 | 48/48 |
| Comunidade · Mural alunos | 28/28 | 28/28 | 28/28 | 48/48 | 48/48 | 48/48 |
| Biblioteca · Exercícios | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Biblioteca · Alimentos | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Biblioteca · Suplementos | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Biblioteca · Outros | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Biblioteca · Catálogo | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Números | 28/28 | 28/28 | 28/28 | 48/48 | 48/48 | 48/48 |
| Perfil | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Meus dados | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Assinatura · Cadastro | 16/17 | 16/17 | 16/17 | 48/49 | 48/49 | 48/49 |
| Assinatura · Plano | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Assinatura · Faturas | 16/17 | 16/17 | 16/17 | 48/49 | 48/49 | 48/49 |
| Segurança | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Aparência e preferências | 28/28 | 28/28 | 28/28 | 48/48 | 48/48 | 48/48 |
| Ajuda | 28/29 | 28/32 | 28/32 | 48/52 | 48/52 | 48/52 |
| Termos | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Planejamento · Treino | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Planejamento · Dieta | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Planejamento · Pacotes | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Planejamento · Mobilidade | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Planejamento · Atualização | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Planejamento · Anamnese | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Planejamento · Inscrição | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Modelo · Semana de treino | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |
| Modelo · Dia de treino | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |
| Modelo · Receita de séries | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |
| Modelo · Metodologia | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |
| Modelo · Dieta | 2/0 | 2/0 | 2/0 | 2/0 | 2/0 | 2/0 |
| Modelo · Refeição | 2/0 | 2/0 | 2/0 | 2/0 | 2/0 | 2/0 |
| Modelo · Pacote | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |
| Modelo · Mobilidade | 2/0 | 2/0 | 2/0 | 2/0 | 2/0 | 2/0 |
| Questionário · Atualização | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |
| Questionário · Anamnese | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |
| Questionário · Inscrição | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |
| Plano · Treino | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |
| Plano · Dieta | 1/0 | 1/0 | 1/0 | 1/0 | 1/0 | 1/0 |
| Plano · Mobilidade | 1/0 | 1/0 | 1/0 | 1/0 | 1/0 | 1/0 |
| Financeiro · Visão geral | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Financeiro · Cobranças | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Financeiro · Planos | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Financeiro · Lançamentos | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Financeiro · Lembretes | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Financeiro · Recebimento | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Interessados · Lista | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Interessados · Kanban | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Interessados · Indicadores | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Vitrine | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| WhatsApp | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Equipe · Membros | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Equipe · Perfis | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Auditoria | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Contratos | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Documentos | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Documentos · Personalizar | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |
| Importação | 16/18 | 16/18 | 16/18 | 48/50 | 48/50 | 48/50 |
| Importação · Nova | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |
| Importação · Assistida | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Importação · Dicionário | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Importação · Planilha completa | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |
| Config · Meus dados | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Segurança | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Aparência e preferências | 28/28 | 28/28 | 28/28 | 28/28 | 48/48 | 48/48 |
| Config · Assinatura e faturas | 16/17 | 16/17 | 16/17 | 16/17 | 48/49 | 48/49 |
| Config · Marca | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Contato | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · WhatsApp oficial | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Editor de treino | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Documentos (PDF) | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Regras de atenção | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Membros e convites | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Perfis e permissões | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Auditoria | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Aviso para quem sumiu | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Padrões do acompanhamento | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Questionários de atualização | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Anamneses | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Perguntas da inscrição | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Metodologias | 16/18 | 16/18 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Tags dos alunos | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Contratos | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Planos comerciais | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Lembretes de cobrança | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Recebimento online | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Homologação e Conta de Repasse | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Importação | 16/18 | 16/18 | 16/18 | 16/18 | 48/50 | 48/50 |
| Config · Dicionário da importação | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Config · Ajuda | 28/29 | 28/29 | 28/32 | 28/32 | 48/52 | 48/52 |
| Config · Termos e privacidade | 16/16 | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 |
| Marca (rota inteira) | 16/16 | 16/16 | 16/16 | 48/48 | 48/48 | 48/48 |

Células além do limite (respiro + 16 px): 2. Cada célula é "sobra à esquerda/sobra à direita" em px; em negrito, acima do limite.

Exceções da regra 4:
- Receitas (redireciona): só redireciona para o Planejamento, que tem as próprias entradas
- Regras de atenção (rota inteira): no PC redireciona para o item de Configurações, medido em "Config · Regras de atenção"; só o celular usa a rota inteira
