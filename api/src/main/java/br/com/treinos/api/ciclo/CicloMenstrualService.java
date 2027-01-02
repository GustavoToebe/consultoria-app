package br.com.treinos.api.ciclo;

import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.BadRequestException;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunoService;
import br.com.treinos.api.alunos.Sexo;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.consultoria.Consultoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.web.FaixaDeData;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.UUID;

/** Guarda datas e sintomas. Não calcula fase e não recomenda nada. */
@Service
public class CicloMenstrualService {

    private static final int ANOS = 3;
    private static final LocalDate DESDE_SEMPRE = LocalDate.of(1900, 1, 1);

    private final AlunoRepository alunos;
    private final CicloRegistroRepository registros;
    private final CicloDiaRepository dias;
    private final CicloMomentoRepository momentos;
    private final ConsultoriaRepository consultorias;
    private final UsuarioRepository usuarios;
    private final Auditoria auditoria;
    private final JsonMapper json;

    public CicloMenstrualService(AlunoRepository alunos, CicloRegistroRepository registros, CicloDiaRepository dias,
                                 CicloMomentoRepository momentos, ConsultoriaRepository consultorias, UsuarioRepository usuarios, Auditoria auditoria, JsonMapper json) {
        this.alunos = alunos;
        this.registros = registros;
        this.dias = dias;
        this.momentos = momentos;
        this.consultorias = consultorias;
        this.usuarios = usuarios;
        this.auditoria = auditoria;
        this.json = json;
    }

    @Transactional(readOnly = true)
    public CicloDtos.CicloDaAluna daAluna(UUID alunoId) {
        Aluno aluno = buscar(alunoId);
        if (aluno.getSexo() != Sexo.FEMININO) {
            return CicloDtos.CicloDaAluna.indisponivel();
        }
        LocalDate desde = hoje().minusMonths(24);
        boolean revisaoPendente = aluno.getCicloAtivadoEm() != null && !aceitouOTextoAtual(aluno);
        return new CicloDtos.CicloDaAluna(true, aluno.getCicloAtivadoEm() != null, CicloMenstrual.VERSAO_CONSENTIMENTO,
                aluno.getCicloDuracaoHabitual(), aluno.isCicloMostrarFases(),
                registros.findByAlunoIdAndInicioGreaterThanEqualOrderByInicioDesc(alunoId, desde).stream().map(this::registro).toList(),
                dias.findByAlunoIdAndDataGreaterThanEqualOrderByDataDesc(alunoId, desde).stream().map(this::dia).toList(),
                textos(aluno.getConsultoriaId()), momentosDe(alunoId), nivel(aluno), aluno.getCicloConsentimentoVersao(),
                revisaoPendente,
                aluno.getCicloAtivadoEm() == null && aluno.getCicloConsentimentoVersao() == null
                        && aluno.getCicloConviteDispensadoEm() == null,
                // Quem está ligada nunca viu o convite: a mesma dispensa serve para o aviso de revisão.
                revisaoPendente && aluno.getCicloConviteDispensadoEm() == null);
    }

    @Transactional(readOnly = true)
    public CicloDtos.CicloDoTreinador doTreinador(UUID alunoId) {
        Aluno aluno = alunos.findById(alunoId).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        return paraAEquipe(aluno, hoje().minusMonths(24));
    }

    /**
     * O único lugar que decide o que vale: desligada ou outro sexo, nada; sem escolha gravada, tudo só para quem está ligada com o
     * primeiro texto de consentimento (que dizia isso), senão nada.
     */
    private static CompartilhamentoDoCiclo nivel(Aluno aluno) {
        if (aluno.getSexo() != Sexo.FEMININO || aluno.getCicloAtivadoEm() == null) {
            return CompartilhamentoDoCiclo.NADA;
        }
        if (aluno.getCicloCompartilhamento() != null) {
            return aluno.getCicloCompartilhamento();
        }
        return Integer.valueOf(1).equals(aluno.getCicloConsentimentoVersao()) ? CompartilhamentoDoCiclo.TUDO : CompartilhamentoDoCiclo.NADA;
    }

