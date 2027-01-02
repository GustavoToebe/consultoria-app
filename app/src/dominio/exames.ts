import type { ArquivoGravado, ColetaLida, Exame, ExameEntrada, MarcadorDoExame, PontoDoMarcador, SerieDoMarcador, SugestoesDoExame } from '../api/exames';
import { dataCurta, dataDaTela, dataParaTela } from './formatos';
import { formatoPelaAssinatura } from './fotosAtualizacao';
import { semAcento } from './telas';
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
  /** Arquivos num mesmo exame (`RegrasDoExame.ARQUIVOS_POR_EXAME`). */
  arquivos: 10,
  /** A leitura leva os arquivos juntos: a API recusa mais de 20 MiB somados (`RegrasDoExame.LEITURA_BYTES_MAXIMO`). */
  leituraBytes: 20 * 1024 * 1024,
  /** Menor data aceita (a mesma da API). */
  dataMinima: '1990-01-01',
} as const;

/** Por que os arquivos escolhidos não podem ser lidos juntos, antes de enviar; `null` quando cabem. */
export const erroDoTamanhoDaLeitura = (arquivos: readonly { tamanho: number | null }[]): string | null =>
  arquivos.reduce((soma, a) => soma + (a.tamanho ?? 0), 0) > LIMITES_DO_EXAME.leituraBytes
    ? 'Os arquivos passam de 20 MB somados, o limite da leitura. Remova algum ou preencha os valores à mão.'
    : null;

export const TEXTO_FORA_DA_FAIXA = 'Fora da faixa no laudo';

export const SELO_DE_PRIVACIDADE = 'Dado de saúde';
export const DICA_DA_PRIVACIDADE_DOS_EXAMES = 'Só o aluno e quem tem acesso a dados sensíveis e a exames veem.';

/** O ⓘ da folha do exame: quem vê, onde fica guardado e se o aluno vê (as regras reais do acesso e do armazenamento). */
export const PRIVACIDADE_DO_EXAME = {
  equipe: [
    'Na equipe, só vê quem tem as permissões de exames de sangue e de dados sensíveis.',
    'O laudo fica num armazenamento privado e só abre pelo app, com login. Nada fica guardado neste aparelho.',
    'O aluno vê este exame em Conta › Meus exames.',
  ],
  aluno: [
    'Na equipe que cuida de você, só vê quem tem as permissões de exames de sangue e de dados sensíveis.',
    'O laudo fica num armazenamento privado e só abre pelo app, com login. Nada fica guardado neste aparelho.',
    'Você vê este exame aqui, em Conta › Meus exames.',
  ],
} as const;

export const AVISO_DOS_VALORES = 'Digite como está no laudo. O app não interpreta os valores.';
export const DICA_DA_DATA_DA_COLETA = 'A data da coleta, não a do resultado.';

/** Atalhos de "Adicionar vários" (22/12, aprovados pelo Gustavo): só o nome entra na linha; valor, unidade e referência vêm do laudo. */
export const GRUPOS_DE_MARCADORES = [
  { nome: 'Hemograma', marcadores: ['Hemácias', 'Hemoglobina', 'Hematócrito', 'VCM', 'HCM', 'CHCM', 'RDW', 'Leucócitos', 'Neutrófilos', 'Linfócitos', 'Monócitos', 'Eosinófilos', 'Basófilos', 'Plaquetas'] },
  { nome: 'Lipídios', marcadores: ['Colesterol total', 'HDL', 'LDL', 'VLDL', 'Não-HDL', 'Triglicerídeos'] },
  { nome: 'Fígado', marcadores: ['AST (TGO)', 'ALT (TGP)', 'Gama GT', 'Fosfatase alcalina', 'Bilirrubina total', 'Bilirrubina direta', 'Bilirrubina indireta', 'Albumina'] },
  { nome: 'Rins', marcadores: ['Ureia', 'Creatinina', 'Filtração glomerular estimada', 'Ácido úrico', 'Sódio', 'Potássio'] },
  { nome: 'Tireoide', marcadores: ['TSH', 'T4 livre', 'T4 total', 'T3 livre', 'T3 total', 'Anti-TPO'] },
  { nome: 'Hormônios', marcadores: ['Testosterona total', 'Testosterona livre', 'SHBG', 'Estradiol', 'Progesterona', 'LH', 'FSH', 'Prolactina', 'Cortisol', 'DHEA-S', 'Insulina'] },
] as const;

