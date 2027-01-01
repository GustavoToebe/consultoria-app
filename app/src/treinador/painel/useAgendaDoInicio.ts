import { useCallback, useMemo, useState } from 'react';

import type { AgendaPessoal } from '../../api/agendaTipos';
import { aniversariantesDosAlunos, listarAgendasPessoais, listarCompromissos, listarEventos } from '../../api/rotas';
import { AGENDA_COMPROMISSOS, agendasParaBuscar } from '../../dominio/agendaCalendario';
import {
  AGENDA_ANIVERSARIOS, agendasDoFiltroDoInicio, agendasEscondidasNoFiltro, avisoDeFalhaParcial, diasDosAniversariosDaAgenda, type FonteDaAgendaDoInicio, itensDaAgendaDoInicio,
  ocultasDoInicio, periodoDaAgendaDoInicio, periodoDoMesNaGrade,
} from '../../dominio/agendaDoInicio';
import { copiaDoInicio } from '../../offline/copiaDoInicio';
import { useCarregar } from '../../ui/useCarregar';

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
  /** Buscar de novo na volta ao app (falso com algo aberto para editar). */
  aoVoltar: boolean;
}

/**
 * Carga do cartão Agenda do Início: as agendas pessoais (cores e filtro), os compromissos (Meus = `responsavel`), os eventos
 * pessoais (sempre do próprio usuário) e os aniversariantes. Um pedido por fonte cobre o mês de hoje e os próximos 30 dias
 * (`periodoDaAgendaDoInicio`); folhear o calendário para outro mês pede só aquele mês. Uma fonte que falha não derruba as
 * outras: o que veio aparece, com o aviso do que faltou. Agenda escondida no filtro não é pedida.
 */
export function useAgendaDoInicio(o: OpcoesDaAgendaDoInicio) {
  const { de, ate } = periodoDaAgendaDoInicio(o.hoje);
  // O mês folheado fica sem cópia: leria a do mês de hoje.
  const semCopia = { aoVoltar: o.aoVoltar };
  const opcoes = { ...semCopia, copia: copiaDoInicio() };

  const agendas = useCarregar(o.ligada ? 'inicio:agenda:agendas' : null, () => listarAgendasPessoais(), opcoes);
  const pessoais: AgendaPessoal[] | null = agendas.erro ? null : agendas.dados ?? null;
  const ocultas = useMemo(() => ocultasDoInicio(o.ocultasGravadas, pessoais), [o.ocultasGravadas, pessoais]);
  const escolha = pessoais ? agendasParaBuscar(pessoais, ocultas) : null;

  // Meus sem o id do usuário: não há consulta correta (contaria a equipe toda), então os compromissos falham.
  const semResponsavel = o.meus && !o.usuarioId;
  const responsavel = o.meus ? o.usuarioId : null;
  const verCompromissos = o.ligada && !semResponsavel && !ocultas.includes(AGENDA_COMPROMISSOS);
  const chaveC = verCompromissos ? `inicio:agenda:c:${de}:${ate}:${responsavel ?? ''}` : null;
  const compromissos = useCarregar(chaveC, () => listarCompromissos({ de, ate, responsavel }), opcoes);

  const idsDasAgendas = escolha?.ids.join(',') ?? '';
  const verEventos = o.ligada && !!escolha && !escolha.semEventos;
  const chaveE = verEventos ? `inicio:agenda:e:${de}:${ate}:${idsDasAgendas}` : null;
  const eventos = useCarregar(chaveE, () => listarEventos({ de, ate, agendas: escolha?.ids ?? [] }), opcoes);

  const diasA = diasDosAniversariosDaAgenda(o.hoje);
  const chaveA = o.ligada && o.verAniversarios && !ocultas.includes(AGENDA_ANIVERSARIOS) ? `inicio:agenda:a:${o.meus}:${diasA}` : null;
  const aniversarios = useCarregar(chaveA, () => aniversariantesDosAlunos(diasA, o.meus), opcoes);

  // O mês folheado no calendário (AAAA-MM). O de hoje já veio no pedido de cima.
  const [mes, irParaMes] = useState(() => o.hoje.slice(0, 7));
  const folheado = mes === o.hoje.slice(0, 7) ? null : periodoDoMesNaGrade(mes);
  const chaveCM = folheado && verCompromissos ? `inicio:agenda:c:${folheado.de}:${folheado.ate}:${responsavel ?? ''}` : null;
  const compromissosDoMes = useCarregar(chaveCM, () => listarCompromissos({ ...(folheado ?? { de, ate }), responsavel }), semCopia);
  const chaveEM = folheado && verEventos ? `inicio:agenda:e:${folheado.de}:${folheado.ate}:${idsDasAgendas}` : null;
  const eventosDoMes = useCarregar(chaveEM, () => listarEventos({ ...(folheado ?? { de, ate }), agendas: escolha?.ids ?? [] }), semCopia);
  const sitCM = situacaoDe(chaveCM, compromissosDoMes);
  const sitEM = situacaoDe(chaveEM, eventosDoMes);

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
  const itens = useMemo(() => itensDaAgendaDoInicio({
    hoje: o.hoje, compromissos: dadosC, eventos: dadosE, aniversariantes: dadosA, agendas: pessoais, ocultas,
  }), [o.hoje, dadosC, dadosE, dadosA, pessoais, ocultas]);
  const dadosCM = sitCM === 'pronta' ? compromissosDoMes.dados : null;
  const dadosEM = sitEM === 'pronta' ? eventosDoMes.dados : null;
  // shortcut: aniversário só até 38 dias à frente (o que a API entrega); meses folheados além disso mostram compromissos e
  // eventos. Pedir por mês quando `GET /alunos/aniversariantes` aceitar um período.
  const itensDoMes = useMemo(() => (mes === o.hoje.slice(0, 7) ? itens : itensDaAgendaDoInicio({
    hoje: o.hoje, compromissos: dadosCM, eventos: dadosEM, aniversariantes: dadosA, agendas: pessoais, ocultas,
  })), [mes, itens, o.hoje, dadosCM, dadosEM, dadosA, pessoais, ocultas]);

  const filtro = useMemo(() => agendasDoFiltroDoInicio(pessoais ?? [], ocultas, o.verAniversarios), [pessoais, ocultas, o.verAniversarios]);

  const { recarregar: recAgendas } = agendas;
  const { recarregar: recC } = compromissos;
  const { recarregar: recE } = eventos;
  const { recarregar: recA } = aniversarios;
  const { recarregar: recCM } = compromissosDoMes;
  const { recarregar: recEM } = eventosDoMes;
  const recarregar = useCallback(() => {
    recAgendas(); recC(); recE(); recA(); recCM(); recEM();
  }, [recAgendas, recC, recE, recA, recCM, recEM]);

  return {
    situacao,
    /** Os do mês de hoje e dos próximos 30 dias (a lista "Próximos"). */
    itens,
    /** O mês no calendário (AAAA-MM), os itens dele e a carga dele (o de hoje vem junto com `itens`). */
    mes,
    irParaMes,
    itensDoMes,
    situacaoDoMes: [sitCM, sitEM].includes('falhou') ? 'falhou' as const : [sitCM, sitEM].includes('carregando') ? 'carregando' as const : 'pronta' as const,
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

export type AgendaDoInicio = ReturnType<typeof useAgendaDoInicio>;
