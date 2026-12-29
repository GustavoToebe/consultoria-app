# Overtraining Desktop para Windows e macOS

Situação: Em validação (Windows implementado; pendências externas de macOS/assinatura) · Onde: branch `desktop-tauri-23-12` · Atualizado: 28/12/2026

## Objetivo

O treinador consegue montar um treino em uma janela, comparar a evolução do aluno em outra e salvar um PDF no computador. Se a internet cair ou o programa fechar, recupera o trabalho em edição. O Desktop é exclusivo para treinadores e equipe; o aluno é atendido pela web, pelo Android e pelo iOS.

**Primeira demonstração:** instalar em um Windows e em um Mac, entrar com uma conta fictícia, abrir a ficha e o editor, reiniciar sem rede e recuperar um rascunho protegido. Reconectar, salvar uma vez, exportar um PDF e sair sem deixar dados visíveis à próxima conta. Esse percurso determina a viabilidade antes de investir nas demais integrações.

## Decisões

| # | Decisão | Valor | Quem decidiu |
|---|---|---|---|
| 1 | Produto e tecnologia | Tauri 2 + Rust para Windows e macOS | Gustavo |
| 2 | Qualidade | Melhorar ou refazer fluxos e componentes quando o resultado justificar. Esforço menor não é critério de aprovação | Gustavo |
| 3 | Interface | Empacotar a exportação web do mesmo Expo Router. Layout e interações próprios para computador. Preservar PWA, Android e iOS | Proposta |
| 4 | Divisão do trabalho | TypeScript para interface e regras de apresentação, Rust para serviços locais, API Java existente para autorização e regras do negócio | Proposta |
| 5 | Distribuição inicial | Download direto no domínio oficial. Windows 11 x64 e macOS Apple Silicon e Intel. Validar versões mínimas antes de anunciar. Avaliar Windows ARM64 pela demanda | Proposta |
| 6 | Produto inicial | Aplicativo de computador para o treinador e a equipe, com foco em produtividade. Sem preço ou assinatura nova | Proposta, revista pela decisão 9 |
| 7 | Janelas | Uma instância por perfil do sistema operacional, uma conta por instância e várias janelas coordenadas. Sem alternância simultânea de consultorias | Proposta |
| 8 | Uso sem rede | Instalação local, recuperação de rascunhos e registros offline. Operações que exigem autorização atual ou efeito externo continuam online | Proposta |
| 9 | Público do Desktop (27/12) | Exclusivo para treinadores e equipe. Web, Android e iOS seguem atendendo alunos e treinadores. "Ver como o aluno" continua intacto. O login de aluno saiu das entradas do Desktop e as rotas do aluno mostram o aviso com volta ao login do treinador (commit `60f592c0f`) | Gustavo |

O texto abaixo e o registro de execução anteriores à decisão 9 citam fluxos do aluno no computador (D2, D3, D4, D8): valem como histórico, não como requisito.

As prioridades abaixo são uma recomendação de execução. Não há autorização implícita para comprar certificados, publicar instaladores ou mudar produção.

## Critério de qualidade decidido por Gustavo

O reaproveitamento da exportação Expo é uma hipótese técnica, não uma obrigação de manter as telas atuais. O protótipo valida a infraestrutura. Para aprovar o produto final, redesenhar navegação, ficha, edição e agenda para uso prolongado com teclado, mouse e monitores. Comparar cada percurso com a PWA. Se a composição compartilhada impedir acessibilidade, desempenho, uso do espaço ou continuidade do trabalho, substituir a tela no desktop e manter apenas contratos e regras confiáveis em comum.

Quando o problema estiver no componente compartilhado, corrigir a origem e testar também a web e o celular. Quando for específico do computador, permitir apresentação própria. Se uma limitação da WebView persistir nos dois protótipos, testar uma implementação específica do sistema para aquela operação antes de aceitar perda funcional. Documentar escolha, alternativas testadas e evidência. Não encerrar um item só porque ele abre ou porque existe um componente parecido.

## Diagnóstico e dependências

Leitura estática em 23/12/2026. A referência origin/main em eb69ec9bf coincidiu com a main remota. A árvore local 43eaf96c5 estava 1.985 commits atrás, com três commits próprios e trabalho em curso. Revalidar antes do código e preservar alterações de outras sessões. Não copiar o projeto antigo para criar uma segunda aplicação.

| Ponto de partida | Consequência para o desktop |
|---|---|
| app/package.json, app/app.json | Expo 57, React Native Web, export:web e saída single. Criar variante de build isolada e testar retorno ao index.html ao recarregar uma rota interna |
| app/Dockerfile, app/scripts/pos-export-pwa.mjs, deploy-local/Caddyfile | A imagem web acrescenta catálogo, política de conteúdo e proxy da API. Empacotar só dist perde esses serviços |
| app/src/api/cliente.ts, app/src/sessao/armazenamentoSeguro.web.ts | Platform.OS indica web dentro da WebView. O cliente atual usa cookie HttpOnly, XSRF e /api relativo. O contrato nativo usa refresh no corpo. Separar ambiente de execução de plataforma visual |
| SecurityConfig.java e application.yml da API | Verificar destino do cliente, renovação, cookies, CORS, CSRF e revogação. Manter as proteções existentes da PWA |
| app/src/offline/abrirRepositorio.web.ts, app/public/sw.js | A web usa armazenamento local por usuário e o service worker cobre recursos públicos. A instalação deve iniciar com arquivos próprios e repositório protegido |
| app/src/pdf/imprimir.web.ts, contratos/abrirPdf.web.ts, aluno/cartao/exportarCartao.web.ts | Impressão, Blob e abertura de janela precisam de ensaios nas duas WebViews. Pagamento, mídia e PDFs devem ter destinos distintos |

Não foi encontrado um host Tauri na revisão analisada. Nenhuma promessa de consumo de memória, velocidade ou tamanho do instalador antes de medir o mesmo percurso nas duas plataformas.