    /** O corte do que a equipe lê, na ficha e na exportação. "Nada" não consulta nada e sai igual a quem não usa. */
    private CicloDtos.CicloDoTreinador paraAEquipe(Aluno aluno, LocalDate desde) {
        if (aluno.getSexo() != Sexo.FEMININO) {
            return new CicloDtos.CicloFechado(CicloDtos.SituacaoParaAEquipe.INDISPONIVEL);
        }
        CompartilhamentoDoCiclo nivel = nivel(aluno);
        if (nivel == CompartilhamentoDoCiclo.NADA) {
            return new CicloDtos.CicloFechado(CicloDtos.SituacaoParaAEquipe.NAO_COMPARTILHA);
        }
        UUID alunoId = aluno.getId();
        List<CicloMomento> informados = momentos.findByAlunoIdOrderByInicioDesc(alunoId);
        CicloDtos.MomentoAtual atual = informados.isEmpty() ? null
                : new CicloDtos.MomentoAtual(informados.getFirst().getTipo(), informados.getFirst().getInicio());
        if (nivel == CompartilhamentoDoCiclo.MOMENTO_E_FASE) {
            List<CicloDtos.PeriodoDeMenstruacao> datas = !natural(informados) ? List.of()
                    : registros.findByAlunoIdAndInicioGreaterThanEqualOrderByInicioDesc(alunoId, maisRecente(desde, inicioDoPeriodoNatural(informados)))
                            .stream().map(r -> new CicloDtos.PeriodoDeMenstruacao(r.getInicio(), r.getFim())).toList();
            return new CicloDtos.CicloComMomentoEFase(CicloDtos.SituacaoParaAEquipe.COMPARTILHA, atual,
                    aluno.getCicloDuracaoHabitual(), aluno.isCicloMostrarFases(), datas);
        }
        return new CicloDtos.CicloCompleto(CicloDtos.SituacaoParaAEquipe.COMPARTILHA, atual,
                aluno.getCicloDuracaoHabitual(), aluno.isCicloMostrarFases(),
                registros.findByAlunoIdAndInicioGreaterThanEqualOrderByInicioDesc(alunoId, desde).stream().map(this::registro).toList(),
                dias.findByAlunoIdAndDataGreaterThanEqualOrderByDataDesc(alunoId, desde).stream().map(this::dia).toList(),
                informados.stream().map(CicloMenstrualService::momento).toList());
    }

    /** Liga, religa ou revisa (quem já usava com o texto antigo): em todos, ela aceita o texto atual e escolhe o momento e o nível. */
    @Transactional
    public CicloDtos.CicloDaAluna ativar(UUID alunoId, CicloDtos.AtivarCiclo pedido) {
        Aluno aluno = exigirFeminino(alunoId);
        if (pedido.consentimentoVersao() != CicloMenstrual.VERSAO_CONSENTIMENTO) {
            throw consentimentoDesatualizado();
        }
        CompartilhamentoDoCiclo nivel = obrigatorio(pedido.compartilhamento(), CompartilhamentoDoCiclo.class, "compartilhamento");
        if (pedido.momento() == null) {
            throw invalido("momento", "Escolha o seu momento.");
        }
        boolean estavaDesligada = aluno.getCicloAtivadoEm() == null;
        aluno.aceitarCiclo(Instant.now(), CicloMenstrual.VERSAO_CONSENTIMENTO, nivel);
        if (estavaDesligada || pedido.duracaoHabitual() != null) {
            aluno.configurarCiclo(pedido.duracaoHabitual(), aluno.isCicloMostrarFases());
        }
        definirMomentoAtual(alunoId, pedido.momento());
        if (!estavaDesligada) { // desligada não tem como informar o fim antes: o app pede e grava logo depois de ligar
            exigirSemMenstruacaoAbertaForaDoNatural(alunoId);
        } else {
            auditoria.registrarEvento("CICLO_ACOMPANHAMENTO_ATIVADO", "ALUNO", alunoId, "A aluna ligou o acompanhamento do ciclo.");
        }
        return daAluna(alunoId);
    }

