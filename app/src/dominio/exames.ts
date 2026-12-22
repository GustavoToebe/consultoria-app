import type { Exame, ExameEntrada, LeituraProposta, MarcadorDoExame, SerieDoMarcador } from '../api/exames';
import { dataDaTela, dataParaTela } from './formatos';
import { novoUid } from './uid';

/**
 * Exames de sangue (plano `exames-de-sangue-21-12.md`). O app só ORGANIZA e mostra o que o laudo traz: nenhuma regra aqui
 * (nem em tela alguma) escreve "alto", "baixo" ou "normal", compara com faixa ou recomenda algo. "Fora da faixa" só aparece
 * quando o próprio laudo marcou (`foraDaFaixaNoLaudo`, vindo da API ou da pessoa que conferiu). Tudo é dado de saúde.
 */

/** Os mesmos tetos da API (`ExameDtos`, `RegrasDoExame`). */
export const LIMITES_DO_EXAME = {
  marcadores: 80, nome: 120, valor: 40, unidade: 30, faixa: 80, laboratorio: 120,
  /** O original (PDF ou JPEG): a API recusa mais de 10 MiB (`RegrasDoExame.ARQUIVO_BYTES_MAXIMO`); o multipart tem folga para o envelope. */
  arquivoBytes: 10 * 1024 * 1024,
  /** Menor data aceita (a mesma da API). */
  dataMinima: '1990-01-01',
} as const;

export const TEXTO_FORA_DA_FAIXA = 'Fora da faixa no laudo';

export const SELO_DE_PRIVACIDADE = 'Dado de saúde';
export const DICA_DA_PRIVACIDADE_DOS_EXAMES = 'Só o aluno e quem tem acesso a dados sensíveis e a exames veem.';

export interface LinhaDoRascunho {
  /** Chave só da tela (a API dá o id do marcador; aqui a linha ainda pode nem existir). */
  chave: string;
  nome: string;
  valor: string;
  unidade: string;
  faixa: string;
  foraDaFaixa: boolean;
}

/** O formulário do exame: a data como a pessoa digita (DD/MM/AAAA). */
export interface RascunhoDoExame {
  data: string;
  laboratorio: string;
  linhas: LinhaDoRascunho[];
}

export const linhaVazia = (): LinhaDoRascunho => ({ chave: novoUid(), nome: '', valor: '', unidade: '', faixa: '', foraDaFaixa: false });

export const rascunhoVazio = (hojeTela: string): RascunhoDoExame => ({ data: hojeTela, laboratorio: '', linhas: [] });

const linhaDoMarcador = (m: MarcadorDoExame): LinhaDoRascunho => ({
  chave: m.id, nome: m.nome, valor: m.valor, unidade: m.unidade ?? '', faixa: m.faixaDoLaudo ?? '', foraDaFaixa: m.foraDaFaixaNoLaudo,
});

/** A edição abre com o que está gravado. */
export const rascunhoDoExame = (e: Exame): RascunhoDoExame => ({
  data: dataParaTela(e.dataColeta), laboratorio: e.laboratorio ?? '', linhas: e.marcadores.map(linhaDoMarcador),
});

/**
 * A conferência da leitura por IA: a proposta substitui as linhas (a IA leu o laudo inteiro) e só preenche data e laboratório
 * que a pessoa ainda não digitou (nunca apaga o que já está escrito). Nada foi gravado até a pessoa salvar.
 */
export function rascunhoDaProposta(atual: RascunhoDoExame, proposta: LeituraProposta): RascunhoDoExame {
  return {
    data: proposta.dataColeta ? dataParaTela(proposta.dataColeta) : atual.data,
    laboratorio: atual.laboratorio.trim() ? atual.laboratorio : proposta.laboratorio ?? '',
    linhas: proposta.marcadores.map((m) => ({
      chave: novoUid(), nome: m.nome, valor: m.valor, unidade: m.unidade ?? '', faixa: m.faixaDoLaudo ?? '', foraDaFaixa: m.foraDaFaixaNoLaudo,
    })),
  };
}

/** Linha sem nada digitado: some ao salvar (a que a pessoa adicionou e deixou em branco). */
const emBranco = (l: LinhaDoRascunho): boolean => !l.nome.trim() && !l.valor.trim() && !l.unidade.trim() && !l.faixa.trim();

export interface ErroDaLinha { nome?: string; valor?: string }

export interface AnaliseDoRascunho {
  /** O corpo da API, ou `null` enquanto houver erro. */
  corpo: ExameEntrada | null;
  erroDaData: string | null;
  erroDasLinhas: Record<string, ErroDaLinha>;
  /** O que falta, para a dica do botão Salvar desabilitado. */
  motivo: string | null;
}

