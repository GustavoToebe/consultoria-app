import type { ItemDoSino, PreferenciasDoSino } from '../api/tipos';
import type { Novidade } from '../novidades/leitura';
import { textoDaSemana } from '../novidades/regras';
import { plural, segundaDaSemana } from './formatos';

/**
 * Regras puras do sino (central de notificações): contador, as linhas de "Para você" e de "Novidades", os períodos, ícone por tipo e
 * destino válido. A tela só desenha. O dia é o de Brasília (UTC−3 fixo, como `dataEmBrasilia`).
 */

/** O contador mostra até este valor; acima dele, "99+". */
export const LIMITE_DO_CONTADOR = 99;

/** O texto da bolinha do sino: vazio sem não lidas, o número até 99 e "99+" acima. */
export function contagemParaTela(naoLidas: number): string {
  const n = Math.max(0, Math.trunc(naoLidas) || 0);
  if (n === 0) return '';
  return n > LIMITE_DO_CONTADOR ? `${LIMITE_DO_CONTADOR}+` : String(n);
}

/** Para o leitor de tela: "3 notificações não lidas". */
export function rotuloDoContador(naoLidas: number): string {
  const n = Math.max(0, Math.trunc(naoLidas) || 0);
  if (n === 0) return 'Nenhuma notificação não lida';
  if (n > LIMITE_DO_CONTADOR) return `Mais de ${LIMITE_DO_CONTADOR} notificações não lidas`;
  return n === 1 ? '1 notificação não lida' : `${n} notificações não lidas`;
}

/** Só rota interna do app (o mesmo formato da Central e da API): começa com "/", sem "//", esquema nem host; query simples no fim. */
const DESTINO = /^\/([A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+)*)?(\?[A-Za-z0-9_=&.-]*)?$/;

/** A rota para navegar, ou `null` se o destino não vale (ausente, URL externa, fora do formato). Nunca navega para URL externa. */
export function destinoValido(destino: string | null | undefined): string | null {
  return typeof destino === 'string' && destino.length <= 200 && DESTINO.test(destino) ? destino : null;
}

/** O nome do ícone (a tela traduz para o `lucide`): um por tipo, `sino` para o que não se conhece. */
export type IconeDoSino = 'calendario' | 'treino' | 'alerta' | 'nota' | 'cobranca' | 'pausa' | 'retorno' | 'satisfacao' | 'exame' | 'desafio' | 'mensagem' | 'comunicado' | 'conquista' | 'novidade' | 'interessado' | 'contrato' | 'pago' | 'sino';

const ICONES: Readonly<Record<string, IconeDoSino>> = {
  COMPROMISSO: 'calendario',
  PLANO_LIBERADO: 'treino',
  ATUALIZACAO_ATENCAO: 'alerta',
  NOTA_NO_TREINO: 'nota',
  COBRANCA_ATRASADA: 'cobranca',
  ACESSO_PAUSADO: 'pausa',
  REENGAJAMENTO: 'retorno',
  SATISFACAO: 'satisfacao',
  EXAME_ENVIADO: 'exame',
  DESAFIO: 'desafio',
  DESAFIO_RESULTADO: 'desafio',
  MENSAGEM: 'mensagem',
  AUTOMACAO_REVISAR: 'mensagem',
  AUTOMACAO_RESPOSTA: 'mensagem',
  COMUNICADO: 'comunicado',
  EMBLEMAS: 'conquista',
  INSCRICAO_NOVA: 'interessado',
  INSCRICAO_PAGA: 'interessado',
  RETORNOS_DO_DIA: 'retorno',
  INSCRICAO_RECEBIDA: 'interessado',
  ALUNO_RECEBIDO: 'interessado',
  TESTE_GRATIS: 'cobranca',
  NOVIDADE: 'novidade',
  ATRASO_AVISADO: 'calendario',
  CONTRATO_ASSINADO: 'contrato',
  COBRANCA_PAGA: 'pago',
};

export const iconeDoTipo = (tipo: string): IconeDoSino => (Object.hasOwn(ICONES, tipo) ? ICONES[tipo] : 'sino');

const DIA_MS = 86_400_000;
/** "AAAA-MM-DDTHH:MM…" no relógio de Brasília. */
const relogio = (instante: number): string => new Date(instante - 3 * 3600 * 1000).toISOString();
const diasEntre = (de: string, ate: string) => Math.round((Date.parse(ate) - Date.parse(de)) / DIA_MS);
const hojeEm = (agora: Date) => relogio(agora.getTime()).slice(0, 10);

/** "16/12", com o ano em outro ano. */
function dataCurta(dia: string, hoje: string): string {
  const [a, m, d] = dia.split('-');
  return a === hoje.slice(0, 4) ? `${d}/${m}` : `${d}/${m}/${a}`;
}

