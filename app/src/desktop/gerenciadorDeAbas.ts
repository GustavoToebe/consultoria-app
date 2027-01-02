import { ehDesktop } from '../plataforma/ambiente';
import { invocarComandoDesktop } from '../plataforma/ponteDesktop';
import { cacheImagensDesktop } from './cacheImagensDesktop';

export type IconeAbaDesktop =
  | 'inicio'
  | 'alunos'
  | 'ficha'
  | 'agenda'
  | 'tarefas'
  | 'foco'
  | 'treino'
  | 'dieta'
  | 'mobilidade'
  | 'biblioteca'
  | 'planejamento'
  | 'financeiro'
  | 'comunidade'
  | 'contratos'
  | 'numeros'
  | 'atualizacoes'
  | 'interessados'
  | 'mensagens'
  | 'vitrine'
  | 'automacoes'
  | 'configuracoes'
  | 'conta'
  | 'ajuda';

export interface SnapshotScrollContainer {
  seletor: string;
  scrollTop: number;
  scrollLeft: number;
}

export interface SnapshotFocoCampo {
  seletor: string;
  selectionStart: number | null;
  selectionEnd: number | null;
}

export interface SnapshotContextoDomAba {
  scrollY: number;
  scrollX: number;
  containers: SnapshotScrollContainer[];
  foco: SnapshotFocoCampo | null;
  capturadoEm: number;
}

export interface TelemetriaDesempenhoAbas {
  ultimaTrocaAbaMs: number | null;
  totalTrocasAba: number;
  limiteAbasAtivas: number;
}

export interface AbaDesktop {
  id: string;
  rota: string;
  titulo: string;
  icone: IconeAbaDesktop;
  fixada: boolean;
  alteracoesNaoSalvas: boolean;
  historico: string[];
  indiceHistorico: number;
  scrollY: number;
  contextoDom?: SnapshotContextoDomAba;
  ultimoAcessoEm: number;
  hibernada: boolean;
}

export interface EstadoDivisaoDesktop {
  ativa: boolean;
  orientacao: 'horizontal' | 'vertical';
  rotaSecundaria: string | null;
  tituloSecundario: string;
  maximizado: 'nenhum' | 'principal' | 'secundario';
}

export interface EstadoAbasDesktop {
  abas: AbaDesktop[];
  abaAtivaId: string;
  abasFechadas: AbaDesktop[];
  divisao: EstadoDivisaoDesktop;
}

export interface CoordenadasDestaque {
  x?: number;
  y?: number;
  largura?: number;
  altura?: number;
}

export interface ResultadoDestacarAba {
  label: string;
  token: string;
}

export interface AlvoEncaixeJanela {
  label: string;
  x: number;
  y: number;
  largura: number;
  altura: number;
  ehPrincipal: boolean;
}

export interface PayloadAbaRecebida {
  abaJson: string;
  indiceDestino?: number | null;
}

export const EVENTO_ABA_RECEBIDA = 'overtraining:aba-recebida';
export const EVENTO_JANELA_VISIBILIDADE = 'overtraining:janela-visibilidade';

const LIMITE_PILHA_FECHADAS = 20;
const LIMITE_HISTORICO_ABA = 50;
const LIMITE_CONTAINERS_SNAPSHOT = 20;
let sequenciaAba = 0;

const limpezasPorAba = new Map<string, Set<() => void>>();
let ultimaTrocaAbaMsLocal: number | null = null;
let totalTrocasAbaLocal = 0;

/**
 * Calcula o limite adaptativo de abas mantidas quentes em memória conforme a RAM do dispositivo:
 * - ≤ 4 GB → 4 abas quentes
 * - 8 GB (ou desconhecida) → 6 abas quentes
 * - ≥ 16 GB → 10 abas quentes
 */
export function calcularLimiteAbasAtivas(memoriaGb?: number): number {
  let ram = memoriaGb;
  if (ram === undefined && typeof navigator !== 'undefined') {
    const nav = navigator as { deviceMemory?: unknown };
    if (typeof nav.deviceMemory === 'number' && Number.isFinite(nav.deviceMemory)) {
      ram = nav.deviceMemory;
    }
  }
  if (typeof ram === 'number' && Number.isFinite(ram) && ram > 0) {
    if (ram <= 4) return 4;
    if (ram >= 16) return 10;
  }
  return 6;
}

/**
 * Registra um listener/callback de limpeza associado a uma aba específica.
 * Retorna função para remover o registro manualmente.
 */
export function registrarLimpezaDaAba(abaId: string, limpeza: () => void): () => void {
  let conjunto = limpezasPorAba.get(abaId);
  if (!conjunto) {
    conjunto = new Set();
    limpezasPorAba.set(abaId, conjunto);
  }
  conjunto.add(limpeza);
  return () => {
    const atual = limpezasPorAba.get(abaId);
    if (!atual) return;
    atual.delete(limpeza);
    if (atual.size === 0) {
      limpezasPorAba.delete(abaId);
    }
  };
}