/** Confere o formulário e monta o corpo. `hojeIsoBrasilia`: a data de hoje (ISO) para recusar coleta no futuro. */
export function analisarRascunho(r: RascunhoDoExame, hojeIsoBrasilia: string): AnaliseDoRascunho {
  const iso = dataDaTela(r.data);
  let erroDaData: string | null = null;
  if (iso === null) erroDaData = 'Informe a data da coleta.';
  else if (iso === undefined) erroDaData = 'Data inválida.';
  else if (iso > hojeIsoBrasilia) erroDaData = 'A data da coleta não pode ser no futuro.';
  else if (iso < LIMITES_DO_EXAME.dataMinima) erroDaData = 'Informe uma data a partir de 1990.';

  const preenchidas = r.linhas.filter((l) => !emBranco(l));
  const erroDasLinhas: Record<string, ErroDaLinha> = {};
  for (const l of preenchidas) {
    const erro: ErroDaLinha = {};
    if (!l.nome.trim()) erro.nome = 'Informe o nome do marcador.';
    if (!l.valor.trim()) erro.valor = 'Informe o valor como está no laudo.';
    if (erro.nome || erro.valor) erroDasLinhas[l.chave] = erro;
  }
  const excesso = preenchidas.length > LIMITES_DO_EXAME.marcadores;
  const motivo = erroDaData ?? (Object.keys(erroDasLinhas).length > 0 ? 'Complete o nome e o valor de cada marcador.' : excesso ? `Use até ${LIMITES_DO_EXAME.marcadores} marcadores por exame.` : null);
  if (motivo || !iso) return { corpo: null, erroDaData, erroDasLinhas, motivo };
  const corpo: ExameEntrada = {
    dataColeta: iso,
    laboratorio: r.laboratorio.trim() || null,
    marcadores: preenchidas.map((l) => ({
      nome: l.nome.trim(), valor: l.valor.trim(), unidade: l.unidade.trim() || null, faixaDoLaudo: l.faixa.trim() || null, foraDaFaixaNoLaudo: l.foraDaFaixa,
    })),
  };
  return { corpo, erroDaData: null, erroDasLinhas, motivo: null };
}

/** O formulário mudou em relação ao que abriu (para o "Sair sem salvar?"). */
export function rascunhoAlterado(aberto: RascunhoDoExame, atual: RascunhoDoExame): boolean {
  const trecho = (r: RascunhoDoExame) => JSON.stringify([r.data, r.laboratorio, r.linhas.filter((l) => !emBranco(l)).map((l) => [l.nome, l.valor, l.unidade, l.faixa, l.foraDaFaixa])]);
  return trecho(aberto) !== trecho(atual);
}

export type TipoDeSeloDoExame = 'atencao' | 'sucesso';

/**
 * A situação do exame na tela. Para a equipe, "Enviado pelo aluno" é pendência de decisão (âmbar) e "Conferido" é situação
 * resolvida (verde); o aluno vê as mesmas duas palavras, com a explicação na dica.
 */
export function seloDoExame(e: Pick<Exame, 'situacao'>): { texto: string; tipo: TipoDeSeloDoExame } {
  return e.situacao === 'CONFERIDO' ? { texto: 'Conferido', tipo: 'sucesso' } : { texto: 'Enviado pelo aluno', tipo: 'atencao' };
}

/** A equipe altera sempre; o aluno só enquanto ninguém conferiu (a API devolve 409 depois). */
export const podeAlterarOExame = (e: Pick<Exame, 'situacao'>, daEquipe: boolean): boolean => daEquipe || e.situacao !== 'CONFERIDO';

/** A equipe confere o que veio do aluno e ainda não foi conferido. */
export const podeConferirOExame = (e: Pick<Exame, 'situacao'>, daEquipe: boolean): boolean => daEquipe && e.situacao !== 'CONFERIDO';

/** "92 mg/dL": o texto do laudo e a unidade, sem conta. */
export const textoDoResultado = (m: Pick<MarcadorDoExame, 'valor' | 'unidade'>): string => (m.unidade ? `${m.valor} ${m.unidade}` : m.valor);

/** "Faixa do laudo: 70 a 99", só a que o laudo traz; sem ela, `null` (nunca "—" inventando referência). */
export const textoDaFaixa = (m: Pick<MarcadorDoExame, 'faixaDoLaudo'>): string | null => (m.faixaDoLaudo ? `Faixa do laudo: ${m.faixaDoLaudo}` : null);

/** "Fora da faixa no laudo" só quando o laudo marcou; nunca calculado aqui. */
export const avisoDaFaixa = (m: Pick<MarcadorDoExame, 'foraDaFaixaNoLaudo'>): string | null => (m.foraDaFaixaNoLaudo ? TEXTO_FORA_DA_FAIXA : null);

export const tituloDoExame = (e: Pick<Exame, 'dataColeta' | 'laboratorio'>): string =>
  e.laboratorio ? `${dataParaTela(e.dataColeta)} · ${e.laboratorio}` : dataParaTela(e.dataColeta);

