import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Compromisso, CompromissoRequest, EscopoDaSerie, FiltroAlunosOcupados } from '../../api/agendaTipos';
import type { ResponsavelEquipe } from '../../api/equipeTipos';
import { alterarCompromisso, criarCompromisso, listarAlunosOcupados } from '../../api/rotas';
import {
  adicionarParticipante, conflitoNaLista, type ErrosDaRepeticao, type ErrosDoCompromisso, type ErrosDosLembretes, filtroDeAlunosOcupados,
  type FormularioDaRepeticao, type FormularioDoCompromisso, intervaloDoPedido, pedidoDoFormulario,
  removerParticipante, SALVAR_MESMO_ASSIM, textoDeAlunosOcupados, textoDoErroDaAgenda,
} from '../../dominio/agendaPresencial';
import { errosDaApiNoFormulario } from '../../dominio/agendaCriacao';
import type { TravasDoEscopo } from '../../dominio/agendaRepeticao';
import { textoDoIntervalo } from '../../dominio/horarioDaAgenda';
import { errosDosLembretesDaApi, type LinhaDeLembrete } from '../../dominio/antecedenciaDoLembrete';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { Alerta, MensagemErro } from '../../ui/Estados';
import { codigoApi, errosPorCampo, textoDoErro } from '../../ui/erros';
import { useAtrasado, useCarregar } from '../../ui/useCarregar';
import { CamposDoCompromisso } from './CamposDoCompromisso';

interface Opcoes {
  /** O compromisso em edição; `null` = compromisso novo. */
  compromisso: Compromisso | null;
  /** O formulário ao abrir (e ao recomeçar a edição). */
  inicial: () => FormularioDoCompromisso;
  /** Nome de cada aluno que já vem no formulário (a cópia, a criação rápida). */
  nomesDosAlunos?: Readonly<Record<string, string>>;
  /** O formulário está à vista: só então o aviso de aluno ocupado pergunta à API. */
  ativo: boolean;
  hoje: string;
  responsaveis: readonly ResponsavelEquipe[];
  /** Compromissos já na tela, só para avisar de sobreposição do responsável antes de salvar (quem decide é a API). */
  carregados: readonly Compromisso[];
}

/** Campo do pedido (`fieldErrors` do 422) → campo do formulário. */
const CAMPOS_DA_API: Readonly<Record<string, keyof FormularioDoCompromisso>> = {
  alunoIds: 'alunoIds', responsavelId: 'responsavelId', data: 'data', hora: 'hora', duracaoMinutos: 'duracao', local: 'local', observacao: 'observacao', linkChamada: 'linkChamada',
};

/**
 * O formulário do compromisso com aluno (novo ou edição), fora da folha que o mostra: estado, erros, o aviso de aluno
 * ocupado e de horário do responsável (só avisos, D11/P5), o envio (o 422 no campo certo) e os campos prontos. Usado pelo
 * `EditorDaAgenda`. A observação é dado sensível: só se edita com `ALUNO_SENSIVEL_ALTERAR`.
 */