/** Compara nomes, unidades e laboratórios sem diferença de caixa, acento ou espaço. */
const chaveDoNome = (texto: string): string => semAcento(texto).replace(/\s+/g, ' ');

export interface LinhaDoRascunho {
  /** Chave só da tela (a API dá o id do marcador; aqui a linha ainda pode nem existir). */
  chave: string;
  nome: string;
  valor: string;
  unidade: string;
  faixa: string;
  foraDaFaixa: boolean;
  /** A IA trouxe este valor e o texto do laudo não o mostra; some quando a pessoa mexe no valor. */
  conferirNoLaudo?: boolean;
}

/** O formulário do exame: a data como a pessoa digita (DD/MM/AAAA). */
export interface RascunhoDoExame {
  data: string;
  laboratorio: string;
  linhas: LinhaDoRascunho[];
}

export const linhaVazia = (): LinhaDoRascunho => ({ chave: novoUid(), nome: '', valor: '', unidade: '', faixa: '', foraDaFaixa: false });

/** A data nasce vazia: a de hoje pronta fazia salvar a data do lançamento como se fosse a da coleta. */
export const rascunhoVazio = (): RascunhoDoExame => ({ data: '', laboratorio: '', linhas: [] });

const linhaDoMarcador = (m: MarcadorDoExame): LinhaDoRascunho => ({
  chave: m.id, nome: m.nome, valor: m.valor, unidade: m.unidade ?? '', faixa: m.faixaDoLaudo ?? '', foraDaFaixa: m.foraDaFaixaNoLaudo,
});

/** A edição abre com o que está gravado. */
export const rascunhoDoExame = (e: Exame): RascunhoDoExame => ({
  data: dataParaTela(e.dataColeta), laboratorio: e.laboratorio ?? '', linhas: e.marcadores.map(linhaDoMarcador),
});

/**
 * A conferência da leitura: as linhas da coleta escolhida entram no formulário (o que a pessoa já tinha e a leitura não trouxe
 * continua, depois delas); data e laboratório só preenchem o que ainda não foi digitado. Nada foi gravado até a pessoa salvar.
 */
export function rascunhoDaProposta(atual: RascunhoDoExame, coleta: ColetaLida): RascunhoDoExame {
  const lidos = new Set(coleta.marcadores.map((m) => chaveDoNome(m.nome)));
  return {
    data: atual.data.trim() || !coleta.dataColeta ? atual.data : dataParaTela(coleta.dataColeta),
    laboratorio: atual.laboratorio.trim() ? atual.laboratorio : coleta.laboratorio ?? '',
    linhas: coleta.marcadores.map((m) => ({
      chave: novoUid(), nome: m.nome, valor: m.valor, unidade: m.unidade ?? '', faixa: m.faixaDoLaudo ?? '', foraDaFaixa: m.foraDaFaixaNoLaudo,
      ...(m.conferirNoLaudo ? { conferirNoLaudo: true } : null),
    })).concat(atual.linhas.filter((l) => l.valor.trim() && !lidos.has(chaveDoNome(l.nome)))),
  };
}

/** A data do laudo quando a pessoa já tinha digitado outra: a tela mostra as duas e ela escolhe. */
export function outraDataNoLaudo(atual: RascunhoDoExame, coleta: ColetaLida): string | null {
  const digitada = dataDaTela(atual.data);
  return digitada && coleta.dataColeta && coleta.dataColeta !== digitada ? dataParaTela(coleta.dataColeta) : null;
}

/** A coleta na lista de escolha: "12/03/2026 · 14 valores". */
export const rotuloDaColeta = (c: ColetaLida): string =>
  `${c.dataColeta ? dataParaTela(c.dataColeta) : 'Sem data'} · ${c.marcadores.length === 1 ? '1 valor' : `${c.marcadores.length} valores`}`;