/** "2 marcadores"; sem nenhum (só o arquivo, a conferir depois), "Sem valores cadastrados". */
export const contagemDeMarcadores = (e: Pick<Exame, 'marcadores'>): string =>
  e.marcadores.length === 0 ? 'Sem valores cadastrados' : e.marcadores.length === 1 ? '1 marcador' : `${e.marcadores.length} marcadores`;

export const rotuloDoArquivo = (e: Pick<Exame, 'arquivoTipo'>): string => (e.arquivoTipo === 'PDF' ? 'PDF' : 'Foto');

export const nomeDoArquivoBaixado = (tipo: 'PDF' | 'JPEG' | null): string => (tipo === 'JPEG' ? 'exame.jpg' : 'exame.pdf');

/** Só os pontos com número (o gráfico nunca interpola nem inventa); `semNumero` conta os que ficam só na lista. */
export function pontosDoGrafico(serie: SerieDoMarcador): { pontos: { rotulo: string; valor: number; data: string }[]; semNumero: number } {
  const pontos = serie.pontos
    .filter((p) => p.valorNumerico !== null)
    .map((p) => ({ rotulo: dataParaTela(p.dataColeta), valor: p.valorNumerico as number, data: p.dataColeta }));
  return { pontos, semNumero: serie.pontos.length - pontos.length };
}

/** A unidade do marcador na série: a do ponto mais novo que a tem (o gráfico mostra uma só). */
export function unidadeDaSerie(serie: SerieDoMarcador): string {
  for (let i = serie.pontos.length - 1; i >= 0; i--) if (serie.pontos[i].unidade) return serie.pontos[i].unidade as string;
  return '';
}

/** A série com mais datas primeiro (a que a pessoa quer acompanhar); empate, ordem alfabética do nome. */
export const seriesNaOrdem = (series: readonly SerieDoMarcador[]): SerieDoMarcador[] =>
  [...series].sort((a, b) => b.pontos.length - a.pontos.length || a.nome.localeCompare(b.nome, 'pt-BR'));

/** Um marcador só tem gráfico quando há 2 datas ou mais com número (uma data é só um valor). */
export const serieTemGrafico = (serie: SerieDoMarcador): boolean => pontosDoGrafico(serie).pontos.length >= 2;

/** Texto fixo do aviso do exame para quem lê o histórico: o app não interpreta. */
export const AVISO_NAO_INTERPRETA = 'O app só organiza o que o laudo traz: não interpreta os valores nem recomenda nada. Converse com o profissional de saúde.';

/** Como funciona (equipe e aluno), uma ideia por item. */
export const COMO_FUNCIONA_DOS_EXAMES = [
  'Envie o PDF ou uma foto do laudo e, se quiser, digite os valores como estão impressos.',
  'O aluno corrige o que enviou até a equipe conferir; depois de conferido, só a equipe altera.',
  'A "Faixa do laudo" e o aviso "Fora da faixa no laudo" aparecem só quando o próprio laudo traz.',
  AVISO_NAO_INTERPRETA,
] as const;

/**
 * Antes de ler com IA: o que a pessoa precisa saber (a leitura só roda com as chaves de envio ao provedor ligadas; o aviso é
 * a ciência do envio, que a API também registra na auditoria sem valor).
 */
export const AVISOS_DA_LEITURA_POR_IA = [
  'O arquivo do laudo é enviado ao provedor de inteligência artificial da plataforma para ler os valores.',
  'A leitura é só uma proposta: nada é salvo até você conferir cada linha com o laudo.',
  'Valores que o provedor não conseguir ler ficam em branco: o app nunca inventa um número.',
] as const;

export const MENSAGEM_DO_PDF_GRANDE = 'O arquivo passa de 10 MB. Envie um PDF menor ou uma foto do laudo.';
/** A foto já foi reduzida e ainda assim não coube. */
export const MENSAGEM_DA_FOTO_GRANDE = 'O arquivo passa de 10 MB mesmo depois de reduzido. Escolha outro.';
export const MENSAGEM_DO_ARQUIVO_NAO_PDF = 'Escolha um arquivo PDF.';

/**
 * O PDF escolhido, antes de enviar: o tamanho (a API recusa mais de 10 MiB) e os primeiros bytes `%PDF-` (a API confere de novo
 * pela assinatura, nunca pelo nome). `null` = pode enviar. `tamanho` desconhecido não trava: a API decide.
 */
export function erroDoPdfDoExame({ tamanho, inicio }: { tamanho: number | null; inicio: Uint8Array | null }): string | null {
  if (tamanho !== null && tamanho > LIMITES_DO_EXAME.arquivoBytes) return MENSAGEM_DO_PDF_GRANDE;
  if (inicio && !(inicio.length >= 5 && String.fromCharCode(...inicio.subarray(0, 5)) === '%PDF-')) return MENSAGEM_DO_ARQUIVO_NAO_PDF;
  return null;
}
