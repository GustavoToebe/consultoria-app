import type {
  AvaliacaoDaEquipe, AvaliacaoDoAluno, Exibicao, PaginaDaConsultoria, PaginaDaEquipe, PaginaDaEquipeCorpo, ResumoDasNotas, SecaoDaPagina,
} from '../api/paginaDaConsultoria';
import type { FotoDaLinha } from '../api/tipos';
import { plural } from './formatos';
import { ORIGEM_PUBLICA_DO_APP } from './loja';
import { CAMINHO_DA_BUSCA } from './profissionais';

/** Regras e textos da página pública da consultoria, da avaliação do aluno e da edição (`docs/planos/pagina-da-consultoria.md`). */

export const ABAS_DA_BUSCA = ['profissionais', 'consultorias', 'loja'] as const;
export type AbaDaBusca = (typeof ABAS_DA_BUSCA)[number];
export const abaDoEndereco = (aba: string | string[] | undefined): AbaDaBusca => ABAS_DA_BUSCA.find((a) => a === aba) ?? 'profissionais';
/**
 * Abas à vista e a aberta, pelo total de cada lista sem filtro: aba sem ninguém não aparece, e quem a pediu cai na primeira que tem
 * algo. Total `null` é leitura que falhou, não lista vazia: a aba fica.
 */
export function abasDaEntrada(pedida: AbaDaBusca, totais: Record<AbaDaBusca, number | null>): { abas: AbaDaBusca[]; ativa: AbaDaBusca } {
  const abas = ABAS_DA_BUSCA.filter((a) => totais[a] !== 0);
  return { abas, ativa: abas.includes(pedida) ? pedida : abas[0] ?? pedida };
}
/** `/consultorias` sozinho é link antigo (a lista de lojas) e leva à aba Loja. */
export const CAMINHO_DAS_LOJAS = `${CAMINHO_DA_BUSCA}?aba=loja` as const;
export const CAMINHO_DAS_CONSULTORIAS = `${CAMINHO_DA_BUSCA}?aba=consultorias` as const;
export const caminhoDaConsultoria = (codigo: string): `/consultorias/${string}` => `/consultorias/${codigo}`;
export const linkDaConsultoria = (codigo: string, origem: string = ORIGEM_PUBLICA_DO_APP): string =>
  `${origem.replace(/\/+$/, '')}${caminhoDaConsultoria(codigo)}`;

export const contagemDeConsultorias = (mostradas: number, total: number): string =>
  mostradas < total ? `${mostradas} de ${plural(total, 'consultoria', 'consultorias')}` : plural(mostradas, 'consultoria', 'consultorias');

/** Chave da plataforma desligada (503): não é falha, o recurso só não existe agora. */
export const recursoDesligado = (codigo: string | null): boolean => codigo === 'MARKETPLACE_INDISPONIVEL' || codigo === 'VITRINE_INDISPONIVEL';
export const TEXTO_DO_DESLIGADO = { titulo: 'Página da consultoria desligada', texto: 'Este recurso não está ativo no momento.' } as const;

// ---- Números da página ----

/** A API manda o piso da dezena: de 10 em diante é "120+". */
export const alunosDaPagina = (alunos: number | null): string | null =>
  !alunos ? null : alunos >= 10 ? `${alunos}+ alunos` : plural(alunos, 'aluno', 'alunos');

export const notaParaTela = (media: number): string => media.toFixed(1).replace('.', ',');
export const contagemDeAvaliacoes = (total: number): string => plural(total, 'avaliação', 'avaliações');
export const notaEmTexto = (n: { media: number; total: number }): string => `Nota ${notaParaTela(n.media)} de 5, ${contagemDeAvaliacoes(n.total)}`;

/** De 5 a 1; `porNota` já vem nessa ordem. */
export const barrasDasNotas = (r: ResumoDasNotas) =>
  [5, 4, 3, 2, 1].map((nota, i) => ({ nota, quantas: r.porNota[i] ?? 0, texto: `${plural(nota, 'estrela', 'estrelas')}: ${r.porNota[i] ?? 0} de ${r.total}` }));

