package br.com.treinos.api.agente.ferramentas;

import br.com.treinos.api.agente.politica.OperacaoDoAgente;
import tools.jackson.databind.node.ObjectNode;

import java.util.ArrayList;
import java.util.EnumSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/** Estado de uma chamada ao assistente (uma mensagem do treinador), na thread da requisição. */
public final class ContextoDoAgente {

    /**
     * O que as ferramentas de proposta montaram nesta mensagem: o rascunho de um plano antes e depois, só em memória.
     * {@code versaoBase}: a do plano quando foi lido.
     */
    public record Previa(String tipo, UUID alunoId, UUID planoId, long versaoBase, ObjectNode antes, ObjectNode depois) {
        @Override
        public String toString() {
            return "Previa[...]";
        }
    }

    /** Teto de arquivos (fotos e exames) anexados numa mesma mensagem: cada um custa crédito e volta ao provedor a cada rodada. */
    public static final int ANEXOS_POR_MENSAGEM = 4;

    private final List<ObjectNode> anexos = new ArrayList<>();
    private int anexados;
    private final Set<UUID> alunosComSaudeLida = new LinkedHashSet<>();
    private final Set<UUID> alunosCitados = new LinkedHashSet<>();
    private final Set<UUID> semCarteira = new LinkedHashSet<>();
    private final Set<OperacaoDoAgente> operacoes = EnumSet.noneOf(OperacaoDoAgente.class);
    private final Set<String> permissoesExigidas = new LinkedHashSet<>();
    private final Set<OperacaoDoAgente.Sensibilidade> sensibilidades = EnumSet.noneOf(OperacaoDoAgente.Sensibilidade.class);
    private final UUID alunoContextoId;
    private final String textoDoTurno;
    private Previa previa;
    private final ReferenciasDoTurno referencias = new ReferenciasDoTurno();
    private boolean somenteConsulta;

    /** {@code textoDoTurno}: o que o treinador escreveu NESTA mensagem (não o histórico nem o que o modelo leu de volta). */
    public ContextoDoAgente(UUID alunoContextoId, String textoDoTurno) {
        this.alunoContextoId = alunoContextoId;
        this.textoDoTurno = textoDoTurno == null ? "" : textoDoTurno;
    }

    public String textoDoTurno() {
        return textoDoTurno;
    }

    /** Uma ferramenta rodou: a resposta passa a exigir o que a linha dela na política exige. */
    void usou(OperacaoDoAgente operacao) {
        operacoes.add(operacao);
        permissoesExigidas.addAll(operacao.permissoes());
        sensibilidades.add(operacao.sensibilidade());
    }

    /** As operações que rodaram NESTA mensagem (o que veio do histórico não conta). */
    public Set<OperacaoDoAgente> operacoes() {
        return operacoes;
    }

    /** O que a resposta exige para ser lida depois: o das ferramentas, o que uma delas leu a mais e o do histórico reenviado. */
    public void exigir(String permissao) {
        permissoesExigidas.add(permissao);
    }

    public Set<String> permissoesExigidas() {
        return permissoesExigidas;
    }

    public void sensivel(OperacaoDoAgente.Sensibilidade sensibilidade) {
        sensibilidades.add(sensibilidade);
    }

    public Set<OperacaoDoAgente.Sensibilidade> sensibilidades() {
        return sensibilidades;
    }

    public ReferenciasDoTurno referencias() {
        return referencias;
    }

    /** O pedido da pessoa não é de alteração, ou o assistente está suspenso para isso: nenhuma ferramenta de proposta roda. */
    public void soConsultar() {
        this.somenteConsulta = true;
    }

    boolean somenteConsulta() {
        return somenteConsulta;
    }

    public Previa previa() {
        return previa;
    }

    void previa(Previa p) {
        this.previa = p;
    }

    public UUID alunoContextoId() {
        return alunoContextoId;
    }

    public int vagasDeAnexo() {
        return ANEXOS_POR_MENSAGEM - anexados;
    }

    /** Um arquivo (com o rótulo dele) que vai junto do resultado da ferramenta em execução; não é gravado em lugar nenhum. */
    public void anexar(ObjectNode... blocos) {
        anexos.addAll(List.of(blocos));
        anexados++;
    }

    List<ObjectNode> retirarAnexos() {
        List<ObjectNode> prontos = List.copyOf(anexos);
        anexos.clear();
        return prontos;
    }

    /** Anamnese, exame ou foto do aluno entrou nesta mensagem: texto escondido ali não pode mandar gravar em outro lugar. */
    public void leuSaude(UUID alunoId) {
        alunosComSaudeLida.add(alunoId);
    }

    public boolean leuSaude() {
        return !alunosComSaudeLida.isEmpty();
    }

    /** Id de quem teve o nome levado à conversa: o aluno ou, para interessado, a inscrição (a anonimização procura os dois). */
    public void citar(UUID alunoId) {
        alunosCitados.add(alunoId);
        semCarteira.remove(alunoId);
    }

    /** Citado só para a anonimização (a pessoa já não o alcança): estar fora da carteira não esconde a resposta. */
    public void citarSemCarteira(UUID alunoId) {
        if (alunosCitados.add(alunoId)) semCarteira.add(alunoId);
    }

    public Set<UUID> semCarteira() {
        return semCarteira;
    }

    public Set<UUID> alunosCitados() {
        return alunosCitados;
    }
}
