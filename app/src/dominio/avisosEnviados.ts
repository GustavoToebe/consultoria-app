import type { AvisoEnviado, FiltroDeAvisosEnviados, SituacaoDoAviso, TipoDeAvisoWhatsApp } from '../servicos/whatsapp';
import { dataEmBrasilia, horaEmBrasilia } from './agendaPresencial';
import { SEM_PERIODO, temPeriodo, textoDoPeriodo, type Periodo } from './filtrosComuns';
import { dataParaTela } from './formatos';
import { ROTULOS_TIPO_AVISO } from './whatsapp';

/**
 * Histórico dos avisos pelo WhatsApp (`docs/planos/whatsapp-historico-dos-avisos.md`): situações, filtros e textos do
 * cartão "Avisos enviados" e da linha da ficha. Funções puras.
 */

type Tom = 'sucesso' | 'perigo' | 'neutro';

/** "Não enviado" é neutro: o motivo ao lado diz se há algo a fazer (o aluno pode só ter desligado os avisos). */
export const SITUACOES_DO_AVISO: Readonly<Record<SituacaoDoAviso, { rotulo: string; tipo: Tom }>> = {
  PENDENTE: { rotulo: 'Na fila', tipo: 'neutro' },
  ENVIADO: { rotulo: 'Enviado', tipo: 'neutro' },
  ENTREGUE: { rotulo: 'Entregue', tipo: 'sucesso' },
  LIDO: { rotulo: 'Lido', tipo: 'sucesso' },
  CANCELADO: { rotulo: 'Não enviado', tipo: 'neutro' },
  FALHOU: { rotulo: 'Falhou', tipo: 'perigo' },
};

const DE_COBRANCA: readonly TipoDeAvisoWhatsApp[] = ['ANTES', 'NO_DIA', 'DEPOIS'];

export interface FiltrosDeAvisos {
  situacao: SituacaoDoAviso | '';
  tipo: TipoDeAvisoWhatsApp | '';
  /** Com o nome, para a etiqueta dizer quem é mesmo com a lista vazia. */
  aluno: { id: string; nome: string } | null;
  periodo: Periodo;
}

export type ChaveDoFiltroDeAvisos = keyof FiltrosDeAvisos;

export const SEM_FILTROS_DE_AVISOS: FiltrosDeAvisos = { situacao: '', tipo: '', aluno: null, periodo: SEM_PERIODO };

export const OPCOES_DE_SITUACAO: readonly { valor: SituacaoDoAviso | ''; rotulo: string; tom?: 'sucesso' | 'perigo' }[] = [
  { valor: '', rotulo: 'Todas' },
  ...(Object.entries(SITUACOES_DO_AVISO) as [SituacaoDoAviso, { rotulo: string; tipo: Tom }][])
    .map(([valor, { rotulo, tipo }]) => ({ valor, rotulo, ...(tipo === 'neutro' ? {} : { tom: tipo }) })),
];

/** Sem `FINANCEIRO_LER` a API não mostra aviso de cobrança: oferecê-lo no filtro só daria lista vazia. */
export function opcoesDeTipo(podeVerCobranca: boolean): { valor: TipoDeAvisoWhatsApp | ''; rotulo: string }[] {
  const tipos = Object.keys(ROTULOS_TIPO_AVISO) as TipoDeAvisoWhatsApp[];
  return [
    { valor: '', rotulo: 'Todos' },
    ...tipos.filter((t) => podeVerCobranca || !DE_COBRANCA.includes(t)).map((valor) => ({ valor, rotulo: ROTULOS_TIPO_AVISO[valor] })),
  ];
}

export function pedidoDeAvisos(f: FiltrosDeAvisos): FiltroDeAvisosEnviados {
  return {
    ...(f.situacao ? { situacao: f.situacao } : {}),
    ...(f.tipo ? { tipo: f.tipo } : {}),
    ...(f.aluno ? { alunoId: f.aluno.id } : {}),
    ...(f.periodo.de ? { de: f.periodo.de } : {}),
    ...(f.periodo.ate ? { ate: f.periodo.ate } : {}),
  };
}

export function chipsDeAvisos(f: FiltrosDeAvisos): { chave: ChaveDoFiltroDeAvisos; texto: string }[] {
  return [
    ...(f.aluno ? [{ chave: 'aluno' as const, texto: `Aluno: ${f.aluno.nome}` }] : []),
    ...(f.tipo ? [{ chave: 'tipo' as const, texto: `Aviso: ${ROTULOS_TIPO_AVISO[f.tipo]}` }] : []),
    ...(f.situacao ? [{ chave: 'situacao' as const, texto: `Situação: ${SITUACOES_DO_AVISO[f.situacao].rotulo}` }] : []),
    ...(temPeriodo(f.periodo) ? [{ chave: 'periodo' as const, texto: `Período: ${textoDoPeriodo(f.periodo)}` }] : []),
  ];
}

export const semOFiltroDeAvisos = (f: FiltrosDeAvisos, chave: ChaveDoFiltroDeAvisos): FiltrosDeAvisos =>
  ({ ...f, [chave]: SEM_FILTROS_DE_AVISOS[chave] });

/** "28/12/2026 10:45" em Brasília: o `criadoEm`, o mesmo instante que a API usa para ordenar e filtrar por período. */
export const quandoDoAviso = (a: Pick<AvisoEnviado, 'criadoEm'>): string => `${dataParaTela(dataEmBrasilia(a.criadoEm))} ${horaEmBrasilia(a.criadoEm)}`;

/** "Compromisso marcado, 28/12/2026 10:45 · Não enviado: Aluno sem telefone": o último aviso, na ficha. */
export function resumoDoAviso(a: AvisoEnviado): string {
  return `${ROTULOS_TIPO_AVISO[a.tipo]}, ${quandoDoAviso(a)} · ${SITUACOES_DO_AVISO[a.situacao].rotulo}${a.motivo ? `: ${a.motivo}` : ''}`;
}

/** O que falta para o primeiro aviso sair, na ordem de fazer (vazio sem conexão). */
export const PARA_COMECAR = [
  'Conecte a conta da Meta em Conexão com a Meta, logo abaixo.',
  'Informe o nome de cada modelo aprovado em Modelos de mensagem.',
  'O aluno liga os avisos na Conta dele, no app.',
] as const;