/**
 * Libera recursos associados a uma aba quando ela é fechada ou hibernada:
 * revoga Blob URLs dessa aba no `cacheImagensDesktop` e executa/descarta listeners registrados.
 */
export function limparRecursosDaAba(abaId: string): { imagensLiberadas: number; listenersExecutados: number } {
  if (!abaId) return { imagensLiberadas: 0, listenersExecutados: 0 };
  const imagensLiberadas = cacheImagensDesktop.limparPorAba(abaId);
  const conjunto = limpezasPorAba.get(abaId);
  let listenersExecutados = 0;
  if (conjunto) {
    limpezasPorAba.delete(abaId);
    for (const limpar of conjunto) {
      try {
        limpar();
      } catch {
        // Isola erro de um listener para não impedir a limpeza dos demais.
      }
      listenersExecutados += 1;
    }
  }
  return { imagensLiberadas, listenersExecutados };
}

function escaparValorAtributo(valor: string): string {
  return valor.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function identificarElementoDom(el: Element): string | null {
  if (el.id) {
    return `[id="${escaparValorAtributo(el.id)}"]`;
  }
  const testId = el.getAttribute?.('data-testid');
  if (testId) {
    return `[data-testid="${escaparValorAtributo(testId)}"]`;
  }
  const scrollId = el.getAttribute?.('data-scroll-id');
  if (scrollId) {
    return `[data-scroll-id="${escaparValorAtributo(scrollId)}"]`;
  }
  const nome = el.getAttribute?.('name');
  if (nome && el.tagName) {
    return `${el.tagName.toLowerCase()}[name="${escaparValorAtributo(nome)}"]`;
  }
  return null;
}

/**
 * Captura snapshot leve do contexto visual da aba ativa (sem armazenar conteúdo textual/PII):
 * posição de rolagem da janela, `scrollTop`/`scrollLeft` de containers identificados e
 * seleção (`selectionStart`/`selectionEnd`) do campo focado.
 */
export function capturarContextoDomAba(): SnapshotContextoDomAba {
  const agora = Date.now();
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { scrollY: 0, scrollX: 0, containers: [], foco: null, capturadoEm: agora };
  }

  const scrollY = Math.max(0, Math.round(typeof window.scrollY === 'number' ? window.scrollY : 0));
  const scrollX = Math.max(0, Math.round(typeof window.scrollX === 'number' ? window.scrollX : 0));
  const containers: SnapshotScrollContainer[] = [];

  try {
    const candidatos = document.querySelectorAll?.('[data-scroll-id], [data-testid], [id]');
    if (candidatos) {
      const vistos = new Set<string>();
      for (let i = 0; i < candidatos.length && containers.length < LIMITE_CONTAINERS_SNAPSHOT; i += 1) {
        const el = candidatos[i] as Element & { scrollTop?: number; scrollLeft?: number };
        const scrollTop = typeof el.scrollTop === 'number' ? Math.max(0, Math.round(el.scrollTop)) : 0;
        const scrollLeft = typeof el.scrollLeft === 'number' ? Math.max(0, Math.round(el.scrollLeft)) : 0;
        if (scrollTop === 0 && scrollLeft === 0) continue;
        const seletor = identificarElementoDom(el);
        if (!seletor || vistos.has(seletor)) continue;
        vistos.add(seletor);
        containers.push({ seletor, scrollTop, scrollLeft });
      }
    }
  } catch {
    // Ambiente de teste sem suporte completo a querySelectorAll.
  }

  let foco: SnapshotFocoCampo | null = null;
  try {
    const ativo = document.activeElement as
      | (Element & { selectionStart?: number | null; selectionEnd?: number | null })
      | null;
    if (ativo && ativo !== document.body && ativo !== document.documentElement) {
      const seletor = identificarElementoDom(ativo);
      if (seletor) {
        foco = {
          seletor,
          selectionStart: typeof ativo.selectionStart === 'number' ? ativo.selectionStart : null,
          selectionEnd: typeof ativo.selectionEnd === 'number' ? ativo.selectionEnd : null,
        };
      }
    }
  } catch {
    // Ignora caso activeElement não esteja disponível.
  }

  return { scrollY, scrollX, containers, foco, capturadoEm: agora };
}

/**
 * Restaura rolagem, containers roláveis e foco/cursor salvos no snapshot da aba.
 */