export const AVISOS_DA_PROPOSTA = {
  IA_DESLIGADA: 'Só o que o sistema reconheceu foi preenchido. Confira se falta algum valor.',
  IA_SEM_ACEITE: 'Só o que o sistema reconheceu foi preenchido: a inteligência artificial só lê depois que o aviso de privacidade é aceito no app do aluno. Confira se falta algum valor.',
  IA_DESLIGADA_NA_FICHA: 'Só o que o sistema reconheceu foi preenchido: a inteligência artificial está desligada para os dados de saúde deste aluno. Confira se falta algum valor.',
  IA_FALHOU: 'A inteligência artificial não respondeu: só o que o sistema reconheceu foi preenchido. Confira se falta algum valor.',
  CREDITOS_IA_ESGOTADOS: 'Os créditos de IA acabaram: só o que o sistema reconheceu foi preenchido. Confira se falta algum valor.',
} as const;
export const NADA_LIDO_NO_LAUDO = 'Nenhum valor foi reconhecido no laudo. Digite os valores.';
export const TEXTO_CONFIRA_NO_LAUDO = 'Confira no laudo';

/** Linha sem nada digitado: some ao salvar (a que a pessoa adicionou e deixou em branco). */
const emBranco = (l: LinhaDoRascunho): boolean => !l.nome.trim() && !l.valor.trim() && !l.unidade.trim() && !l.faixa.trim();

export interface AnaliseDoRascunho {
  /** O corpo da API, ou `null` enquanto houver erro. */
  corpo: ExameEntrada | null;
  erroDaData: string | null;
  /** Linha com valor e sem nome: a mensagem do campo do nome. */
  erroDasLinhas: Record<string, string>;
  /** Linhas com nome e sem valor: não são salvas (a tela avisa quantas). */
  semValor: number;
  /** O que falta, para a dica do botão Salvar desabilitado. */
  motivo: string | null;
}

/**
 * Confere o formulário e monta o corpo. O mínimo é a data da coleta e o laudo (`arquivos`: os que o exame terá ao salvar) ou um
 * valor. Linha sem valor é descartada (o grupo inteiro entra na tabela e nem tudo vem no laudo). `hojeIsoBrasilia`: a data de
 * hoje (ISO) para recusar coleta no futuro. Data vazia ou pela metade não é erro no campo, só o motivo do Salvar.
 */
export function analisarRascunho(r: RascunhoDoExame, hojeIsoBrasilia: string, { arquivos, arquivoHabilitado }: { arquivos: number; arquivoHabilitado: boolean }): AnaliseDoRascunho {
  const iso = dataDaTela(r.data);
  let erroDaData: string | null = null;
  if (iso === undefined) erroDaData = r.data.length >= 10 ? 'Data inválida.' : null;
  else if (iso !== null && iso > hojeIsoBrasilia) erroDaData = 'A data da coleta não pode ser no futuro.';
  else if (iso !== null && iso < LIMITES_DO_EXAME.dataMinima) erroDaData = 'Informe uma data a partir de 1990.';

  const comValor = r.linhas.filter((l) => l.valor.trim());
  const semValor = r.linhas.filter((l) => l.nome.trim() && !l.valor.trim()).length;
  const erroDasLinhas: Record<string, string> = {};
  for (const l of comValor) if (!l.nome.trim()) erroDasLinhas[l.chave] = 'Informe o nome do marcador.';
  const motivo = erroDaData
    ?? (!iso ? 'Falta: data da coleta'
      : Object.keys(erroDasLinhas).length > 0 ? 'Informe o nome de cada marcador com valor'
        : comValor.length === 0 && arquivos === 0 ? (arquivoHabilitado ? 'Anexe o laudo ou digite um valor' : 'Digite um valor')
          : comValor.length > LIMITES_DO_EXAME.marcadores ? `Use até ${LIMITES_DO_EXAME.marcadores} marcadores por exame.` : null);
  if (motivo || !iso) return { corpo: null, erroDaData, erroDasLinhas, semValor, motivo };
  const corpo: ExameEntrada = {
    dataColeta: iso,
    laboratorio: r.laboratorio.trim() || null,
    marcadores: comValor.map((l) => ({
      nome: l.nome.trim(), valor: l.valor.trim(), unidade: l.unidade.trim() || null, faixaDoLaudo: l.faixa.trim() || null, foraDaFaixaNoLaudo: l.foraDaFaixa,
    })),
  };
  return { corpo, erroDaData: null, erroDasLinhas, semValor, motivo: null };
}