const mesesEmTexto = (meses: number): string => {
  const anos = Math.floor(meses / 12);
  const resto = meses % 12;
  return [anos ? plural(anos, 'ano', 'anos') : null, resto ? plural(resto, 'mês', 'meses') : null].filter(Boolean).join(' e ');
};

export const tempoDeAluno = (meses: number | null): string | null =>
  meses === null ? null : meses < 1 ? 'Aluno há menos de 1 mês' : `Aluno há ${mesesEmTexto(meses)}`;

/** Até 89 dias, em dias; depois em meses cheios, com 5 dias de folga (90 dias são 3 meses), sem arredondar para cima. */
export const intervaloEmTexto = (dias: number): string =>
  dias < 90 ? plural(dias, 'dia', 'dias') : mesesEmTexto(Math.floor((dias + 5) / 30.4375));
export const depoisDe = (dias: number): string => `Depois de ${intervaloEmTexto(dias)}`;

// ---- Seções ----

export const SECOES: { valor: SecaoDaPagina; rotulo: string }[] = [
  { valor: 'RESULTADOS', rotulo: 'Antes e depois' },
  { valor: 'AVALIACOES', rotulo: 'Avaliações' },
  { valor: 'EQUIPE', rotulo: 'Equipe' },
];
export const rotuloDaSecao = (secao: SecaoDaPagina): string => SECOES.find((s) => s.valor === secao)?.rotulo ?? secao;

/** Na ordem da consultoria; seção sem conteúdo não aparece. */
export function secoesVisiveis(p: PaginaDaConsultoria): SecaoDaPagina[] {
  const tem: Record<SecaoDaPagina, boolean> = {
    RESULTADOS: p.resultados.length > 0,
    AVALIACOES: !!p.notas && p.notas.total > 0,
    EQUIPE: p.equipe.length > 0,
  };
  return p.secoes.filter((s) => tem[s]);
}

/** Troca de lugar com o vizinho; na ponta, devolve a mesma lista. */
export function moverNaLista<T>(lista: readonly T[], de: number, sentido: -1 | 1): T[] {
  const para = de + sentido;
  const nova = [...lista];
  if (de < 0 || de >= nova.length || para < 0 || para >= nova.length) return nova;
  [nova[de], nova[para]] = [nova[para], nova[de]];
  return nova;
}

// ---- Avaliação do aluno ----

export const LETRAS_DA_AVALIACAO = 600;

export interface RascunhoDaAvaliacao { nota: number | null; texto: string; publicar: boolean; exibicao: Exibicao }

/**
 * Nada vem ligado: quem nunca avaliou começa sem publicar e anônimo. Menor de idade, ou sem data de nascimento, só aparece anônimo,
 * mesmo que a avaliação guardada tenha nome.
 */
export const rascunhoDaAvaliacao = (d: Pick<AvaliacaoDoAluno, 'avaliacao' | 'podeAutorizarFotos'>): RascunhoDaAvaliacao => ({
  nota: d.avaliacao?.nota ?? null,
  texto: d.avaliacao?.texto ?? '',
  publicar: d.avaliacao?.publicar ?? false,
  exibicao: d.podeAutorizarFotos ? d.avaliacao?.exibicao ?? 'ANONIMO' : 'ANONIMO',
});

/** Como aparecer, com a prévia do nome. Só anônimo = sem escolha a fazer. */
export const opcoesDeExibicao = (d: Pick<AvaliacaoDoAluno, 'nomeCurto' | 'iniciais' | 'podeAutorizarFotos'>): { valor: Exibicao; rotulo: string }[] =>
  d.podeAutorizarFotos
    ? [{ valor: 'NOME', rotulo: d.nomeCurto }, { valor: 'INICIAIS', rotulo: d.iniciais }, { valor: 'ANONIMO', rotulo: 'Anônimo' }]
    : [{ valor: 'ANONIMO', rotulo: 'Anônimo' }];

