import type { Alimento, ConteudoDieta, ItemDieta, Refeicao, UnidadeAlimento, VariacaoDaDieta } from '../api/tipos';
import { type Dicionario, SEM_DICIONARIO } from './dicionarioDoColar';
import { aguaValida, aplicarReceitaDeDieta, comUidsNovos, novaRefeicao, novoItem, OBSERVACAO_DO_ITEM_MAXIMO, recalcularItem } from './dieta';
import { chaveDeNome, cortar, limparLinha, semMarcadores, simples } from './importarTreinoDeTexto';
import { novoUid } from './uid';
import { LIMITE_DE_VARIACOES, mudarRefeicoesDaSecao, ROTULO_MAXIMO, secoesDaDieta } from './variacoesDaDieta';

/**
 * Colar dieta (Docs / PDF): transforma o texto copiado de um PDF, Google Docs, Word ou WhatsApp em refeições e alimentos do
 * editor de dieta. Função pura (sem rede, sem tela): os alimentos da biblioteca chegam por parâmetro e o texto não sai daqui.
 *
 * Reconhece (ver os testes): cabeçalhos de refeição ("Refeição 1 - Café da manhã", "Café da manhã (07:00)", "Almoço",
 * "Sugestão - Refeição 2 - ALMOÇO"), com horário opcional; alimentos com a quantidade antes ("100 g Arroz", "2 ovos",
 * "1 colher de sopa de azeite") ou depois ("Arroz - 100g", "Pão 2 Fatia(s) (50 g)", "• Arroz 150g | 192 kcal ..."); "Ou: …",
 * a linha "ou" e "A 100 g ou B 120 g" como substituição; "Obs:" da refeição; a seção de orientações; a meta de água; e uma
 * linha só de dias da semana como variação por dia.
 *
 * Mesma regra do "Trazer dieta de PDF": o alimento com o MESMO nome de um único item da biblioteca vem ligado, com kcal e
 * macros pela conta do editor (`recalcularItem`); os outros ficam com o nome do texto e sem valor (o kcal escrito no texto
 * não é usado). Do grupo de substituição, o primeiro é o item e os outros vão na observação "Ou: …", sem somar. Quantidade
 * só a escrita em g, ml ou unidade (kg e litro convertidos); medida caseira sem o peso vai para a observação e a quantidade
 * fica vazia. O que não se entende vira aviso ou linha ignorada, nunca valor.
 */

/** Limites do servidor (`ConteudoDieta`): passar deles faz o rascunho ser recusado ao salvar. */
export const REFEICOES_POR_SECAO = 12;
const ITENS_POR_OPCAO = 40;
const NOME_DA_REFEICAO_MAXIMO = 80;
const NOME_DO_ITEM_MAXIMO = 160;
const OBSERVACAO_DA_REFEICAO_MAXIMO = 1000;
const ORIENTACOES_MAXIMO = 30;
const TITULO_DA_ORIENTACAO_MAXIMO = 80;
const TEXTO_DA_ORIENTACAO_MAXIMO = 2000;
const MAXIMO_DE_IGNORADAS = 8;

export type AlimentoDaBibliotecaParaTexto = Alimento;

export interface LeituraDaDieta {
  /** Sem variação: as refeições lidas; com variação, vazia. */
  refeicoes: Refeicao[];
  variacoes: VariacaoDaDieta[];
  orientacoes: { titulo: string; texto: string }[];
  aguaLitros: number | null;
  resumo: { refeicoes: number; alimentos: number; semVinculo: number; semQuantidade: number; variacoes: number; orientacoes: number };
  avisos: string[];
  /** Linhas que não viraram nada, cortadas em 60 caracteres (o cabeçalho do documento, antes da 1ª refeição, não entra). */
  ignoradas: string[];
}

// ---- Números e unidades ----

const NUM = String.raw`\d+(?:[.,]\d+)?|\d+\s*/\s*\d+|[½¼¾]`;

function numero(t: string): number {
  const fracao = { '½': 0.5, '¼': 0.25, '¾': 0.75 }[t];
  if (fracao) return fracao;
  const [a, b] = t.split('/').map((x) => Number(x.trim()));
  if (b !== undefined) return a / b;
  // "1.000 g" é mil (ponto de milhar); "205.7 g" e "1,5 kg" são decimais.
  return Number(/^\d{1,3}\.\d{3}$/.test(t) ? t.replace('.', '') : t.replace(',', '.'));
}

const UNIDADE = String.raw`kg|quilos?|gramas?|grs?|g|ml|litros?|lts?|l|unidades?(?:\(s\))?|unid|und|un`;