export interface MarcadorConhecido { nome: string; unidade: string | null }

/** Os marcadores para a busca: os do próprio aluno (com a unidade mais recente dele), os da consultoria e os nomes dos grupos, sem repetir. */
export function marcadoresConhecidos(series: readonly SerieDoMarcador[], sugestoes: SugestoesDoExame | undefined): MarcadorConhecido[] {
  const todos: MarcadorConhecido[] = [
    ...series.map((s) => ({ nome: s.nome, unidade: unidadeDaSerie(s) || null })),
    ...(sugestoes?.marcadores ?? []),
    ...GRUPOS_DE_MARCADORES.flatMap((g) => g.marcadores.map((nome) => ({ nome, unidade: null }))),
  ];
  return semRepetir(todos, (m) => m.nome);
}

/** Os laboratórios para a sugestão: os dos exames do aluno e os da consultoria, sem repetir. */
export const laboratoriosConhecidos = (exames: readonly Pick<Exame, 'laboratorio'>[], sugestoes: SugestoesDoExame | undefined): string[] =>
  semRepetir([...exames.flatMap((e) => (e.laboratorio ? [e.laboratorio] : [])), ...(sugestoes?.laboratorios ?? [])], (l) => l);

function semRepetir<T>(itens: readonly T[], nome: (item: T) => string): T[] {
  const vistos = new Set<string>();
  return itens.filter((item) => {
    const chave = chaveDoNome(nome(item));
    if (vistos.has(chave)) return false;
    vistos.add(chave);
    return true;
  });
}

export const marcadorPeloNome = (conhecidos: readonly MarcadorConhecido[], nome: string): MarcadorConhecido | undefined =>
  nome.trim() ? conhecidos.find((m) => chaveDoNome(m.nome) === chaveDoNome(nome)) : undefined;

const MAXIMO_DE_SUGESTOES = 8;

/** As sugestões do que foi digitado: a de nome `igual`, as que começam pelo texto e as que o contêm, nesta ordem. */
export function sugestoesPara(texto: string, nomes: readonly string[]): { opcoes: string[]; igual: string | undefined } {
  const busca = chaveDoNome(texto);
  if (!busca) return { opcoes: nomes.slice(0, MAXIMO_DE_SUGESTOES), igual: undefined };
  const peso = (n: string) => { const c = chaveDoNome(n); return c === busca ? 0 : c.startsWith(busca) ? 1 : c.includes(busca) ? 2 : 3; };
  const opcoes = [0, 1, 2].flatMap((p) => nomes.filter((n) => peso(n) === p)).slice(0, MAXIMO_DE_SUGESTOES);
  return { opcoes, igual: nomes.find((n) => peso(n) === 0) };
}

/**
 * Junta vários marcadores à tabela (grupo ou os do último exame), com o valor vazio: pula os que já estão nela, reaproveita as
 * linhas em branco e para no limite. `novas`: as chaves das linhas que entraram.
 */
export function comMarcadores(linhas: readonly LinhaDoRascunho[], marcadores: readonly MarcadorConhecido[]): { linhas: LinhaDoRascunho[]; novas: string[] } {
  const atuais = linhas.filter((l) => !emBranco(l));
  const naTabela = new Set(atuais.map((l) => chaveDoNome(l.nome)));
  const entram = semRepetir(marcadores, (m) => m.nome)
    .filter((m) => !naTabela.has(chaveDoNome(m.nome)))
    .slice(0, Math.max(0, LIMITES_DO_EXAME.marcadores - atuais.length))
    .map((m) => ({ ...linhaVazia(), nome: m.nome, unidade: m.unidade ?? '' }));
  return { linhas: [...atuais, ...entram], novas: entram.map((l) => l.chave) };
}

/** O exame mais recente do aluno com marcadores, sem contar o que está aberto. */
export function ultimoComMarcadores(exames: readonly Exame[], abertoId: string | null): Exame | undefined {
  return exames.filter((e) => e.id !== abertoId && e.marcadores.length > 0).reduce<Exame | undefined>((a, e) => (!a || e.dataColeta > a.dataColeta ? e : a), undefined);
}

