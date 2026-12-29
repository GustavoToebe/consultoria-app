import type { DadoOcultado, FonteDoAgente, PrevisaoDaFonte, TipoDaFonte, UsosDaFonte } from '../api/tipos';
import { dataEmBrasilia } from './agendaPresencial';
import { juntar } from './assistenteDaImportacao';
import { dataParaTela, inteiroComMilhar, plural } from './formatos';
import { semAcento } from './telas';

/**
 * Fontes do Over (A1 de `docs/planos/over-do-treinador-24-12.md`): os materiais da consultoria que o assistente leu. Os limites
 * são os da API (`api/.../agente/fontes`), conferidos aqui só para dizer o problema antes de subir o arquivo.
 */
export const FONTES_MAXIMAS = 100;
export const CARACTERES_DAS_FONTES = 3_000_000;
export const TEXTO_MAXIMO_DA_FONTE = 200_000;
export const NOME_MAXIMO_DA_FONTE = 120;
export const TRECHO_MAXIMO = 4_000;
export const TITULO_MAXIMO_DO_TRECHO = 200;
/** Com mais que isto a lista ganha a busca. */
export const FONTES_PARA_BUSCAR = 8;

export const FORMATOS_DA_FONTE = 'PDF, Word, Excel, CSV, JPG ou PNG';
export const LIMITE_DO_ARQUIVO_DA_FONTE = '10 MB por arquivo, 900 KB na planilha';

const MB = 1024 * 1024;
const PLANILHAS = ['xlsx', 'csv'];
const EXTENSOES = ['pdf', 'docx', ...PLANILHAS, 'jpg', 'jpeg', 'png'];

export const TIPOS_DA_FONTE: Readonly<Record<TipoDaFonte, string>> = {
  PDF: 'PDF', DOCX: 'Word', PLANILHA: 'Planilha', TEXTO: 'Texto colado', IMAGEM: 'Imagem', PDF_ESCANEADO: 'PDF escaneado',
};

/** Sem `usarEmPosts`: a API guarda o campo, mas o criador de posts ainda não consulta fontes (28/12). */
export type UsoDaFonte = Exclude<keyof UsosDaFonte, 'usarEmPosts'>;
type Usos = Pick<UsosDaFonte, UsoDaFonte>;
export const USOS_DA_FONTE: readonly { valor: UsoDaFonte; rotulo: string }[] = [{ valor: 'usarEmTreinos', rotulo: 'Treinos' }, { valor: 'usarEmDietas', rotulo: 'Dietas' }];
export const TODOS_OS_USOS: readonly UsoDaFonte[] = USOS_DA_FONTE.map((u) => u.valor);
export const usosMarcados = (f: Usos): UsoDaFonte[] => TODOS_OS_USOS.filter((u) => f[u]);
export const camposDosUsos = (marcados: readonly UsoDaFonte[]): Usos =>
  ({ usarEmTreinos: marcados.includes('usarEmTreinos'), usarEmDietas: marcados.includes('usarEmDietas') });
/** No envio o Posts vai desmarcado por extenso: sem o campo, a API o marca. */
export const usosDoEnvio = (marcados: readonly UsoDaFonte[]): UsosDaFonte => ({ ...camposDosUsos(marcados), usarEmPosts: false });
/** "Treinos e Dietas"; nulo sem nenhum. */
export const textoDosUsos = (f: Usos): string | null => juntar(USOS_DA_FONTE.filter((u) => f[u.valor]).map((u) => u.rotulo)) || null;

/** Fonte sem Treinos nem Dietas (as antigas só de Posts chegam assim): o Over não a consulta. */
export const ESCOLHA_ONDE_USAR = 'Escolha onde usar';

/** O servidor ainda trabalha nela (a leitura ou só o resumo): a tela relê sozinha. */
export const emAndamento = (f: Pick<FonteDoAgente, 'situacao' | 'resumoPendente'>): boolean => f.situacao === 'LENDO' || f.resumoPendente;

export const SITUACAO_DA_FONTE = {
  LENDO: { texto: 'Lendo', tipo: 'informacao' }, PRONTA: { texto: 'Pronta', tipo: 'neutro' }, FALHOU: { texto: 'Falhou', tipo: 'perigo' },
} as const;

/** "PDF · 12 páginas · 24/12/2026". */
export const linhaDaFonte = (f: Pick<FonteDoAgente, 'tipo' | 'paginas' | 'enviadaEm'>): string =>
  [TIPOS_DA_FONTE[f.tipo], f.paginas ? plural(f.paginas, 'página', 'páginas') : null, dataParaTela(dataEmBrasilia(f.enviadaEm))].filter(Boolean).join(' · ');

/** A situação da aba no cartão do topo: "3 fontes". */
export const quantasFontes = (n: number): string => (n ? plural(n, 'fonte', 'fontes') : 'Nenhuma fonte');

/** "3 de 100 fontes · 41.200 de 3.000.000 caracteres". */
export const usoDoEspaco = (fontes: readonly Pick<FonteDoAgente, 'caracteres'>[]): string =>
  `${fontes.length} de ${FONTES_MAXIMAS} fontes · ${inteiroComMilhar(fontes.reduce((n, f) => n + f.caracteres, 0))} de ${inteiroComMilhar(CARACTERES_DAS_FONTES)} caracteres`;