/** Unidade escrita → a do editor, com o fator (kg e litro viram g e ml: conversão, não estimativa). */
function unidadeDe(u: string): { unidade: UnidadeAlimento; fator: number } {
  const p = simples(u);
  if (/^(?:kg|quilo)/.test(p)) return { unidade: 'g', fator: 1000 };
  if (/^(?:g|gr|grama)/.test(p)) return { unidade: 'g', fator: 1 };
  if (p === 'ml') return { unidade: 'ml', fator: 1 };
  if (/^(?:l|lt|litro)/.test(p)) return { unidade: 'ml', fator: 1000 };
  return { unidade: 'un', fator: 1 };
}

/** Medidas caseiras: sem o peso escrito, não viram quantidade (vão para a observação do item). */
const MEDIDA = String.raw`colher(?:es|\(es\))?(?:\s+(?:de\s+)?(?:sopa|cha|sobremesa|cafe))?(?:\s+(?:cheias?|rasas?))?|xicaras?(?:\s+(?:de\s+)?cha)?|fatias?(?:\(s\))?|conchas?|escumadeiras?|copos?(?:\s+(?:americano|duplo))?|porc(?:ao|oes)|pegador(?:es)?|scoops?|doses?|punhados?|pedacos?|potes?|latas?|files?|bifes?|postas?|ramos?|folhas?`;

const re = (fonte: string) => new RegExp(fonte);
const COM_UNIDADE_ANTES = re(String.raw`^(${NUM})\s*(${UNIDADE})(?![a-z])\.?\s*(?:d[eoa]s?\s+)?(.*[a-z].*)$`);
const COM_MEDIDA_ANTES = re(String.raw`^(${NUM})\s+(${MEDIDA})(?![a-z])((?:\s*\([a-z]+\))?(?:\s+(?:media|medio|pequen[ao]|grande|cheia|rasa)s?(?:\(s\))?)?)\s*(?:d[eoa]s?\s+)?(.*[a-z].*)$`);
const SO_NUMERO_ANTES = re(String.raw`^(${NUM})\s+([a-z].*)$`);
const COM_MEDIDA_E_PESO = re(String.raw`^(.*\S)\s+((?:${NUM})\s+\S.*?)\s*\(\s*(${NUM})\s*(g|ml)\s*\)$`);
const COM_UNIDADE_DEPOIS = re(String.raw`^(.*[a-z].*?)\s*[-:]?\s+(${NUM})\s*(${UNIDADE})\.?$`);
const COM_MEDIDA_DEPOIS = re(String.raw`^(.*[a-z].*?)\s*[-:]?\s+((?:${NUM})\s+(?:${MEDIDA})(?![a-z]).*)$`);
const PESO_NO_NOME = re(String.raw`\s*\(\s*(${NUM})\s*(g|ml)\s*\)\s*$`);

interface Lido {
  nome: string;
  quantidade: number | null;
  unidade: UnidadeAlimento;
  /** Medida como foi escrita ("2 Fatia(s) média(s)", "1 colher de sopa"): vai para a observação. */
  medida: string | null;
}

const arredondar = (n: number) => Math.round(n * 1000) / 1000;

/** Um alimento com quantidade reconhecível, ou `null`. Os grupos casam em `simples(s)` (mesmo tamanho); o texto sai de `s`. */
function lerQuantidade(s: string): Lido | null {
  const p = simples(s);
  const fim = (g: string) => s.slice(p.length - g.length).trim();
  const comPeso = (nome: string, medida: string | null, q: number | null, u: UnidadeAlimento): Lido => {
    const peso = PESO_NO_NOME.exec(simples(nome));
    if (!peso) return { nome: nome.trim(), quantidade: q, unidade: u, medida };
    return { nome: nome.slice(0, peso.index).trim(), quantidade: numero(peso[1]), unidade: unidadeDe(peso[2]).unidade, medida: medida ?? (q !== null ? `${formatar(q)} ${u}` : null) };
  };
  let m = COM_UNIDADE_ANTES.exec(p);
  if (m) {
    const { unidade, fator } = unidadeDe(m[2]);
    return { nome: fim(m[3]), quantidade: arredondar(numero(m[1]) * fator), unidade, medida: null };
  }
  m = COM_MEDIDA_ANTES.exec(p);
  if (m) return comPeso(fim(m[4]), s.slice(0, p.length - m[4].length).replace(/\s+d[eoa]s?\s*$/i, '').trim(), null, 'g');
  m = COM_MEDIDA_E_PESO.exec(p);
  if (m) {
    const inicio = p.indexOf(m[2], m[1].length);
    return { nome: s.slice(0, m[1].length), quantidade: numero(m[3]), unidade: unidadeDe(m[4]).unidade, medida: s.slice(inicio, inicio + m[2].length).trim() };
  }
  m = COM_UNIDADE_DEPOIS.exec(p);
  if (m) {
    const { unidade, fator } = unidadeDe(m[3]);
    return { nome: s.slice(0, m[1].length), quantidade: arredondar(numero(m[2]) * fator), unidade, medida: null };
  }
  m = COM_MEDIDA_DEPOIS.exec(p);
  if (m) return comPeso(s.slice(0, m[1].length), fim(m[2]), null, 'g');
  // "2 ovos", "1 banana": a contagem é a unidade; número grande sem unidade ("150 arroz") não vira quantidade.
  m = SO_NUMERO_ANTES.exec(p);
  if (m && numero(m[1]) <= 12 && !/^x\b/.test(m[2])) return comPeso(fim(m[2]), null, numero(m[1]), 'un');
  return null;
}