export function restaurarContextoDomAba(snapshot?: SnapshotContextoDomAba | null): void {
  if (!snapshot || typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }

  try {
    if (typeof window.scrollTo === 'function') {
      window.scrollTo(snapshot.scrollX, snapshot.scrollY);
    }
  } catch {
    // Ignora ambientes sem scrollTo.
  }

  if (typeof document.querySelector === 'function') {
    for (const item of snapshot.containers) {
      try {
        const el = document.querySelector(item.seletor) as
          | (Element & { scrollTop?: number; scrollLeft?: number })
          | null;
        if (!el) continue;
        el.scrollTop = item.scrollTop;
        el.scrollLeft = item.scrollLeft;
      } catch {
        // Ignora seletor inválido ou elemento ausente.
      }
    }

    if (snapshot.foco) {
      try {
        const campo = document.querySelector(snapshot.foco.seletor) as
          | (HTMLElement & {
              setSelectionRange?: (start: number, end: number) => void;
            })
          | null;
        if (campo && typeof campo.focus === 'function') {
          campo.focus({ preventScroll: true });
          if (
            typeof campo.setSelectionRange === 'function' &&
            snapshot.foco.selectionStart !== null
          ) {
            campo.setSelectionRange(
              snapshot.foco.selectionStart,
              snapshot.foco.selectionEnd ?? snapshot.foco.selectionStart,
            );
          }
        }
      } catch {
        // Ignora caso o campo não aceite seleção ou não exista mais na tela.
      }
    }
  }
}

export function registrarLatenciaTrocaAba(duracaoMs: number): void {
  if (!Number.isFinite(duracaoMs) || duracaoMs < 0) return;
  ultimaTrocaAbaMsLocal = Math.round(duracaoMs * 100) / 100;
  totalTrocasAbaLocal += 1;
}

export function obterTelemetriaDesempenhoAbas(): TelemetriaDesempenhoAbas {
  return {
    ultimaTrocaAbaMs: ultimaTrocaAbaMsLocal,
    totalTrocasAba: totalTrocasAbaLocal,
    limiteAbasAtivas: calcularLimiteAbasAtivas(),
  };
}

function gerarIdAba(): string {
  sequenciaAba += 1;
  return `aba-${Date.now().toString(36)}-${sequenciaAba.toString(36)}`;
}

export function normalizarRotaAba(rota: string, padrao = '/treinador'): string {
  const limpa = rota.trim();
  if (!limpa.startsWith('/') || limpa.startsWith('//')) {
    return padrao;
  }
  return limpa;
}

/**
 * Infere título limpo (sem expor dados sensíveis) e ícone a partir da rota interna do app.
 */
export function rotuloEIconeDaRota(rota: string): { titulo: string; icone: IconeAbaDesktop } {
  const limpa = rota.split('?')[0].split('#')[0];

  if (limpa === '/treinador' || limpa === '/treinador/') return { titulo: 'Início', icone: 'inicio' };
  if (limpa === '/aluno' || limpa === '/aluno/') return { titulo: 'Início', icone: 'inicio' };

  if (limpa === '/treinador/alunos' || limpa === '/treinador/alunos/') {
    return { titulo: 'Alunos', icone: 'alunos' };
  }
  if (limpa === '/treinador/alunos/novo') {
    return { titulo: 'Novo aluno', icone: 'alunos' };
  }
  if (limpa.startsWith('/treinador/alunos/')) {
    return { titulo: 'Ficha do aluno', icone: 'ficha' };
  }
  if (limpa.startsWith('/treinador/agenda')) {
    return { titulo: 'Agenda', icone: 'agenda' };
  }
  if (limpa === '/treinador/tarefas') {
    return { titulo: 'Tarefas', icone: 'tarefas' };
  }
  if (limpa === '/treinador/foco') {
    return { titulo: 'Foco', icone: 'foco' };
  }
  if (limpa.startsWith('/treinador/treinos/')) {
    return { titulo: 'Editor de Treino', icone: 'treino' };
  }
  if (limpa.startsWith('/treinador/treinos')) {
    return { titulo: 'Treinos', icone: 'treino' };
  }
  if (limpa.startsWith('/treinador/dietas/')) {
    return { titulo: 'Editor de Dieta', icone: 'dieta' };
  }
  if (limpa.startsWith('/treinador/dietas')) {
    return { titulo: 'Dietas', icone: 'dieta' };
  }
  if (limpa.startsWith('/treinador/mobilidade')) {
    return { titulo: 'Mobilidade', icone: 'mobilidade' };
  }
  if (limpa.startsWith('/treinador/biblioteca')) {
    return { titulo: 'Biblioteca', icone: 'biblioteca' };
  }
  if (limpa.startsWith('/treinador/planejamento')) {
    return { titulo: 'Planejamento', icone: 'planejamento' };
  }
  if (limpa.startsWith('/treinador/financeiro')) {
    return { titulo: 'Financeiro', icone: 'financeiro' };
  }
  if (limpa.startsWith('/treinador/comunidade') || limpa.startsWith('/aluno/comunidade')) {
    return { titulo: 'Comunidade', icone: 'comunidade' };
  }
  if (limpa.startsWith('/treinador/contratos') || limpa.startsWith('/aluno/contrato')) {
    return { titulo: 'Contratos', icone: 'contratos' };
  }
  if (limpa.startsWith('/treinador/numeros')) {
    return { titulo: 'Números', icone: 'numeros' };
  }
  if (limpa.startsWith('/treinador/atualizacoes')) {
    return { titulo: 'Atualizações', icone: 'atualizacoes' };
  }
  if (limpa.startsWith('/treinador/sem-registro')) {
    return { titulo: 'Sem registro', icone: 'alunos' };
  }
  if (limpa.startsWith('/treinador/mensagens')) {
    return { titulo: 'Mensagens', icone: 'mensagens' };
  }
  if (limpa.startsWith('/treinador/interessados')) {
    return { titulo: 'Interessados', icone: 'interessados' };
  }
  if (limpa.startsWith('/treinador/vitrine')) {
    return { titulo: 'Vitrine', icone: 'vitrine' };
  }
  if (limpa.startsWith('/treinador/automacoes')) {
    return { titulo: 'Automações', icone: 'automacoes' };
  }
  if (limpa.startsWith('/treinador/configuracoes')) {
    return { titulo: 'Configurações', icone: 'configuracoes' };
  }
  if (limpa.startsWith('/treinador/ajuda') || limpa.startsWith('/aluno/ajuda')) {
    return { titulo: 'Ajuda', icone: 'ajuda' };
  }
  if (limpa.startsWith('/treinador/minha-conta') || limpa.startsWith('/treinador/perfil') || limpa.startsWith('/aluno/conta')) {
    return { titulo: 'Conta', icone: 'conta' };
  }
  if (limpa.startsWith('/aluno/treino') || limpa.startsWith('/aluno/sessao')) {
    return { titulo: 'Treino', icone: 'treino' };
  }
  if (limpa.startsWith('/aluno/dieta') || limpa.startsWith('/aluno/lista-de-compras')) {
    return { titulo: 'Dieta', icone: 'dieta' };
  }
  if (limpa.startsWith('/aluno/cardio')) {
    return { titulo: 'Cardio', icone: 'treino' };
  }
  if (limpa.startsWith('/aluno/mobilidade')) {
    return { titulo: 'Mobilidade', icone: 'mobilidade' };
  }
  if (limpa.startsWith('/aluno/historico')) {
    return { titulo: 'Histórico', icone: 'agenda' };
  }

  return { titulo: 'Overtraining', icone: 'inicio' };
}