export function useFormularioDoCompromisso({ compromisso: c, inicial, nomesDosAlunos, ativo, hoje, responsaveis, carregados }: Opcoes) {
  const { pode } = useSessao();
  const comObservacao = pode('ALUNO_SENSIVEL_ALTERAR');
  const nomesIniciais = () => ({ ...nomesDosAlunos, ...Object.fromEntries((c?.participantes ?? []).map((p) => [p.id, p.nome ?? 'Aluno'])) });
  const [form, setForm] = useState<FormularioDoCompromisso>(inicial);
  const [nomes, setNomes] = useState<Record<string, string>>(nomesIniciais);
  const [erros, setErros] = useState<ErrosDoCompromisso>({});
  const [errosDaRepeticao, setErrosDaRepeticao] = useState<ErrosDaRepeticao>({});
  const [errosDosLembretes, setErrosDosLembretes] = useState<ErrosDosLembretes>({});
  const [conferir, setConferir] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const [salvando, setSalvando] = useState(false);

  const limparMensagens = () => { setErro(null); setConferir(false); };
  const limparErros = () => { setErros({}); setErrosDaRepeticao({}); setErrosDosLembretes({}); limparMensagens(); };
  const mudar = <K extends keyof FormularioDoCompromisso>(campo: K, valor: FormularioDoCompromisso[K]) => {
    setForm((f) => ({ ...f, [campo]: valor }));
    setErros((e) => ({ ...e, [campo]: undefined }));
    limparMensagens();
  };
  const mudarRepeticao = (r: FormularioDaRepeticao) => {
    setForm((f) => ({ ...f, repeticao: r }));
    setErrosDaRepeticao({});
    setErros((e) => ({ ...e, repeticao: undefined }));
    limparMensagens();
  };
  const adicionarAluno = (id: string, nome: string) => { setNomes((n) => ({ ...n, [id]: nome })); mudar('alunoIds', adicionarParticipante(form.alunoIds, id)); };
  const removerAluno = (id: string) => mudar('alunoIds', removerParticipante(form.alunoIds, id));
  const mudarLembretes = (lembretes: LinhaDeLembrete[]) => {
    mudar('lembretes', lembretes);
    setErrosDosLembretes({});
  };
  /** Volta ao formulário de abrir (o "Editar" de novo), sem erro à vista. */
  const recomecar = () => { setForm(inicial()); setNomes(nomesIniciais()); limparErros(); };
  /** Troca o formulário inteiro (a troca de tipo da criação leva data, horário, local e observação). */
  const substituir = (f: FormularioDoCompromisso) => { setForm(f); limparErros(); };

  // Aviso de aluno ocupado: com alunos, data, hora e duração válidas, depois de parar de digitar.
  const filtro = ativo ? filtroDeAlunosOcupados(form, c?.id) : null;
  const chaveOcupados = filtro ? JSON.stringify(filtro) : null;
  const chaveAtrasada = useAtrasado(chaveOcupados, 400);
  const ocupados = useCarregar(chaveAtrasada,
    async (k) => ({ chave: k, itens: await listarAlunosOcupados(JSON.parse(k) as FiltroAlunosOcupados) }));
  const ocupadosAtuais = ocupados.dados?.chave === chaveOcupados ? ocupados.dados.itens : null;
  const textoOcupados = ocupadosAtuais ? textoDeAlunosOcupados(ocupadosAtuais) : null;
  const falhouOcupados = !!ocupados.erro && chaveAtrasada === chaveOcupados && chaveOcupados !== null;
  // Responsável com outro compromisso na lista desta tela (também só aviso; quem decide é a API, 409).
  const previa = ativo ? pedidoDoFormulario(form, comObservacao).pedido : null;
  const conflito = previa ? conflitoNaLista(carregados, { id: c?.id, responsavelId: previa.responsavelId, ...intervaloDoPedido(previa) }) : null;
  const avisos = textoOcupados || conflito || falhouOcupados ? <View style={estilos.avisos} accessibilityLiveRegion="polite" aria-live="polite">
    {conflito ? <Alerta tom="atencao" texto={`Atenção: este responsável já tem um compromisso nesse período (${textoDoIntervalo(conflito.hora, conflito.horaFim)}). ${SALVAR_MESMO_ASSIM}`} /> : null}
    {textoOcupados ? <Alerta tom="atencao" texto={`Atenção: ${textoOcupados}`} /> : null}
    {falhouOcupados ? <Alerta tom="atencao" texto="Não deu para conferir se os alunos estão livres nesse horário." /> : null}
  </View> : null;

  /** Confere o formulário e devolve o pedido, ou `null` com os erros à vista (o completo abre se o erro está nas notificações). */
  const conferirPedido = (): CompromissoRequest | null => {
    const r = pedidoDoFormulario(form, comObservacao, c ? c.versao : undefined, c?.linkChamada ?? '');
    setErros(r.erros);
    setErrosDaRepeticao(r.errosDaRepeticao);
    setErrosDosLembretes(r.errosDosLembretes);
    setErro(null);
    setConferir(!r.pedido);
    return r.pedido;
  };

  // O conflito avisa e não bloqueia (22/12): com o aviso à vista, salvar já é a escolha. O que a tela não tinha como saber (outro
  // dia, outra data da série) volta como 409 com as datas, e o próximo "Salvar mesmo assim" aceita.
  const recusadoPorHorario = codigoApi(erro) === 'HORARIO_OCUPADO';

  /** Cria ou altera; devolve o salvo ou `null` (o formulário fica como está, com a mensagem). */
  const enviar = async (pedido: CompromissoRequest, escopo: EscopoDaSerie): Promise<Compromisso | null> => {
    const aceitarConflito = recusadoPorHorario || (!!conflito && escopo === 'ESTA' && !pedido.repeticao);
    setSalvando(true);
    setErro(null);
    try {
      const corpo = aceitarConflito ? { ...pedido, aceitarConflito } : pedido;
      return c ? await alterarCompromisso(c.id, corpo, escopo) : await criarCompromisso(corpo);
    } catch (e) {
      // 422 nos lembretes (`lembretesMinutos[i]` = a linha i enviada, a ordem da tela): a mensagem vai ao campo, uma vez (D2),
      // e o formulário completo abre para ela estar à vista. Outro motivo (ou outro campo junto) fica no rodapé.
      // Os outros campos apontados pela API também vão ao campo da tela; o que a tela não mostra, ao rodapé.
      const campos = errosPorCampo(e);
      const daApi = errosDosLembretesDaApi(campos, form.lembretes);
      const noFormulario = errosDaApiNoFormulario(campos, CAMPOS_DA_API);
      const algum = Object.keys(daApi.porLinha).length > 0 || !!daApi.lista || Object.keys(noFormulario.porCampo).length > 0;
      if (algum) {
        setErrosDosLembretes(daApi.porLinha);
        setErros((x) => ({ ...x, ...noFormulario.porCampo, lembretes: daApi.lista }));
        setConferir(true);
      }
      if (!algum || noFormulario.sobra) setErro(e);
      return null;
    } finally {
      setSalvando(false);
    }
  };

  const texto = erro ? textoDoErroDaAgenda(erro, hoje, true) ?? textoDoErro(erro) : conferir ? 'Confira os campos destacados.' : null;
  const mensagem = texto ? <MensagemErro texto={texto} erro={erro ?? undefined} /> : null;
  const campos = (extra: { comRepeticao: boolean; travas: TravasDoEscopo; aoEnviar: () => void }) => (
    <CamposDoCompromisso form={form} erros={erros} errosDaRepeticao={errosDaRepeticao} mudar={mudar} mudarRepeticao={mudarRepeticao}
      errosDosLembretes={errosDosLembretes} mudarLembretes={mudarLembretes}
      nomes={nomes} responsaveis={responsaveis} nomeDoResponsavel={c?.responsavelNome ?? null} comObservacao={comObservacao}
      comRepeticao={extra.comRepeticao} hoje={hoje} avisos={avisos} travas={extra.travas} aoEnviar={extra.aoEnviar}
      aoAdicionarAluno={adicionarAluno} aoRemoverAluno={removerAluno} />
  );

  return {
    form, nomes, erros, avisos, comObservacao, salvando, mensagem, campos, mudar, adicionarAluno, removerAluno,
    rotuloDoSalvar: recusadoPorHorario ? 'Salvar mesmo assim' : 'Salvar',
    recomecar, substituir, limparMensagens, conferirPedido, enviar, mostrarErro: setErro,
  };
}

const estilos = StyleSheet.create({
  avisos: { gap: espaco(0.5) },
});