/** Tira o detalhe que o PDF põe depois do alimento ("| 133 kcal · P: 4.2g ..."), o marcador e a pontuação do fim. */
function semDetalhe(linha: string): string {
  return semMarcadores(linha.replace(/\s+\|\s.*$/, '').replace(/\s+[-–]\s*\d+(?:[.,]\d+)?\s*kcal\b.*$/i, ''));
}

/** O alimento da linha: com quantidade, ou só o nome (sem quantidade; nunca inventada). */
function lerAlimento(linha: string): Lido & { comQuantidade: boolean } {
  const s = semDetalhe(linha);
  const lido = lerQuantidade(s) ?? lerQuantidade(s.replace(/\s*\|\s*/g, ' '));
  if (lido && lido.nome.replace(/[^\p{L}]/gu, '').length > 0 && (lido.quantidade === null || lido.quantidade > 0)) {
    return { ...lido, nome: semMarcadores(lido.nome), comQuantidade: true };
  }
  return { nome: s, quantidade: null, unidade: 'g', medida: null, comQuantidade: false };
}

const formatar = (n: number) => String(n).replace('.', ',');
const descricao = (l: Lido) => (l.quantidade !== null ? `${l.nome} ${formatar(l.quantidade)} ${l.unidade}` : l.medida ? `${l.nome} ${l.medida}` : l.nome);

// ---- Biblioteca ----

/** Mesmo nome: sem acento, caixa, pontuação e o "s" do plural ("Ovos" = "Ovo"). */
export const chaveDoAlimento = (t: string) => chaveDeNome(t).split(' ').map((w) => (w.length > 3 ? w.replace(/s$/, '') : w)).join(' ');

/** O ÚNICO alimento com o mesmo nome (com ou sem o parêntese); dois com o mesmo nome = nenhum. */
export function alimentoUnicoPeloNome(nome: string, biblioteca: readonly Alimento[]): Alimento | undefined {
  const chave = chaveDoAlimento(nome);
  const iguais = chave ? biblioteca.filter((a) => chaveDoAlimento(a.nome) === chave) : [];
  return iguais.length === 1 ? iguais[0] : undefined;
}

/** O que a consultoria ensinou para o termo (dicionário) vale primeiro; senão, o ÚNICO alimento da biblioteca com o mesmo nome. */
function acharAlimento(nome: string, porChave: Map<string, Alimento[]>, ensinados: Dicionario<Alimento>): Alimento | null {
  for (const texto of [nome, nome.replace(/\([^)]*\)/g, ' ')]) {
    const ensinado = ensinados.get(chaveDoAlimento(texto));
    if (ensinado) return ensinado;
    const iguais = porChave.get(chaveDoAlimento(texto));
    if (iguais) return iguais.length === 1 ? iguais[0] : null;
  }
  return null;
}

// ---- Linhas que não são alimento ----