/** Uma linha da lista do sino: um aviso, vários iguais do mesmo dia, um comunicado, uma novidade ou uma semana delas. */
export interface LinhaDoSino {
  id: string;
  tipo: string;
  titulo: string;
  texto: string;
  /** AAAA-MM-DD (Brasília); decide o período. */
  dia: string;
  /** A hora (hoje e ontem) ou "16/12"; vazio quando o período ou o texto já dizem a data. */
  quando: string;
  lida: boolean;
  /** Os itens por baixo da linha (notificações ou, com `tipo` NOVIDADE, novidades) e os que faltam ler. */
  ids: string[];
  naoLidas: string[];
  abre: 'comunicado' | 'novidade' | 'destino' | null;
  destino: string | null;
}

/**
 * Os avisos da equipe que, repetidos no mesmo dia, viram uma linha só, e a lista que ela abre. Conta avisos, não alunos: o
 * aviso não guarda de quem é, e um aluno pode gerar mais de um.
 */
const VARIOS: Readonly<Record<string, { titulo: (n: number) => string; destino: string }>> = {
  ATUALIZACAO_ATENCAO: { titulo: (n) => `${n} atualizações com pontos de atenção`, destino: '/treinador/atualizacoes?comAtencao=true' },
  NOTA_NO_TREINO: { titulo: (n) => `${n} notas no treino`, destino: '/treinador/alunos' },
  COBRANCA_ATRASADA: { titulo: (n) => `${n} pagamentos atrasados`, destino: '/treinador/financeiro?aba=cobrancas&situacao=VENCIDA' },
  ACESSO_PAUSADO: { titulo: (n) => `${n} acessos pausados por atraso`, destino: '/treinador/alunos?emAtraso=true' },
  EXAME_ENVIADO: { titulo: (n) => `${n} exames enviados`, destino: '/treinador/alunos' },
  INSCRICAO_NOVA: { titulo: (n) => `${n} interessados novos`, destino: '/treinador/interessados' },
  INSCRICAO_PAGA: { titulo: (n) => `${n} interessados pagaram, falta aprovar`, destino: '/treinador/interessados' },
  ATRASO_AVISADO: { titulo: (n) => `${n} atrasos avisados`, destino: '/treinador/atualizacoes?situacao=AVISARAM_ATRASO' },
  CONTRATO_ASSINADO: { titulo: (n) => `${n} contratos assinados`, destino: '/treinador/contratos' },
  COBRANCA_PAGA: { titulo: (n) => `${n} cobranças pagas`, destino: '/treinador/financeiro?aba=cobrancas&situacao=PAGA' },
};

/**
 * "Para você": avisos e comunicados, na ordem da API (do mais novo ao mais antigo). Os iguais do mesmo dia (`VARIOS`) viram uma linha
 * no lugar do mais novo. Instante inválido fica de fora (nunca vem da API).
 * shortcut: agrupa o que já foi carregado; um grupo cortado pela página cresce ao carregar mais.
 */
export function linhasDosAvisos(itens: readonly ItemDoSino[], agora: Date = new Date()): LinhaDoSino[] {
  const hoje = hojeEm(agora);
  const grupos: { chave: string; dia: string; itens: ItemDoSino[] }[] = [];
  for (const item of itens) {
    const instante = Date.parse(item.criadaEm);
    if (Number.isNaN(instante)) continue;
    const dia = relogio(instante).slice(0, 10);
    const chave = Object.hasOwn(VARIOS, item.tipo) ? `${item.tipo} ${dia}` : item.id;
    const grupo = grupos.find((g) => g.chave === chave);
    if (grupo) grupo.itens.push(item);
    else grupos.push({ chave, dia, itens: [item] });
  }
  return grupos.map(({ dia, itens: doGrupo }) => {
    const [item] = doGrupo;
    const varios = doGrupo.length > 1 ? VARIOS[item.tipo] : null;
    const destino = destinoValido(varios ? varios.destino : item.destino);
    const naoLidas = doGrupo.filter((i) => !i.lida).map((i) => i.id);
    return {
      id: item.id,
      tipo: item.tipo,
      titulo: varios ? varios.titulo(doGrupo.length) : item.titulo,
      texto: varios ? 'Abra a lista para ver cada um.' : item.texto,
      dia,
      quando: diasEntre(dia, hoje) <= 1 ? relogio(Date.parse(item.criadaEm)).slice(11, 16) : dataCurta(dia, hoje),
      lida: naoLidas.length === 0,
      ids: doGrupo.map((i) => i.id),
      naoLidas,
      abre: item.origem === 'COMUNICADO' ? 'comunicado' : destino ? 'destino' : null,
      destino,
    };
  });
}

/**
 * "Novidades": cada destaque numa linha; as outras, uma linha por semana (de segunda a domingo), no lugar da mais nova dela, que abre a
 * página naquele período. `lista` já vem do mais novo ao mais antigo. `vistas` nulo = estado desconhecido: nada aparece como não lido.
 */