export function criarAba(
  rota: string,
  opcoes?: Partial<Pick<AbaDesktop, 'id' | 'titulo' | 'icone' | 'fixada' | 'alteracoesNaoSalvas' | 'historico' | 'indiceHistorico' | 'scrollY' | 'ultimoAcessoEm' | 'hibernada'>>,
): AbaDesktop {
  const rotaLimpa = normalizarRotaAba(rota);
  const inferido = rotuloEIconeDaRota(rotaLimpa);
  const historico = opcoes?.historico && opcoes.historico.length > 0 ? [...opcoes.historico] : [rotaLimpa];
  const indiceHistorico =
    opcoes?.indiceHistorico !== undefined
      ? Math.max(0, Math.min(opcoes.indiceHistorico, historico.length - 1))
      : historico.length - 1;

  return {
    id: opcoes?.id ?? gerarIdAba(),
    rota: rotaLimpa,
    titulo: opcoes?.titulo ?? inferido.titulo,
    icone: opcoes?.icone ?? inferido.icone,
    fixada: opcoes?.fixada ?? false,
    alteracoesNaoSalvas: opcoes?.alteracoesNaoSalvas ?? false,
    historico,
    indiceHistorico,
    scrollY: opcoes?.scrollY ?? 0,
    ultimoAcessoEm: opcoes?.ultimoAcessoEm ?? Date.now(),
    hibernada: opcoes?.hibernada ?? false,
  };
}

export function criarEstadoAbasInicial(
  rotaInicial = '/treinador',
  abaRestaurada?: Partial<AbaDesktop> | null,
): EstadoAbasDesktop {
  const primeiraAba = abaRestaurada
    ? criarAba(abaRestaurada.rota ?? rotaInicial, {
        ...abaRestaurada,
        id: abaRestaurada.id ?? gerarIdAba(),
        hibernada: false,
        ultimoAcessoEm: Date.now(),
      })
    : criarAba(rotaInicial);

  return {
    abas: [primeiraAba],
    abaAtivaId: primeiraAba.id,
    abasFechadas: [],
    divisao: {
      ativa: false,
      orientacao: 'horizontal',
      rotaSecundaria: null,
      tituloSecundario: '',
      maximizado: 'nenhum',
    },
  };
}

function ordenarFixadasPrimeiro(abas: AbaDesktop[]): AbaDesktop[] {
  const fixadas = abas.filter((a) => a.fixada);
  const normais = abas.filter((a) => !a.fixada);
  return [...fixadas, ...normais];
}

