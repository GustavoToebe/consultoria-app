import { useState } from 'react';

import type { AgendaPessoal, AlvoDoEvento, EventoDetalhe, EventoRequest } from '../../api/agendaTipos';
import { alterarEvento, criarAgendaPessoal, criarEvento, listarAgendasPessoais } from '../../api/rotas';
import { errosDaApiNoFormulario } from '../../dominio/agendaCriacao';
import {
  agendaDoFormulario, type ErrosDaRepeticaoDoEvento, type ErrosDoEvento, type FormularioDaRepeticaoDoEvento,
  type FormularioDoEvento, garantirAgendaPadrao, type OpcoesDoPedidoDoEvento, pedidoDeCruzamento, pedidoDoEvento, textoDoCruzamento,
  textoDoErroDoCalendario,
} from '../../dominio/agendaEvento';
import { errosDosLembretesDaApi, type LinhaDeLembrete } from '../../dominio/antecedenciaDoLembrete';
import { estaLigada } from '../../dominio/googleAgenda';
import { useSessao } from '../../sessao/SessaoProvider';
import { MensagemErro } from '../../ui/Estados';
import { errosPorCampo, textoDoErro } from '../../ui/erros';
import { useConexaoGoogle } from '../googleAgenda/useGoogle';
import { partesDoEvento } from './CamposDoEvento';
import type { DaJanela } from './LinhasDoFormulario';
import { useAvisoDeCruzamento } from './useAvisoDeCruzamento';

interface Opcoes {
  /** O evento em edição; `null` = evento novo. */
  evento: EventoDetalhe | null;
  /** O formulário ao abrir; a agenda vazia é resolvida aqui quando as agendas chegam. */
  inicial: () => FormularioDoEvento;
  /** As agendas pessoais (`null` = carregando ou a leitura falhou). */
  agendas: readonly AgendaPessoal[] | null;
  erroDasAgendas?: unknown;
  recarregarAgendas: () => void;
  /** O formulário está à vista: só então o aviso de cruzamento pergunta à API. */
  ativo: boolean;
  hoje: string;
}

/** Campo do pedido (`fieldErrors` do 422) → campo do formulário. */
const CAMPOS_DA_API: Readonly<Record<string, keyof FormularioDoEvento>> = {
  agendaId: 'agendaId', titulo: 'titulo', local: 'local', descricao: 'descricao', data: 'data', hora: 'hora', duracaoMinutos: 'duracao',
  diaInteiro: 'diaInteiro', repeticao: 'repeticao',
};

/**
 * O formulário do evento pessoal (novo ou edição), fora da folha que o mostra: estado, erros, a agenda efetiva (a sugerida
 * enquanto a pessoa não escolhe; sem agenda nenhuma a "Pessoal" nasce ao salvar), o aviso de outro evento no mesmo horário
 * (só aviso, P5), as notificações (A3 do plano de 30/11) e o envio (o 422 no campo certo). Usado pelo `EditorDaAgenda`.
 */