export const avaliacaoMudou = (r: RascunhoDaAvaliacao, d: AvaliacaoDoAluno): boolean =>
  !d.avaliacao || r.nota !== d.avaliacao.nota || r.texto.trim() !== (d.avaliacao.texto ?? '') || r.publicar !== d.avaliacao.publicar
  || r.exibicao !== d.avaliacao.exibicao;

// ---- Edição pela equipe ----

export const LIMITES_DA_PAGINA = { apresentacao: 600, especialidades: 200, cidade: 80 } as const;
export const ANO_MINIMO = 1950;

export interface RascunhoDaPagina extends Omit<PaginaDaEquipeCorpo, 'atendeDesde' | 'versao'> { atendeDesde: string }

export const rascunhoDaPagina = (p: PaginaDaEquipe): RascunhoDaPagina => ({
  apresentacao: p.apresentacao ?? '',
  especialidades: p.especialidades ?? '',
  atendeOnline: p.atendeOnline,
  atendePresencial: p.atendePresencial,
  cidade: p.cidade ?? '',
  uf: p.uf,
  atendeDesde: p.atendeDesde ? String(p.atendeDesde) : '',
  mostrarAlunos: p.mostrarAlunos,
  mostrarPreco: p.mostrarPreco,
  secoes: p.secoes,
});

export const corpoDaPagina = (r: RascunhoDaPagina, versao: number | null): PaginaDaEquipeCorpo => ({
  ...r, atendeDesde: r.atendeDesde ? Number(r.atendeDesde) : null, versao: versao ?? undefined,
});

export const paginaMudou = (r: RascunhoDaPagina, gravada: PaginaDaEquipe): boolean =>
  JSON.stringify(r) !== JSON.stringify(rascunhoDaPagina(gravada));

export function erroDoAno(ano: string, esteAno: number): string | null {
  if (!ano) return null;
  const n = Number(ano);
  return /^\d{4}$/.test(ano) && n >= ANO_MINIMO && n <= esteAno ? null : `Informe um ano de ${ANO_MINIMO} a ${esteAno}.`;
}

/** O que falta no que está gravado para publicar (a API confere de novo): nulo = pode. */
export function faltaParaPublicarPagina(p: PaginaDaEquipe): string | null {
  if (p.versao === null) return 'Salve a página antes de publicar.';
  if (!p.atendeOnline && !p.atendePresencial) return 'Marque atendimento online, presencial ou os dois e salve.';
  if (p.atendePresencial && (!p.cidade || !p.uf)) return 'Informe a cidade e o estado do atendimento presencial e salve.';
  return null;
}

/** As escolhidas primeiro, na ordem em que a API as mandou; é a ordem que volta para ela. */
export const escolhidasPrimeiro = (lista: readonly AvaliacaoDaEquipe[]) => ({
  escolhidas: lista.filter((a) => a.escolhida),
  outras: lista.filter((a) => !a.escolhida),
});

// ---- Antes e depois ----

/** O quadro de cada metade no arquivo (1080 x 720 com um vão de 4): a prévia usa a mesma conta do servidor. */
export const ARQUIVO_DO_RESULTADO = { largura: 1080, altura: 720, vao: 4 } as const;
export const METADE_DO_RESULTADO = { largura: 538, altura: 720 } as const;
export const RESULTADOS_NO_MAXIMO = 30;

/**
 * O par da pose (fotos já na ordem das datas), sempre com o antes mais antigo que o depois: sem escolha, ou com uma que não serve, a
 * primeira e a última data. Nulo = só há fotos de uma data.
 */
export function parDeFotos(fotos: readonly FotoDaLinha[], antesId?: string, depoisId?: string) {
  const primeira = fotos[0];
  const ultima = fotos[fotos.length - 1];
  if (!primeira || primeira.data === ultima.data) return null;
  const pedidas = [fotos.find((f) => f.fotoId === antesId) ?? primeira, fotos.find((f) => f.fotoId === depoisId) ?? ultima];
  const [antes, depois] = pedidas[0].data < pedidas[1].data ? pedidas : [primeira, ultima];
  return { antes, depois, paraAntes: fotos.filter((f) => f.data < depois.data), paraDepois: fotos.filter((f) => f.data > antes.data) };
}
