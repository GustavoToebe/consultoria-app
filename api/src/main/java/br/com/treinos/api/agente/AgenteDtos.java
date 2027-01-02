package br.com.treinos.api.agente;

import br.com.treinos.api.agente.identidade.Secao;
import br.com.treinos.api.dieta.ConteudoDieta;
import br.com.treinos.api.treino.ConteudoTreino;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Contrato HTTP do assistente. Nenhum campo fala em "token": o treinador vê só créditos. */
public final class AgenteDtos {

    private AgenteDtos() {
    }

    /** {@code alunoId} nulo = conversa geral; com ele, a conversa é só daquele aluno até o fim. */
    public record NovaConversa(UUID alunoId) {
    }

    public record ConversaCriada(UUID id) {
    }

    /**
     * {@code forca}: RAPIDO, EQUILIBRADO ou FORTE, só quando a pessoa trocou nesta conversa. {@code pedidoId}: nasce no app a cada
     * pedido novo; repetido (a resposta se perdeu), devolve a mesma resposta sem cobrar de novo, e é o que o Parar indica.
     */
    public record EnviarMensagem(@NotBlank @Size(max = 2000) String texto, String forca, UUID pedidoId) {
    }

    public record PararPedido(@NotNull UUID pedidoId) {
    }

    /** {@code motivo} e {@code comentario} só valem no "Não ajudou"; os dois são opcionais. */
    public record AvaliarResposta(@NotNull Boolean ajudou, AgenteMensagem.MotivoDaAvaliacao motivo,
                                  @Size(max = 500) String comentario) {
        @Override
        public String toString() {
            return "AvaliarResposta[" + ajudou + "]";
        }
    }

    /** Para o lembrete junto do campo: a saúde deste aluno está fora da IA hoje. Sem o motivo. */
    public record SaudeNaConversa(boolean bloqueada) {
    }

    /** O registro que o Desfazer usa. */
    public record Alteracao(UUID id, String tipo, UUID planoId, UUID alunoId, boolean desfeita) {
    }

    /** Um bloco da prévia (sessão, exercício, alimento, orientação, água). {@code antes} nulo = entra; {@code depois} nulo = sai. */
    public record Diferenca(String onde, String antes, String depois) {
        @Override
        public String toString() {
            return "Diferenca[...]";
        }
    }

    /** "O que levei em conta": o dado, nas palavras do modelo, e de onde veio, escrito pelo servidor a partir do que foi lido. */
    public record Consideracao(String dado, String origem) {
        @Override
        public String toString() {
            return "Consideracao[...]";
        }
    }

    /**
     * Na conversa geral: um aluno em cuja conversa dá para continuar o pedido. O resto distingue quem tem o mesmo nome, com as
     * permissões da lista de alunos; vai só ao app, nunca ao provedor.
     */
    public record AlunoSugerido(UUID id, String nome, String planoAtivo, LocalDate ultimoRegistro, String telefone) {
        @Override
        public String toString() {
            return "AlunoSugerido[...]";
        }
    }

    /** A tela que faz o que o assistente não faz: um código de {@code DestinoNoApp} e, nas telas de um aluno, quem. */
    public record Destino(String tela, UUID alunoId, String aluno) {
        @Override
        public String toString() {
            return "Destino[" + tela + "]";
        }
    }

    /** O cartão "Guardar isso?": nada foi gravado; o toque manda para {@code POST /agente/preferencias}. */
    public record CombinadoSugerido(Secao secao, String texto) {
        @Override
        public String toString() {
            return "CombinadoSugerido[" + secao + "]";
        }
    }

    /** Item da biblioteca parecido com o que não foi achado. */
    public record Candidato(UUID id, String nome) {
    }

    /**
     * Exercício ou alimento do plano novo que não casou com a biblioteca. {@code uid}: o do item no conteúdo; {@code onde}: a sessão
     * ou a refeição; {@code nome}: o que o assistente escreveu.
     */
    public record NaoEncontrado(UUID uid, String onde, String nome, List<Candidato> candidatos) {
        @Override
        public String toString() {
            return "NaoEncontrado[...]";
        }
    }

    public record FonteUsada(UUID id, String nome) {
        @Override
        public String toString() {
            return "FonteUsada[...]";
        }
    }

    /**
     * O plano novo inteiro da prévia: {@code treino} ou {@code dieta}, conforme o tipo, no formato do rascunho; o "Por que assim", as
     * fontes que foram consultadas e o que falta escolher (vazio = pode aplicar).
     */
    public record PlanoNovo(ConteudoTreino treino, ConteudoDieta dieta, List<String> porQue, List<FonteUsada> fontes,
                            List<NaoEncontrado> naoEncontrados) {
        @Override
        public String toString() {
            return "PlanoNovo[...]";
        }
    }