    /** Reduzir vale sempre; ampliar, só depois de aceitar o texto atual. Sem auditoria: a equipe não sabe que ela escolheu. */
    @Transactional
    public CicloDtos.CicloDaAluna compartilhar(UUID alunoId, CicloDtos.CompartilhamentoRequest pedido, Runnable antesDeAmpliar) {
        Aluno aluno = exigirLigado(alunoId);
        CompartilhamentoDoCiclo novo = obrigatorio(pedido.compartilhamento(), CompartilhamentoDoCiclo.class, "compartilhamento");
        if (novo.compareTo(nivel(aluno)) > 0) {
            antesDeAmpliar.run();
            exigirTextoAtual(aluno);
        }
        aluno.compartilharCiclo(novo);
        return daAluna(alunoId);
    }

    @Transactional
    public CicloDtos.CicloDaAluna gravarMomento(UUID alunoId, CicloDtos.MomentoRequest pedido) {
        exigirTextoAtual(exigirLigado(alunoId));
        TipoDeMomento tipo = tipoDoMomento(pedido);
        CicloMomento existente = momentoDaAluna(alunoId, pedido.id());
        if (existente != null) {
            if (existente.getTipo() == tipo && existente.getInicio().equals(pedido.inicio())) {
                return daAluna(alunoId);
            }
            throw new ConflictException("Este momento já foi gravado.", "CONFLITO_EDICAO");
        }
        exigirInicioLivre(alunoId, pedido.id(), pedido.inicio());
        momentos.save(new CicloMomento(pedido.id(), alunoId, tipo, pedido.inicio()));
        exigirSemMenstruacaoAbertaForaDoNatural(alunoId);
        return daAluna(alunoId);
    }

    @Transactional
    public CicloDtos.CicloDaAluna alterarMomento(UUID alunoId, UUID id, CicloDtos.MomentoRequest pedido) {
        exigirTextoAtual(exigirLigado(alunoId));
        TipoDeMomento tipo = tipoDoMomento(pedido);
        CicloMomento momento = momentoDaAluna(alunoId, id);
        if (momento == null) {
            throw new NaoEncontradoException("Momento não encontrado.");
        }
        exigirInicioLivre(alunoId, id, pedido.inicio());
        momento.alterar(tipo, pedido.inicio());
        exigirSemMenstruacaoAbertaForaDoNatural(alunoId);
        return daAluna(alunoId);
    }

    @Transactional
    public CicloDtos.CicloDaAluna apagarMomento(UUID alunoId, UUID id) {
        exigirTextoAtual(exigirLigado(alunoId));
        CicloMomento momento = momentoDaAluna(alunoId, id);
        if (momento != null) {
            if (momentos.findByAlunoIdOrderByInicioDesc(alunoId).size() == 1) {
                throw new ConflictException("Este é o seu único momento. Mude o momento em vez de apagar.", "CICLO_MOMENTO_UNICO");
            }
            momentos.delete(momento);
            exigirSemMenstruacaoAbertaForaDoNatural(alunoId);
        }
        return daAluna(alunoId);
    }

    /** "Agora não" no convite do Início, ou o aviso de revisão já visto; repetir não muda nada. */
    @Transactional
    public void dispensarConvite(UUID alunoId) {
        exigirFeminino(alunoId).dispensarConviteDoCiclo(Instant.now());
    }

    @Transactional
    public CicloDtos.CicloDaAluna desativar(UUID alunoId) {
        Aluno aluno = exigirFeminino(alunoId);
        if (desligar(aluno)) {
            auditoria.registrarEvento("CICLO_ACOMPANHAMENTO_DESATIVADO", "ALUNO", alunoId, "O acompanhamento do ciclo foi desligado.");
        }
        return daAluna(alunoId);
    }

    @Transactional
    public CicloDtos.CicloDaAluna configurar(UUID alunoId, CicloDtos.ConfiguracaoCiclo pedido) {
        Aluno aluno = exigirLigado(alunoId);
        var dias = pedido.duracaoHabitual();
        Integer duracao = aluno.getCicloDuracaoHabitual();
        if (dias != null && dias.isNull()) {
            duracao = null;
        } else if (dias != null) {
            if (!dias.isIntegralNumber() || !dias.canConvertToInt() || dias.intValue() < 21 || dias.intValue() > 45) {
                throw new BadRequestException("A duração habitual vai de 21 a 45 dias.", "DADOS_INVALIDOS");
            }
            duracao = dias.intValue();
        }
        aluno.configurarCiclo(duracao, pedido.mostrarFases());
        return daAluna(alunoId);
    }