export function abrirNovaAba(
  estado: EstadoAbasDesktop,
  rota: string,
  opcoes?: { ativar?: boolean; indice?: number; titulo?: string; agora?: number },
): EstadoAbasDesktop {
  const agora = opcoes?.agora ?? Date.now();
  const nova = criarAba(rota, { titulo: opcoes?.titulo, ultimoAcessoEm: agora, hibernada: false });
  const lista = [...estado.abas];
  if (opcoes?.indice !== undefined && opcoes.indice >= 0 && opcoes.indice <= lista.length) {
    lista.splice(opcoes.indice, 0, nova);
  } else {
    lista.push(nova);
  }
  const abasOrdenadas = ordenarFixadasPrimeiro(lista);
  const ativar = opcoes?.ativar !== false;
  return {
    ...estado,
    abas: abasOrdenadas,
    abaAtivaId: ativar ? nova.id : estado.abaAtivaId,
  };
}

export function fecharAba(
  estado: EstadoAbasDesktop,
  id: string,
  opcoes?: { permitirFecharFixada?: boolean; rotaFallback?: string },
): EstadoAbasDesktop {
  const indice = estado.abas.findIndex((a) => a.id === id);
  if (indice === -1) return estado;
  const alvo = estado.abas[indice];
  if (alvo.fixada && !opcoes?.permitirFecharFixada) {
    return estado;
  }

  limparRecursosDaAba(id);

  const abasFechadas = [alvo, ...estado.abasFechadas].slice(0, LIMITE_PILHA_FECHADAS);
  const restantes = estado.abas.filter((a) => a.id !== id);

  if (restantes.length === 0) {
    const fallback = criarAba(opcoes?.rotaFallback ?? '/treinador');
    return {
      ...estado,
      abas: [fallback],
      abaAtivaId: fallback.id,
      abasFechadas,
    };
  }

  let proximaAtivaId = estado.abaAtivaId;
  if (estado.abaAtivaId === id) {
    const novoIndice = Math.min(indice, restantes.length - 1);
    proximaAtivaId = restantes[novoIndice].id;
  }

  return {
    ...estado,
    abas: restantes.map((a) =>
      a.id === proximaAtivaId ? { ...a, hibernada: false, ultimoAcessoEm: Date.now() } : a,
    ),
    abaAtivaId: proximaAtivaId,
    abasFechadas,
  };
}

export function reabrirUltimaAbaFechada(estado: EstadoAbasDesktop): EstadoAbasDesktop {
  if (estado.abasFechadas.length === 0) return estado;
  const [ultima, ...restoFechadas] = estado.abasFechadas;
  const restaurada: AbaDesktop = {
    ...ultima,
    id: gerarIdAba(),
    hibernada: false,
    ultimoAcessoEm: Date.now(),
  };
  return {
    ...estado,
    abas: ordenarFixadasPrimeiro([...estado.abas, restaurada]),
    abaAtivaId: restaurada.id,
    abasFechadas: restoFechadas,
  };
}

export function duplicarAba(estado: EstadoAbasDesktop, id: string): EstadoAbasDesktop {
  const indice = estado.abas.findIndex((a) => a.id === id);
  if (indice === -1) return estado;
  const origem = estado.abas[indice];
  const copia: AbaDesktop = {
    ...origem,
    id: gerarIdAba(),
    fixada: false,
    alteracoesNaoSalvas: false,
    historico: [...origem.historico],
    ultimoAcessoEm: Date.now(),
    hibernada: false,
  };
  const lista = [...estado.abas];
  lista.splice(indice + 1, 0, copia);
  return {
    ...estado,
    abas: ordenarFixadasPrimeiro(lista),
    abaAtivaId: copia.id,
  };
}

export function alternarFixarAba(estado: EstadoAbasDesktop, id: string): EstadoAbasDesktop {
  const existe = estado.abas.some((a) => a.id === id);
  if (!existe) return estado;
  const atualizadas = estado.abas.map((a) => (a.id === id ? { ...a, fixada: !a.fixada } : a));
  return {
    ...estado,
    abas: ordenarFixadasPrimeiro(atualizadas),
  };
}

export function fecharOutrasAbas(estado: EstadoAbasDesktop, idManter: string): EstadoAbasDesktop {
  const alvo = estado.abas.find((a) => a.id === idManter);
  if (!alvo) return estado;
  const removidas = estado.abas.filter((a) => a.id !== idManter && !a.fixada);
  if (removidas.length === 0) return estado;
  for (const removida of removidas) {
    limparRecursosDaAba(removida.id);
  }
  const mantidas = estado.abas.filter((a) => a.id === idManter || a.fixada);
  return {
    ...estado,
    abas: mantidas.map((a) =>
      a.id === idManter ? { ...a, hibernada: false, ultimoAcessoEm: Date.now() } : a,
    ),
    abaAtivaId: idManter,
    abasFechadas: [...removidas.reverse(), ...estado.abasFechadas].slice(0, LIMITE_PILHA_FECHADAS),
  };
}