/** O resultado anterior do mesmo marcador: o mais novo antes da data da coleta (sem data ainda, o mais novo), sem o exame aberto. */
export function anteriorDoMarcador(series: readonly SerieDoMarcador[], nome: string, dataDaColeta: string | null, abertoId: string | null): PontoDoMarcador | null {
  if (!nome.trim()) return null;
  // O mesmo nome com outra unidade vem em outra série.
  const pontos = series.filter((s) => chaveDoNome(s.nome) === chaveDoNome(nome)).flatMap((s) => s.pontos);
  return pontos.filter((p) => p.exameId !== abertoId && (!dataDaColeta || p.dataColeta < dataDaColeta))
    .reduce<PontoDoMarcador | null>((a, p) => (!a || p.dataColeta >= a.dataColeta ? p : a), null);
}

/** "Anterior: 92 · 10/09" (com o ano quando não é o de hoje): só o registro, sem seta, cor nem comparação. */
export const textoDoAnterior = (p: Pick<PontoDoMarcador, 'valor' | 'dataColeta'>, hojeIsoBrasilia: string): string =>
  `Anterior: ${p.valor} · ${p.dataColeta.slice(0, 4) === hojeIsoBrasilia.slice(0, 4) ? dataCurta(p.dataColeta) : dataParaTela(p.dataColeta)}`;

/** Unidade digitada diferente da do resultado anterior; faltando uma das duas, nada a dizer. */
export const avisoDaUnidade = (unidade: string, anterior: Pick<PontoDoMarcador, 'unidade'> | null): string | null =>
  unidade.trim() && anterior?.unidade && chaveDoNome(unidade).replace(/ /g, '') !== chaveDoNome(anterior.unidade).replace(/ /g, '')
    ? `Unidade diferente do último exame (${anterior.unidade})` : null;

/** Exame já cadastrado com a mesma data e o mesmo laboratório (os dois sem laboratório também contam). */
export const exameRepetido = (exames: readonly Exame[], data: string, laboratorio: string, abertoId: string | null): Exame | undefined => {
  const iso = dataDaTela(data);
  return iso ? exames.find((e) => e.id !== abertoId && e.dataColeta === iso && chaveDoNome(e.laboratorio ?? '') === chaveDoNome(laboratorio)) : undefined;
};

export const avisoDeExameRepetido = (e: Pick<Exame, 'dataColeta'>, hojeIsoBrasilia: string): string =>
  `Já existe um exame em ${e.dataColeta.slice(0, 4) === hojeIsoBrasilia.slice(0, 4) ? dataCurta(e.dataColeta) : dataParaTela(e.dataColeta)}. Abrir aquele?`;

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

/** "Referência do laudo: 70 a 99", só a que o laudo traz; sem ela, `null` (nunca "—" inventando referência). */
export const textoDaFaixa = (m: Pick<MarcadorDoExame, 'faixaDoLaudo'>): string | null => (m.faixaDoLaudo ? `Referência do laudo: ${m.faixaDoLaudo}` : null);

/** "Fora da faixa no laudo" só quando o laudo marcou; nunca calculado aqui. */
export const avisoDaFaixa = (m: Pick<MarcadorDoExame, 'foraDaFaixaNoLaudo'>): string | null => (m.foraDaFaixaNoLaudo ? TEXTO_FORA_DA_FAIXA : null);

export const tituloDoExame = (e: Pick<Exame, 'dataColeta' | 'laboratorio'>): string =>
  e.laboratorio ? `${dataParaTela(e.dataColeta)} · ${e.laboratorio}` : dataParaTela(e.dataColeta);

/** "2 marcadores"; sem nenhum (só o arquivo, a conferir depois), "Sem valores cadastrados". */
export const contagemDeMarcadores = (e: Pick<Exame, 'marcadores'>): string =>
  e.marcadores.length === 0 ? 'Sem valores cadastrados' : e.marcadores.length === 1 ? '1 marcador' : `${e.marcadores.length} marcadores`;