    @Transactional
    public CicloDtos.RegistroCiclo gravarRegistro(UUID alunoId, CicloDtos.RegistroRequest pedido) {
        exigirLigado(alunoId);
        validarPeriodo(pedido.inicio(), pedido.fim());
        List<CicloMomento> informados = momentos.findByAlunoIdOrderByInicioDesc(alunoId);
        CicloRegistro existente = registros.findById(pedido.id()).orElse(null);
        if (existente != null) {
            if (!existente.getAlunoId().equals(alunoId)) {
                throw new NaoEncontradoException("Registro não encontrado.");
            }
            if (existente.mesmoConteudo(pedido.inicio(), pedido.fim())) {
                return registro(existente);
            }
            throw new ConflictException("Este registro já foi gravado.", "CONFLITO_EDICAO");
        }
        exigirMomentoNatural(informados, pedido.inicio());
        exigirFimForaDoNatural(informados, pedido.fim());
        exigirSemSobreposicao(alunoId, pedido.id(), pedido.inicio(), pedido.fim());
        return registro(registros.save(new CicloRegistro(pedido.id(), alunoId, pedido.inicio(), pedido.fim())));
    }

    @Transactional
    public CicloDtos.RegistroCiclo alterarRegistro(UUID alunoId, UUID id, CicloDtos.RegistroRequest pedido) {
        exigirLigado(alunoId);
        CicloRegistro registro = registros.findById(id).filter(r -> r.getAlunoId().equals(alunoId))
                .orElseThrow(() -> new NaoEncontradoException("Registro não encontrado."));
        validarPeriodo(pedido.inicio(), pedido.fim());
        List<CicloMomento> informados = momentos.findByAlunoIdOrderByInicioDesc(alunoId);
        // O que já estava gravado continua podendo ter o fim corrigido, mesmo que o momento tenha mudado depois.
        if (!pedido.inicio().equals(registro.getInicio())) {
            exigirMomentoNatural(informados, pedido.inicio());
        }
        exigirFimForaDoNatural(informados, pedido.fim());
        exigirSemSobreposicao(alunoId, id, pedido.inicio(), pedido.fim());
        registro.alterar(pedido.inicio(), pedido.fim());
        return registro(registro);
    }

    @Transactional
    public void apagarRegistro(UUID alunoId, UUID id) {
        exigirLigado(alunoId);
        CicloRegistro registro = registros.findById(id).orElse(null);
        if (registro == null) {
            return;
        }
        if (!registro.getAlunoId().equals(alunoId)) {
            throw new NaoEncontradoException("Registro não encontrado.");
        }
        registros.delete(registro);
    }

    /** A titular apaga os próprios dados com qualquer sexo: o sexo pode ter mudado depois de ela gravar. */
    @Transactional
    public void apagarTudo(UUID alunoId) {
        Aluno aluno = travar(alunoId);
        AlunoService.exigirNaoAnonimizado(aluno);
        desligar(aluno); // antes do limpar: é por ele que o lembrete sai junto
        aluno.limparCiclo();
        aluno.dispensarConviteDoCiclo(Instant.now());
        apagarRegistros(alunoId);
        auditoria.registrarEvento("CICLO_REGISTROS_APAGADOS", "ALUNO", alunoId, "A aluna apagou os registros do ciclo.");
    }

    @Transactional
    public CicloDtos.DiaCiclo gravarDia(UUID alunoId, LocalDate data, CicloDtos.DiaRequest pedido) {
        Aluno aluno = exigirLigado(alunoId);
        validarData(data, "data");
        DiaNormalizado normal = normalizarDia(pedido);
        if (normal.energia() != null || normal.sono() != null || normal.humor() != null) {
            exigirTextoAtual(aluno);
        }
        // O id é do cliente, como no registro: de outra aluna é 404 e nada é tocado; de outro dia da mesma aluna é conflito
        // (o dia é identificado por aluna e data, e reaproveitar o id sobrescreveria o outro dia).
        CicloDia doId = dias.findById(pedido.id()).orElse(null);
        if (doId != null) {
            if (!doId.getAlunoId().equals(alunoId)) {
                throw new NaoEncontradoException("Registro não encontrado.");
            }
            if (!doId.getData().equals(data)) {
                throw new ConflictException("Este registro já foi gravado.", "CONFLITO_EDICAO");
            }
        }
        CicloDia existente = dias.findByAlunoIdAndData(alunoId, data).orElse(null);
        if (existente != null) {
            if (existente.mesmoConteudo(normal.fluxo(), normal.colica(), normal.sintomas(), normal.observacao(),
                    normal.energia(), normal.sono(), normal.humor())) {
                return dia(existente);
            }
            existente.substituir(normal.fluxo(), normal.colica(), normal.sintomas(), normal.observacao(),
                    normal.energia(), normal.sono(), normal.humor());
            return dia(existente);
        }
        return dia(dias.save(new CicloDia(pedido.id(), alunoId, data, normal.fluxo(), normal.colica(), normal.sintomas(), normal.observacao(),
                normal.energia(), normal.sono(), normal.humor())));
    }