export function fecharAbasADireita(estado: EstadoAbasDesktop, idReferencia: string): EstadoAbasDesktop {
  const indice = estado.abas.findIndex((a) => a.id === idReferencia);
  if (indice === -1 || indice === estado.abas.length - 1) return estado;
  const removidas = estado.abas.slice(indice + 1).filter((a) => !a.fixada);
  if (removidas.length === 0) return estado;
  for (const removida of removidas) {
    limparRecursosDaAba(removida.id);
  }
  const idsRemovidas = new Set(removidas.map((a) => a.id));
  const mantidas = estado.abas.filter((a) => !idsRemovidas.has(a.id));
  const ativaAindaExiste = mantidas.some((a) => a.id === estado.abaAtivaId);
  const novaAtivaId = ativaAindaExiste ? estado.abaAtivaId : idReferencia;
  return {
    ...estado,
    abas: mantidas.map((a) =>
      a.id === novaAtivaId ? { ...a, hibernada: false, ultimoAcessoEm: Date.now() } : a,
    ),
    abaAtivaId: novaAtivaId,
    abasFechadas: [...removidas.reverse(), ...estado.abasFechadas].slice(0, LIMITE_PILHA_FECHADAS),
  };
}

export function reordenarAbas(
  estado: EstadoAbasDesktop,
  indiceOrigem: number,
  indiceDestino: number,
): EstadoAbasDesktop {
  const total = estado.abas.length;
  if (
    indiceOrigem < 0 ||
    indiceOrigem >= total ||
    indiceDestino < 0 ||
    indiceDestino >= total ||
    indiceOrigem === indiceDestino
  ) {
    return estado;
  }
  const lista = [...estado.abas];
  const [movida] = lista.splice(indiceOrigem, 1);
  lista.splice(indiceDestino, 0, movida);
  return {
    ...estado,
    abas: ordenarFixadasPrimeiro(lista),
  };
}

export function selecionarAba(
  estado: EstadoAbasDesktop,
  id: string,
  agora = Date.now(),
): EstadoAbasDesktop {
  if (!estado.abas.some((a) => a.id === id)) return estado;
  return {
    ...estado,
    abaAtivaId: id,
    abas: estado.abas.map((a) =>
      a.id === id ? { ...a, hibernada: false, ultimoAcessoEm: agora } : a,
    ),
  };
}

export function selecionarAbaPorIndice(
  estado: EstadoAbasDesktop,
  numeroUmBaseado: number,
  agora = Date.now(),
): EstadoAbasDesktop {
  if (estado.abas.length === 0 || numeroUmBaseado < 1) return estado;
  // Padrão Chrome: Ctrl+9 vai para a última aba.
  const indice =
    numeroUmBaseado === 9
      ? estado.abas.length - 1
      : Math.min(numeroUmBaseado - 1, estado.abas.length - 1);
  return selecionarAba(estado, estado.abas[indice].id, agora);
}

export function proximaAba(estado: EstadoAbasDesktop, agora = Date.now()): EstadoAbasDesktop {
  if (estado.abas.length <= 1) return estado;
  const atual = estado.abas.findIndex((a) => a.id === estado.abaAtivaId);
  const proximo = (atual + 1) % estado.abas.length;
  return selecionarAba(estado, estado.abas[proximo].id, agora);
}

export function abaAnterior(estado: EstadoAbasDesktop, agora = Date.now()): EstadoAbasDesktop {
  if (estado.abas.length <= 1) return estado;
  const atual = estado.abas.findIndex((a) => a.id === estado.abaAtivaId);
  const anterior = (atual - 1 + estado.abas.length) % estado.abas.length;
  return selecionarAba(estado, estado.abas[anterior].id, agora);
}

export function navegarNaAbaAtiva(
  estado: EstadoAbasDesktop,
  rota: string,
  opcoes?: { titulo?: string; agora?: number },
): EstadoAbasDesktop {
  const rotaLimpa = normalizarRotaAba(rota);
  const agora = opcoes?.agora ?? Date.now();
  return {
    ...estado,
    abas: estado.abas.map((aba) => {
      if (aba.id !== estado.abaAtivaId) return aba;
      if (aba.rota === rotaLimpa) {
        return {
          ...aba,
          titulo: opcoes?.titulo ?? aba.titulo,
          ultimoAcessoEm: agora,
          hibernada: false,
        };
      }
      const inferido = rotuloEIconeDaRota(rotaLimpa);
      const baseHistorico = aba.historico.slice(0, aba.indiceHistorico + 1);
      baseHistorico.push(rotaLimpa);
      const historicoCortado =
        baseHistorico.length > LIMITE_HISTORICO_ABA
          ? baseHistorico.slice(baseHistorico.length - LIMITE_HISTORICO_ABA)
          : baseHistorico;
      return {
        ...aba,
        rota: rotaLimpa,
        titulo: opcoes?.titulo ?? inferido.titulo,
        icone: inferido.icone,
        historico: historicoCortado,
        indiceHistorico: historicoCortado.length - 1,
        ultimoAcessoEm: agora,
        hibernada: false,
      };
    }),
  };
}

