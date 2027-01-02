package br.com.treinos.api.privacidade;

import br.com.treinos.api.fotos.FotoService;
import br.com.treinos.api.alunos.dto.AlunoDtos.AlunoDetalhe;
import br.com.treinos.api.dieta.ConteudoDieta;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.DiaDeTreino;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.PesoResponse;
import br.com.treinos.api.cuidados.CuidadoDtos.CuidadoExportado;
import br.com.treinos.api.cuidados.CuidadoDtos.LiberacaoResponse;
import br.com.treinos.api.mobilidade.MobilidadeRegistroDtos.RegistroMobilidadeFeito;
import br.com.treinos.api.planos.dto.PlanoDtos.PlanoPublicado;
import br.com.treinos.api.receitas.ConteudoMobilidade;
import br.com.treinos.api.treino.ConteudoTreino;
import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import tools.jackson.databind.JsonNode;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Contratos da exportação e da anonimização de dados do aluno (LGPD). */
public final class PrivacidadeDtos {

    private PrivacidadeDtos() { }

    /** Lista da exportação; {@code truncado} avisa que a lista passou do limite e não está completa. */
    public record Secao<T>(List<T> itens, boolean truncado) { }

    public record PastaExportada(UUID id, String titulo, LocalDate inicio, LocalDate fim, Instant concluidaEm,
                                 boolean arquivada, Instant criadoEm) { }

    public record AtualizacaoExportada(UUID id, UUID pastaId, LocalDate dataAtualizacao, String estado,
                                       UUID questionarioVersaoId, JsonNode respostas, Instant enviadaEm,
                                       LocalDate atrasoAte, String atrasoMotivo, String feedback, Instant feedbackEm,
                                       List<FotoService.FotoExportada> fotos,
                                       /* Pontos de atenção do envio (V112): tipo, perguntaId, limiteVigente e valorObservado. */
                                       List<br.com.treinos.api.atencao.AvaliadorDeAtencao.Fato> atencao) { }

    /** Arquivo à parte, só para a equipe: a anotação interna dos cuidados de saúde (decisão 7 do plano). */
    public record AnotacoesInternas(UUID alunoId, Instant geradoEm,
                                    List<br.com.treinos.api.cuidados.CuidadoDtos.AnotacaoInterna> anotacoes) { }