    @Transactional
    public void apagarDia(UUID alunoId, LocalDate data) {
        exigirLigado(alunoId);
        dias.findByAlunoIdAndData(alunoId, data).ifPresent(dias::delete);
    }

    /** Sexo saiu de feminino ou voltou a ele: desliga na mesma transação, e religar pede aceite novo. Os registros ficam. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void desligarSeTrocouDeSexo(Aluno aluno, Sexo anterior) {
        if (anterior == Sexo.FEMININO && aluno.getSexo() == Sexo.FEMININO) {
            return;
        }
        if (desligar(aluno)) {
            auditoria.registrarEvento("CICLO_ACOMPANHAMENTO_DESATIVADO", "ALUNO", aluno.getId(), "O acompanhamento do ciclo foi desligado.");
        }
    }

    /** As colunas do cadastro saem em {@code Aluno.anonimizar}. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void apagarNaAnonimizacao(UUID alunoId) {
        apagarRegistros(alunoId);
    }

    private void apagarRegistros(UUID alunoId) {
        registros.apagarDoAluno(alunoId);
        dias.apagarDoAluno(alunoId);
        momentos.apagarDoAluno(alunoId);
    }

    /** O arquivo que a equipe baixa: o mesmo corte da ficha, sem o limite de 24 meses. */
    @Transactional(readOnly = true)
    public CicloDtos.CicloDoTreinador exportarParaAEquipe(UUID alunoId) {
        return paraAEquipe(buscar(alunoId), DESDE_SEMPRE);
    }

    /** O arquivo da própria titular: tudo, com qualquer sexo, ligada ou não. */
    @Transactional(readOnly = true)
    public CicloDtos.CicloExportado exportar(UUID alunoId) {
        Aluno aluno = buscar(alunoId);
        return new CicloDtos.CicloExportado(aluno.getCicloAtivadoEm() != null, nivel(aluno), aluno.getCicloConsentimentoVersao(),
                aluno.getCicloConsentimentoEm(), aluno.getCicloAtivadoEm(), aluno.getCicloDuracaoHabitual(), aluno.isCicloMostrarFases(),
                momentosDe(alunoId),
                registros.findByAlunoIdOrderByInicioAsc(alunoId).stream().map(this::registro).toList(),
                dias.findByAlunoIdAndDataGreaterThanEqualOrderByDataDesc(alunoId, DESDE_SEMPRE).stream().map(this::dia).toList());
    }

    public String textosParaGravar(CicloDtos.TextosDasFases textos) {
        if (textos == null) {
            return null;
        }
        CicloDtos.TextosDasFases limpos = new CicloDtos.TextosDasFases(
                texto(textos.menstrual(), "menstrual"), texto(textos.folicular(), "folicular"),
                texto(textos.ovulatoria(), "ovulatoria"), texto(textos.lutea(), "lutea"));
        if (limpos.menstrual() == null && limpos.folicular() == null && limpos.ovulatoria() == null && limpos.lutea() == null) {
            return null;
        }
        return json.writeValueAsString(limpos);
    }

    public CicloDtos.TextosDasFases textos(UUID consultoriaId) {
        Consultoria consultoria = consultorias.findById(consultoriaId).orElse(null);
        if (consultoria == null || consultoria.getTextosFasesCiclo() == null) {
            return new CicloDtos.TextosDasFases(null, null, null, null);
        }
        return json.readValue(consultoria.getTextosFasesCiclo(), CicloDtos.TextosDasFases.class);
    }

