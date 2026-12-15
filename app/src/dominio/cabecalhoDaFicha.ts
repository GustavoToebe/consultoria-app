import type { AlunoDetalhe } from '../api/tipos';
import { seloDoMotivo } from './acessoAoApp';
import { dataEmBrasilia, horaEmBrasilia } from './agendaPresencial';
import { diasEntre } from './comparacaoDeFotos';
import { dataParaTela } from './formatos';

/**
 * Cabeçalho da ficha do aluno (18/11, `docs/planos/ficha-do-aluno-cabecalho.md`): os chips de datas abaixo do nome (14/12,
 * texto C: tempo relativo à vista, data completa na dica) e o selo da situação. Só aparece o que existe: dado ausente, instante malformado ou tipo desconhecido tira a parte, nunca vira
 * "—" nem data inventada. Datas no fuso de Brasília, qualquer que seja o do aparelho.
 */

type DatasDoAluno = Pick<AlunoDetalhe, 'cadastroAlteradoEm' | 'ultimoAcesso' | 'ultimoPlanoPublicado'>;

/** `DD/MM/AAAA` de Brasília; `null` se o instante não é uma data. */
function dia(instante: string | null | undefined): string | null {
  if (!instante || Number.isNaN(Date.parse(instante))) return null;
  return dataParaTela(dataEmBrasilia(instante));
}

/** `DD/MM/AAAA HH:MM` de Brasília; `null` se o instante não é uma data. */
function diaEHora(instante: string | null | undefined): string | null {
  const d = dia(instante);
  return d && `${d} ${horaEmBrasilia(instante!)}`;
}

/** Ícone de cada chip (o componente escolhe o desenho). */
export type IconeDoChip = 'entrada' | 'documento' | 'lapis';

/**
 * Um chip do cabeçalho da ficha (14/12, texto C): o tempo relativo à vista e a data completa na dica. `tom`: `neutro`
 * (pílula), `atencao` (âmbar, só "Nunca entrou no app") ou `apagado` (sem pílula, por último). `abre`: a aba que o toque abre.
 */
export interface ChipDoCabecalho {
  id: 'acesso' | 'plano' | 'cadastro';
  texto: string;
  /** `DD/MM/AAAA às HH:MM` de Brasília; nulo quando não há data (nunca entrou, nenhum plano). */
  dica: string | null;
  tom: 'neutro' | 'atencao' | 'apagado';
  icone: IconeDoChip;
  abre?: 'planos';
}

/** "hoje", "ontem", "há N dias", "há 1 mês", "há N meses" (30 dias = 1 mês); nulo sem data. Data futura vale "hoje". */
export function tempoRelativo(dia: string | null | undefined, hoje: string): string | null {
  if (!dia) return null;
  const d = diasEntre(dia, hoje);
  if (Number.isNaN(d)) return null;
  if (d <= 0) return 'hoje';
  if (d === 1) return 'ontem';
  if (d < 30) return `há ${d} dias`;
  const meses = Math.floor(d / 30);
  return meses === 1 ? 'há 1 mês' : `há ${meses} meses`;
}

/** `DD/MM/AAAA às HH:MM` de Brasília; nulo se o instante não é uma data. */
function completa(instante: string | null | undefined): string | null {
  const d = diaEHora(instante);
  return d && d.replace(' ', ' às ');
}

/**
 * Os chips abaixo do nome, em ordem de importância: login (ou "Nunca entrou no app", âmbar), plano publicado (ou "Nenhum
 * plano publicado"; só para quem lê treino ou dieta, `vePlanos`) e, apagado, cadastro alterado. Aluno anonimizado não tem
 * o chip do login. Tipo de acesso desconhecido ou instante malformado tira o chip, nunca vira data inventada.
 */
export function chipsDoCabecalho(a: DatasDoAluno & { anonimizado?: boolean }, hoje: string, vePlanos: boolean): ChipDoCabecalho[] {
  const chips: ChipDoCabecalho[] = [];
  const diaDe = (instante: string | null | undefined) => (instante && !Number.isNaN(Date.parse(instante)) ? dataEmBrasilia(instante) : null);
  if (!a.anonimizado) {
    const em = a.ultimoAcesso?.em;
    const rel = tempoRelativo(diaDe(em), hoje);
    const nome = a.ultimoAcesso?.tipo === 'LOGIN' ? 'Login' : a.ultimoAcesso?.tipo === 'ACESSO' ? 'Acesso ao app' : null;
    if (!a.ultimoAcesso) chips.push({ id: 'acesso', texto: 'Nunca entrou no app', dica: null, tom: 'atencao', icone: 'entrada' });
    else if (rel && nome) chips.push({ id: 'acesso', texto: `${nome} ${rel}`, dica: completa(em), tom: 'neutro', icone: 'entrada' });
  }
  if (vePlanos) {
    const p = a.ultimoPlanoPublicado;
    const rel = tempoRelativo(diaDe(p?.em), hoje);
    const autor = p?.porNome?.trim();
    if (p && rel) chips.push({ id: 'plano', texto: `Plano publicado ${rel}${autor ? ` · por ${autor}` : ''}`, dica: completa(p.em), tom: 'neutro', icone: 'documento', abre: 'planos' });
    else if (!p) chips.push({ id: 'plano', texto: 'Nenhum plano publicado', dica: null, tom: 'neutro', icone: 'documento', abre: 'planos' });
  }
  const rel = tempoRelativo(diaDe(a.cadastroAlteradoEm), hoje);
  if (rel) chips.push({ id: 'cadastro', texto: `Cadastro alterado ${rel}`, dica: completa(a.cadastroAlteradoEm), tom: 'apagado', icone: 'lapis' });
  return chips;
}

/**
 * Situação do aluno no cabeçalho (tabela 4.5 do `docs/design-e-front.md`): ativo é `sucesso`; inativo e anonimizado são
 * encerrados, `neutro`. Anonimizado vale mais que inativo (a anonimização inativa). Aluno ativo com o acesso pausado ou
 * desativado mostra o selo do acesso (26/11, `dominio/acessoAoApp.seloDoMotivo`: as mesmas palavras do cartão e da lista).
 */
export function seloDaSituacao(a: Pick<AlunoDetalhe, 'ativo' | 'anonimizado' | 'acessoDesativadoMotivo'>): { texto: string; tipo: 'sucesso' | 'atencao' | 'neutro'; ponto?: true } {
  if (a.anonimizado) return { texto: 'Anonimizado', tipo: 'neutro' };
  if (!a.ativo) return { texto: 'Inativo', tipo: 'neutro' };
  return seloDoMotivo(a.acessoDesativadoMotivo) ?? { texto: 'Ativo', tipo: 'sucesso' };
}
