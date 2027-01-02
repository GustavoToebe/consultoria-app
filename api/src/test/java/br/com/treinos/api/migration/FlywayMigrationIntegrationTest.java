package br.com.treinos.api.migration;

import br.com.treinos.api.AbstractIntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** Toda migration nova sobe o total e entra na lista (como a Central). */
class FlywayMigrationIntegrationTest extends AbstractIntegrationTest {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void aplicouTodasAsMigrations() {
        Integer total = jdbcTemplate.queryForObject(
                "select count(*) from flyway_schema_history where type in ('SQL', 'JDBC') and success = true", Integer.class);
        List<String> descricoes = jdbcTemplate.queryForList(
                "select description from flyway_schema_history where type in ('SQL', 'JDBC') order by installed_rank",
                String.class);
        // V112 regras de atenção, V113 cardio na biblioteca e V114 exceção por aluno (renumeradas de V190, V199 e V191 no merge da leva 1); V115 origem da receita; V116 texto de "Outro" no plano da inscrição; V117 funcionalidades das consultorias existentes; V118 formato JPG e PNG da importação assistida; V119 paleta de 10 cores das tags de aluno; V120 pedidos de cadastro pendentes de confirmação por e-mail; V121 cor das tags de aluno em hex; V122 execução e fim do treino; V123 agenda: lembretes do evento e histórico do compromisso; V124 inadimplência (aviso e pausa automática, ajuste de cobrança, aviso_de_atraso); V125 totais de volume e séries; V126 perfil com a trava "Só os próprios alunos"; V128 cardios padrão na biblioteca; V129 redes do aluno na comunidade; V130 chia, ovo e pão nas dietas padrão; V131 placas na série, placas por exercício do aluno e troca livre do exercício; V137 modo do editor de treino (número provisório, renumerar no merge: V132 e V133 são da frente restricoes-do-aluno); V138 lista de espera da landing; V139 onboarding: plano escondível da inscrição, aluno sem senha com código por e-mail e link público da anamnese; V140 reengajamento automático (configuração e avisos por sumiço); V141 inadimplência, onda final (push do atraso e da pausa, regra "Pagamento atrasado"); V142 pesquisa de satisfação (configuração, convites, respostas e a regra de atenção NOTA_BAIXA); V143 layouts de comunicação (#TAGS#) e contratos ricos; V144 fontes novas do nome da marca; V146 várias contas por e-mail (único por consultoria e a escolha da conta; não há V145); V147 convites de equipe pendentes vencem (o link passa a ir só ao e-mail); V148 código de 6 dígitos do aceite do convite de equipe. V149 código de suporte da Central e autor de suporte na auditoria. V150 novidades vistas do painel. V151 mais quatro fontes do nome da marca. V152 atualizações recorrentes (aditiva: item do fim por pasta e lista padrão). V153 fecha as atualizações recorrentes (toda ocorrência vira linha; item_id obrigatório; sai o UNIQUE (pasta_id)). V154 índice das pastas abertas por fim (Início). V155 medidas caseiras da dieta (lote 3A). V156 direitos_locais.contratacao_id anulável (linha local do teste de 7 dias). V157 saída durável para a Central (central_saida, registro do teste grátis do cadastro). V158 dados de cobrança do cadastro (cadastro_pendente.dados_cobranca) e direitos_locais.teste_ja_usado. V159 marca dados de cobrança pendentes. V160 indica itens criados na montagem. V161 TACO como base de leitura direta (NA e vazio = nulo, sódio, 472 e 540 "Feijoada"). V166 campos alterados na auditoria (só nomes). V167 meta de água definida pelo treinador (`meta_de_agua_do_aluno`). V168 carga extra e equipamento na série. V169 exames de sangue e V170 marcadores. V171 fotos antigas do aluno (tabela foto_historica). V172 quem viu a nota no treino (coluna visto_por). V173 notificações e V174 comunicados da Central. V175 a V180 assistente de IA. V183 sessão só-guia na conclusão. V184 backfill das permissões de fotos antigas e exames no Treinador padrão (função e gatilho). V185 vários arquivos por exame. V200 cadastro manual de interessado (origem_cadastro e criada_por). V202 montagem do aparelho. V203 cor personalizada da agenda. V210 tipo do compromisso da agenda. V211 agenda com nome repetido (sai o índice único do nome). V212 link de pagamento antes do aceite (inscricao_cobranca, PAGO_ONLINE). V213 aluno_id dos filhos do exame amarrado ao exame. V214 lembrete diário. V215 marca das boas-vindas ao cliente (direitos_locais). V700 Google Agenda (conexão, fila e gatilho no compromisso; número provisório). V234 conta que gerou cada link da InfinitePay (número provisório). V235 evento pessoal e retorno de interessado no Google Agenda (origem na fila e gatilhos). V236 patente já vista na gamificação. V237 proveniência e turno do Over (número provisório). V238 alunos anotam aquecimento e feeder. V242 proposta de alteração do Over; V243 temporadas da gamificação (histórico por aluno). V244 suspensão do Over. V245 e V246 campeonatos de marca (tentativas com vídeo, colunas novas do desafio e do participante; medalhas). V247 reserva de crédito da leitura com IA. V248 prazo de acesso e oferta de inscrição (E5). V249 e V250: posts da consultoria e as imagens deles. V260 transições da sessão concluída (V251 a V259 livres para outras frentes; número provisório). V270 aparelhos do aluno e anilhas do adicional (número provisório). número provisório). V290 perfil profissional público e V291 a foto dele (números provisórios). V295 motivo do não envio e falha das automações (número provisório). V296 hash do CPF do responsável no contrato (número provisório). V297 segunda logo da consultoria, para fundo escuro (V363 é de outra branch). V298 posts escritos pela IA e a revisão antes de baixar. V299 temas de hoje dos posts (tabela global). V300 último sinal de treino ao vivo, "Treinando agora" (número provisório). V301 a escolha do aluno no "Treinando agora" (número provisório). V330 e V331: avaliação física em blocos e coleta (números provisórios). V350 reserva online (disponibilidade e links) e V351 as reservas, V352 a FK da disponibilidade (números provisórios). V353 a opção da ficha "não usar IA com os dados de saúde" (número provisório). V360 a V362 fontes do Over: fonte, trechos e bytes temporários (números provisórios). V363 citações da resposta do Over (número provisório). V364 seção do "Como eu trabalho" e chave das sugestões; V365 as sugestões do Over (números provisórios). V366 a proposta de plano novo do Over (número provisório). V367 meta de peso em kg do aluno. V368 registro de cardio. V369 versão do app por usuário (número provisório). V371 dia da retomada das cobranças depois de teste encerrado (número provisório). V372 ranking para todos, aviso e recordes em destaque. V393 "O que você recebe" e plano destacado do perfil profissional; V394 a capa dele (números provisórios). V395 receitas de cardio (Java; número provisório). V401 profissão do aluno e V402 destino PROFISSAO nas pendências da anamnese (números provisórios). V411 avisos de interessado: preferências de push em usuario e três tipos no CHECK de push_envio (número provisório). V421 contatos dos interessados (tabela inscricao_contato), V422 perguntas em destaque (coluna em consultoria) e V423 "Chamar de novo em" (coluna em inscricao) (números provisórios). V441 a V443 conversas do WhatsApp: conexão, conversa e mensagem (números provisórios). V541 momentos do ciclo menstrual (tabela ciclo_momento) e V542 o que o treinador vê, a data do aceite e o convite (colunas em aluno) (números provisórios). V481 a força do Over. V482 o estilo padrão dos posts. V561 materiais dos posts vindos da Central (número provisório). V472 o dia da janela do fim do teste por usuário (número provisório). V601 a V606 Movimentações do financeiro (categorias, contas, conta padrão, transferências, repetição e colunas anuláveis; números provisórios). V607 e V608 Google Agenda de ida e volta (vínculo, código de erro e colunas da conexão e do evento; a FK do vínculo sozinha), V609 academia do aluno, V610 valor previsto do lançamento e V611 mídia do treino apagada; V612 dados das contas do financeiro (colunas nulas). V613 vídeo do exercício (a V612 é do financeiro); V614 estilo do elo (colunas com DEFAULT). V615 marca do registro feito no plano anterior (colunas com DEFAULT em execucao_serie, mobilidade_registro e registro_cardio). V616 outras agendas do Google, só leitura (colunas na conexão; só aditiva). V617 a V621: página pública da consultoria (colunas em vitrine_configuracao), avaliação do aluno, o "sim" das fotos no aluno, antes e depois e a capa. V622: link para retirar a avaliação por e-mail. V623 "Em alta" dos posts. V624 avisos do sino. V625 link com nome do perfil profissional. V626 tarefas do treinador. V627 cuidados de saúde e V628 ciclo com dia, energia, sono e humor (renumeradas em 01/01/2027). V631 desconto por N cobranças e pagamento parcial (só colunas anuláveis). V632 a caixa de eventos das conversas do WhatsApp (e recebe_desde na conexão), V633 a fila de envio e V634 o arquivo das mensagens. V639 porcentagem do repasse por membro (coluna anulável em usuario). V640 a data em que a aluna escolheu o que o treinador vê do ciclo (coluna em aluno). V650 os alimentos mantidos apesar do alerta de alérgeno. V670 a conversa do WhatsApp escondida do aluno. V671 o responsável e a porcentagem de antes de cada troca, para o repasse de mês fechado. V672 a V676 conversas antigas, respostas prontas, modelo enviado, cadastro pela Meta e quem foi removido das conversas (tabelas novas; números provisórios).
        assertThat(total).isEqualTo(307);
        assertThat(descricoes).containsExactly("inicial", "catalogo taco", "catalogo exercicios ptbr", "aceite termo", "aluno anonimizado", "auth da plataforma", "fotos de atualizacao", "chave da foto por consultoria", "pedidos da reuniao de 17 10", "foto de perfil do aluno", "fatores dos alimentos", "inscricoes", "anamnese", "anamnese pendencia", "aluno cpf endereco", "mobilidade registro", "pagamentos do aluno", "pagamentos infinitepay", "aviso estorno avisado", "catalogo exercicio imagens", "exercicio catalogo e imagem", "formato novo de series", "receitas padrao do formato novo", "contrato de series e tecnicas", "senha provisoria", "receitas do catalogo", "fatores do catalogo", "suplementos heavy suppz", "uso de imagem", "calorias batel", "importacao", "sexo e ciclo menstrual", "etapas da execucao", "receitas de exemplo", "avaliacao fisica", "agenda presencial", "lembretes de cobranca", "grupo do alimento", "sessao concluida", "visto do treinador", "lembretes de cobranca do aluno", "compromisso com varios alunos", "agendas e eventos", "inscricao ultima atividade", "crm interessados", "agua do dia", "categorias dos suplementos", "telefone antes do acesso", "importacao da planilha completa", "inscricao com perguntas proprias",
                "respostas salvas da planilha", "meta do peso", "cupom do suplemento", "limite de alunos do treinador", "paletas da marca", "push do expo", "origens e previsao da inscricao", "texto do questionario e fila do crm", "limpeza da producao", "fatores estimados nativos", "biblioteca unificada", "dietas padrao", "semanas dias e mobilidade",
                "formularios publicos unificados", "comunidade auloes mural e conquistas", "importacao assistida ia",
                "link publico so no questionario", "comunidade chaves compostas e limpeza", "comunidade moderar e apelido",
                "data nascimento e perfil da comunidade", "comunidade organizada", "comunidade enquetes reacoes e capa",
                "historico financeiro parcial", "saida e tempo minimo", "vitrine da consultoria",
                "contato da consultoria", "vitrine pagina publica", "vitrine marketplace", "troca exercicio visto", "indicacao de alunos", "pods da comunidade",
                "tira o tema cafe", "lembretes do compromisso", "exibicao do nome do aluno", "kcal do alimento opcional", "financeiro avulsa e formas de recebimento", "playlists da comunidade", "fibra do alimento", "cobranca avulsa idempotente", "planos ativos do plano comercial", "responsavel financeiro", "tags de aluno", "renegociacao de cobrancas", "kiwify automatica", "tema pdf consultoria", "whatsapp meta", "contrato fechado", "vitrine categorias", "acesso desativado", "redes sociais", "inscricao instagram", "redes sociais novas", "ficha rapida e acesso por atraso", "contrato digital", "liberacao de plano", "documentos pdf modelo e opcoes", "whatsapp envio por fato", "contrato responsavel e guarda", "overtraining pay asaas", "plano na inscricao", "regras de atencao", "cardio na biblioteca", "regras de atencao excecao por aluno", "origem da receita", "plano outro texto na inscricao", "funcionalidades das consultorias existentes", "importacao arquivo formato imagem", "cores das tags de aluno", "cadastro pendente",
                "cor das tags de aluno em hex", "execucao e fim do treino", "agenda lembretes do evento e historico", "inadimplencia", "totais contam", "perfil so alunos proprios", "cardios padrao na biblioteca", "redes na comunidade",
                "chia ovo e pao nas dietas padrao", "placas e troca livre", "modo do editor", "lista de espera", "onboarding otp e anamnese por link", "reengajamento automatico", "inadimplencia push e regra", "pesquisa de satisfacao", "layouts e contratos ricos", "fontes do nome da marca", "varias contas por email", "convites de equipe so pelo email", "codigo do aceite do convite de equipe", "suporte da central", "novidades vistas", "mais fontes do nome", "atualizacoes recorrentes", "fecha atualizacoes recorrentes", "indices e painel performance", "dieta medidas caseiras", "direitos locais contratacao anulavel", "saida para a central", "cadastro dados de cobranca", "dados cobranca pendentes", "criado na montagem", "taco leitura direta",
                "medidas da taco por consultoria", "marcacao da dieta", "marcacao por refeicao", "agua recipientes", "campos alterados na auditoria", "agua meta do treinador", "carga extra", "exames de sangue", "exames de sangue marcadores", "fotos historicas", "quem viu a nota no treino", "notificacoes", "comunicados da central", "assistente operacional ia", "agente fk configuracao", "agente fk preferencia", "agente fk conversa", "agente fk mensagem", "agente fk alteracao", "sessao concluida so guia", "backfill permissoes fotos e exames", "exame arquivos", "inscricao cadastro manual", "montagem do aparelho", "cor personalizada da agenda", "compromisso tipo", "agenda nome repetido", "cobranca pre aceite inscricao", "exame filhos do mesmo aluno", "lembrete diario", "boas vindas cliente", "assistente autonomia", "assistente acoes sensiveis", "desafios da comunidade", "participantes do desafio", "agenda link da chamada e confirmacao", "mural medida das fotos", "automacoes", "automacoes resposta fk", "automacoes regra fk", "primeiros passos", "dominio de email", "dicionario por tipo", "leitura", "gamificacao", "conquistas do catalogo", "tracos do alimento", "troca exercicio visto usuario indice", "google agenda", "link infinitepay conta", "google agenda eventos e retornos", "patente vista", "agente proveniencia e turno", "alunos anotam aquecimento", "agente proposta de plano", "temporadas", "agente suspensao", "campeonatos de marca", "campeonatos medalhas", "agente reserva de leitura", "oferta de inscricao e prazo de acesso", "post editorial", "post editorial imagem", "transicoes da sessao concluida", "aparelho do aluno", "perfil profissional", "perfil profissional foto", "automacoes motivo e falha", "contrato cpf do responsavel", "logo para fundo escuro", "post gerado e revisao", "temas do dia", "treino ao vivo", "treino ao vivo escolha do aluno", "avaliacao blocos", "avaliacao coleta", "reserva online disponibilidade", "reserva online reservas", "reserva online disponibilidade membro", "aluno sem ia na saude", "agente fonte", "agente fonte trecho", "agente fonte arquivo", "agente mensagem citacoes", "agente como eu trabalho", "agente sugestao", "agente proposta plano novo", "meta de peso em kg", "registro cardio", "versao do app", "cobrancas retomadas em", "ranking para todos", "pagina do treinador", "perfil profissional capa", "receitas de cardio", "aluno profissao", "pendencia destino profissao", "avisos de interessado", "contatos da inscricao", "destaques da inscricao", "chamar de novo", "whatsapp conversas conexao", "whatsapp conversa", "whatsapp mensagem", "aviso do teste", "agente forca", "estilo padrao dos posts", "ciclo momento e compartilhamento", "aluno ciclo compartilhamento", "materiais", "categoria financeira", "conta financeira", "conta padrao do recebimento", "transferencia financeira", "serie de lancamento", "movimentacoes nas tabelas existentes", "google agenda ida e volta", "google agenda vinculo conexao", "academia do aluno", "valor previsto do lancamento", "midia do treino apagada", "dados da conta", "video do exercicio", "estilo do elo", "registro feito no plano anterior", "google outras agendas", "pagina da consultoria", "avaliacao da consultoria", "aluno fotos na pagina", "vitrine resultado",
                "vitrine capa", "link para retirar avaliacao", "posts em alta", "avisos do sino", "endereco do perfil", "tarefa", "cuidados de saude", "ciclo dia energia sono humor", "materiais roteiro", "aluno feedback em post", "desconto por cobrancas e pagamento parcial", "whatsapp conversas filas", "whatsapp conversas envio", "whatsapp midia", "repasse percentual", "aluno ciclo compartilhamento em", "cuidado dispensa", "whatsapp conversa escondida", "repasse anterior", "whatsapp conversas sincronizacao",
                "whatsapp resposta pronta", "whatsapp conversas modelo", "whatsapp conversas cadastro", "whatsapp conversas removido");
    }