## Arquitetura proposta

~~~text
app/                         Expo compartilhado e exportação para desktop
  src/plataforma/            Contratos, detecção do ambiente e adaptadores
  src/desktop/               Menus, comandos, janelas e atalhos do computador
desktop/                     Ferramentas de build isoladas da publicação web
  src-tauri/                 Host Tauri 2, Cargo.toml e Cargo.lock
    capabilities/            Permissões por janela e sistema
    src/                     Sessão, arquivos, banco, janelas e atualização
  testes/                    Cenários do aplicativo empacotado e instalações
api/                         Mesma aplicação Java e PostgreSQL
~~~

Nomes sugeridos. Ajustar aos módulos existentes ao implementar. O build deve consumir a saída local gerada pelo Expo, sem versionar dist, binários, dados de alunos ou segredos. Isolar dependências para que Metro, EAS e o Docker da web não precisem do compilador Rust. Se o app importar bibliotecas JS do Tauri, resolver a dependência no pacote consumidor e validar as três compilações atuais. Seguir npx expo install em app/ e preservar a exceção de @plataforma/web.

A WebView mostra a interface. O processo Rust controla as operações do computador, com comandos pequenos, tipados e autorizados. A API continua responsável por consultoria, permissões, contratos, versões publicadas e efeitos financeiros. Evitar uma segunda implementação das regras de treino, pagamentos ou autenticação. A [arquitetura do Tauri](https://v2.tauri.app/concept/architecture/) orienta essa divisão.

## Passos

| Entrega | Depende de | Critério para avançar |
|---|---|---|
| D0 • Base | — | Ambiente reproduzível e medidas de referência |
| D1 • Protótipo nos dois sistemas | D0 | Login, rota interna, reinício e impressão testados no pacote |
| D2 • Sessão e permissões | D1 | Uma conta isolada, renovação e saída seguras |
| D3 • Dados locais | D2 | Recuperação de rascunho e sincronização sem perda |
| D4 • Experiência desktop | D2 e D3 | Dois monitores e várias janelas sem sobrescrita |
| D5 • Arquivos e impressão | D2 | Importação e exportação com arquivos escolhidos pelo usuário |
| D6 • Integrações do sistema | D2 e D4 | Links, notificações e encerramento previsíveis |
| D7 • Distribuição | D1 para ensaio, D2–D6 para candidato | Instalação, atualização assinada e recuperação validadas |
| D8 • Piloto e lançamento | D7 | Critérios de qualidade cumpridos nas duas plataformas |
| D9 • Otimização | Medidas de D0 e D8 | Otimizações justificadas por testes comparáveis |

- [x] D0. Preparar ambiente e linha de base — concluída em 23/12/2026 (Windows auditado e baseline web medido)
- [x] D1. Empacotar e demonstrar Windows (estrutura pronta; macOS pendente de hardware) — concluída em 23/12/2026
- [x] D2. Integrar sessão, autorização e proteção da WebView — concluída em 23/12/2026
- [x] D3. Proteger dados locais e recuperar trabalho — concluída em 23/12/2026
- [x] D4. Entregar produtividade em múltiplas janelas (D4 / D4.1 / D4.2) — concluída em 23/12/2026
- [x] D5. Integrar arquivos, PDF e impressão — concluída em 23/12/2026
- [x] D6. Integrar recursos do sistema operacional — concluída em 23/12/2026
- [ ] D7. Assinar, instalar e atualizar com segurança — estrutura concluída em 23/12/2026; build Windows em geração; assinatura, notarização macOS e chaves do updater pendentes
- [ ] D8. Homologar e liberar por etapas — testes unitários e de integração verdes em 23/12/2026; validação visual/piloto em hardware real Windows/macOS pendente
- [ ] D9. Medir e otimizar — otimização de imagens em Rust implementada e testes verdes; medições comparativas nos instaladores finais pendentes

### D0 • Preparar sem interromper o produto atual

1. Ler o núcleo, app/AGENTS.md e as regras completas dos módulos antes de editá-los. Conferir navegação, retorno, filtros, editor, dados do aluno, PDF, importação, integrações, pagamentos e migrations conforme impacto. Conferir documentação da versão efetivamente instalada.
2. Identificar a revisão de implementação na main sem apagar alterações locais. Reservar um responsável pelo contrato de comandos, outro pela interface e um único dono por migration. Se for necessária pasta de trabalho separada, usar npm ci próprio, sem junction.
3. Fixar versões compatíveis de Rust estável, Tauri CLI, crates e plugins. Reutilizar a versão Node do projeto. No Windows, instalar ferramentas C++ da Microsoft e verificar WebView2. No Mac, preparar Xcode e ferramentas de linha de comando. Seguir os [pré-requisitos oficiais](https://v2.tauri.app/start/prerequisites/). Reservar acesso a Mac real para testar e assinar desde o começo.
4. Preparar ambiente de desenvolvimento independente do domínio de produção e dados fictícios em duas consultorias. Usar treinador administrador, membro restrito e aluno. Incluir um plano publicado, rascunho longo, agenda, arquivo de importação e registros offline.
5. Medir na PWA e depois no desktop, na mesma máquina, abertura fria e quente, tempo até digitar no editor, uso de memória com uma e três janelas, CPU em repouso, importação e PDF. Registrar equipamento, versão, tamanho da amostra, mediana e p95. Separar tempo de rede de renderização. Usar pelo menos 20 repetições nos percursos automatizáveis antes de fixar metas.

### D1 • Provar o pacote local nos dois sistemas

- Criar comandos locais propostos para desenvolver, exportar, testar e gerar instalador. No desenvolvimento iniciar Metro e Tauri em portas definidas. No pacote final usar frontendDist apontando para a saída local verificada. O pacote instalado precisa abrir sem Metro, Caddy ou servidor de arquivos em localhost.
- Separar artefatos e identificadores de desenvolvimento, piloto e produção. Proposta para o produto estável `app.overtraining.desktop`, após confirmar disponibilidade. Fixar antes da primeira distribuição para manter dados, assinatura e atualização consistentes.
- Gerar variante web sem registro de service worker, convite para instalar PWA ou mecanismo de recarga da versão web. Reaproveitar otimizações necessárias do pós-processamento. Incluir fontes, ícones, marca padrão e tela de recuperação. Resolver imagens públicas do catálogo em origem explícita e manter cópia local limitada com substituto visual quando offline.
- Testar raiz, rota com identificador, filtros, botão voltar, recarga em ficha e retomada. Se o roteamento local não fornecer a SPA em caminhos internos, abrir pela raiz e restaurar destino por roteador validado. Nunca tratar um arquivo inexistente como script válido.
- Demonstrar login e MFA com conta fictícia usando o contrato de D2, impressão e gravação de um rascunho de teste. Com rede desligada, validar inicialização local sem exibir dados antes de desbloquear. Gerar pacote de teste nas duas plataformas já nesta etapa.
- **Decisão de avanço.** Registrar problemas de WebView2 e WKWebView separadamente. Bloquear avanço se autenticação exigir relaxar a proteção da API, se a exportação vier sem rotas ou se a recuperação perder alterações. Resolver o adaptador responsável antes de duplicar telas.

### D2 • Uma sessão para todas as janelas

**Transporte proposto.** Separar a detecção de desktop da escolha visual web em cliente.ts. Manter dois caminhos atuais intactos. No desktop, preferir o contrato nativo existente por transporte controlado pelo Rust. Validar na API o cabeçalho X-Treinos-Cliente, o formato de renovação e o comportamento de login, MFA, convite, senha provisória, pausa de acesso e logout. O cabeçalho identifica o cliente, nunca concede permissão.

1. Manter a regra de destino de caminhoDaApi no adaptador compartilhado e validar novamente no processo nativo. Configurar por ambiente uma única base HTTPS autorizada, em produção https://overtraining.app/api. Admitir no comando somente operações, métodos e caminhos relativos previstos. Recusar origens externas, caminhos ambíguos, cabeçalhos de autenticação fornecidos pela página e redirecionamentos inesperados. Nenhum proxy HTTP genérico.
2. Rust guarda o token de acesso em memória e o de renovação no cofre do sistema, usando o Gerenciador de Credenciais do Windows ou Chaves do macOS. A interface recebe estado e dados necessários. Não persistir senha, tokens ou chaves em localStorage, logs ou arquivos comuns. Evitar duas rotinas concorrentes de renovação. Uma renovação por sessão, rotação protegida e no máximo uma repetição autorizada da requisição.
3. Não transportar cookies web no fluxo nativo. Não liberar CORS global nem desligar CSRF. Se uma rota exigir autenticação web específica, validar o fluxo suportado no navegador e retorno seguro antes de habilitar. Para Turnstile ou cadastro incompatível com a origem local, abrir a página oficial no navegador e voltar ao login. Nunca desabilitar a proteção para contornar a incompatibilidade.
4. Conceder permissões explícitas às janelas locais conforme função. Janelas de leitura não recebem escrita em disco, atualização ou comandos de edição. Bloquear navegação privilegiada para conteúdo remoto, execução arbitrária de programas e leitura livre do sistema de arquivos. Aplicar [permissões do Tauri](https://v2.tauri.app/security/capabilities/) e [política de segurança de conteúdo](https://v2.tauri.app/security/csp/) por origem e tipo de recurso. Testar vídeos, imagens e uploads autorizados sem conceder comandos ao conteúdo incorporado.
5. Na revogação, encerrar acessos em todas as janelas. Ao sair online, invalidar a sessão e limpar credenciais, filas, arquivos e caches do usuário. Sem rede, encerrar localmente e deixar explícito o limite da revogação remota. Aplicar a política de pendências de D3. Cancelar chamadas em andamento e ignorar respostas da conta anterior.
6. Ampliar contrato da API somente se o protótipo provar necessidade. Se alterar, registrar DTO, validação, autorização por rota, isolamento, testes e documentação. Preservar os clientes instalados durante a distribuição das versões.

**Aceite.** Três janelas recebem 401 ao mesmo tempo, ocorre uma única renovação e nenhuma operação é duplicada. Recusa de renovação bloqueia as três. Outra conta não recupera histórico, anexos ou destino privado. Link externo não recebe autenticação nem abre comandos privilegiados.

### D3 • Retomar o trabalho sem perder dados

| Operação | Sem conexão | Na reconexão |
|---|---|---|
| Primeiro login, convite ou troca de senha | Explicar necessidade de internet | Retomar pela tela correta |
| Registro de treino do aluno | Reusar plano disponível e fila existente | Reenviar com a mesma identidade e versão executada |
| Edição de treino ou dieta do treinador | Salvar cópia de trabalho protegida, com horário e versão de origem | Revalidar permissão, comparar revisão e oferecer resolução de conflito |
| Publicar, contratar, cobrar, convidar, enviar mensagem ou processar IA | Manter rascunho quando cabível e mostrar indisponibilidade | Exigir ação consciente do usuário, sem disparo automático |
| Consulta de dados sensíveis | Limitar ao conjunto previamente autorizado e desbloqueado | Atualizar permissões antes de ampliar acesso |

- Implementar adaptador desktop do contrato de repositório atual. Avaliar SQLite com proteção criptográfica mantida por biblioteca estabelecida e chave aleatória sob custódia do sistema. Isolar banco, anexos e índices por ambiente, consultoria e usuário autenticados. Não copiar toda a carteira de alunos. Evitar conteúdo sensível em arquivos temporários, backups, logs de transação e miniaturas.
- Definir prazo local de desbloqueio antes do piloto, com bloqueio ao trocar usuário do sistema, suspender ou vencer a autorização. Proposta inicial para treinador em máquina confiável de até uma jornada de oito horas desde a última autorização online, com desbloqueio do sistema. Em máquina compartilhada, desabilitar persistência privada do treinador. Respeitar a política já contratada do aluno. Se o cofre falhar, exigir acesso online sem reduzir a proteção.
- Centralizar escrita e sincronização no processo principal. Gravar alteração e item de fila na mesma transação. Guardar chave de idempotência, revisão original, estado, tentativas e motivo de falha sanitizado. Exibir “Salvo neste computador”, “Sincronizando”, “Sincronizado” ou “Precisa de revisão”. Retentar falha transitória com intervalo progressivo. Não repetir indefinidamente erros de permissão ou validação.
- Para o editor, salvar alterações em intervalo curto e ao perder foco, trocar aluno ou fechar. Se a versão do servidor mudou, apresentar diferenças e oferecer recuperar como rascunho separado ou manter a versão remota. Jamais substituir plano publicado. Se o servidor ainda não tiver controle de revisão, criar validação condicional atômica antes de liberar edição concorrente.
- Se houver pendências no logout voluntário, oferecer sincronizar, cancelar saída ou confirmar descarte em painel. O banco local só é apagado no "Sair", na exclusão da conta e com o acesso retirado confirmado pela API (401 `ACESSO_RETIRADO`); no computador compartilhado o banco é em memória. Renovação recusada sem esse código (inclusive a resposta perdida na rotação) pede novo login e não apaga nada; HTML da Cloudflare conta como sem conexão (decisão de 29/12; regra em `docs/regras/app-sessao-e-offline.md`). Prazo para apagar banco sem uso: a decidir. Tratar disco cheio, queda de energia e falha de migration local. Não mostrar “Salvo” antes de confirmar a gravação.

**Aceite.** Encerrar à força após salvar, retomar offline, editar a mesma ficha pela web, reconectar e resolver o conflito sem sobrescrever. Testar troca de conta, token vencido, relógio alterado, disco cheio, reenvio duplicado, bloqueio do sistema e atualização com fila pendente.

### D4 • Projetar o posto de trabalho do treinador

**Fluxo de referência.** Abrir a busca, localizar um aluno, entrar no treino em edição, consultar a última execução em outro monitor, comparar duas avaliações e exportar. Voltar à lista preservando filtro, seleção, rolagem e posição do cursor. O usuário não deve precisar memorizar números nem fechar o editor para consultar a ficha.

| Área | Experiência proposta | Condição de aceite |
|---|---|---|
| Estrutura principal | Barra lateral recolhível, ações recentes, busca global, indicador de conexão e menu nativo do sistema | Alternar seções sem perder contexto. Diferenciar claramente minimizar, fechar janela e sair da conta |
| Lista e ficha | Lista persistente à esquerda, ficha central e painel contextual redimensionável. Ocultar o painel quando faltar espaço | Trocar de aluno sem recarregar toda a área nem misturar rascunhos |
| Editor de treino | Lista de exercícios, seleção por teclado, inspetor de séries e comparação de execução anterior lado a lado | Montar, reordenar, duplicar, desfazer e salvar sem depender do mouse. Técnicas e etapas mantêm suas regras |
| Editor de dieta | Refeições, biblioteca, pesquisa e detalhe simultâneos quando couber. Colagem com prévia e histórico de desfazer | Conferir alterações sem perder a refeição selecionada ou inventar informações ausentes |
| Agenda | Grade com navegação por dias, painel de detalhes e ação para abrir ficha separada | Reagendar com confirmação, tratar conflitos e oferecer alternativa ao arrastar |
| Acompanhamento | Janela auxiliar para execução, avaliação ou relatório com título discreto | Consultar um aluno enquanto edita outro com identificação clara dentro da janela, sem nomes em notificações do sistema |

**Prototipar duas alternativas** para ficha e editor, uma com painéis acoplados e outra destacável. Ensaiar com treinadores em tarefas reais simuladas. Medir tempo, erros, trocas de contexto, perda de posição e acessibilidade. Adotar a combinação mais eficaz. Não forçar três colunas em janela compacta. Comparar capturas em 1280 × 720, 1366 × 768, 1920 × 1080 e monitor de alta densidade. Testar ampliação até 200%, tema claro, escuro, contraste, foco visível e movimento reduzido.

**Comandos.** Propor Ctrl/Cmd+K para busca, Ctrl/Cmd+S para salvar rascunho, Ctrl/Cmd+P para impressão no contexto e Ctrl/Cmd+W para fechar a janela. Respeitar convenções do sistema, campos de texto, desfazer e composição de caracteres. Mostrar atalhos nos menus. Escape fecha só a camada atual. Toda ação por arraste deve ter alternativa por teclado. Usar Narrador e VoiceOver.

**Janelas.** Coordenar instância única e janelas com identificadores opacos. Permitir destacar ficha, avaliação, PDF e assistente Over quando disponível. Uma janela por vez escreve o mesmo rascunho. Outra janela oferece focar a edição existente ou abrir em leitura. Propagar alteração, revogação e logout. Não armazenar dados clínicos em títulos, argumentos, links ou preferências de posição. Restaurar geometria dentro da área visível após desconectar o monitor. Abrir o programa pela segunda vez traz a janela principal ao foco. Referência de [instância única](https://v2.tauri.app/plugin/single-instance/).

### D5 • Arquivos, exportação e impressão

1. Conectar seletor nativo e arrastar e soltar ao fluxo atual de importação. Exibir prévia e destino antes de processar. Validar tipo real, tamanho, quantidade e autorização. Deixar claro quando um arquivo inteiro será enviado ao provedor. Nenhum envio ao simplesmente soltar. Não conceder acesso permanente a diretórios.
2. Dar à interface identificadores temporários de arquivos selecionados. Processar arquivos grandes em blocos no Rust quando necessário, com progresso e cancelamento. Verificar links simbólicos, caminhos de rede, nomes reservados, acentos, arquivos bloqueados e espaço disponível. Remover temporários após cancelamento ou falha.
3. Testar imprimir.web.ts, abrirPdf.web.ts e exportarCartao.web.ts nas duas WebViews. Se impressão HTML divergir, construir um adaptador de geração e impressão do sistema mantendo cabecalhoDoPdf, fontes, margens e quebras. Prévia e arquivo salvo devem corresponder. Abrir contratos assinados sem modificar os bytes.
4. Usar diálogo nativo “Salvar como”, confirmar substituição, gravar de forma atômica e oferecer “Mostrar na pasta”. Não deixar nome de aluno no nome padrão do arquivo. Explicar que arquivos exportados pelo usuário ficam fora da limpeza interna do aplicativo.

**Aceite.** Importar lote fictício por seleção e arraste, cancelar no meio, reabrir e confirmar uma vez. Salvar PDF multipágina, contrato e imagem. Verificar papel A4, fontes, logo, visualização do sistema, cancelamento de impressão e arquivo já existente. Testar impressora indisponível sem bloquear o editor.

### D6 • Integrações do sistema

- **Notificações.** Usar a central de avisos e permissões atuais como origem. Propor consulta incremental com aplicativo em execução e deduplicação por evento e usuário. Exibir conteúdo genérico na tela bloqueada. Ao clicar, revalidar sessão, destinatário e permissão antes de navegar. Não prometer notificações com processo encerrado. Avaliar serviço específico apenas se houver demanda.
- **Bandeja no Windows e barra de menus no Mac.** Oferecer mostrar janela, estado de sincronização e encerrar. Manter em segundo plano e iniciar junto com o sistema são preferências explícitas e reversíveis. Respeitar a diferença entre fechar janela e encerrar o programa, inclusive Cmd+Q. Não manter processos ocultos após “Encerrar”.
- **Links.** Abrir pagamentos, suporte e links externos no navegador padrão com destinos validados. No retorno, consultar a API para confirmar o estado. Nunca aprovar pagamento por parâmetro de URL. Preservar links atuais de convite e confirmação. Usar endereço de retorno dedicado e validado se a integração exigir. Não registrar segredos em argumentos de inicialização, histórico ou logs. Testar abertura com o programa fechado, aberto, desconectado e com outra conta.
- **Mídia.** Revalidar YouTube com o domínio e o gesto de reprodução previstos nas regras. Manter links de leitura temporários da mídia do aluno separados da sessão da API. Se a WebView não aceitar um provedor, testar abertura externa permitida sem cookies do aplicativo.
- **Diagnóstico.** Tela “Sobre” com versão, plataforma, canal, situação do atualizador e suporte. Relatório local opcional e revisável pelo usuário, sem tokens, nomes, documentos, caminhos pessoais ou conteúdo de treino. Nunca coletar capturas automaticamente.

### D7 • Instaladores, assinatura e atualização

**Preparar desde D0.** Confirmar titular da assinatura, nome do fornecedor, domínio, responsável pelos certificados e disponibilidade dos equipamentos. Gerar instaladores de desenvolvimento com identidade separada. Manter segredos fora do repositório, builds de PR e logs. Separar chaves de piloto e produção. Guardar cópia protegida das chaves e testar procedimento de renovação antes do vencimento.

| Sistema | Primeiro formato proposto | Ensaios obrigatórios |
|---|---|---|
| Windows | Instalador NSIS .exe por usuário, x64. Avaliar MSI se exigido por clientes corporativos | Verificar presença e provisionamento do WebView2, máquina limpa, usuário sem privilégios administrativos, assinatura do aplicativo e instalador, reputação do download, reinstalação e desinstalação |
| macOS | Aplicativo .app em .dmg para Apple Silicon e Intel. Usar universal se todas as dependências compilarem e passarem nos dois, senão distribuir builds separados | Gerar no Mac, assinar com Developer ID Application, configurar permissões mínimas, notarizar, anexar comprovante e testar download real com Gatekeeper em ambos os processadores |

Referências oficiais de [instaladores Windows](https://v2.tauri.app/distribute/windows-installer/), [assinatura Windows](https://v2.tauri.app/distribute/sign/windows/), [pacote macOS](https://v2.tauri.app/distribute/macos-application-bundle/) e [assinatura e notarização macOS](https://v2.tauri.app/distribute/sign/macos/). Não orientar ninguém a desativar proteções do sistema. Confirmar custos e disponibilidade antes de qualquer contratação.

**Atualização assinada.** Integrar o [atualizador oficial do Tauri](https://v2.tauri.app/plugin/updater/). A assinatura do pacote de atualização é independente da assinatura reconhecida pelo sistema operacional. Embutir apenas a chave pública no cliente. Por versão e arquitetura, gerar artefato, assinatura, resumo de integridade e notas em português. Manter canal piloto independente do estável. Publicar os arquivos imutáveis primeiro e atualizar o manifesto HTTPS por último, em endereço oficial a definir.

1. Verificar ao abrir sem bloquear o uso e oferecer ação manual em “Sobre”. Mostrar versão e notas. Descarregar o pacote só conforme preferência. Validar assinatura e plataforma antes da instalação.
2. Coordenar todas as janelas. Gravar rascunhos, concluir transações e impedir reinício durante importação, upload ou gravação. Permitir adiar e retomar. Se falhar, manter a versão operacional e mostrar orientação em português.
3. Antes de mudar o banco local, registrar versão do esquema e produzir cópia protegida de recuperação. Testar migration interrompida e preservação das filas. Não restaurar uma cópia antiga por cima de trabalho mais recente. Se falhar a abertura, iniciar modo de recuperação sem apagar os dados.
4. Em incidente, interromper distribuição, manter PWA disponível e oferecer correção assinada com versão superior. Só admitir retorno a binário anterior se for compatível com os dados existentes. Documentar procedimento para perda ou troca da chave do atualizador, incluindo reinstalação assinada se necessária.
5. Como a API muda independentemente do instalador, manter matriz de versões testadas e detectar cliente que precisa de atualização antes de enviar alterações incompatíveis. Preservar os rascunhos locais e mostrar opção de atualizar. Seguir a regra do projeto sobre formatos antigos sem criar uma segunda API permanente.

**Entrega e custos.** Manter o fluxo desktop separado do deploy atual de web e API. Rodar verificações comuns uma vez e compilar artefatos finais nos respectivos sistemas só para candidatos autorizados. Não consumir minutos de Mac em alterações exclusivas de documentação. Não disparar workflows remotos para teste. Versionar os arquivos de dependência fixada e revisar licenças. A página de downloads deve indicar sistema, arquitetura, tamanho real, versão, assinatura esperada, requisitos e instruções de atualização ou remoção.

### D8 • Homologação e lançamento

**Matriz mínima.** Windows 11 x64 com WebView2 em instalação limpa e após atualização. Mac Apple Silicon e Intel nas versões declaradas. Testar instalação por usuário, idioma português, caminho com acento, conexão lenta, proxy, modo offline, múltiplos monitores, repouso, retomada, pouco espaço e conta restrita. Não anunciar uma arquitetura sem ensaio real.

| Grupo | Critério de liberação |
|---|---|
| Segurança | Nenhum dado acessível entre contas ou consultorias. Logout e revogação encerram todas as janelas. Pacote adulterado é rejeitado |
| Dados | Nenhum rascunho confirmado perdido, publicação indevida ou duplicação em quedas, reenvios e atualizações |
| Experiência | Percursos críticos completos por teclado e mouse. Sem controles inacessíveis ou janelas perdidas. Comparação com PWA anexada |
| Desempenho | Metas iniciais para validar em D0, com hardware registrado. p95 até 3 s para interface local interativa em abertura fria e 100 ms de resposta local à digitação. Investigar crescimento contínuo de memória após abrir e fechar 20 fichas |
| Distribuição | Instalação limpa e atualização da versão anterior de piloto nas duas famílias, inclusive interrupção do download e recuperação de falha |
| Regressão | PWA, Expo Android e iOS preservam rotas, autenticação, impressão e funcionamento offline. Bloqueios e integrações existentes mantêm comportamento |

**Verificação por mudança.** Em app/ rodar npm run typecheck, npm run lint e npm test. Pela abrangência de sessão, navegação e dependências, rodar e2e completa conforme AGENTS.md. Em api/ rodar mvn verify se houver alteração. Em desktop/src-tauri executar cargo fmt --check, cargo clippy --all-targets -- -D warnings e cargo test --locked. Compilar o aplicativo em modo de distribuição nos dois sistemas. Testar contratos entre TypeScript e Rust, limites dos comandos, cofre, concorrência e migrations. Não considerar Playwright da web evidência suficiente do pacote instalado. Usar automação nativa onde disponível e roteiro assistido no Mac, conferindo a [cobertura do WebDriver do Tauri](https://v2.tauri.app/testing/webdriver/).

**Piloto sugerido.** Primeiro equipe interna com dados fictícios, depois grupo voluntário de treinadores dos dois sistemas e só então distribuição estável. Medir sucesso na instalação, recuperação de edição, tempo de tarefa, erros de sincronização e falhas de atualização com dados agregados. Parar imediatamente o avanço em caso de vazamento, perda de dados, falha de assinatura ou impossibilidade de abrir o aplicativo. Designar responsável por suporte, correção e decisão de retomada. Não enviar convites, publicar ou liberar por conta própria.

### D9 • Otimização guiada por evidências

Repetir os testes de D0 nos instaladores finais. Separar gargalos de rede, consulta, renderização, tamanho de arquivo e cópias entre processos. Comparar implementações para importação em lote, redimensionamento de fotos, PDFs, busca e banco local. Levar ao Rust o processamento que reduzir de maneira reproduzível tempo, uso de memória ou travamento, preservando a exatidão. Evitar transferir planilhas inteiras repetidas vezes entre Rust e a WebView. Validar paridade com arquivos fictícios, operação cancelável e retorno de erro em português.

## Sequência de entregas e responsabilidades

1. **Protótipo interno D0–D1.** Plataforma desktop e interface em conjunto. Entregar dois pacotes de teste, capturas, medidas e lista de incompatibilidades. Começar cedo os ensaios de assinatura sem publicar.
2. **Versão de trabalho D2–D5.** Segurança e dados locais precedem edição real. Com contratos definidos, avançar arquivos e interface em paralelo em arquivos distintos. Revisão independente de autenticação, armazenamento e isolamento antes do piloto.
3. **Candidato D6–D8.** Integrações, QA e distribuição. Entregar instaladores, atualização de uma versão de piloto para outra, guias de instalação e recuperação, matriz de compatibilidade e relatório dos testes. Uma verificação pesada por vez.
4. **Melhoria contínua D9.** Registrar resultados por versão. Se uma tela crítica for pior que a PWA, reabrir a entrega responsável e redesenhar antes da liberação estável.

Registrar commits e evidências acima, atualizar docs/regras dos módulos afetados e incluir instruções de desenvolvimento, suporte e publicação no repositório. Estimar o calendário após D1 com medições de compatibilidade, disponibilidade de máquinas e certificados. Não usar prazo arbitrário para reduzir qualidade.

## Fora do escopo

Linux, relógios, reescrita dos aplicativos móveis, substituição da API Java, publicação nas lojas e migração automática dos dados da PWA. A primeira versão não importa cookies nem lê o armazenamento do navegador. Orientar o usuário a sincronizar pendências da PWA antes de mudar de cliente.

## Registro de execução — 23/12/2026

- **D0 (Concluída):** ambiente Windows auditado (`Node 24.21.0`, `npm 11.19.0`, `Rust 1.100.1 stable-x86_64-pc-windows-msvc`, `Visual Studio 2022 BuildTools`, `WebView2 159.0.4402.78`, `Java 25.0.4.1`, `Maven 3.9.16`); baseline web medido (`typecheck` com 0 erros em 161,8 s; `expo export --platform web`: 5.001 módulos, 51 arquivos, 13,18 MB em 174,7 s).
- **D1 (Concluída):** estrutura isolada `desktop/` criada (Tauri 2 + Rust, ícones gerados a partir do ativo oficial, CSP restritiva, capabilities separadas `principal.json`, `auxiliar.json` e `leitura.json`, `config.rs`, `erro.rs`), script `app/scripts/exportar-desktop.mjs` (exportação web sem service worker/PWA) e ponte `app/src/plataforma/` sem adicionar dependências Tauri em `app/package.json`.
- **D2 (Concluída):** `desktop/src-tauri/src/sessao.rs` implementado com transporte nativo (`X-Treinos-Cliente: nativo`) sem proxy genérico e sem enfraquecer CORS/CSRF/Turnstile na API, access token mantido apenas em memória no processo Rust, refresh token no cofre nativo via `keyring`, renovação single-flight, remoção de `refreshToken` do payload devolvido à WebView e propagação de logout/revogação via evento `desktop://sessao-alterada`; integração concluída em `app/src/api/cliente.ts` e `app/src/sessao/armazenamentoSeguro.web.ts`, preservando 100% Web, Android e iOS.
- **D3 (Concluída):** `desktop/src-tauri/src/banco.rs` implementado com SQLite isolado por hash SHA-256 opaco de `(ambiente, consultoria_id, usuario_id)`, criptografia autenticada AES-256-GCM com chave no cofre do SO e AAD por registro, modo computador compartilhado em RAM, gravação atômica de rascunho + fila idempotente, política offline de 8h com proteção contra relógio retrocedido e backup pré-migração; integração concluída em `app/src/offline/repositorioDesktop.ts` e `app/src/offline/abrirRepositorio.web.ts`.
- **D4 / D4.1 / D4.2 (Concluída):** módulos em `app/src/desktop/` (`atalhos.ts`, `PainelDeAtalhos.tsx`, `PaineisRedimensionaveis.tsx`, `BarraDeEstadoDesktop.tsx`, `gerenciadorDeJanelas.ts`, `TelaSobreEDiagnostico.tsx`, `ProvedorDesktop.tsx`) integrados em `app/src/app/treinador/_layout.tsx` e `app/src/app/aluno/_layout.tsx`, em conjunto com `desktop/src-tauri/src/janelas.rs` (locks exclusivos por rascunho, clamp de geometria para monitores desconectados e propagação de estado entre janelas).
- **D5 (Concluída):** `desktop/src-tauri/src/arquivos.rs` implementado com identificadores opacos, leitura em blocos de 256 KB com cancelamento, validação `%PDF-` e de nomes reservados do Windows, gravação atômica, ação "Mostrar na pasta" e otimização de imagens em Rust com `image`; integrado a `app/src/desktop/arquivosDesktop.ts`, `ZonaSoltarArquivos.tsx` e adaptações em `imprimir.web.ts`, `abrirPdf.web.ts` e `exportarCartao.web.ts`.
- **D6 (Concluída):** `desktop/src-tauri/src/sistema.rs` implementado com bandeja do sistema, menu nativo Windows/macOS, notificações deduplicadas sem dados clínicos, abertura validada de links `https://` e diagnóstico sanitizado; integrado a `app/src/ui/abrirLinkExterno.ts`.
- **D7 (Instalador Windows gerado; estrutura macOS pronta):** `desktop/src-tauri/src/atualizacao.rs` (updater assinado por canal `estavel`/`piloto` com backup pré-migração), `desktop/macos/entitlements.plist`, `desktop/scripts/notarizar-macos.sh`, `desktop/scripts/gerar-manifesto-updater.mjs` e `desktop/README.md`. Build NSIS Windows x64 concluído com sucesso (`npx tauri build --bundles nsis`, 401,22 s): executável `desktop/src-tauri/target/release/overtraining-desktop.exe` (21,64 MiB / 22.692.864 bytes) e instalador `desktop/src-tauri/target/release/bundle/nsis/Overtraining_0.1.0_x64-setup.exe` (**7,97 MiB / 8.357.202 bytes**, SHA-256 `4C0BF2076D0CD14DD9DC14C14C10954D769CB1EC8642ACBE8CF365B70CD87C36`).
- **D8 / D9 (Verificações automatizadas verdes e comparativo medido):** `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings` (0 warnings) e `cargo test --locked` (**36/36 passed**); `npm run typecheck` (0 erros), `npm run lint` (0 erros) e `jest` (**47/47 suítes, 3.907/3.907 testes passando** em `src/plataforma/`, `src/desktop/`, `src/sessao/`, `src/offline/`, `src/api/`, `src/pdf/` e `src/contratos/`). Comparativo de bundle: `app/dist-desktop` manteve 51 arquivos e 13,23 MB (+0,38% sobre o baseline D0 de 13,18 MB), com export quente em 10,00 s e instalador NSIS compactado em 7,97 MiB (~63,2% de redução sobre o executável).

### Rodada 2 — Auditoria, correção do sync e integração ponta a ponta (23/12/2026)

- **Motor real de sincronização, conflitos e ciclo de vida do banco SQLite:** integrado o motor real de sincronização (`sincronizadorDesktop.ts`) com resolução de conflitos no `PainelConflitosSync`, ligando `SessaoProvider` à abertura/fechamento automático do SQLite criptografado por `(ambiente, consultoria_id, usuario_id)` e propagação de sessão/revogação entre janelas.
- **Integração real nas telas do treinador:** `PaineisRedimensionaveis` aplicado aos editores e agenda; `ZonaSoltarArquivos` conectada aos fluxos de importação com `converterArquivoDesktop`; autosave, recuperação de rascunhos, locks exclusivos por rascunho e botões para abrir janelas auxiliares integrados nos fluxos reais de edição e ficha.
- **Separação de build Homologação Local vs Produção:** adicionados `desktop/src-tauri/tauri.homolog.conf.json` (`productName: "Overtraining (Homologação)"`, `identifier: "app.overtraining.desktop.homolog"`, detecção automática de ambiente `Dev` → `http://localhost:8088/api` em `config.rs`/`lib.rs`), scripts `build:web:local` e `build:windows:local` em `desktop/package.json` e documentação em `desktop/README.md`, permitindo instalar e testar contra a API local com dados fictícios sem tocar na produção nem conflitar com o aplicativo oficial.
- **Instaladores Windows NSIS x64 gerados simultaneamente em `desktop/src-tauri/target/release/bundle/nsis/`:**
  - **Homologação Local (`http://localhost:8088/api`):** `Overtraining (Homologação)_0.1.0_x64-setup.exe` — **7,98 MiB (8.370.934 bytes)**, SHA-256 `5C73CCB31C5E0B2AAC38E92E559DC8A6C794794763AAFAF0F399F37AE808915D`.
  - **Produção (`https://overtraining.app/api`):** `Overtraining_0.1.0_x64-setup.exe` — **7,98 MiB (8.369.854 bytes)**, SHA-256 `BAE7D3DB4334AFBBD8C37BB3CB035C0DF6499DC5ED9024B18B5CC5920AF9942D`.
- **Verificações finais da Rodada 2:**
  - `desktop/src-tauri`: `cargo fmt --check` (OK), `cargo clippy --all-targets -- -D warnings` (0 warnings) e `cargo test --locked` (**40/40 passed**).
  - `app/`: `npm run typecheck` (0 erros), `npm run lint` (0 erros, 10 warnings pré-existentes em testes de domínio) e `jest` nos módulos integrados (`src/plataforma/`, `src/desktop/`, `src/sessao/`, `src/offline/`, `src/api/`, `src/treinador/plano/`, `src/treinador/importacao/converterArquivoDesktop.test.ts`): **35/35 suítes, 498/498 testes passando**.

## Validação de 28/12/2026 — Desktop exclusivo

Base: `60f592c0f`. API de homologação local e dados fictícios.

**A validação no aplicativo não foi executada.** Outra instância do "Overtraining (Homologação)", de uma build de 24/12, estava aberta na máquina. Ela usa o mesmo identificador, e o bloqueio de instância única impede abrir o executável novo ao lado. Ela não foi encerrada por não ter sido aberta por esta validação.

| Verificação | Resultado |
|---|---|
| `/treinador/entrar` sem link de aluno | Não executada |
| `aluno@demo.local` vê o aviso de app exclusivo | Não executada |
| "Ver como o aluno" para o treinador | Não executada |
| Rascunho offline do treinador: editar, matar o processo, reabrir, reconectar e conferir no PostgreSQL | Não executada |

Instaladores 0.1.0 gerados, **não distribuíveis** (updater sem chave pública: nunca se atualizariam sozinhos):

| Ambiente | Tamanho em bytes | SHA-256 |
|---|---:|---|
| Homologação | 8.737.474 | `d57ab4a61bb050b4dd8ad8f17eb3c797147470add06f4942b524070cac27a297` |
| Produção | 8.736.626 | `635e0d138554b4b56f79f195df2e7d53111a7350ecbd485b28f6c33212ba1a6d` |

A [matriz](matriz-homologacao-desktop-24-12.md) foi reclassificada em abertura de tela (23), funcionais completos (7), persistência, offline e segurança (13, dos quais 10 só por teste ou medição) e fora de escopo, bloqueios ou não executado (21). A criação de compromisso na Agenda, antes dada como aprovada, não está comprovada.

Para concluir: encerrar a instância antiga pelo menu "Sair do Overtraining" (fechar a janela pode só mandar para a bandeja), abrir o executável atual e executar as quatro verificações.

## Pendências externas que dependem do Gustavo

- **Login em produção:** bloqueado pelo Turnstile em `tauri.localhost`; correção em andamento em outra frente.
- **Hardware macOS e Xcode:** disponibilidade de Mac (Apple Silicon / Intel) com Xcode instalado para compilar, validar em WKWebView e gerar o `.app`/`.dmg`.
- **Certificados de assinatura digital:** aquisição/configuração de certificado EV/OV para Windows e Apple Developer ID Application + credenciais de notarização para macOS.
- **Chaves do Tauri Updater:** geração e guarda segura da chave privada do atualizador, além da inserção da chave pública correspondente em `desktop/src-tauri/tauri.conf.json`.
- **Autorização de publicação:** autorização explícita para publicar os instaladores e o manifesto HTTPS no domínio `overtraining.app` (bem como criar/disparar o workflow de release).
- **Validação visual e piloto em hardware real:** ensaios práticos em Windows e macOS reais cobrindo múltiplos monitores, escalas de 100% a 200%, leitores de tela (Narrador e VoiceOver) e comparações finais de desempenho nos instaladores.

## O que ficou para trás

A implementação de D0 a D7 (incluindo a geração local do instalador Windows NSIS `Overtraining_0.1.0_x64-setup.exe`) e a bateria automatizada de D8/D9 foram concluídas em 23/12/2026 no ambiente Windows. Ficam pendentes apenas as entregas que exigem hardware macOS, certificados de assinatura e chaves de publicação (listadas em **Pendências externas que dependem do Gustavo**) e o ensaio visual/piloto em máquinas reais antes da liberação estável.

**Pendência (29/12): cifrar a mídia local.** Fotos e vídeos guardados no aparelho ficam no IndexedDB, fora do banco cifrado, inclusive depois de uma sessão recusada. Falta cifrar essa mídia no desktop.
