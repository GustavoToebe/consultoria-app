package br.com.treinos.api.importacao.completa;

import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.auth.CodigoLoginEmailRepositorio;
import br.com.treinos.api.auth.Usuario;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.biblioteca.Exercicio;
import br.com.treinos.api.biblioteca.ExercicioRepository;
import br.com.treinos.api.dieta.PlanoDieta;
import br.com.treinos.api.dieta.PlanoDietaRepository;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.execucao.RegistroPeso;
import br.com.treinos.api.execucao.RegistroPesoRepository;
import br.com.treinos.api.importacao.Importacao;
import br.com.treinos.api.importacao.ImportacaoRepository;
import br.com.treinos.api.importacao.completa.PlanilhaCompletaDtos.Desfeita;
import br.com.treinos.api.importacao.completa.PlanilhaCompletaDtos.Ficou;
import br.com.treinos.api.importacao.completa.PlanilhaCompletaDtos.ParteDesfeita;
import br.com.treinos.api.pastas.PastaPlano;
import br.com.treinos.api.pastas.PastaRepository;
import br.com.treinos.api.planos.PlanoBase;
import br.com.treinos.api.treino.PlanoTreino;
import br.com.treinos.api.treino.PlanoTreinoRepository;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Supplier;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;

/**
 * "Desfazer" de uma importação da planilha completa: apaga só o que ninguém mexeu de um jeito que importe e diz o que
 * ficou e por quê. Ordem: planos (só os nunca publicados), pastas (só sem plano nenhum), pesos, exercícios (só sem uso
 * em plano, versão publicada, modelo, registro, imagem ou vídeo próprio) e alunos (sem registro de treino, sem compromisso, sem
 * nenhuma outra tabela ligada a ele (responsável financeiro, tags, WhatsApp, conquistas, cobranças…), com o cadastro como a
 * importação o gravou e sem acesso ao app ou com o acesso que a própria importação criou e nunca foi usado, que sai junto:
 * ver {@link #contaDaImportacaoNuncaUsada}). Cada item é apagado na sua própria transação curta: o que o
 * banco recusa (uma ligação criada depois, que as conferências não viram) volta atrás sozinho e fica como "em uso", sem
 * desfazer o resto. Repetir é seguro: o que já foi apagado não aparece mais e o que ficou é conferido de novo.
 *
 * <p>Cada tipo exige a permissão de quem apaga: planos e pastas {@code PASTA_ALTERAR} e {@code TREINO_ALTERAR} ou
 * {@code DIETA_ALTERAR}; pesos {@code ALUNO_SENSIVEL_ALTERAR}; exercícios {@code BIBLIOTECA_ALTERAR}; alunos
 * {@code ALUNO_ALTERAR} (a da rota; o aluno que sai junto com a conta de acesso criada pela importação pede também {@code ALUNO_CONVITE}). Sem ela, o item fica com o motivo {@code SEM_PERMISSAO}. Outra consultoria = 404
 * (o {@code @TenantId} esconde a importação); importação de uma aba = 409 {@code IMPORTACAO_NAO_DESFAZIVEL}. Um evento
 * {@code IMPORTACAO_DESFEITA} com resumo fixo, só quando algo foi apagado.
 */
@Service
public class DesfazerDaPlanilha {

    static final int ITENS_QUE_FICARAM = 500;
    private static final Pattern EXERCICIO_ID = Pattern.compile(
            "\"exercicioId\"\\s*:\\s*\"([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})\"");

    private final ImportacaoRepository importacoes;
    private final LinhasDaImportacao linhas;
    private final AlunoRepository alunos;
    private final RegistroPesoRepository pesos;
    private final ExercicioRepository exercicios;
    private final PastaRepository pastas;
    private final br.com.treinos.api.atualizacoes.AtualizacaoRepository atualizacoes;
    private final PlanoTreinoRepository treinos;
    private final PlanoDietaRepository dietas;
    private final UsuarioRepository usuarios;
    private final CodigoLoginEmailRepositorio codigos;
    private final Auditoria auditoria;
    private final TransactionTemplate leitura;
    private final TransactionTemplate escrita;

