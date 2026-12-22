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

- Use o máximo de subagentes em paralelo que o trabalho permitir (10, 15, 20 ou mais), para adiantar tudo o que não depende de outra coisa: explorador para mapear (vários de uma vez, cada um numa área), executor e executor-front implementando, executor-rapido para lotes mecânicos e para filtrar saídas grandes. Limites que continuam: nunca dois agentes escrevendo no mesmo arquivo (antes de disparar, o coordenador lista o dono de cada arquivo); migration tem um dono só por vez (os outros esperam o número); verificações pesadas (mvn verify, e2e inteira) uma de cada vez, para não travar a máquina nem dar falha falsa; tarefa que depende de contrato ou regra ainda não resolvida espera a definição. Buscas e edições triviais continuam com o coordenador.
- Dúvidas dos agentes Luna vão ao executor; decisões críticas e revisão final de alterações grandes ou sensíveis vão ao revisor.