const REFEICAO = /^(?:(?:sugestao|opcao)\s*-\s*)?(?:refeicao(?:\s*\d{1,2})?|cafe da manha|desjejum|colacao|lanche(?:\s+(?:da|de)\s+(?:manha|tarde|noite))?(?:\s*\d)?|almoco|jantar|janta|ceia|pre[\s-]?treino|pos[\s-]?treino|intra[\s-]?treino|merenda)(?![a-z])/;
const HORARIO = /(?:^|[\s(,-])(?:as\s+)?(\d{1,2})\s*(?::\s*([0-9]\d)|h\s*([0-9]\d)?)\s*(?:h|hs|min)?(?=$|[\s),-])/;
const CABECALHO_DE_TABELA = /^(?:alimentos?|itens?)\s+(?:quantidades?|qtde?|porcao)(?:\s+\S+)*$|^(?:quantidades?|qtde?)\s+alimentos?$/;
const TOTAL = /^(?:total|subtotal)\b|^[pcg]\s*:\s*\d|^(?:kcal|calorias)\b/;
const OBSERVACAO = /^(?:obs|observacao|observacoes|nota|dica|importante|atencao)\b\.?\s*[:.-]?\s*/;
const ORIENTACOES = /^(?:orientacoes|recomendacoes|orientacoes (?:e recomendacoes|gerais|nutricionais)|recomendacoes gerais|observacoes gerais|dicas(?: gerais)?|informacoes importantes)\s*:?$/;
const SUPLEMENTACAO = /^(?:sugestao de\s+)?suplementacao(?:\s+\w+)?\s*:?$/;
/** Título de outra parte do documento (em maiúsculas): o que vem embaixo não é dieta. */
const OUTRA_PARTE = /(?:acompanhamento|identificacao|distribuicao|macronutrientes|historico|evolucao|avaliacao|protocolo|exames|lista de compras|plano alimentar|treino)/;
const AGUA = /^(?:meta de agua|agua(?: por dia)?|hidratacao|ingestao de agua)\s*:?\s*(\d+(?:[.,]\d)?)\s*(?:l|lts?|litros?)(?![a-z])(?!\s*(?:a|-|ou)\s*\d)/;
const DIA = /^(?:segunda|seg|terca|ter|quarta|qua|quinta|qui|sexta|sex|sabado|sab|domingo|dom)$/;
const DIAS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'];