    public DesfazerDaPlanilha(ImportacaoRepository importacoes, LinhasDaImportacao linhas, AlunoRepository alunos,
                              RegistroPesoRepository pesos, ExercicioRepository exercicios, PastaRepository pastas,
                              PlanoTreinoRepository treinos, PlanoDietaRepository dietas, UsuarioRepository usuarios,
                              CodigoLoginEmailRepositorio codigos, Auditoria auditoria, PlatformTransactionManager transacoes,
                              br.com.treinos.api.atualizacoes.AtualizacaoRepository atualizacoes) {
        this.atualizacoes = atualizacoes;
        this.usuarios = usuarios;
        this.codigos = codigos;
        this.importacoes = importacoes;
        this.linhas = linhas;
        this.alunos = alunos;
        this.pesos = pesos;
        this.exercicios = exercicios;
        this.pastas = pastas;
        this.treinos = treinos;
        this.dietas = dietas;
        this.auditoria = auditoria;
        this.leitura = new TransactionTemplate(transacoes);
        this.leitura.setReadOnly(true);
        this.escrita = new TransactionTemplate(transacoes);
        this.escrita.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    public Desfeita desfazer(UUID importacaoId) {
        Importacao importacao = ler(() -> importacoes.findById(importacaoId))
                .orElseThrow(() -> new NaoEncontradoException("Importação não encontrada."));
        if (!GravacaoDaPlanilha.DESTINO.equals(importacao.getDestino())) {
            throw new ConflictException("Só a importação da planilha completa pode ser desfeita.",
                    "IMPORTACAO_NAO_DESFAZIVEL");
        }
        Relatorio r = new Relatorio();
        boolean pasta = AcessoAtual.pode("PASTA_ALTERAR");
        planos("PLANO_TREINO", ler(() -> linhas.treinos(importacaoId)), pasta && AcessoAtual.pode("TREINO_ALTERAR"),
                treinos::deleteById, r);
        planos("PLANO_DIETA", ler(() -> linhas.dietas(importacaoId)), pasta && AcessoAtual.pode("DIETA_ALTERAR"),
                dietas::deleteById, r);
        pastas(importacaoId, pasta, r);
        pesos(importacaoId, r);
        exercicios(importacaoId, r);
        alunos(importacaoId, r);
        if (r.apagadosNoTotal() > 0) {
            escrita.executeWithoutResult(s -> auditoria.registrarEvento("IMPORTACAO_DESFEITA", "IMPORTACAO", importacaoId,
                    "Desfez uma importação de planilha completa."));
        }
        return r.resposta(importacaoId);
    }

    private <P extends PlanoBase> void planos(String tipo, List<P> lista, boolean pode,
                                              java.util.function.Consumer<UUID> apagar, Relatorio r) {
        for (P p : lista) {
            if (!pode) {
                r.ficou(tipo, p.getId(), "SEM_PERMISSAO");
            } else if (p.getPublicadoEm() != null || p.getVersaoPublicada() > 0) {
                r.ficou(tipo, p.getId(), "PUBLICADO");
            } else {
                apagar(tipo, p.getId(), () -> apagar.accept(p.getId()), r);
            }
        }
    }

    private void pastas(UUID importacaoId, boolean pode, Relatorio r) {
        for (PastaPlano p : ler(() -> linhas.pastas(importacaoId))) {
            if (!pode) {
                r.ficou("PASTA", p.getId(), "SEM_PERMISSAO");
                continue;
            }
            long planos = ler(() -> linhas.treinosNaPasta(p.getId()) + linhas.dietasNaPasta(p.getId())
                    + linhas.mobilidadesNaPasta(p.getId()));
            if (planos > 0) {
                r.ficou("PASTA", p.getId(), "COM_PLANOS");
            } else {
                // As ocorrências vazias da pasta (a que ganhou período depois da importação) saem junto; envio ou aviso barram.
                apagar("PASTA", p.getId(), () -> {
                    atualizacoes.apagarVaziasDaPasta(p.getId());
                    pastas.deleteById(p.getId());
                }, r);
            }
        }
    }

    private void pesos(UUID importacaoId, Relatorio r) {
        boolean pode = AcessoAtual.pode("ALUNO_SENSIVEL_ALTERAR");
        for (RegistroPeso p : ler(() -> linhas.pesos(importacaoId))) {
            if (!pode) {
                r.ficou("PESO", p.getId(), "SEM_PERMISSAO");
            } else {
                apagar("PESO", p.getId(), () -> pesos.deleteById(p.getId()), r);
            }
        }
    }

    private void exercicios(UUID importacaoId, Relatorio r) {
        List<Exercicio> lista = ler(() -> linhas.exercicios(importacaoId));
        if (lista.isEmpty()) {
            return;
        }
        if (!AcessoAtual.pode("BIBLIOTECA_ALTERAR")) {
            lista.forEach(e -> r.ficou("EXERCICIO", e.getId(), "SEM_PERMISSAO"));
            return;
        }
        Set<UUID> ids = new HashSet<>();
        lista.forEach(e -> ids.add(e.getId()));
        Set<UUID> emUso = ler(() -> {
            Set<UUID> usados = new HashSet<>(linhas.exerciciosComExecucao(ids));
            usados.addAll(linhas.exerciciosComImagem(ids));
            // Apagar o exercício levaria a linha do vídeo e deixaria o arquivo no bucket.
            usados.addAll(linhas.exerciciosComVideo(ids));
            try (Stream<String> rascunhos = linhas.rascunhosDeTreino(); Stream<String> versoes = linhas.versoesDeTreino();
                 Stream<String> modelos = linhas.modelos()) {
                citados(rascunhos, ids, usados);
                citados(versoes, ids, usados);
                citados(modelos, ids, usados);
            }
            return usados;
        });
        for (Exercicio e : lista) {
            if (emUso.contains(e.getId())) {
                r.ficou("EXERCICIO", e.getId(), "EM_USO");
            } else {
                apagar("EXERCICIO", e.getId(), () -> exercicios.deleteById(e.getId()), r);
            }
        }
    }

    /** Os ids de {@code candidatos} citados como {@code "exercicioId"} em algum dos JSONs. */
    static void citados(Stream<String> conteudos, Set<UUID> candidatos, Set<UUID> usados) {
        conteudos.filter(c -> c != null).forEach(c -> {
            Matcher m = EXERCICIO_ID.matcher(c);
            while (m.find()) {
                UUID id = UUID.fromString(m.group(1));
                if (candidatos.contains(id)) {
                    usados.add(id);
                }
            }
        });
    }

    private void alunos(UUID importacaoId, Relatorio r) {
        boolean pode = AcessoAtual.pode("ALUNO_ALTERAR");
        for (Aluno a : ler(() -> linhas.alunos(importacaoId))) {
            String motivo = !pode ? "SEM_PERMISSAO" : ler(() -> motivoParaFicar(a));
            if (motivo != null) {
                r.ficou("ALUNO", a.getId(), motivo);
            } else if (a.getUsuarioId() != null && !AcessoAtual.pode("ALUNO_CONVITE")) {
                // Apagar a conta de acesso é mexer no acesso do aluno: o resto do código pede ALUNO_CONVITE para isso.
                r.ficou("ALUNO", a.getId(), "SEM_PERMISSAO");
            } else {
                apagarAluno(a, r);
            }
        }
    }

    private String motivoParaFicar(Aluno a) {
        UUID id = a.getId();
        boolean comConta = a.getUsuarioId() != null;
        if (comConta && !contaDaImportacaoNuncaUsada(a, usuarios.findById(a.getUsuarioId()).orElse(null))) {
            return "COM_ACESSO";
        }
        if (linhas.alunoTemExecucao(id)) {
            return "COM_REGISTROS";
        }
        long resto = linhas.pastasDoAluno(id) + linhas.treinosDoAluno(id) + linhas.dietasDoAluno(id)
                + linhas.mobilidadesDoAluno(id) + linhas.pesosDoAluno(id);
        // Versão acima da que a importação deixou: o cadastro foi salvo de novo depois (CPF, endereço, objetivo etc.). A importação
        // insere uma vez só e, ao liberar o acesso, regrava o aluno uma vez para ligar o usuário (versão 1).
        boolean cadastroMexido = a.getVersao() != null && a.getVersao() > (comConta ? 1 : 0);
        if (a.isAnonimizado() || cadastroMexido || linhas.alunoTemCompromisso(id) || resto > 0
                || linhas.alunoTemOutraLigacao(id)) {
            return "EM_USO";
        }
        return null;
    }

    /**
     * Conta de acesso que a própria importação criou e que nunca foi usada: só essa sai junto com o aluno. Na dúvida, fica.
     * <ul>
     * <li>Criada pela importação: o usuário e o aluno têm o mesmo {@code criado_em}, o {@code now()} do banco, que é o mesmo em toda
     * a transação da confirmação; conta liberada depois (ficha, convite, senha provisória) tem outro instante.</li>
     * <li>Nunca usada: sem {@code ultimo_login_em} (todo caminho que abre sessão o grava antes: senha, código, convite; renovar e
     * reabrir exigem sessão anterior), sem senha, {@code credenciais_versao} 0 (troca de e-mail, senha provisória ou desativação a
     * sobem), ativa, aluno sem acesso desativado e nenhum código pedido em aberto ({@code codigo_login_email}: o aluno tentou
     * entrar, ou está entrando agora). Código que venceu ou se esgotou e foi apagado não deixa rastro: esse aluno nunca entrou.</li>
     * </ul>
     * O {@code Usuario} é global (sem {@code @TenantId}): a consultoria e o aluno são conferidos aqui.
     */
    private boolean contaDaImportacaoNuncaUsada(Aluno a, Usuario u) {
        return u != null && Objects.equals(u.getConsultoriaId(), a.getConsultoriaId()) && a.getId().equals(u.getAlunoId())
                && u.getCriadoEm() != null && u.getCriadoEm().equals(a.getCriadoEm())
                && u.getUltimoLoginEm() == null && !u.temSenha() && u.getCredenciaisVersao() == 0 && u.isAtivo()
                && a.getAcessoDesativadoEm() == null && !codigos.existe(u.getId());
    }

    /**
     * O aluno (e a conta que a importação criou, se houver), numa transação: trava o aluno e depois o usuário (o login espera),
     * confere tudo de novo com o aluno travado (quem grava cuidado ou liberação também o trava, e o cascade os levaria) e, com
     * conta, desliga a ligação circular aluno ↔ usuário antes de apagar os dois. Se algo mudou desde a conferência, nada é
     * apagado. O evento é o {@code IMPORTACAO_DESFEITA} do fim, como os demais itens.
     */
    private void apagarAluno(Aluno lido, Relatorio r) {
        UUID id = lido.getId();
        try {
            String motivo = escrita.execute(s -> {
                Aluno a = alunos.buscarParaAlterar(id).orElse(null);
                if (a == null) {
                    return "EM_USO";
                }
                Usuario u = a.getUsuarioId() == null ? null : usuarios.buscarParaAlterar(a.getUsuarioId()).orElse(null);
                if (lido.getUsuarioId() != null && !Objects.equals(a.getVersao(), lido.getVersao())) {
                    return "COM_ACESSO";
                }
                String agora = motivoParaFicar(a);
                if (agora != null) {
                    return agora;
                }
                if (u != null) {
                    a.ligarUsuario(null);
                    alunos.saveAndFlush(a);
                    usuarios.delete(u);
                    usuarios.flush();
                }
                alunos.delete(a);
                alunos.flush();
                return null;
            });
            if (motivo == null) {
                r.apagou("ALUNO");
            } else {
                r.ficou("ALUNO", id, motivo);
            }
        } catch (DataIntegrityViolationException e) {
            r.ficou("ALUNO", id, "EM_USO");
        }
    }

    /** Apaga numa transação própria; o que o banco recusar por ligação fica como "em uso" e o resto segue. */
    private void apagar(String tipo, UUID id, Runnable acao, Relatorio r) {
        try {
            escrita.executeWithoutResult(s -> acao.run());
            r.apagou(tipo);
        } catch (DataIntegrityViolationException e) {
            r.ficou(tipo, id, "EM_USO");
        }
    }

    private <T> T ler(Supplier<T> consulta) {
        return leitura.execute(s -> consulta.get());
    }

    private static final class Relatorio {
        private final Map<String, int[]> contas = new LinkedHashMap<>();
        private final Map<String, Map<String, Integer>> motivos = new LinkedHashMap<>();
        private final List<Ficou> ficaram = new ArrayList<>();
        private int ficaramAlem;

        Relatorio() {
            for (String t : List.of("PLANO_TREINO", "PLANO_DIETA", "PASTA", "PESO", "EXERCICIO", "ALUNO")) {
                contas.put(t, new int[2]);
                motivos.put(t, new LinkedHashMap<>());
            }
        }

        void apagou(String tipo) {
            contas.get(tipo)[0]++;
        }

        void ficou(String tipo, UUID id, String motivo) {
            contas.get(tipo)[1]++;
            motivos.get(tipo).merge(motivo, 1, Integer::sum);
            if (ficaram.size() < ITENS_QUE_FICARAM) {
                ficaram.add(new Ficou(tipo, id, motivo));
            } else {
                ficaramAlem++;
            }
        }

        int apagadosNoTotal() {
            return contas.values().stream().mapToInt(c -> c[0]).sum();
        }

        Desfeita resposta(UUID importacaoId) {
            List<ParteDesfeita> partes = new ArrayList<>();
            contas.forEach((t, c) -> partes.add(new ParteDesfeita(t, c[0], c[1], Map.copyOf(motivos.get(t)))));
            return new Desfeita(importacaoId, List.copyOf(partes), List.copyOf(ficaram), ficaramAlem);
        }
    }
}
