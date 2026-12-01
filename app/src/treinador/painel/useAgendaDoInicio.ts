import { useCallback, useMemo } from 'react';

import type { AgendaPessoal } from '../../api/agendaTipos';
import { aniversariantesDosAlunos, listarAgendasPessoais, listarCompromissos, listarEventos } from '../../api/rotas';
import { AGENDA_COMPROMISSOS, agendasParaBuscar } from '../../dominio/agendaCalendario';
import {
  AGENDA_ANIVERSARIOS, agendasDoFiltroDoInicio, agendasEscondidasNoFiltro, avisoDeFalhaParcial, type FonteDaAgendaDoInicio, montarAgendaDoInicio,
  ocultasDoInicio, periodoDaAgendaDoInicio,
} from '../../dominio/agendaDoInicio';
import { useCarregar } from '../../ui/useCarregar';

/** O maior `dias` de `GET /alunos/aniversariantes` (só aceita 0, 3, 7 ou 15); a regra corta no fim da janela (`ALCANCE_DOS_ANIVERSARIOS`). */
const DIAS_DOS_ANIVERSARIANTES = 15;

type Situacao = 'fora' | 'carregando' | 'falhou' | 'pronta';

/** Situação de uma busca: sem chave = fora (escondida ou sem permissão); dado de outra chave ainda não vale. */
function situacaoDe(chave: string | null, r: { dados?: unknown; erro?: unknown; dadosDeOutraChave: boolean }): Situacao {
  if (chave === null) return 'fora';
  if (r.erro !== undefined && r.erro !== null) return 'falhou';
  return r.dados !== undefined && !r.dadosDeOutraChave ? 'pronta' : 'carregando';
}

export interface OpcoesDaAgendaDoInicio {
  /** O bloco está na grade e a tela já leu o aparelho: sem isso nada é pedido. */
  ligada: boolean;
  hoje: string;
  meus: boolean;
  usuarioId: string | null;
  /** `ALUNO_LER`: os aniversariantes (e a agenda deles no filtro). */
  verAniversarios: boolean;
  /** A preferência `agendasOcultas` como está gravada (a mesma da tela Agenda). */
  ocultasGravadas: readonly string[];
}

/**
 * Carga do cartão Agenda do Início: as agendas pessoais (cores e filtro), os compromissos (Meus = `responsavel`), os eventos
 * pessoais (sempre do próprio usuário) e os aniversariantes, de hoje ao fim do mês (nos 7 últimos dias, ao fim do mês seguinte:
 * `periodoDaAgendaDoInicio`). Uma fonte que falha não derruba as
 * outras: o que veio aparece, com o aviso do que faltou. Agenda escondida no filtro não é pedida.
 */
export function useAgendaDoInicio(o: OpcoesDaAgendaDoInicio) {
  const { de, ate } = periodoDaAgendaDoInicio(o.hoje);

  const agendas = useCarregar(o.ligada ? 'inicio:agenda:agendas' : null, () => listarAgendasPessoais());
  const pessoais: AgendaPessoal[] | null = agendas.erro ? null : agendas.dados ?? null;
  const ocultas = useMemo(() => ocultasDoInicio(o.ocultasGravadas, pessoais), [o.ocultasGravadas, pessoais]);
  const escolha = pessoais ? agendasParaBuscar(pessoais, ocultas) : null;

  // Meus sem o id do usuário: não há consulta correta (contaria a equipe toda), então os compromissos falham.
  const semResponsavel = o.meus && !o.usuarioId;
  const responsavel = o.meus ? o.usuarioId : null;
  const chaveC = o.ligada && !semResponsavel && !ocultas.includes(AGENDA_COMPROMISSOS) ? `inicio:agenda:c:${de}:${ate}:${responsavel ?? ''}` : null;
  const compromissos = useCarregar(chaveC, () => listarCompromissos({ de, ate, responsavel }));

  const idsDasAgendas = escolha?.ids.join(',') ?? '';
  const chaveE = o.ligada && escolha && !escolha.semEventos ? `inicio:agenda:e:${de}:${ate}:${idsDasAgendas}` : null;
  const eventos = useCarregar(chaveE, () => listarEventos({ de, ate, agendas: escolha?.ids ?? [] }));

  const chaveA = o.ligada && o.verAniversarios && !ocultas.includes(AGENDA_ANIVERSARIOS) ? `inicio:agenda:a:${o.meus}` : null;
  const aniversarios = useCarregar(chaveA, () => aniversariantesDosAlunos(DIAS_DOS_ANIVERSARIANTES, o.meus));

  const sitC: Situacao = o.ligada && semResponsavel ? 'falhou' : situacaoDe(chaveC, compromissos);
  // Sem a lista de agendas não dá para saber quais eventos pedir: a falha dela é a falha dos eventos.
  const sitE: Situacao = !o.ligada ? 'fora' : agendas.erro ? 'falhou' : !pessoais ? 'carregando' : situacaoDe(chaveE, eventos);
  const sitA = situacaoDe(chaveA, aniversarios);
  const porFonte: Record<FonteDaAgendaDoInicio, Situacao> = { compromissos: sitC, eventos: sitE, aniversarios: sitA };
  const ligadas = Object.values(porFonte).filter((s) => s !== 'fora');
  const falhas = (Object.keys(porFonte) as FonteDaAgendaDoInicio[]).filter((k) => porFonte[k] === 'falhou');
  const situacao: 'carregando' | 'falhou' | 'pronta' = !o.ligada || ligadas.includes('carregando') ? 'carregando'
    : ligadas.length > 0 && ligadas.every((s) => s === 'falhou') ? 'falhou' : 'pronta';

  const dadosC = sitC === 'pronta' ? compromissos.dados : null;
  const dadosE = sitE === 'pronta' ? eventos.dados : null;
  const dadosA = sitA === 'pronta' ? aniversarios.dados : null;
  const agenda = useMemo(() => montarAgendaDoInicio({
    hoje: o.hoje, compromissos: dadosC, eventos: dadosE, aniversariantes: dadosA, agendas: pessoais, ocultas,
  }), [o.hoje, dadosC, dadosE, dadosA, pessoais, ocultas]);

  const filtro = useMemo(() => agendasDoFiltroDoInicio(pessoais ?? [], ocultas, o.verAniversarios), [pessoais, ocultas, o.verAniversarios]);

  const { recarregar: recAgendas } = agendas;
  const { recarregar: recC } = compromissos;
  const { recarregar: recE } = eventos;
  const { recarregar: recA } = aniversarios;
  const recarregar = useCallback(() => {
    recAgendas(); recC(); recE(); recA();
  }, [recAgendas, recC, recE, recA]);

  return {
    situacao,
    agenda,
    /** Aviso discreto quando parte falhou e o resto apareceu. */
    aviso: situacao === 'pronta' ? avisoDeFalhaParcial(falhas) : null,
    pessoais,
    agendasCarregando: agendas.carregando && !agendas.dados,
    ocultas,
    filtro,
    escondidas: agendasEscondidasNoFiltro(filtro),
    recarregar,
  };
}