    /** Só quem grava chama: trava o cadastro, para dois aparelhos não cruzarem momento, nível e menstruação aberta. */
    private Aluno exigirFeminino(UUID alunoId) {
        Aluno aluno = travar(alunoId);
        AlunoService.exigirNaoAnonimizado(aluno);
        if (aluno.getSexo() != Sexo.FEMININO) {
            throw new ConflictException("O acompanhamento do ciclo não está disponível.", "CICLO_INDISPONIVEL");
        }
        return aluno;
    }

    private Aluno exigirLigado(UUID alunoId) {
        Aluno aluno = exigirFeminino(alunoId);
        if (aluno.getCicloAtivadoEm() == null) {
            throw new ConflictException("O acompanhamento do ciclo está desligado.", "CICLO_DESLIGADO");
        }
        return aluno;
    }

    private static boolean aceitouOTextoAtual(Aluno aluno) {
        Integer aceita = aluno.getCicloConsentimentoVersao();
        return aceita != null && aceita == CicloMenstrual.VERSAO_CONSENTIMENTO;
    }

    private static void exigirTextoAtual(Aluno aluno) {
        if (!aceitouOTextoAtual(aluno)) {
            throw consentimentoDesatualizado();
        }
    }

    private static ConflictException consentimentoDesatualizado() {
        return new ConflictException("Aceite o texto atual para continuar.", "CICLO_CONSENTIMENTO_DESATUALIZADO");
    }

    /**
     * O que ela diz ao ligar ou revisar é o momento de agora: o que estava informado dali em diante deixa de valer. O reenvio e o
     * mesmo momento que já valia não criam outra linha.
     */
    private void definirMomentoAtual(UUID alunoId, CicloDtos.MomentoRequest pedido) {
        TipoDeMomento tipo = tipoDoMomento(pedido);
        CicloMomento doId = momentoDaAluna(alunoId, pedido.id());
        List<CicloMomento> informados = momentos.findByAlunoIdOrderByInicioDesc(alunoId);
        momentos.deleteAll(informados.stream().filter(m -> !m.getId().equals(pedido.id()) && !m.getInicio().isBefore(pedido.inicio())).toList());
        momentos.flush(); // o único por início: a linha antiga sai antes de a nova entrar
        if (doId != null) {
            doId.alterar(tipo, pedido.inicio());
            return;
        }
        boolean jaValia = informados.stream().filter(m -> m.getInicio().isBefore(pedido.inicio())).findFirst()
                .filter(m -> m.getTipo() == tipo).isPresent();
        if (!jaValia) {
            momentos.save(new CicloMomento(pedido.id(), alunoId, tipo, pedido.inicio()));
        }
    }

    /** O momento do id, ou nulo se não existe; de outra aluna é 404 (o de outra consultoria o filtro de tenant já esconde). */
    private CicloMomento momentoDaAluna(UUID alunoId, UUID id) {
        CicloMomento momento = momentos.findById(id).orElse(null);
        if (momento != null && !momento.getAlunoId().equals(alunoId)) {
            throw new NaoEncontradoException("Momento não encontrado.");
        }
        return momento;
    }

    private static TipoDeMomento tipoDoMomento(CicloDtos.MomentoRequest pedido) {
        TipoDeMomento tipo = obrigatorio(pedido.tipo(), TipoDeMomento.class, "tipo");
        // Sem o limite de três anos dos registros: menopausa e anticoncepcional podem ter começado muito antes.
        if (pedido.inicio() == null || !FaixaDeData.REGISTRO.aceita(pedido.inicio(), hoje())) {
            throw invalido("inicio", "Confira esta data.");
        }
        return tipo;
    }

    private void exigirInicioLivre(UUID alunoId, UUID ignorar, LocalDate inicio) {
        if (momentos.findByAlunoIdOrderByInicioDesc(alunoId).stream().anyMatch(m -> !m.getId().equals(ignorar) && m.getInicio().equals(inicio))) {
            throw new ConflictException("Já existe um momento com esta data de início.", "CICLO_MOMENTO_REPETIDO");
        }
    }