export function linhasDasNovidades(lista: readonly Novidade[], vistas: ReadonlySet<string> | null, agora: Date = new Date()): LinhaDoSino[] {
  const hoje = hojeEm(agora);
  const linhas: LinhaDoSino[] = [];
  for (const n of lista) {
    const naoLidas = vistas && !vistas.has(n.id) ? [n.id] : [];
    const semana = segundaDaSemana(n.data);
    const daSemana = n.destaque ? undefined : linhas.find((l) => l.id === `semana-${semana}`);
    if (daSemana) {
      daSemana.ids.push(n.id);
      daSemana.naoLidas.push(...naoLidas);
    } else {
      linhas.push({
        id: n.destaque ? n.id : `semana-${semana}`,
        tipo: 'NOVIDADE',
        titulo: n.destaque ? n.titulo : 'Novidades da semana',
        texto: n.destaque ? n.resumo : '',
        dia: n.data,
        // A novidade só tem data: em "Hoje" e "Ontem" o período já diz tudo; a semana traz o próprio intervalo.
        quando: n.destaque && diasEntre(n.data, hoje) > 1 ? dataCurta(n.data, hoje) : '',
        lida: true,
        ids: [n.id],
        naoLidas,
        abre: n.destaque ? 'novidade' : 'destino',
        destino: n.destaque ? null : `/treinador/novidades?semana=${semana}`,
      });
    }
  }
  return linhas.map((l) => ({
    ...l,
    lida: l.naoLidas.length === 0,
    texto: l.abre === 'novidade' ? l.texto : `${textoDaSemana(segundaDaSemana(l.dia))} · ${plural(l.ids.length, 'melhoria', 'melhorias')}`,
  }));
}

/** "Hoje", "Ontem", "Esta semana" (desde segunda) e "Mais antigas", na ordem de entrada; período vazio não aparece. */
export function agruparPorPeriodo<T extends { dia: string }>(linhas: readonly T[], agora: Date = new Date()): { rotulo: string; linhas: T[] }[] {
  const hoje = hojeEm(agora);
  const segunda = segundaDaSemana(hoje);
  const grupos: { rotulo: string; linhas: T[] }[] = [];
  for (const linha of linhas) {
    const dias = diasEntre(linha.dia, hoje);
    const rotulo = dias <= 0 ? 'Hoje' : dias === 1 ? 'Ontem' : linha.dia >= segunda ? 'Esta semana' : 'Mais antigas';
    const grupo = grupos.find((g) => g.rotulo === rotulo);
    if (grupo) grupo.linhas.push(linha);
    else grupos.push({ rotulo, linhas: [linha] });
  }
  return grupos;
}

/**
 * O corpo do comunicado para o leitor de Markdown das novidades, que ainda não desenha imagem: `![texto](url)` sai inteiro
 * (sem sobrar "!" nem virar link). shortcut: imagem fora do corpo; quando o leitor ganhar imagem (decisão 5 do plano), tirar.
 */
export const corpoSemImagens = (corpo: string): string => corpo.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\n{3,}/g, '\n\n').trim();

/** Os avisos que cada um liga ou desliga no próprio sino, com quem pode ver (o espelho de `AvisoDoSino`, na API). */
const DO_SINO: readonly { campo: keyof PreferenciasDoSino; rotulo: string; permissoes: readonly string[]; chave?: 'contratosHabilitados' | 'cobrancaOnline' }[] = [
  { campo: 'atraso', rotulo: 'Atraso avisado na atualização', permissoes: ['ATUALIZACAO_LER', 'ALUNO_SENSIVEL_LER'] },
  { campo: 'mensagem', rotulo: 'Resposta de aluno às mensagens', permissoes: ['ALUNO_LER', 'ALUNO_SENSIVEL_LER', 'REGISTRO_LER'] },
  { campo: 'contrato', rotulo: 'Contrato assinado', permissoes: ['ALUNO_LER', 'CONTRATO_LER'], chave: 'contratosHabilitados' },
  { campo: 'cobrancaPaga', rotulo: 'Cobrança paga online', permissoes: ['ALUNO_LER', 'FINANCEIRO_LER'], chave: 'cobrancaOnline' },
  { campo: 'interessado', rotulo: 'Interessado (novo ou que pagou)', permissoes: ['INSCRICAO_LER'] },
];

/** Os interruptores que esta pessoa vê: só os que ela pode ver e que existem na consultoria. */
export const interruptoresDoSino = (pode: (permissao: string) => boolean, chaves: { contratosHabilitados: boolean; cobrancaOnline: boolean }) =>
  DO_SINO.filter((i) => i.permissoes.every(pode) && (!i.chave || chaves[i.chave]));