export function voltarNaAbaAtiva(estado: EstadoAbasDesktop, agora = Date.now()): EstadoAbasDesktop {
  return {
    ...estado,
    abas: estado.abas.map((aba) => {
      if (aba.id !== estado.abaAtivaId || aba.indiceHistorico <= 0) return aba;
      const novoIndice = aba.indiceHistorico - 1;
      const rotaDestino = aba.historico[novoIndice];
      const inferido = rotuloEIconeDaRota(rotaDestino);
      return {
        ...aba,
        rota: rotaDestino,
        titulo: inferido.titulo,
        icone: inferido.icone,
        indiceHistorico: novoIndice,
        ultimoAcessoEm: agora,
        hibernada: false,
      };
    }),
  };
}

export function avancarNaAbaAtiva(estado: EstadoAbasDesktop, agora = Date.now()): EstadoAbasDesktop {
  return {
    ...estado,
    abas: estado.abas.map((aba) => {
      if (aba.id !== estado.abaAtivaId || aba.indiceHistorico >= aba.historico.length - 1) {
        return aba;
      }
      const novoIndice = aba.indiceHistorico + 1;
      const rotaDestino = aba.historico[novoIndice];
      const inferido = rotuloEIconeDaRota(rotaDestino);
      return {
        ...aba,
        rota: rotaDestino,
        titulo: inferido.titulo,
        icone: inferido.icone,
        indiceHistorico: novoIndice,
        ultimoAcessoEm: agora,
        hibernada: false,
      };
    }),
  };
}

export function marcarAbaSuja(
  estado: EstadoAbasDesktop,
  id: string,
  suja: boolean,
): EstadoAbasDesktop {
  return {
    ...estado,
    abas: estado.abas.map((a) => (a.id === id ? { ...a, alteracoesNaoSalvas: suja } : a)),
  };
}

export function atualizarScrollDaAba(
  estado: EstadoAbasDesktop,
  id: string,
  scrollY: number,
): EstadoAbasDesktop {
  const valor = Math.max(0, Math.round(scrollY));
  return {
    ...estado,
    abas: estado.abas.map((a) => (a.id === id ? { ...a, scrollY: valor } : a)),
  };
}

export function atualizarContextoDomDaAba(
  estado: EstadoAbasDesktop,
  id: string,
  contextoDom: SnapshotContextoDomAba,
): EstadoAbasDesktop {
  return {
    ...estado,
    abas: estado.abas.map((a) =>
      a.id === id
        ? {
            ...a,
            scrollY: contextoDom.scrollY,
            contextoDom,
          }
        : a,
    ),
  };
}

/**
 * Hibernação inteligente: mantém no máximo `limiteAtivas` abas ativas em memória
 * (por padrão calculado dinamicamente conforme a RAM do dispositivo).
 * Regra inviolável: a aba ativa, abas `fixada === true` e abas com `alteracoesNaoSalvas === true`
 * NUNCA são hibernadas; as demais inativas mais antigas além do limite recebem `hibernada: true`,
 * liberam recursos associados via `limparRecursosDaAba` e preservam rota, histórico, scrollY e snapshot.
 */
export function aplicarHibernacaoInteligente(
  estado: EstadoAbasDesktop,
  limiteAtivas = calcularLimiteAbasAtivas(),
): EstadoAbasDesktop {
  const limite = Math.max(1, Math.floor(limiteAtivas));
  const protegidas = new Set<string>();
  protegidas.add(estado.abaAtivaId);
  for (const aba of estado.abas) {
    if (aba.alteracoesNaoSalvas || aba.fixada) {
      protegidas.add(aba.id);
    }
  }

  if (estado.abas.length <= limite) {
    return {
      ...estado,
      abas: estado.abas.map((a) =>
        protegidas.has(a.id) && a.hibernada ? { ...a, hibernada: false } : a,
      ),
    };
  }

  const vagasRestantes = Math.max(0, limite - protegidas.size);
  const candidatasAtivas = estado.abas
    .filter((a) => !protegidas.has(a.id))
    .sort((a, b) => b.ultimoAcessoEm - a.ultimoAcessoEm);

  const mantidasVivas = new Set<string>(protegidas);
  for (let i = 0; i < Math.min(vagasRestantes, candidatasAtivas.length); i += 1) {
    mantidasVivas.add(candidatasAtivas[i].id);
  }

  return {
    ...estado,
    abas: estado.abas.map((aba) => {
      const vaiHibernar = !mantidasVivas.has(aba.id);
      if (vaiHibernar && !aba.hibernada) {
        limparRecursosDaAba(aba.id);
      }
      return {
        ...aba,
        hibernada: vaiHibernar,
      };
    }),
  };
}

