import {
  aluno as buscarAluno, anamnesesDoAluno, atividadeRecenteDoAluno, atualizacaoDoAluno, atualizacoesDoAluno, avaliacoesFisicasDoAluno,
  fotosDoAluno, listarCuidados, listarLiberacoes, pesosDoAluno, recordesDaSemanaDoAluno,
} from '../api/rotas';
import type { AbaDaFicha, BlocoDaFicha } from '../dominio/fichaDoAluno';
import { hojeDoCiclo } from '../dominio/cicloMenstrual';
import { hojeEmBrasilia } from '../dominio/financeiro';
import { hojeIso } from '../dominio/formatos';
import { buscarDaSessao, preCarregar } from '../ui/cacheDaSessao';
import { VALIDADE_DA_FICHA } from './cacheDaFicha';
import { consultaDaAgua } from './CartaoAgua';
import { consultaDoCardio } from './CartaoCardio';
import { consultaDaMobilidadeFeita, consultaDoAcompanhamento, consultaDosTreinosPrevistos } from './CartaoFrequencia';
import { chaveEBuscaDaEvolucaoDasRespostas } from './CartaoEvolucaoRespostas';
import { consultaDosTreinosConcluidos } from './CartaoTreinosConcluidos';
import { consultaDasTrocas } from './CartaoTrocasDeExercicio';
import { chaveDoAluno } from './plano/cacheDosPlanos';

/**
 * Pré-carregamento da ficha do aluno (texto D, 15/12): busca em segundo plano, no cache da ficha (só em memória), o que uma
 * aba vai pedir, com as MESMAS chaves e buscas dos cartões (pré-carregado em chave diferente seria busca perdida). Só o que
 * falta ou venceu; erro fica calado (o cartão busca de novo ao abrir). As chaves simples estão escritas aqui e nos cartões:
 * mudou num lugar, mude no outro.
 */
type Pode = (codigo: string) => boolean;

function porBloco(b: BlocoDaFicha, alunoId: string, pode: Pode): void {
  const v = VALIDADE_DA_FICHA;
  switch (b) {
    case 'agua': { const c = consultaDaAgua(alunoId, pode('DIETA_LER'), hojeDoCiclo()); preCarregar(c.chave, c.buscar, v); return; }
    case 'treinosConcluidos': { const c = consultaDosTreinosConcluidos(alunoId, hojeIso()); preCarregar(c.chave, c.buscar, v); return; }
    case 'cardio': { const c = consultaDoCardio(alunoId, hojeEmBrasilia()); preCarregar(c.chave, c.buscar, v); return; }
    case 'trocasDeExercicio': { const c = consultaDasTrocas(alunoId, hojeIso()); preCarregar(c.chave, c.buscar, v); return; }
    case 'evolucaoDasRespostas': { const [chave, buscar] = chaveEBuscaDaEvolucaoDasRespostas(alunoId); preCarregar(chave, buscar, v); return; }
    case 'recordesDaSemana': preCarregar(`recordes-semana:${alunoId}`, () => recordesDaSemanaDoAluno(alunoId), v); return;
    case 'peso': preCarregar(`peso:${alunoId}`, () => pesosDoAluno(alunoId), v); return;
    case 'avaliacaoFisica': preCarregar(`avaliacoes:${alunoId}`, () => avaliacoesFisicasDoAluno(alunoId), v); return;
    case 'fotos': preCarregar(`fotos:${alunoId}`, () => fotosDoAluno(alunoId), v); return;
    case 'anamnese': preCarregar(`anamneses:${alunoId}`, () => anamnesesDoAluno(alunoId), v); return;
    case 'cuidados':
      preCarregar(`cuidados:${alunoId}`, () => listarCuidados(alunoId), v);
      preCarregar(`liberacoes:${alunoId}`, () => listarLiberacoes(alunoId), v);
      return;
    case 'frequencia': {
      // O acompanhamento (o Resumo já o tem) diz a pasta vigente; dela saem a mobilidade e os previstos, a cascata da aba.
      const hoje = hojeIso();
      const a = consultaDoAcompanhamento(alunoId, hoje, pode('REGISTRO_LER'));
      buscarDaSessao(a.chave, a.buscar, v).then(({ pasta }) => {
        if (!pasta) return;
        if (pode('TREINO_LER')) {
          const m = consultaDaMobilidadeFeita(alunoId, pasta.id, hoje);
          preCarregar(m.chave, m.buscar, v);
          const p = consultaDosTreinosPrevistos(alunoId, pasta.id);
          preCarregar(p.chave, p.buscar, v);
        }
      }).catch(() => undefined);
      return;
    }
    case 'pastas':
      if (pode('ATUALIZACAO_LER')) {
        preCarregar(`atualizacoes-pastas:${alunoId}`, async () => {
          const [atual, historico] = await Promise.all([atualizacaoDoAluno(alunoId), atualizacoesDoAluno(alunoId)]);
          return { atual, historico };
        }, v);
      }
      return;
    default: return;
  }
}

/** Os blocos de uma aba (já filtrados pela permissão de quem vê, `blocosDaAba`). */
export function preCarregarBlocosDaFicha(blocos: readonly BlocoDaFicha[], alunoId: string, pode: Pode): void {
  for (const b of blocos) porBloco(b, alunoId, pode);
}

/** Ordem do pré-carregamento depois que a aba aberta assentou: Planos e Acompanhamento primeiro. */
export const ORDEM_DO_PRE_CARREGAMENTO: readonly AbaDaFicha[] = ['planos', 'acompanhamento', 'resumo', 'evolucao', 'ficha'];

/**
 * O cabeçalho e o Resumo, ao passar o mouse num aluno da lista (com um pequeno atraso, quem chama): o aluno, a atualização
 * vigente, o último peso, os cuidados de saúde e a atividade recente. Sem o acompanhamento (pastas e execuções), que depende do dia e
 * da permissão de registros: a ficha o busca ao abrir.
 */
export function preCarregarResumoDaFicha(alunoId: string, pode: Pode): void {
  const v = VALIDADE_DA_FICHA;
  preCarregar(chaveDoAluno(alunoId), () => buscarAluno(alunoId), v);
  if (pode('ATUALIZACAO_LER') && pode('ALUNO_SENSIVEL_LER')) preCarregar(`resumo-atualizacao:${alunoId}`, () => atualizacaoDoAluno(alunoId), v);
  if (pode('ALUNO_SENSIVEL_LER')) {
    preCarregar(`peso:${alunoId}`, () => pesosDoAluno(alunoId), v);
    preCarregar(`cuidados:${alunoId}`, () => listarCuidados(alunoId), v);
  }
  preCarregar(`atividade-recente:${alunoId}`, () => atividadeRecenteDoAluno(alunoId), v);
}