    /**
     * Tudo o que a consultoria guarda do aluno e que quem exporta pode ler. Seção que a pessoa não pode ler fica fora
     * ({@code null}) e vem listada em {@code secoesOmitidas}; rascunhos de plano não entram.
     */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Exportacao(Instant geradoEm, List<String> secoesOmitidas, AlunoDetalhe cadastro,
                             Secao<PastaExportada> pastas,
                             Secao<PlanoPublicado<ConteudoTreino>> treinos,
                             Secao<PlanoPublicado<ConteudoDieta>> dietas,
                             Secao<PlanoPublicado<ConteudoMobilidade>> mobilidades,
                             Secao<DiaDeTreino> registros, Secao<RegistroMobilidadeFeito> mobilidadeRegistros,
                             Secao<br.com.treinos.api.sessoesconcluidas.SessaoConcluidaDtos.SessaoConcluidaLinha> sessoesConcluidas,
                             Secao<PesoResponse> pesos, Secao<CuidadoExportado> cuidadosDeSaude,
                             Secao<LiberacaoResponse> liberacoesMedicas,
                             Secao<AtualizacaoExportada> atualizacoes,
                             Secao<br.com.treinos.api.anamneses.AnamneseDtos.AnamneseExportada> anamneses,
                             Secao<br.com.treinos.api.inscricoes.InscricaoDtos.InscricaoExportada> inscricao,
                             br.com.treinos.api.pagamentos.PagamentosDtos.FinanceiroExportado financeiro,
                             FotoPerfilExportada fotoDePerfil,
                             br.com.treinos.api.ciclo.CicloDtos.CicloDoTreinador cicloMenstrual,
                             Secao<br.com.treinos.api.agenda.AgendaDtos.CompromissoExportado> compromissos,
                             Secao<br.com.treinos.api.agenda.AgendaDtos.AvisoExportado> avisosDeCompromisso,
                             Secao<br.com.treinos.api.avaliacoes.AvaliacaoFisicaDtos.AvaliacaoResponse> avaliacoesFisicas,
                             Secao<br.com.treinos.api.agua.AguaDoDiaDtos.AguaRegistrada> agua,
                             Secao<br.com.treinos.api.push.PushDtos.PushExportado> pushDoCelular,
                             Secao<br.com.treinos.api.versao.VersaoDoAppRepositorio.VersaoExportada> versoesDoApp,
                             br.com.treinos.api.comunidade.dto.ComunidadeDtos.ComunidadeExportada comunidade,
                             IndicacaoExportada indicacao,
                             /** Os nomes das tags do aluno (V093), com {@code ALUNO_LER}; nome é texto livre do treinador, por isso sai aqui. */
                             Secao<String> tags,
                             br.com.treinos.api.whatsapp.WhatsAppDtos.AvisosExportados avisosPeloWhatsApp,
                             /** Avisos de "plano liberado" (V106): só as datas de criação e de visto, sem texto; com {@code ALUNO_LER}. */
                             Secao<br.com.treinos.api.planos.liberacao.AvisosDePlanoLiberado.AvisoExportado> avisosDePlanoLiberado,
                             /** Os contratos digitais do aluno (V105): texto, hash e evidências de assinatura; só com {@code CONTRATO_LER}. */
                             Secao<br.com.treinos.api.contratos.ContratoDtos.ContratoExportado> contratos,
                             /** Exceções de regra de atenção do aluno (V114): regraId, ativa e limite; mesma permissão de {@code atualizacoes}. */
                             Secao<br.com.treinos.api.atencao.AtencaoDaAtualizacao.ExcecaoExportada> regrasDeAtencao,
                             /** Notas do aluno nos exercícios (V199): com {@code REGISTRO_LER}; o texto só sai com {@code ALUNO_SENSIVEL_LER}. */
                             Secao<br.com.treinos.api.notas.NotaDeExercicioDtos.NotaDoAluno> notasDeExercicio,
                             /** Avisos "Nota no treino" dentro do app (V199): só as datas; com {@code REGISTRO_LER}. */
                             Secao<br.com.treinos.api.notas.NotaDeExercicioDtos.AvisoDaNotaExportado> avisosDeNotaNoTreino,
                             /** Escolha kg ⇄ placas e peso da placa por exercício (V131): só ids, booleano, peso e data; com {@code REGISTRO_LER}. */
                             Secao<br.com.treinos.api.placas.PlacasDtos.Placas> placasDosExercicios,
                             /** Respostas da pesquisa de satisfação (V142): com {@code SATISFACAO_LER}; motivo e relato são texto do próprio aluno. */
                             Secao<br.com.treinos.api.satisfacao.SatisfacaoDtos.RespostaExportada> satisfacao,
                             /** Alimentos que o aluno marcou da dieta (dado de dieta): com {@code REGISTRO_LER} e {@code ALUNO_SENSIVEL_LER}, como a água. */
                             Secao<br.com.treinos.api.marcacaodieta.MarcacaoDaDietaDtos.MarcacaoDoDia> marcacoesDaDieta,
                             /** Recipientes e meta de água do aluno (V165): só existe se ele os gravou; com {@code REGISTRO_LER} e {@code ALUNO_SENSIVEL_LER}, como a água. */
                             Secao<br.com.treinos.api.agua.AguaDoDiaDtos.PreferenciaResposta> preferenciaDeAgua,
                             /** Fotos antigas que a equipe adicionou (V171): só data, posição e envio, sem os bytes; com {@code ATUALIZACAO_LER}, como as fotos da atualização. */
                             Secao<br.com.treinos.api.fotos.FotoHistoricaService.FotoExportada> fotosHistoricas,
                             /** Exames de sangue e marcadores cadastrados (V169): com {@code EXAME_LER} e {@code ALUNO_SENSIVEL_LER}; o arquivo original não sai. */
                             Secao<br.com.treinos.api.exames.ExameDtos.ExameResponse> exames,
                             /** Mensagens das Automações (V222) e respostas: com {@code REGISTRO_LER} e {@code ALUNO_SENSIVEL_LER}. */
                             Secao<br.com.treinos.api.automacoes.AutomacoesDtos.MensagemExportada> mensagensDasAutomacoes,
                             /** Extrato de XP, patente e escolhas na gamificação, com {@code TREINO_LER}; os emblemas saem em {@code comunidade}. */
                             br.com.treinos.api.gamificacao.GamificacaoDtos.Exportacao gamificacao,
                             Secao<br.com.treinos.api.avaliacoes.ColetaDtos.Coleta> coletasDeAvaliacao,
                             /** Aparelhos do aluno (V270): com {@code REGISTRO_LER}, como as séries, que já trazem a montagem. */
                             Secao<br.com.treinos.api.aparelhos.AparelhoDtos.Aparelho> aparelhos,
                             /** A academia do aluno (V609), no máximo uma: com {@code REGISTRO_LER}. */
                             Secao<br.com.treinos.api.academia.AcademiaDtos.Academia> academia,
                             /** O último sinal do "Treinando agora" (no máximo um). */
                             Secao<br.com.treinos.api.treinoaovivo.TreinoAoVivoDtos.SinalExportado> ultimoSinalDeTreino,
                             /** Quando o aluno desligou o "Treinando agora"; nulo = ligado. */
                             Instant treinandoAgoraDesligadoEm,
                             /** Conversas e propostas do assistente de IA sobre o aluno: metadados, sem o texto (retenção de 90 dias). */
                             Secao<br.com.treinos.api.agente.AgenteDtos.RegistroExportado> assistente,
                             /** Reservas online feitas por ele (nome, contato, horário e o aviso de privacidade): com {@code AGENDA_LER}. */
                             Secao<br.com.treinos.api.agenda.ReservaDtos.ReservaExportada> reservas,
                             /** Registros de cardio, inclusive os removidos: com {@code REGISTRO_LER}; batimento, calorias e esforço só com {@code ALUNO_SENSIVEL_LER}. */
                             Secao<br.com.treinos.api.cardio.CardioDtos.DoTreinador> cardios,
                             /** Avaliação e "sim" das fotos para a página da consultoria (V618 a V620), com {@code VITRINE_LER}. */
                             br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.VitrineExportada paginaDaConsultoria,
                             /** Tarefas ligadas ao aluno: só as de quem exporta (a de outro membro ninguém mais lê). */
                             Secao<br.com.treinos.api.tarefas.TarefaDtos.TarefaExportada> tarefas,
                             /** Conversas do WhatsApp do aluno, com o texto: com {@code WHATSAPP_CONVERSAS_VER}, nunca em sessão de suporte. */
                             Secao<br.com.treinos.api.conversas.ConversasDtos.MensagemDoWhatsAppExportada> conversasDoWhatsApp,
                             /** Nomes dos treinos dele ligados à biblioteca (item 52): com {@code TREINO_LER}. */
                             Secao<br.com.treinos.api.ligacoes.LigacaoDtos.LigacaoExportada> ligacoesDeExercicio) { }

