# Orquestração no Codex

Trecho do `AGENTS.md` movido **sem alteração de texto** em 21/12/2026. Vale como parte do `AGENTS.md`: leia ao mexer neste módulo; ao mudar o módulo, atualize aqui (e o índice no `AGENTS.md`, se criar ou remover um item).

## Orquestração no Codex
Esta seção vale para o Codex; outros clientes mantêm seus próprios perfis/modelos.
Use os perfis pessoais de `~/.codex/agents/` e delegue tarefas delimitadas conforme
a tabela. O coordenador integra os resultados; subagentes não fazem commit, push
ou deploy. Em `app/`, leia também o `app/AGENTS.md` antes de implementar.

| Agente / modelo | Escopo na consultoria |
|---|---|
| `explorador` / GPT-6 Luna | Localizar rotas, DTOs, serviços, permissões, testes, contrato Central e fluxo offline; somente leitura, sem dados reais, planilhas de alunos ou segredos. |
| `executor-rapido` / GPT-6 Luna | Textos, renomes delimitados, padrões existentes e verificações já escolhidas; nenhuma mudança de auth, tenant, regra de negócio, banco, importação sensível, CI ou deploy. |
| `executor` / GPT-6.1 Sol | Implementação Java/Expo, debugging, novos testes e refatoração dentro das decisões definidas; conferir documentação da versão instalada antes de usar APIs Expo/React Native. |
| `revisor` / GPT-6 Astra | Arquitetura, isolamento por consultoria/aluno, permissões, auth, LGPD, plano publicado imutável, idempotência/sincronização offline, importação sensível, integração Central e deploy; somente leitura. |

- **Equipe e fluxo (Gustavo, 23/12; substitui o "máximo de subagentes"):** 1 coordenador, 4 a 6 desenvolvedores ao mesmo tempo, no máximo, 1 ou 2 revisores; o coordenador também integra, controla o teste pesado e acompanha a CI. Siga o item "Fila de lotes e níveis de teste" de `docs/regras/fluxo-de-entrega.md` (mesmos scripts do Claude, em `~/.claude/scripts/`). Continuam: um dono por arquivo, um dono de migration por vez, e tarefa que depende de contrato não resolvido espera. Buscas e edições triviais ficam com o coordenador.
- Dúvidas dos agentes Luna vão ao executor; decisões críticas e revisão final de alterações grandes ou sensíveis vão ao revisor.
