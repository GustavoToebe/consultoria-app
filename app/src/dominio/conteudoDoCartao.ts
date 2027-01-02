import type { EstiloDoElo, Rank } from '../api/gamificacaoTipos';
import type { ExercicioDaLista, NumeroDoCartao } from './cartaoDoTreino';
import { cortar, textoDoExercicio } from './cartaoDoTreino';
import { MAXIMO_DE_EMBLEMAS, type EloDoCartao, type EmblemaDoCartao } from './conquistasDoCartao';
import { dataCurta, dataParaTela } from './formatos';
import { NOME_DA_RARIDADE } from './gamificacao';
import { estiloDoElo, ESTILOS_DO_ELO } from './estilosDoElo';
import type { DiaDaSemanaNoCartao, LayoutDoCartao } from './layoutsDoCartao';

/** O que ocupa o meio da imagem, conforme o que o aluno escolheu mostrar. */
export type MeioDoCartao =
  | { tipo: 'lista'; exercicios: readonly ExercicioDaLista[] }
  | { tipo: 'melhores'; linhas: readonly LinhaDasMelhores[] }
  | { tipo: 'semana'; dias: readonly DiaDaSemanaNoCartao[]; sequencia: string | null }
  | { tipo: 'emblemas'; emblemas: readonly EmblemaDoCartao[]; mais: string | null }
  /** `imagem`: a arte do `estilo`, posta pela tela; nula enquanto não chega (nada é desenhado), sem ela sai o Lapidado. */
  | { tipo: 'elo'; patente: Rank; estilo?: EstiloDoElo; imagem?: number | string | null };

export interface LinhaDasMelhores { nome: string; recorde: boolean; serie: string; aMais: string | null }

/**
 * O que os seis estilos com arte escrevem, igual para todos: cada um só decide letra, cor e lugar. Só entra dado que existe;
 * enfeite fixo do estilo nunca afirma nada sobre o treino.
 */
export interface ConteudoDoCartao {
  consultoria: string;
  via: boolean;
  data: string;
  assunto: 'treino' | 'conquista' | 'elo';
  /** "38º treino", "Sem teto", "3 conquistas" ou "Ouro II". */
  titulo: string;
  treino: string | null;
  /** Só "38º treino": "Treino concluído" e o total de outro dia não numeram este treino. */
  numeroDoTreino: string | null;
  numeros: readonly NumeroDoCartao[];
  descricao: string | null;
  meio: MeioDoCartao | null;
  /** Embaixo, à esquerda. */
  rodape: string;
}

export interface FontesDoConteudo {
  nomeDaConsultoria: string;
  via: boolean;
  data: string;
  /** Vazio na imagem que nasce de um emblema (tela Conquistas): sem treino, nada de treino aparece. */
  treino: {
    nome: string; titulo: string; numeros: readonly NumeroDoCartao[]; exercicios: readonly ExercicioDaLista[];
    melhores: readonly LinhaDasMelhores[]; dias: readonly DiaDaSemanaNoCartao[]; sequencia: string | null;
  } | null;
  emblemas: readonly EmblemaDoCartao[];
  elo: EloDoCartao | null;
}

const semPonto = (texto: string) => texto.trim().replace(/\.$/, '');
const junto = (...partes: (string | null | undefined)[]) => partes.filter(Boolean).join(' · ');

export function conteudoDoCartao(f: FontesDoConteudo, layout: LayoutDoCartao, mostrarEmblema: boolean): ConteudoDoCartao {
  const { treino } = f;
  const numeroDoTreino = treino && /^\d+º /.test(treino.titulo) ? treino.titulo : null;
  const doTreino = treino ? junto(cortar(treino.nome, 24), dataCurta(f.data)) : null;
  const base = {
    consultoria: f.nomeDaConsultoria, via: f.via, data: f.data, treino: treino ? cortar(treino.nome, 24) : null, numeroDoTreino,
    numeros: [] as readonly NumeroDoCartao[], descricao: null as string | null, meio: null as MeioDoCartao | null,
  };
  if (layout === 'conquistas' && f.emblemas.length) {
    const [um] = f.emblemas;
    const mostrados = f.emblemas.slice(0, MAXIMO_DE_EMBLEMAS);
    const resto = f.emblemas.length - mostrados.length;
    const so = f.emblemas.length === 1;
    return {
      ...base, assunto: 'conquista',
      titulo: so ? um!.titulo : `${f.emblemas.length} conquistas`,
      descricao: so ? semPonto(um!.descricao) : mostrarEmblema ? null : junto(...mostrados.map((e) => e.titulo), resto ? `+ ${resto}` : null),
      meio: mostrarEmblema ? { tipo: 'emblemas', emblemas: mostrados, mais: resto ? `+ ${resto}` : null } : null,
      rodape: numeroDoTreino ? junto(numeroDoTreino, f.elo?.nome) : doTreino ?? `Conquistado em ${dataParaTela(f.data)}`,
    };
  }
  if (layout === 'elo' && f.elo) {
    return { ...base, assunto: 'elo', titulo: f.elo.nome, descricao: f.elo.xp, meio: { tipo: 'elo', patente: f.elo.patente, estilo: f.elo.estilo }, rodape: numeroDoTreino ? junto(numeroDoTreino, dataCurta(f.data)) : doTreino ?? '' };
  }
  const meio: MeioDoCartao | null = !treino ? null
    : layout === 'lista' ? { tipo: 'lista', exercicios: treino.exercicios }
      : layout === 'melhores' ? { tipo: 'melhores', linhas: treino.melhores }
        : layout === 'semana' ? { tipo: 'semana', dias: treino.dias, sequencia: treino.sequencia } : null;
  return { ...base, assunto: 'treino', titulo: treino?.titulo ?? '', numeros: treino?.numeros ?? [], meio, rodape: doTreino ?? '' };
}

/** O que o leitor de tela ouve da imagem: tudo o que está escrito nela. */
export function conteudoFalado(c: ConteudoDoCartao): string {
  const partes = [c.titulo, c.descricao, c.numeros.map((n) => n.falado).join(', ')];
  if (c.meio?.tipo === 'lista') partes.push(`Exercícios: ${c.meio.exercicios.map(textoDoExercicio).join('; ')}`);
  if (c.meio?.tipo === 'melhores') partes.push(`Melhores séries: ${c.meio.linhas.map((m) => `${m.nome} ${m.serie}${m.recorde ? ' (recorde)' : ''}`).join('; ')}`);
  if (c.meio?.tipo === 'semana') partes.push(`Treinos em ${c.meio.dias.filter((d) => d.treinou).length} dos últimos 7 dias${c.meio.sequencia ? `, ${c.meio.sequencia}` : ''}`);
  if (c.meio?.tipo === 'emblemas') partes.push(`${c.meio.emblemas.length === 1 ? 'Emblema' : 'Emblemas'} ${c.meio.emblemas.map((e) => `${e.titulo} (${NOME_DA_RARIDADE[e.raridade].toLowerCase()})`).join(', ')}${c.meio.mais ? ` e mais ${c.meio.mais.slice(2)}` : ''}`);
  if (c.meio?.tipo === 'elo') {
    const estilo = estiloDoElo(c.meio.estilo);
    partes.push(estilo === 'LAPIDADO' ? 'Desenho do elo' : `Desenho do elo no estilo ${ESTILOS_DO_ELO.find((e) => e.id === estilo)!.rotulo}`);
  }
  return [...partes, c.rodape, c.consultoria].filter(Boolean).join('. ');
}