    /**
     * O código do link de indicação do próprio aluno (V081) e nada mais: a lista de quem ele indicou é dado de terceiros (nome e
     * WhatsApp de interessados) e nunca sai na exportação dele. Com a permissão da ficha ({@code ALUNO_LER}).
     */
    public record IndicacaoExportada(java.util.UUID codigoIndicacao) {
        @Override
        public String toString() {
            return "IndicacaoExportada[***]";
        }
    }

    /** Só a data em que a foto de perfil foi trocada; a imagem não vai no arquivo. Sem foto: {@code null}. */
    public record FotoPerfilExportada(Instant atualizadaEm) { }

    /** O nome digitado é conferido de novo no servidor. */
    public record AnonimizarRequest(@NotBlank @Size(max = 200) String nomeConfirmado) { }

    /**
     * "Excluir minha conta" pelo próprio aluno: a prova de quem é (a senha dele ou, quem não tem senha, o código de 6 dígitos que
     * chegou ao e-mail, {@code codigoOtp}; com o código presente vale só o código) e o texto fixo {@code EXCLUIR}, para um toque
     * acidental não apagar nada. Tudo é conferido no servidor. {@code toString} não mostra a senha nem o código.
     */
    public record ExcluirContaRequest(@Size(max = 200) String senha, @Size(max = 20) String codigoOtp,
                                      @NotBlank @Size(max = 20) String confirmacao) {
        @Override
        public String toString() {
            return "ExcluirContaRequest[***]";
        }
    }
}