/** "PDF anexado", "3 arquivos anexados"; sem nenhum, `null`. */
export const textoDosArquivos = ({ arquivos }: Pick<Exame, 'arquivos'>): string | null =>
  arquivos.length === 0 ? null : arquivos.length > 1 ? `${arquivos.length} arquivos anexados` : arquivos[0].tipo === 'PDF' ? 'PDF anexado' : 'Foto anexada';

/** O nome de um arquivo guardado (o original não é guardado): "PDF", ou "Foto 2" quando há mais de um do tipo. */
export function nomeDoArquivoGravado(arquivos: readonly ArquivoGravado[], id: string): string {
  const alvo = arquivos.find((a) => a.id === id);
  const doTipo = arquivos.filter((a) => a.tipo === alvo?.tipo);
  const nome = alvo?.tipo === 'PDF' ? 'PDF' : 'Foto';
  return doTipo.length > 1 ? `${nome} ${doTipo.findIndex((a) => a.id === id) + 1}` : nome;
}

export const nomeDoArquivoBaixado = (tipo: ArquivoGravado['tipo'], nome = 'exame'): string => `${nome}.${tipo === 'JPEG' ? 'jpg' : 'pdf'}`;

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
  'A "Referência do laudo" e o aviso "Fora da faixa no laudo" aparecem só quando o próprio laudo traz.',
  AVISO_NAO_INTERPRETA,
] as const;

/**
 * Antes de ler com IA: o que a pessoa precisa saber (a leitura só roda com as chaves de envio ao provedor ligadas; o aviso é
 * a ciência do envio, que a API também registra na auditoria sem valor).
 */
export const AVISOS_DA_LEITURA_POR_IA = [
  'O sistema lê o laudo primeiro. O que faltar vai ao provedor de inteligência artificial da plataforma: do PDF com texto, só o texto, sem as linhas de identificação; foto e PDF escaneado vão inteiros.',
  'A leitura é só uma proposta: nada é salvo até você conferir cada linha com o laudo.',
  'O app não inventa número: valor que o texto do laudo não mostra vem marcado para conferir.',
] as const;

/** O que um anexo (PDF ou foto) aceita: o teto em bytes, o nome do documento nas mensagens e o do arquivo enviado. */
export interface RegraDoAnexo { bytes: number; documento: string; arquivo: string }
export const ANEXO_DO_EXAME: RegraDoAnexo = { bytes: LIMITES_DO_EXAME.arquivoBytes, documento: 'laudo', arquivo: 'exame' };
const megas = (r: RegraDoAnexo) => Math.floor(r.bytes / 1_000_000);

/**
 * O arquivo escolhido, antes de enviar, pelos primeiros bytes (o nome e o tipo que o sistema informa enganam; a API confere de
 * novo). O erro diz QUAL arquivo: vários são escolhidos de uma vez. Foto grande não é erro: ela é reduzida no aparelho.
 */
export function tipoDoArquivoEscolhido({ nome, tamanho, inicio }: { nome: string; tamanho: number | null; inicio: Uint8Array }, regra: RegraDoAnexo = ANEXO_DO_EXAME): { tipo: 'PDF' | 'JPEG' } | { erro: string } {
  if (String.fromCharCode(...inicio.subarray(0, 5)) === '%PDF-') {
    return tamanho !== null && tamanho > regra.bytes ? { erro: `“${nome}” passa de ${megas(regra)} MB. Envie um PDF menor ou uma foto do ${regra.documento}.` } : { tipo: 'PDF' };
  }
  return formatoPelaAssinatura(inicio) ? { tipo: 'JPEG' } : { erro: `“${nome}” não é PDF nem foto. Escolha outro arquivo.` };
}

export const mensagemDaFotoGrande = (regra: RegraDoAnexo): string => `A foto passa de ${megas(regra)} MB mesmo depois de reduzida. Escolha outra.`;
/** A foto foi reconhecida, mas não entrou (estragada, grande demais mesmo reduzida): a mensagem com o nome dela. */
export const erroDaFotoDoExame = (nome: string, mensagem: string): string => `“${nome}” não entrou. ${mensagem}`;

export const avisoDeArquivosDemais = (deFora: number): string =>
  `Use até ${LIMITES_DO_EXAME.arquivos} arquivos por exame: ${deFora === 1 ? '1 ficou de fora.' : `${deFora} ficaram de fora.`}`;