export function useFormularioDoEvento({ evento: e, inicial, agendas, erroDasAgendas, recarregarAgendas, ativo, hoje }: Opcoes) {
  const { offline } = useSessao();
  const google = useConexaoGoogle(ativo);
  const noGoogle = estaLigada(google?.situacao);
  const lista = agendas ?? [];
  const [form, setForm] = useState<FormularioDoEvento>(inicial);
  const [erros, setErros] = useState<ErrosDoEvento>({});
  const [errosDaRepeticao, setErrosDaRepeticao] = useState<ErrosDaRepeticaoDoEvento>({});
  const [errosDosLembretes, setErrosDosLembretes] = useState<Record<string, string>>({});
  const [conferir, setConferir] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const [salvando, setSalvando] = useState(false);

  const limparMensagens = () => { setErro(null); setConferir(false); };
  const mudar = <K extends keyof FormularioDoEvento>(campo: K, valor: FormularioDoEvento[K]) => {
    setForm((f) => ({ ...f, [campo]: valor }));
    setErros((x) => ({ ...x, [campo]: undefined }));
    limparMensagens();
  };
  const mudarRepeticao = (r: FormularioDaRepeticaoDoEvento) => {
    setForm((f) => ({ ...f, repeticao: r }));
    setErrosDaRepeticao({});
    setErros((x) => ({ ...x, repeticao: undefined }));
    limparMensagens();
  };
  const mudarLembretes = (lembretes: LinhaDeLembrete[]) => {
    mudar('lembretes', lembretes);
    setErrosDosLembretes({});
  };
  /** Troca o formulário inteiro (o "Editar" e a troca de tipo da criação), sem erro à vista. */
  const substituir = (f: FormularioDoEvento) => {
    setForm(f);
    setErros({});
    setErrosDaRepeticao({});
    setErrosDosLembretes({});
    limparMensagens();
  };

  // A agenda do formulário: a escolhida ou, se as agendas chegaram depois de abrir, a sugerida (sem efeito nem setState).
  // Sem agenda nenhuma, a "Pessoal" nasce ao salvar: o formulário confere o resto com um id provisório.
  const semAgendas = agendas !== null && lista.length === 0;
  const agendaEfetiva = form.agendaId || agendaDoFormulario(lista)?.id || '';
  const formComAgenda = agendaEfetiva === form.agendaId ? form : { ...form, agendaId: agendaEfetiva };
  const formParaConferir = semAgendas && !agendaEfetiva ? { ...form, agendaId: 'pessoal' } : formComAgenda;

  // Aviso de outro evento no mesmo horário (só aviso, P5): a API confere a repetição por um ano. Na edição o próprio evento
  // não conta. Sem internet ou com falha, nenhum aviso (e nada trava o salvar).
  const cruzamento = useAvisoDeCruzamento(ativo && agendas !== null ? pedidoDeCruzamento(form, e?.id ?? null) : null, offline);
  const textoDoAviso = textoDoCruzamento(cruzamento, hoje);

  /** Confere o formulário e devolve o pedido, ou `null` com os erros à vista. */
  const conferirPedido = (opcoes: OpcoesDoPedidoDoEvento): EventoRequest | null => {
    const r = pedidoDoEvento(formParaConferir, opcoes);
    setErros(r.erros);
    setErrosDaRepeticao(r.errosDaRepeticao);
    setErrosDosLembretes(r.errosDosLembretes);
    setErro(null);
    setConferir(!r.pedido);
    return r.pedido;
  };

  /**
   * Cria (ou altera, com o alvo da série) depois de conferir; sem agenda, cria a "Pessoal" antes. `ok` falso = o formulário
   * fica, com os erros ou com `erro` (quem chama decide a mensagem: a edição trata o 409 de versão). `criouAgenda` vale também
   * quando o evento falhou depois de criar a agenda (a tela relê a lista).
   */
  const enviar = async (opcoes: OpcoesDoPedidoDoEvento, alvo?: AlvoDoEvento):
    Promise<{ ok: boolean; criouAgenda: boolean; erro: unknown }> => {
    const pedido0 = conferirPedido(opcoes);
    if (!pedido0) return { ok: false, criouAgenda: false, erro: null };
    setSalvando(true);
    let criouAgenda = false;
    try {
      let pedido: EventoRequest = pedido0;
      if (semAgendas && !agendaEfetiva) {
        const pessoal = await garantirAgendaPadrao({ criar: criarAgendaPessoal, listar: listarAgendasPessoais });
        criouAgenda = true;
        pedido = { ...pedido, agendaId: pessoal.id };
      }
      if (e && alvo) await alterarEvento(e.id, pedido, alvo);
      else await criarEvento(pedido);
      return { ok: true, criouAgenda, erro: null };
    } catch (x) {
      // 422: o que a API apontou vai ao campo (`lembretesMinutos[i]` à linha i enviada); sem campo da tela, ao rodapé.
      const campos = errosPorCampo(x);
      const daApi = errosDosLembretesDaApi(campos, form.lembretes);
      const noFormulario = errosDaApiNoFormulario(campos, CAMPOS_DA_API);
      const algum = Object.keys(daApi.porLinha).length > 0 || !!daApi.lista || Object.keys(noFormulario.porCampo).length > 0;
      if (algum) {
        setErrosDosLembretes(daApi.porLinha);
        setErros((y) => ({ ...y, ...noFormulario.porCampo, lembretes: daApi.lista }));
        setConferir(true);
      }
      return { ok: false, criouAgenda, erro: !algum || noFormulario.sobra ? x : null };
    } finally {
      setSalvando(false);
    }
  };

  const texto = erro ? textoDoErroDoCalendario(erro, 'evento') ?? textoDoErro(erro) : conferir ? 'Confira os campos destacados.' : null;
  const mensagem = texto ? <MensagemErro texto={texto} erro={erro ?? undefined} /> : null;
  const partes = (j: DaJanela) => partesDoEvento({
    form: formComAgenda, erros, errosDaRepeticao, errosDosLembretes, mudar, mudarRepeticao, mudarLembretes, agendas, erroDasAgendas, recarregarAgendas, hoje, aviso: textoDoAviso,
    noGoogle: { titulo: noGoogle && !!google?.mostrarTitulo, local: noGoogle },
  }, j);

  return { form: formComAgenda, salvando, mensagem, partes, mudar, substituir, mostrarErro: setErro, enviar };
}