    private void exigirSemMenstruacaoAbertaForaDoNatural(UUID alunoId) {
        if (!natural(momentos.findByAlunoIdOrderByInicioDesc(alunoId)) && registros.existsByAlunoIdAndFimIsNull(alunoId)) {
            throw new ConflictException("Informe quando a sua menstruação terminou antes de mudar o momento.", "CICLO_EM_ANDAMENTO");
        }
    }

    private static void exigirMomentoNatural(List<CicloMomento> informados, LocalDate inicio) {
        if (!natural(informados.stream().filter(m -> !m.getInicio().isAfter(inicio)).toList())) {
            throw new ConflictException("Nesta data o seu momento não é o Ciclo natural.", "CICLO_FORA_DO_MOMENTO");
        }
    }

    /** Fora do Ciclo natural não há menstruação em andamento: um período antigo só entra com o fim. */
    private static void exigirFimForaDoNatural(List<CicloMomento> informados, LocalDate fim) {
        if (fim == null && !natural(informados)) {
            throw invalido("fim", "Informe quando terminou.");
        }
    }

    /** O mais novo da lista (do mais novo ao mais antigo) é o Ciclo natural? Antes do primeiro momento informado, conta como natural. */
    private static boolean natural(List<CicloMomento> informados) {
        return informados.isEmpty() || informados.getFirst().getTipo() == TipoDeMomento.CICLO_NATURAL;
    }

    /** Onde começou o período natural em curso: depois do último momento diferente; sem nenhum, desde sempre. */
    private static LocalDate inicioDoPeriodoNatural(List<CicloMomento> informados) {
        LocalDate inicio = DESDE_SEMPRE;
        for (CicloMomento m : informados) {
            if (m.getTipo() != TipoDeMomento.CICLO_NATURAL) {
                return inicio;
            }
            inicio = m.getInicio();
        }
        return DESDE_SEMPRE;
    }

    private static LocalDate maisRecente(LocalDate a, LocalDate b) {
        return a.isAfter(b) ? a : b;
    }

    private List<CicloDtos.MomentoDoCiclo> momentosDe(UUID alunoId) {
        return momentos.findByAlunoIdOrderByInicioDesc(alunoId).stream().map(CicloMenstrualService::momento).toList();
    }

    private static CicloDtos.MomentoDoCiclo momento(CicloMomento m) {
        return new CicloDtos.MomentoDoCiclo(m.getId(), m.getTipo(), m.getInicio());
    }

    private Aluno travar(UUID alunoId) {
        return alunos.buscarParaAlterar(alunoId).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
    }

    private Aluno buscar(UUID alunoId) {
        return alunos.findById(alunoId).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
    }

    private boolean desligar(Aluno aluno) {
        if (aluno.getCicloAtivadoEm() == null) {
            return false;
        }
        aluno.desligarCiclo();
        // O opt-in do lembrete diário sai junto: ligar o acompanhamento de novo não traz o aviso de volta sozinho.
        if (aluno.getUsuarioId() != null) {
            usuarios.findById(aluno.getUsuarioId()).ifPresent(u -> u.alterarPushLembreteDiario(false));
        }
        return true;
    }

    private void validarPeriodo(LocalDate inicio, LocalDate fim) {
        validarData(inicio, "inicio");
        if (fim == null) {
            return;
        }
        if (fim.isBefore(inicio) || fim.isAfter(inicio.plusDays(15)) || fim.isAfter(hoje())) {
            throw invalido("fim", "Confira o fim deste período.");
        }
    }

    private void validarData(LocalDate data, String campo) {
        LocalDate hoje = hoje();
        if (data == null || data.isAfter(hoje) || data.isBefore(hoje.minusYears(ANOS))) {
            throw invalido(campo, "Confira esta data.");
        }
    }

    private void exigirSemSobreposicao(UUID alunoId, UUID ignorar, LocalDate inicio, LocalDate fim) {
        LocalDate fimEfetivo = fim == null ? LocalDate.MAX : fim;
        for (CicloRegistro outro : registros.findByAlunoIdOrderByInicioAsc(alunoId)) {
            if (outro.getId().equals(ignorar)) {
                continue;
            }
            LocalDate outroFim = outro.getFim() == null ? LocalDate.MAX : outro.getFim();
            if (!inicio.isAfter(outroFim) && !outro.getInicio().isAfter(fimEfetivo)) {
                throw new ConflictException("Este período cruza outro já registrado.", "CICLO_SOBREPOSTO");
            }
        }
    }