    @Test
    void catalogoDeAlimentosVemDaTaco() {
        assertThat(jdbcTemplate.queryForObject(
                "select count(*) from catalogo_alimento where fonte like 'Valores de demonstração%'", Integer.class))
                .isZero();
        assertThat(jdbcTemplate.queryForObject(
                "select count(*) from catalogo_alimento where"
                        + " (fonte <> 'TACO 4ª ed. (2011), NEPA/UNICAMP' and fonte not like 'TACO (nutrientes de %'"
                        + " and fonte not like 'Batel Grill.%' and fonte not like 'USDA FoodData Central%')"
                        + " or kcal < 0 or proteina < 0 or carboidrato < 0 or gordura < 0"
                        + " or nome_busca is null or nome_busca = ''", Integer.class)).isZero();
        assertThat(jdbcTemplate.queryForObject(
                "select fator_correcao from catalogo_alimento where nome = 'Abobrinha, italiana, crua'", BigDecimal.class))
                .isEqualByComparingTo("1.25");
        assertThat(jdbcTemplate.queryForObject(
                "select fator_coccao from catalogo_alimento where nome = 'Abobrinha, italiana, crua'", BigDecimal.class))
                .isEqualByComparingTo("1.00");
        assertThat(jdbcTemplate.queryForObject(
                "select fator_correcao from catalogo_alimento where nome = 'Abacaxi, cru'", BigDecimal.class))
                .isEqualByComparingTo("1.45");
        assertThat(jdbcTemplate.queryForObject(
                "select count(*) from catalogo_alimento where nome = 'Abacaxi com casca'", Integer.class)).isZero();
        assertThat(jdbcTemplate.queryForObject(
                "select count(*) from catalogo_alimento where fator_correcao is null or fator_coccao is null",
                Integer.class)).isZero();
        assertThat(jdbcTemplate.queryForObject(
                "select count(*) from catalogo_alimento where nome = 'Feijão, preto' and fator_correcao = 0.90",
                Integer.class)).isZero();
        assertThat(jdbcTemplate.queryForObject(
                "select count(*) from catalogo_alimento where nome_busca like '%ã%' or nome_busca <> lower(nome_busca)",
                Integer.class)).isZero();
        // Alimento sem análise (`*`: leite integral, 458 da TACO) não pode ter entrado com zeros. A V161 trouxe o 472
        // (só com a kcal; o resto nulo) e o 540 (nome corrigido para "Feijoada"), que a V002 tinha descartado.
        assertThat(jdbcTemplate.queryForObject(
                "select count(*) from catalogo_alimento where codigo_fonte in ('450', '457', '458', '591')",
                Integer.class)).isZero();
        assertThat(jdbcTemplate.queryForObject(
                "select count(*) from catalogo_alimento where fonte = 'TACO 4ª ed. (2011), NEPA/UNICAMP'"
                        + " and codigo_fonte in ('472', '540')", Integer.class)).isEqualTo(2);
        assertThat(jdbcTemplate.queryForObject(
                "select tracos from catalogo_alimento where codigo_fonte = '9'", String.class)).isNull();
        // Tabule já estava na TACO com caloria: a tabela do Batel Grill não substitui.
        assertThat(jdbcTemplate.queryForObject(
                "select kcal from catalogo_alimento where nome = 'Tabule'", BigDecimal.class))
                .isEqualByComparingTo("57.45");
        assertThat(jdbcTemplate.queryForObject(
                "select proteina from catalogo_alimento where nome = 'Alcatra'", BigDecimal.class)).isNull();
        assertThat(jdbcTemplate.queryForObject(
                "select kcal from catalogo_alimento where nome = 'Alcatra'", BigDecimal.class))
                .isEqualByComparingTo("344");
    }