export function abrirDivisaoDesktop(
  estado: EstadoAbasDesktop,
  rotaSecundaria: string,
  orientacao?: 'horizontal' | 'vertical',
): EstadoAbasDesktop {
  const limpa = normalizarRotaAba(rotaSecundaria);
  const inferido = rotuloEIconeDaRota(limpa);
  return {
    ...estado,
    divisao: {
      ativa: true,
      orientacao: orientacao ?? estado.divisao.orientacao,
      rotaSecundaria: limpa,
      tituloSecundario: inferido.titulo,
      maximizado: 'nenhum',
    },
  };
}

export function fecharDivisaoDesktop(estado: EstadoAbasDesktop): EstadoAbasDesktop {
  return {
    ...estado,
    divisao: {
      ...estado.divisao,
      ativa: false,
      rotaSecundaria: null,
      tituloSecundario: '',
      maximizado: 'nenhum',
    },
  };
}

export function alternarOrientacaoDivisao(estado: EstadoAbasDesktop): EstadoAbasDesktop {
  return {
    ...estado,
    divisao: {
      ...estado.divisao,
      orientacao: estado.divisao.orientacao === 'horizontal' ? 'vertical' : 'horizontal',
    },
  };
}

export function trocarLadosDivisao(estado: EstadoAbasDesktop): EstadoAbasDesktop {
  if (!estado.divisao.ativa || !estado.divisao.rotaSecundaria) return estado;
  const abaAtiva = estado.abas.find((a) => a.id === estado.abaAtivaId);
  if (!abaAtiva) return estado;
  const rotaPrincipalAnterior = abaAtiva.rota;
  const rotaSecundariaAnterior = estado.divisao.rotaSecundaria;
  const comNovaPrincipal = navegarNaAbaAtiva(estado, rotaSecundariaAnterior);
  const inferidoSecundario = rotuloEIconeDaRota(rotaPrincipalAnterior);
  return {
    ...comNovaPrincipal,
    divisao: {
      ...comNovaPrincipal.divisao,
      rotaSecundaria: rotaPrincipalAnterior,
      tituloSecundario: inferidoSecundario.titulo,
    },
  };
}

// ============================================================================
// Ponte Tauri para destaque, handoff e reencaixe de abas entre janelas
// ============================================================================

interface JanelaComHandoff extends Window {
  __OVT_HANDOFF_TOKEN__?: string;
}

export async function destacarAbaParaNovaJanela(
  aba: AbaDesktop,
  coords?: CoordenadasDestaque,
): Promise<ResultadoDestacarAba | null> {
  if (!ehDesktop()) return null;
  const abaJson = JSON.stringify(aba);
  return invocarComandoDesktop<ResultadoDestacarAba>('aba_destacar_para_janela', {
    abaJson,
    rota: aba.rota,
    titulo: aba.icone,
    x: coords?.x ?? null,
    y: coords?.y ?? null,
    largura: coords?.largura ?? null,
    altura: coords?.altura ?? null,
  });
}

export async function consumirHandoffDeAbaInicial(): Promise<AbaDesktop | null> {
  if (!ehDesktop() || typeof window === 'undefined') return null;
  const janela = window as JanelaComHandoff;
  const token = janela.__OVT_HANDOFF_TOKEN__;
  if (!token || typeof token !== 'string') return null;
  delete janela.__OVT_HANDOFF_TOKEN__;
  try {
    const json = await invocarComandoDesktop<string | null>('aba_consumir_handoff', { token });
    if (!json) return null;
    const lida = JSON.parse(json) as Partial<AbaDesktop>;
    if (!lida || typeof lida.rota !== 'string') return null;
    return criarAba(lida.rota, lida);
  } catch {
    return null;
  }
}

export async function transferirAbaParaOutraJanela(
  janelaDestino: string,
  aba: AbaDesktop,
  indiceDestino?: number,
  fecharOrigemSeUltima = false,
): Promise<boolean> {
  if (!ehDesktop()) return false;
  return invocarComandoDesktop<boolean>('aba_transferir_para_janela', {
    janelaDestino,
    abaJson: JSON.stringify(aba),
    indiceDestino: indiceDestino ?? null,
    fecharOrigemSeUltima,
  });
}

export async function listarAlvosEncaixeJanelas(): Promise<AlvoEncaixeJanela[]> {
  if (!ehDesktop()) return [];
  try {
    return await invocarComandoDesktop<AlvoEncaixeJanela[]>('janelas_listar_alvos_encaixe');
  } catch {
    return [];
  }
}