    private DiaNormalizado normalizarDia(CicloDtos.DiaRequest pedido) {
        FluxoMenstrual fluxo = enumDe(pedido.fluxo(), FluxoMenstrual.class, "fluxo");
        Colica colica = enumDe(pedido.colica(), Colica.class, "colica");
        List<String> sintomas = sintomas(pedido.sintomas());
        String observacao = pedido.observacao() == null ? null : pedido.observacao().strip();
        if (observacao != null && observacao.isEmpty()) {
            observacao = null;
        }
        if (observacao != null && observacao.length() > 300) {
            throw invalido("observacao", "A observação passou do limite.");
        }
        EnergiaDoDia energia = enumDe(pedido.energia(), EnergiaDoDia.class, "energia");
        SonoDoDia sono = enumDe(pedido.sono(), SonoDoDia.class, "sono");
        HumorDoDia humor = enumDe(pedido.humor(), HumorDoDia.class, "humor");
        if (fluxo == null && colica == null && sintomas.isEmpty() && observacao == null && energia == null && sono == null && humor == null) {
            throw invalido("dia", "Marque ao menos um item, ou apague o dia.");
        }
        return new DiaNormalizado(fluxo, colica, sintomas, observacao, energia, sono, humor);
    }

    private List<String> sintomas(List<String> informados) {
        if (informados == null || informados.isEmpty()) {
            return List.of();
        }
        LinkedHashSet<String> unicos = new LinkedHashSet<>();
        for (String item : informados) {
            if (item == null || enumDe(item, SintomaDoCiclo.class, "sintomas") == null) {
                throw invalido("sintomas", "Confira os sintomas marcados.");
            }
            if (!unicos.add(item)) {
                throw invalido("sintomas", "Cada sintoma entra uma vez.");
            }
        }
        return List.copyOf(unicos);
    }

    private static <E extends Enum<E>> E enumDe(String valor, Class<E> tipo, String campo) {
        if (valor == null || valor.isBlank()) {
            return null;
        }
        for (E item : tipo.getEnumConstants()) {
            if (item.name().equals(valor)) {
                return item;
            }
        }
        throw invalido(campo, "Confira este campo.");
    }

    private static <E extends Enum<E>> E obrigatorio(String valor, Class<E> tipo, String campo) {
        E item = enumDe(valor, tipo, campo);
        if (item == null) {
            throw invalido(campo, "Escolha uma opção.");
        }
        return item;
    }

    private static String texto(String valor, String campo) {
        if (valor == null) {
            return null;
        }
        String limpo = valor.strip();
        if (limpo.isEmpty()) {
            return null;
        }
        if (limpo.length() > 1000) {
            throw invalido(campo, "O texto passou do limite.");
        }
        return limpo;
    }

    private static ValidacaoException invalido(String campo, String mensagem) {
        return new ValidacaoException("Confira os campos.", "CICLO_INVALIDO", List.of(new ApiError.FieldError(campo, mensagem)));
    }

    private static LocalDate hoje() {
        return LocalDate.now(Fuso.BRASILIA);
    }

    private CicloDtos.RegistroCiclo registro(CicloRegistro r) {
        return new CicloDtos.RegistroCiclo(r.getId(), r.getInicio(), r.getFim(), r.getCriadoEm(), r.getAlteradoEm());
    }

    private CicloDtos.DiaCiclo dia(CicloDia d) {
        return new CicloDtos.DiaCiclo(d.getId(), d.getData(), nome(d.getFluxo()), nome(d.getColica()),
                new ArrayList<>(d.getSintomas()), d.getObservacao(), nome(d.getEnergia()), nome(d.getSono()), nome(d.getHumor()),
                d.getCriadoEm(), d.getAlteradoEm());
    }

    private static String nome(Enum<?> valor) {
        return valor == null ? null : valor.name();
    }

    private record DiaNormalizado(FluxoMenstrual fluxo, Colica colica, List<String> sintomas, String observacao,
                                  EnergiaDoDia energia, SonoDoDia sono, HumorDoDia humor) { }
}