    @Test
    void catalogoDeExerciciosTemOsPropriosEOsDoExerciciosBdPtbr() {
        assertThat(jdbcTemplate.queryForObject(
                "select count(*) from catalogo_exercicio where fonte = 'Catálogo próprio'", Integer.class)).isEqualTo(52);
        assertThat(jdbcTemplate.queryForObject(
                "select count(*) from catalogo_exercicio where fonte like 'exercicios-bd-ptbr%'", Integer.class))
                .isEqualTo(825);
        assertThat(jdbcTemplate.queryForObject(
                "select count(*) from catalogo_exercicio where nome_busca is null or nome_busca = ''"
                        + " or nome_busca <> lower(nome_busca) or nome_busca like '%ã%' or char_length(nome) > 120",
                Integer.class)).isZero();
        // Nenhum exercício do dataset pode repetir um nome (sem acento) do catálogo.
        assertThat(jdbcTemplate.queryForObject(
                "select count(*) from (select nome_busca from catalogo_exercicio group by nome_busca having count(*) > 1) d",
                Integer.class)).isZero();
        // Exercício dos 52 continua com o mesmo id e ganha nome de busca.
        assertThat(jdbcTemplate.queryForObject(
                "select nome_busca from catalogo_exercicio where nome = 'Leg press 45º'", String.class))
                .isEqualTo("leg press 45º");
        // Nome do dataset e instruções vieram em português.
        assertThat(jdbcTemplate.queryForObject(
                "select count(*) from catalogo_exercicio where id = md5('catalogo-exercicio:fedb:' || 'Wide-Grip_Barbell_Bench_Press')::uuid"
                        + " and instrucoes is not null and modalidade = 'LIVRE' and grupo_muscular = 'Peito'",
                Integer.class)).isEqualTo(1);
    }

    @Test
    void catalogoPublicoTemIdsFixos() {
        Integer exercicios = jdbcTemplate.queryForObject("select count(*) from catalogo_exercicio", Integer.class);
        Integer alimentos = jdbcTemplate.queryForObject("select count(*) from catalogo_alimento", Integer.class);
        assertThat(exercicios).isEqualTo(877); // 52 próprios + 825 do exercicios-bd-ptbr (dados/relatorios/exercicios-importacao.md)
        assertThat(alimentos).isEqualTo(839); // 593 da TACO (591 da V002 + 472 e 540 da V161) + 244 do Batel Grill (V030) + a chia e o pão (V130); a V060 apagou os 13 itens da V027
        String id = jdbcTemplate.queryForObject("select id::text from catalogo_exercicio where nome = 'Prancha'",
                String.class);
        assertThat(id).isEqualTo(jdbcTemplate.queryForObject("select md5('catalogo-exercicio:Prancha')::uuid::text",
                String.class));
    }
}