/** "Segunda a sexta", "Dias de treino: seg, qua e sex", "Segunda · Terça · ... · Domingo": os dias (1 = segunda) e o rótulo. */
function lerDias(s: string): { dias: number[]; rotulo: string } | null {
  const p = simples(s);
  const tokens = [...p.matchAll(/[a-z]+/g)];
  const primeiro = tokens.findIndex((t) => DIA.test(t[0]));
  if (primeiro < 0) return null;
  const dias: number[] = [];
  let ate = false;
  for (const t of tokens.slice(primeiro)) {
    if (DIA.test(t[0])) {
      const d = DIAS.indexOf(t[0].slice(0, 3)) + 1;
      if (ate && dias.length) for (let x = dias[dias.length - 1] + 1; x < d; x++) dias.push(x);
      dias.push(d);
      ate = false;
    } else if (t[0] === 'a' || t[0] === 'ate') ate = true;
    else if (t[0] !== 'e' && t[0] !== 'feira') return null;
  }
  return { dias: [...new Set(dias)].sort((a, b) => a - b), rotulo: semMarcadores(s.slice(0, tokens[primeiro].index).replace(/[(\s]+$/, '')) };
}

/** "CAFÉ DA MANHÃ" → "Café da manhã"; o resto fica como veio. */
const semGritar = (t: string) => (t === t.toUpperCase() && /\p{Lu}{3}/u.test(t) ? t.charAt(0) + t.slice(1).toLowerCase() : t);

/** Cabeçalho de refeição: nome (sem "Refeição N -" quando há um nome depois) e horário HH:MM. */
function lerRefeicao(s: string, aviso: (t: string) => void): { nome: string; horario: string | null } | null {
  let texto = semMarcadores(s).replace(/:\s*$/, '');
  const p = simples(texto);
  if (!REFEICAO.test(p.replace(/^\d{1,2}\s*(?::\s*\d{2}|h\s*\d{0,2})\s*(?:h|hs)?\s*[-:]?\s*/, '')) || texto.length > 90 || lerQuantidade(texto)) return null;
  let horario: string | null = null;
  const h = HORARIO.exec(p);
  if (h) {
    const hora = Number(h[1]);
    const minuto = Number(h[2] ?? h[3] ?? '0');
    if (hora <= 23 && minuto <= 59) horario = `${String(hora).padStart(2, '0')}:${String(minuto).padStart(2, '0')}`;
    else aviso(`O horário “${texto.slice(h.index, h.index + h[0].length).trim()}” não é válido e ficou em branco.`);
    const inicio = h.index + (/^[\s(,-]/.test(h[0]) ? 1 : 0);
    texto = `${texto.slice(0, inicio)} ${texto.slice(h.index + h[0].length)}`;
  }
  texto = texto.replace(/\(\s*\)/g, ' ').replace(/^\s*(?:sugest[aã]o|op[cç][aã]o)\s*-\s*/i, '').replace(/\s+/g, ' ').trim();
  const numerada = /^refei[cç][aã]o\s*\d{0,2}\s*[-:]\s*(.+)$/i.exec(texto);
  const nome = semMarcadores(numerada ? numerada[1] : texto).replace(/^[\s\-:]+/, '');
  return { nome: cortar(semGritar(nome), NOME_DA_REFEICAO_MAXIMO), horario };
}

// ---- Leitura ----

interface ItemEmLeitura { lido: Lido; ou: string[]; linha: number }
interface RefeicaoEmLeitura { nome: string; horario: string | null; observacao: string[]; itens: ItemEmLeitura[] }
interface SecaoEmLeitura { rotulo: string; dias: number[]; refeicoes: RefeicaoEmLeitura[] }

/** Junta a linha com a seguinte enquanto um parêntese ficou aberto (nome do alimento quebrado no PDF). */
function juntarQuebradas(linhas: string[]): string[] {
  const saida: string[] = [];
  for (let i = 0; i < linhas.length; i++) {
    let l = linhas[i];
    while ((l.match(/\(/g)?.length ?? 0) > (l.match(/\)/g)?.length ?? 0) && i + 1 < linhas.length && linhas[i + 1] && l.length < 200) l = `${l} ${linhas[++i]}`;
    saida.push(l);
  }
  return saida;
}

export function lerDietaDeTexto(texto: string, biblioteca: readonly Alimento[], ensinados: Dicionario<Alimento> = SEM_DICIONARIO): LeituraDaDieta {
  const avisos: string[] = [];
  const aviso = (t: string) => { if (!avisos.includes(t)) avisos.push(t); };
  const ignoradas: string[] = [];
  const ignorar = (t: string) => { if (ignoradas.length < MAXIMO_DE_IGNORADAS) ignoradas.push(cortar(t, 60)); };
  const porChave = new Map<string, Alimento[]>();
  for (const a of biblioteca) {
    const k = chaveDoAlimento(a.nome);
    if (k) porChave.set(k, [...(porChave.get(k) ?? []), a]);
  }

  const raiz: SecaoEmLeitura = { rotulo: '', dias: [], refeicoes: [] };
  const variacoes: SecaoEmLeitura[] = [];
  let secao = raiz;
  let atual: RefeicaoEmLeitura | null = null;
  let parte: 'dieta' | 'orientacoes' | 'suplementacao' | 'outra' = 'dieta';
  let algumaRefeicao = false;
  let proximoEhOu = false;
  let solta: string | null = null;
  let substituicoes = 0;
  let bordaNaLegenda = false;
  let aguaLitros: number | null = null;
  const orientacoes: { titulo: string; texto: string }[] = [];
  let tituloDasOrientacoes = 'Orientações';

  const abrirRefeicao = (nome: string, horario: string | null) => {
    atual = { nome, horario, observacao: [], itens: [] };
    secao.refeicoes.push(atual);
    algumaRefeicao = true;
    parte = 'dieta';
    proximoEhOu = false;
  };
  const orientar = (titulo: string | null, linha: string) => {
    const ultima = orientacoes[orientacoes.length - 1];
    if (titulo === null && ultima) ultima.texto = ultima.texto ? `${ultima.texto}\n${linha}` : linha;
    else orientacoes.push({ titulo: titulo ?? tituloDasOrientacoes, texto: linha });
  };

  /** Linha dentro de uma refeição: observação, substituição ("Ou: …", "ou" sozinho, "A ou B") ou alimento. */
  const lerLinhaDeAlimento = (r: RefeicaoEmLeitura, s: string, n: number) => {
    const semMarca = simples(semMarcadores(s));
    const obs = OBSERVACAO.exec(semMarca);
    if (obs) {
      const resto = semMarcadores(s).slice(obs[0].length).trim();
      if (resto) r.observacao.push(resto);
      return;
    }
    if (semMarca === 'ou') { proximoEhOu = r.itens.length > 0; return; }
    const ou = /^ou\b\s*[:-]?\s*(.+)$/.exec(semMarca);
    const anterior = r.itens[r.itens.length - 1];
    if ((ou || proximoEhOu) && anterior) {
      const resto = ou ? semMarcadores(s).slice(semMarcadores(s).length - ou[1].length) : s;
      const partes = resto.split(/\s*[·;]\s*|\s+ou\s+(?![^(]*\))/i).filter(Boolean);
      anterior.ou.push(...partes.map((x) => descricao(lerAlimento(x))));
      substituicoes += partes.length;
      proximoEhOu = false;
      return;
    }
    if (ou) { ignorar(s); return; }
    // "Arroz 100 g ou Macarrão 120 g": só quando os dois lados têm quantidade ("Ovo cozido ou frito 3 un" é um alimento só).
    const lidos = semDetalhe(s).split(/\s+ou\s+(?![^(]*\))/i).map(lerAlimento);
    if (lidos.length > 1 && lidos.every((l) => l.comQuantidade)) {
      r.itens.push({ lido: lidos[0], ou: lidos.slice(1).map(descricao), linha: n });
      substituicoes += lidos.length - 1;
      return;
    }
    const lido = lerAlimento(s);
    if (!lido.nome || lido.nome.length > NOME_DO_ITEM_MAXIMO || !/\p{L}{2}/u.test(lido.nome)) { ignorar(s); return; }
    r.itens.push({ lido, ou: [], linha: n });
  };

  const linhas = juntarQuebradas(texto.split(/\r?\n/).map(limparLinha));
  linhas.forEach((linha, n) => {
    if (!linha) return;
    const s = linha;
    const p = simples(s);
    const semMarca = simples(semMarcadores(s));
    const r: RefeicaoEmLeitura | null = atual;

    if (p.startsWith('*') && p.includes('borda laranja')) { bordaNaLegenda = true; return; }
    if (/^ficha de dieta$/.test(semMarca) || /^para\s+.+,\s*em\s+\d{1,2}\/\d{1,2}\/\d{4}/.test(p) || /^\d{1,3}$/.test(p) || CABECALHO_DE_TABELA.test(semMarca)) {
      // "Alimento Quantidade" logo depois de um nome solto: o nome era o cabeçalho da refeição.
      if (CABECALHO_DE_TABELA.test(semMarca)) {
        const ultimo = r?.itens[r.itens.length - 1];
        const nome = ultimo && ultimo.linha === n - 1 && ultimo.lido.quantidade === null && !ultimo.lido.medida ? (r!.itens.pop(), ultimo.lido.nome) : solta;
        if (nome && !(r && r.nome === nome && r.itens.length === 0)) abrirRefeicao(cortar(semGritar(nome), NOME_DA_REFEICAO_MAXIMO), null);
        solta = null;
      }
      return;
    }
    if (TOTAL.test(semMarca) || /^[·•]\s*[pcg]\s*:/.test(p)) return;
    const agua = AGUA.exec(semMarca);
    if (agua && aguaValida(numero(agua[1]))) { aguaLitros = numero(agua[1]); return; }
    if (ORIENTACOES.test(semMarca)) { parte = 'orientacoes'; tituloDasOrientacoes = cortar(semGritar(semMarcadores(s).replace(/:$/, '')), TITULO_DA_ORIENTACAO_MAXIMO); atual = null; return; }
    if (SUPLEMENTACAO.test(semMarca)) { parte = 'suplementacao'; atual = null; aviso('A suplementação do texto não entra: use a aba Suplementação dos Complementos.'); return; }
    // Na seção de orientações, "Rótulo: texto" é uma orientação ("Refeição livre: …" não abre refeição).
    const rotulado = parte === 'orientacoes' ? /^([^:\d]{2,40}):\s*(.*)$/.exec(s) : null;
    if (rotulado && /\p{L}/u.test(rotulado[1]) && !rotulado[1].trim().startsWith('*')) {
      orientar(cortar(semGritar(semMarcadores(rotulado[1])), TITULO_DA_ORIENTACAO_MAXIMO), rotulado[2].trim());
      return;
    }
    // "Almoço: 150 g arroz" (WhatsApp): o cabeçalho e o primeiro alimento na mesma linha.
    const naLinha = /^([^:]{3,40}):\s*(.+)$/.exec(s);
    const refeicaoNaLinha = naLinha && lerQuantidade(semDetalhe(naLinha[2])) ? lerRefeicao(naLinha[1], aviso) : null;
    if (naLinha && refeicaoNaLinha) {
      abrirRefeicao(refeicaoNaLinha.nome || `Refeição ${secao.refeicoes.length + 1}`, refeicaoNaLinha.horario);
      solta = null;
      lerLinhaDeAlimento(atual!, naLinha[2], n);
      return;
    }
    const refeicao = lerRefeicao(s, aviso);
    if (refeicao) { abrirRefeicao(refeicao.nome || `Refeição ${secao.refeicoes.length + 1}`, refeicao.horario); solta = null; return; }
    if (s === s.toUpperCase() && /\p{Lu}{4}/u.test(s) && !/\d/.test(s) && OUTRA_PARTE.test(p)) {
      parte = 'outra';
      atual = null;
      // O que vem embaixo (peso, protocolo, macros do dia...) não é da dieta: fica de fora sem aparecer.
      if (algumaRefeicao) aviso(`“${semGritar(semMarcadores(s.replace(/\*/g, '')))}” não é parte da dieta e ficou de fora.`);
      return;
    }
    const dias = lerDias(s);
    if (dias && dias.dias.length) {
      const ultimo = r?.itens[r.itens.length - 1];
      const anterior = ultimo && ultimo.linha === n - 1 && ultimo.lido.quantidade === null && !ultimo.lido.medida ? (r!.itens.pop(), ultimo.lido.nome) : solta;
      if (variacoes.length >= LIMITE_DE_VARIACOES) {
        aviso(`O texto tem mais de ${LIMITE_DE_VARIACOES} variações por dia: o resto ficou de fora.`);
        secao = { rotulo: '', dias: [], refeicoes: [] };
      } else {
        secao = { rotulo: cortar(dias.rotulo || anterior || `Variação ${variacoes.length + 1}`, ROTULO_MAXIMO), dias: dias.dias, refeicoes: [] };
        variacoes.push(secao);
      }
      atual = null;
      parte = 'dieta';
      solta = null;
      return;
    }

    if (parte === 'orientacoes') { orientar(null, s); return; }
    if (parte !== 'dieta') return;
    if (!r) {
      // Antes da primeira refeição é o cabeçalho do documento (nome, objetivo, data...): não vira nada nem aparece.
      if (algumaRefeicao) ignorar(s);
      solta = s;
      return;
    }
    lerLinhaDeAlimento(r, s, n);
  });

  // ---- Para o formato do editor ----
  if (variacoes.length && raiz.refeicoes.length) {
    variacoes[0].refeicoes.unshift(...raiz.refeicoes);
    aviso(`As refeições antes do primeiro dia da semana entraram na variação “${variacoes[0].rotulo}”.`);
  }
  const umaSo = variacoes.length === 1 && variacoes[0].dias.length === 7;
  let alimentos = 0;
  let semVinculo = 0;
  let semQuantidade = 0;
  const montar = (lidas: RefeicaoEmLeitura[]): Refeicao[] => {
    const saida: Refeicao[] = [];
    for (const lida of lidas) {
      if (lida.itens.length === 0) {
        aviso(`“${lida.nome}” ficou de fora: nenhum alimento reconhecido nela.`);
        continue;
      }
      if (saida.length >= REFEICOES_POR_SECAO) {
        aviso(`O texto passou de ${REFEICOES_POR_SECAO} refeições por dia: o resto ficou de fora.`);
        break;
      }
      if (lida.itens.length > ITENS_POR_OPCAO) aviso(`“${lida.nome}” passou de ${ITENS_POR_OPCAO} alimentos: o resto ficou de fora.`);
      const itens = lida.itens.slice(0, ITENS_POR_OPCAO).map(({ lido, ou }): ItemDieta => {
        let observacao = [lido.medida, ou.length ? `Ou: ${ou.join(' · ')}` : null].filter(Boolean).join('. ') || null;
        if (observacao && observacao.length > OBSERVACAO_DO_ITEM_MAXIMO) {
          observacao = cortar(observacao, OBSERVACAO_DO_ITEM_MAXIMO);
          aviso(`A observação de “${lido.nome}” passou de ${OBSERVACAO_DO_ITEM_MAXIMO} caracteres e foi cortada.`);
        }
        const alimento = acharAlimento(lido.nome, porChave, ensinados);
        alimentos += 1;
        if (!alimento) semVinculo += 1;
        if (lido.quantidade === null) semQuantidade += 1;
        const base = { ...novoItem(), quantidade: lido.quantidade, unidade: lido.unidade, observacao };
        return alimento
          ? recalcularItem({ ...base, alimentoId: alimento.id, nome: alimento.nome, manual: false }, alimento)
          : { ...base, nome: cortar(lido.nome, NOME_DO_ITEM_MAXIMO) };
      });
      const refeicao = novaRefeicao(lida.nome);
      saida.push({
        ...refeicao,
        horario: lida.horario,
        observacao: lida.observacao.length ? cortar(lida.observacao.join(' '), OBSERVACAO_DA_REFEICAO_MAXIMO) : null,
        opcoes: [{ ...refeicao.opcoes[0], itens }],
      });
    }
    return saida;
  };
  const refeicoes = umaSo ? montar(variacoes[0].refeicoes) : variacoes.length ? [] : montar(raiz.refeicoes);
  const variacoesFinais: VariacaoDaDieta[] = umaSo ? [] : variacoes.map((v) => ({ uid: novoUid(), rotulo: v.rotulo, dias: v.dias, refeicoes: montar(v.refeicoes) }));

  if (substituicoes > 0) aviso(`${substituicoes === 1 ? '1 alimento foi lido' : `${substituicoes} alimentos foram lidos`} como substituição: o primeiro é o item e os outros foram para a observação “Ou: …”, fora do total.`);
  if (bordaNaLegenda) aviso('Este PDF agrupa as substituições por uma borda, que não vem no texto colado: todos os alimentos entraram como itens e o total do dia soma os substitutos. Confira antes de publicar.');
  if (semQuantidade > 0) aviso(`${semQuantidade === 1 ? '1 alimento ficou' : `${semQuantidade} alimentos ficaram`} sem quantidade (medida caseira sem o peso, ou nada escrito): a medida foi para a observação; informe a quantidade no editor antes de publicar.`);
  if (orientacoes.length > ORIENTACOES_MAXIMO) aviso(`O texto passou de ${ORIENTACOES_MAXIMO} orientações: o resto ficou de fora.`);
  const orientacoesFinais = orientacoes.slice(0, ORIENTACOES_MAXIMO).filter((o) => o.texto.trim()).map((o) => ({ titulo: o.titulo, texto: cortar(o.texto.trim(), TEXTO_DA_ORIENTACAO_MAXIMO) }));
  const total = refeicoes.length + variacoesFinais.reduce((n, v) => n + v.refeicoes.length, 0);
  return {
    refeicoes,
    variacoes: variacoesFinais,
    orientacoes: orientacoesFinais,
    aguaLitros,
    resumo: { refeicoes: total, alimentos, semVinculo, semQuantidade, variacoes: variacoesFinais.length, orientacoes: orientacoesFinais.length },
    avisos,
    ignoradas,
  };
}

// ---- Para o editor ----

/** Plano sem nenhum alimento (nem em variação): o texto o substitui. */
const semAlimento = (c: ConteudoDieta) => secoesDaDieta(c).every((s) => s.refeicoes.every((r) => r.opcoes.every((o) => o.itens.length === 0)));

/**
 * Plano vazio, ou texto com variações por dia (não se juntam às refeições que o plano já tem): SUBSTITUIR as refeições e as
 * variações. Senão, ACRESCENTAR as refeições lidas ao fim da seção aberta.
 */
export function modoDeTrazerDieta(atual: ConteudoDieta, lida: Pick<LeituraDaDieta, 'variacoes'>): 'SUBSTITUIR' | 'ADICIONAR' {
  return semAlimento(atual) || lida.variacoes.length > 0 ? 'SUBSTITUIR' : 'ADICIONAR';
}

/** Como a folha chama a ação: "Trazer para o editor" no plano vazio, "Adicionar ao plano" ou "Trocar as refeições do plano". */
export function rotuloDeTrazerDieta(atual: ConteudoDieta, lida: Pick<LeituraDaDieta, 'variacoes'>): string {
  if (semAlimento(atual)) return 'Trazer para o editor';
  return modoDeTrazerDieta(atual, lida) === 'ADICIONAR' ? 'Adicionar ao plano' : 'Trocar as refeições do plano';
}

/** Quantas refeições lidas cabem na seção aberta ao acrescentar (limite de {@link REFEICOES_POR_SECAO} do servidor). */
export function refeicoesQueCabem(jaTem: number, lida: Pick<LeituraDaDieta, 'refeicoes'>): number {
  return Math.max(0, Math.min(lida.refeicoes.length, REFEICOES_POR_SECAO - jaTem));
}

/**
 * O rascunho depois de trazer (uids novos): substitui refeições e variações (o resto do plano fica) ou acrescenta ao fim da
 * seção aberta (`secao`: `null` = a raiz). As orientações lidas entram no fim das do plano e a água só onde o plano não tem.
 */
export function trazerDietaDeTexto(atual: ConteudoDieta, lida: LeituraDaDieta, secao: string | null): ConteudoDieta {
  const comRefeicoes = modoDeTrazerDieta(atual, lida) === 'SUBSTITUIR'
    ? aplicarReceitaDeDieta(atual, { refeicoes: lida.refeicoes, variacoes: lida.variacoes })
    : mudarRefeicoesDaSecao(atual, secao, (r) => [...r, ...comUidsNovos(lida.refeicoes).slice(0, refeicoesQueCabem(r.length, lida))]);
  return {
    ...comRefeicoes,
    orientacoes: [...atual.orientacoes, ...lida.orientacoes].slice(0, ORIENTACOES_MAXIMO),
    aguaLitros: atual.aguaLitros ?? lida.aguaLitros,
  };
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** "5 refeições · 23 alimentos · 4 sem vínculo", como a folha mostra. */
export function textoDoResumoDaDieta(r: LeituraDaDieta['resumo']): string {
  return `${plural(r.refeicoes, 'refeição', 'refeições')} · ${plural(r.alimentos, 'alimento', 'alimentos')} · ${r.semVinculo} sem vínculo`;
}

/** A quantidade do item na prévia: "100 g", "2 un", ou "sem quantidade". */
export const quantidadeNaPrevia = (i: Pick<ItemDieta, 'quantidade' | 'unidade'>) => (i.quantidade === null ? 'sem quantidade' : `${formatar(i.quantidade)} ${i.unidade}`);