    /** A escolha de um item não encontrado; {@code bibliotecaId} nulo = tirar o item do plano. */
    public record Escolha(@NotNull UUID uid, UUID bibliotecaId) {
    }

    public record Escolhas(@NotNull @Size(min = 1, max = 200) List<@Valid @NotNull Escolha> escolhas) {
    }

    /** Só no plano novo: a pasta do aluno que recebe o rascunho; nula = a pasta aberta mais nova. */
    public record ConfirmarProposta(UUID pastaId) {
    }

    /**
     * Prévia do que o assistente quer mudar no rascunho de um plano; nada muda sem a confirmação da pessoa. {@code tipo}: TREINO ou
     * DIETA. {@code situacao}: ABERTA, APLICADA, RECUSADA, VENCIDA ou CONFLITO (o plano mudou depois da prévia). Aplicada, leva o id
     * da alteração, para o Desfazer. {@code novo} preenchido = plano novo: não há diferenças e {@code planoId} só existe depois de
     * aplicado.
     */
    public record PropostaDoPlano(UUID id, String tipo, UUID planoId, UUID alunoId, String aluno, String plano,
                                  List<Diferenca> diferencas, List<Consideracao> consideracoes, String situacao, Instant expiraEm,
                                  UUID alteracaoId, boolean desfeita, PlanoNovo novo) {
        @Override
        public String toString() {
            return "PropostaDoPlano[...]";
        }
    }

    /** Uma conversa da própria pessoa, para reabrir. {@code oculta}: o acesso de hoje não a mostra (sem título e sem aluno). */
    public record ConversaResumo(UUID id, String titulo, UUID alunoContextoId, Instant criadoEm, Instant atualizadoEm,
                                 boolean oculta) {
    }

    public record Creditos(long consumidos, long disponivelTotal, long disponivelMensal, long saldoAvulso, int percentualDisponivel) {
    }

    /**
     * O trecho de fonte por trás do "[numero]" do texto. Fonte excluída depois: só o número, o resto nulo. O texto do trecho vem de
     * {@code GET /agente/fontes/{fonteId}}, pelo {@code trechoId}.
     */
    public record Citacao(int numero, UUID fonteId, UUID trechoId, String fonte, String titulo, Integer pagina) {
        @Override
        public String toString() {
            return "Citacao[" + numero + "]";
        }
    }

    /**
     * Resposta do assistente a uma mensagem. {@code proposta} nula = ele não propôs alteração. {@code alunosSugeridos}: vazia, um
     * (botão) ou mais (a pessoa escolhe). {@code destino} nulo = não há tela a abrir.
     */
    public record RespostaDoAgente(UUID mensagemId, String resposta, List<Citacao> citacoes, PropostaDoPlano proposta,
                                   List<AlunoSugerido> alunosSugeridos, Destino destino, CombinadoSugerido combinado,
                                   Creditos creditos) {
    }

    /**
     * {@code oculta}: o acesso de hoje não mostra a conversa; {@code texto} vem vazio. {@code creditos}: o que a resposta gastou; nulo no
     * pedido, na oculta e na que não gastou. {@code ajudou}: a avaliação da pessoa; nulo = não avaliou.
     */
    public record MensagemDaConversa(UUID id, String papel, String texto, List<Citacao> citacoes, Instant criadoEm,
                                     PropostaDoPlano proposta, boolean oculta, Integer creditos, Boolean ajudou) {
    }

    /** {@code forca}: a escolhida nesta conversa; nula = a da consultoria. */
    public record ConversaDetalhe(UUID id, UUID alunoContextoId, ForcaDoOver forca, List<MensagemDaConversa> mensagens) {
    }

    /**
     * Na exportação do aluno (LGPD), sem o texto. {@code tipo}: CONVERSA, PROPOSTA_DE_TREINO ou PROPOSTA_DE_DIETA; {@code quem}:
     * a pessoa da equipe; {@code situacao} só nas propostas.
     */
    public record RegistroExportado(String tipo, Instant data, String quem, String situacao) {
    }

    public record SaldoDeCreditos(long franquiaMensal, long usadosNoCiclo, long disponivelMensal, long saldoAvulso,
                                  long disponivelTotal, int percentualDisponivel, LocalDate renovaEm) {
    }
}