export const buscarFontes = <T extends Pick<FonteDoAgente, 'nome' | 'tipo'>>(lista: readonly T[], busca: string): T[] =>
  lista.filter((f) => semAcento(`${f.nome} ${TIPOS_DA_FONTE[f.tipo]}`).includes(semAcento(busca.trim())));

const OCULTADOS: readonly [DadoOcultado, string, string][] = [
  ['CPF', 'CPF', 'CPFs'], ['EMAIL', 'e-mail', 'e-mails'], ['TELEFONE', 'telefone', 'telefones'], ['CEP', 'CEP', 'CEPs'], ['NOME_DE_ALUNO', 'nome de aluno', 'nomes de alunos'],
];
/** "2 CPFs e 1 e-mail"; nulo quando nada foi ocultado. */
export const textoDoOcultado = (o: Partial<Record<DadoOcultado, number>>): string | null =>
  juntar(OCULTADOS.flatMap(([chave, um, varios]) => (o[chave] ? [plural(o[chave], um, varios)] : []))) || null;

/** Quais dos primeiros nomes a conferir aparecem neste trecho, como palavra inteira. */
export function nomesNoTrecho(t: { titulo: string | null; texto: string }, nomes: readonly string[]): string[] {
  const palavras = new Set(semAcento(`${t.titulo ?? ''} ${t.texto}`).split(/[^a-z0-9]+/));
  return nomes.filter((n) => palavras.has(semAcento(n)));
}

/** Por que o arquivo nem sobe, ou `null`. */
export function motivoDoArquivoDaFonte({ nome, tamanho }: { nome: string; tamanho?: number }): string | null {
  const extensao = nome.toLowerCase().split('.').pop() ?? '';
  if (!EXTENSOES.includes(extensao)) return `Formato não aceito. Envie ${FORMATOS_DA_FONTE}.`;
  if (tamanho === 0) return 'O arquivo está vazio.';
  if (PLANILHAS.includes(extensao) && (tamanho ?? 0) > 900 * 1024) return 'A planilha pode ter no máximo 900 KB.';
  if ((tamanho ?? 0) > 10 * MB) return 'Cada arquivo pode ter no máximo 10 MB.';
  return null;
}

export const LEITURA_DE_IMAGEM_DESLIGADA = 'A leitura de imagem e de PDF escaneado está desligada. Envie um arquivo com texto ou cole o texto.';
/** A previsão soma 1 crédito do resumo, que é extra: sem saldo para ele a fonte entra assim mesmo. */
const creditosDaLeitura = (p: PrevisaoDaFonte): number => (p.precisaDoProvedor ? p.creditosPrevistos - 1 : 0);
/** Por que o arquivo já previsto não pode ir, ou `null`. */
export function motivoDaPrevisao(p: PrevisaoDaFonte): string | null {
  if (!p.envioPermitido) return LEITURA_DE_IMAGEM_DESLIGADA;
  if (creditosDaLeitura(p) > p.creditosDisponiveis) return `Seus créditos de IA não bastam: a leitura pede ${creditosDaLeitura(p)} e há ${p.creditosDisponiveis}.`;
  return null;
}

export interface ResumoDoEnvio {
  /** Quantos vão inteiros ao provedor de IA. */
  aoProvedor: number;
  previstos: number;
  disponiveis: number;
  /** Cada um cabe no saldo, mas não todos juntos. */
  faltam: boolean;
}
export function resumoDoEnvio(previsoes: readonly PrevisaoDaFonte[]): ResumoDoEnvio {
  const disponiveis = previsoes.length ? Math.min(...previsoes.map((p) => p.creditosDisponiveis)) : 0;
  return {
    aoProvedor: previsoes.filter((p) => p.precisaDoProvedor).length,
    previstos: previsoes.reduce((n, p) => n + p.creditosPrevistos, 0),
    disponiveis,
    faltam: previsoes.reduce((n, p) => n + creditosDaLeitura(p), 0) > disponiveis,
  };
}

/** Um arquivo escolhido, até virar fonte. */
export type SituacaoDoArquivo = 'CONFERINDO' | 'PRONTO' | 'RECUSADO' | 'ENVIANDO' | 'ENVIADO';
/** O que falta para enviar, na ordem da folha, ou `null`. */
export function motivoParaNaoEnviar(e: { arquivos: readonly SituacaoDoArquivo[] | null; texto: string; faltamCreditos: boolean; usos: readonly UsoDaFonte[]; possoUsar: boolean }): string | null {
  if (e.arquivos) {
    if (!e.arquivos.length) return 'Escolha pelo menos um arquivo.';
    if (e.arquivos.includes('CONFERINDO')) return 'Espere a conferência dos arquivos.';
    if (!e.arquivos.includes('PRONTO')) return 'Nenhum destes arquivos pode ser enviado.';
    if (e.faltamCreditos) return 'Seus créditos não bastam para ler todos. Tire algum arquivo.';
  } else if (!e.texto.trim()) return 'Cole o texto.';
  else if (e.texto.length > TEXTO_MAXIMO_DA_FONTE) return `O texto passa de ${inteiroComMilhar(TEXTO_MAXIMO_DA_FONTE)} caracteres.`;
  if (!e.usos.length) return 'Marque onde o Over pode usar.';
  return e.possoUsar ? null : 'Marque “Posso usar este material”.';
}
