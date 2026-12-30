import { useEffect, useId, useRef, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import {
  folhasParaFechar, nivelDoEstado, passosParaSairDeEntradasSobrando, passosParaSairDoEditor, planejarAcerto, podeRegistrarGuarda,
  somarVolta, voltaDepoisDoPopstate, type VoltaPendente,
} from '../dominio/historicoDasFolhas';
import type { PortalDaFolhaValor } from './Folha';

/**
 * Só na web: cada Folha aberta ocupa uma entrada a mais do histórico do navegador (mesma URL, mesmo `id` do expo-router,
 * marcada com `folhaNivel`), então o voltar fecha a Folha em vez de sair da tela. Fechar pelo X, por fora ou por um botão
 * volta a entrada. No celular não faz nada (o voltar do Android já fecha o `Modal`). As regras estão em
 * `dominio/historicoDasFolhas`. Se uma Folha navega para outra tela com a Folha ainda aberta (ex.: "Criar e editar"), a
 * entrada dela fica para trás: ao voltar de lá o `popstate` cai nela, sem Folha, e ela é pulada na hora.
 *
 * Um editor com alteração pendente usa o mesmo mecanismo (a "guarda"): ocupa uma entrada como uma Folha, mas o voltar
 * que cai nela não fecha nada, só pergunta "Sair sem salvar?"; a entrada é reempilhada e a pessoa continua no editor.
 * A guarda fica por baixo das Folhas (espera todas fecharem para entrar).
 */
interface Aberta {
  id: string;
  /** `id` do expo-router da tela onde abriu. */
  tela: string | undefined;
  /** Folha: fecha. Guarda: pergunta se pode sair (a entrada é reempilhada, a guarda continua aberta). */
  fechar: () => void;
  portal: () => PortalDaFolhaValor | undefined;
  guarda?: boolean;
}
interface PedidoDeGuarda { id: string; perguntar: (sair: () => void) => void }

const abertas: Aberta[] = [];
let agendado = false;
/** `history.go` é assíncrono: até o `popstate` dele chegar, nada novo é acertado. */
let aguardando = false;
/**
 * A volta pedida que ainda não chegou. O `aguardando` se solta sozinho depois de um tempo (para o caso de o `popstate`
 * nunca vir), mas a volta continua a caminho: o acerto conta com ela (`nivelParaAcertar`) em vez de pedir outra, senão
 * as duas somadas voltam uma entrada a mais e tiram a pessoa da tela.
 */
let voltaPendente: VoltaPendente | null = null;
let escutando = false;
/** Entradas de Folha que ficaram para trás de uma tela quando a Folha navegou sem fechar: `id` da tela → quantas. */
const sobrando = new Map<string, number>();
/** Editor com alteração pendente que quer a guarda; entra em `abertas` quando não há Folha aberta. */
let guardaPedida: PedidoDeGuarda | null = null;
/** `id` (do expo-router) da tela em que o histórico estava no último evento que vimos; diz se um voltar veio de outra tela. */
let idAtual: string | undefined;
/** Nível da entrada em que a última Folha foi removida; se a tela mudar antes do acerto, essa entrada ficou para trás. */
let nivelAoRemover = 0;
/**
 * Quem espera o histórico assentar (`depoisDeFecharAsFolhas`, `devolverGuardaDoHistorico`): corre quando não há volta a
 * caminho (`voltaPendente === null`). Com o navegador lento o `popstate` passa das esperas curtas; soltar antes faria um
 * `router.replace` cair na entrada da Folha e o `popstate` atrasado desfazê-lo (o filtro escolhido sumia).
 */
let aoChegar: (() => void) | null = null;
/** Se o `popstate` nunca vier, quem espera segue mesmo assim depois disto (para nada ficar preso). */
const ESPERA_MAXIMA_DA_VOLTA = 5000;
let esperaDaVolta: ReturnType<typeof setTimeout> | null = null;

const web = () => Platform.OS === 'web' && typeof window !== 'undefined';

const idDoEstado = () => (window.history.state as { id?: string } | null)?.id;

/**
 * Volta `passos` entradas e espera o `popstate` desse `history.go`; se ele não vier (ou demorar: navegador ocupado), solta o
 * acerto depois de um tempo, mas a volta segue contada em `voltaPendente` até o `popstate` chegar.
 */
function voltar(passos: number) {
  aguardando = true;
  voltaPendente = somarVolta(voltaPendente, nivelDoEstado(window.history.state), passos);
  // A espera curta só destrava o acerto; quem espera o histórico (`aoChegar`) continua esperando a volta chegar.
  setTimeout(() => { if (aguardando) { aguardando = false; agendar(); } }, 400);
  vigiarVolta();
  window.history.go(-passos);
}

/** Arma (ou rearma) a espera máxima da volta em curso: passado esse tempo sem `popstate`, solta quem espera. */
function vigiarVolta() {
  if (esperaDaVolta) clearTimeout(esperaDaVolta);
  esperaDaVolta = setTimeout(() => { esperaDaVolta = null; executarAoChegar(); }, ESPERA_MAXIMA_DA_VOLTA);
}

function executarAoChegar() {
  const depois = aoChegar;
  aoChegar = null;
  if (depois) setTimeout(depois, 0);
}

/** Solta quem espera só quando nenhuma volta está a caminho. */
function executarSeAssentou() {
  if (voltaPendente !== null) return;
  if (esperaDaVolta) { clearTimeout(esperaDaVolta); esperaDaVolta = null; }
  executarAoChegar();
}

function registrarGuardaSePuder() {
  const pedido = guardaPedida;
  if (!pedido || !podeRegistrarGuarda(abertas.length, abertas.some((a) => a.guarda))) return;
  registrar({ id: pedido.id, tela: idDoEstado(), fechar: () => pedido.perguntar(() => sairDoEditorPeloNavegador(pedido.id)), portal: () => undefined, guarda: true });
}

function acertar() {
  agendado = false;
  registrarGuardaSePuder();
  // A Folha fechou porque a tela navegou (o expo-router empilha a rota nova depois do desmonte): a entrada dela ficou.
  if (nivelAoRemover > 0 && idAtual !== undefined && idDoEstado() !== idAtual) sobrando.set(idAtual, Math.max(sobrando.get(idAtual) ?? 0, nivelAoRemover));
  nivelAoRemover = 0;
  if (aguardando) return;
  const acerto = planejarAcerto(abertas.length, nivelDoEstado(window.history.state), voltaPendente);
  if (acerto.tipo === 'empilhar') {
    // A Folha que abre junto com a tela se registra antes de o expo-router empilhar a rota: a tela dela é a de agora. Com a
    // anterior, fechá-la contava uma entrada sobrando lá atrás, e o voltar pulava uma tela a mais.
    for (const aberta of abertas.slice(-acerto.niveis.length)) aberta.tela = idDoEstado();
    for (const folhaNivel of acerto.niveis) window.history.pushState({ ...(window.history.state as object | null), folhaNivel }, '');
  } else if (acerto.tipo === 'voltar') {
    voltar(acerto.passos);
  }
  idAtual = idDoEstado();
  // Nada a devolver (nenhuma volta saiu nem está a caminho): quem espera o histórico assentar pode seguir.
  if (!aguardando) executarSeAssentou();
}

function agendar() {
  if (agendado) return;
  agendado = true;
  setTimeout(acertar, 0);
}

function aoVoltarOuAvancar() {
  const proximoNivel = nivelDoEstado(window.history.state);
  const id = idDoEstado();
  const veioDeOutraTela = id !== idAtual;
  idAtual = id;
  // Chegou a volta que a gente pediu (mesmo que o `aguardando` já tenha se soltado por tempo): não é a pessoa voltando.
  const nossa = aguardando || voltaPendente !== null;
  voltaPendente = voltaDepoisDoPopstate(voltaPendente, proximoNivel, !veioDeOutraTela);
  // Voltou de outra tela para a entrada que uma Folha deixou ao navegar sem fechar: ela não tem Folha, então pula.
  const sobra = nossa || id === undefined ? 0 : passosParaSairDeEntradasSobrando(sobrando.get(id) ?? 0, abertas.length, veioDeOutraTela);
  if (sobra > 0) { sobrando.delete(id!); voltar(sobra); return; }
  // Avançou (botão avançar) para uma entrada de Folha que já não está aberta: tira a marca em vez de voltar, senão o avançar
  // ficaria preso nela e nunca chegaria à tela seguinte.
  if (!nossa && proximoNivel > abertas.length && regravarSemEnvolver) {
    const resto = { ...(window.history.state as Record<string, unknown>) };
    delete resto.folhaNivel;
    regravarSemEnvolver(resto, '');
  }
  // O voltar caiu num nível menor que o de Folhas abertas: fecha as do topo (a lista só encolhe quando elas desmontam).
  // Na volta que a gente pediu, não: Folha aberta enquanto ela vinha é nova e ganha a entrada no acerto a seguir.
  const n = nossa ? 0 : folhasParaFechar(abertas.length, proximoNivel);
  if (n > 0) abertas.slice(-n).reverse().forEach((a) => a.fechar());
  aguardando = false;
  agendar();
  executarSeAssentou();
}

/** `replaceState` de verdade, sem o embrulho de `preservarMarcaDaEntrada`: é por ele que a gente tira a marca de uma entrada. */
let regravarSemEnvolver: History['replaceState'] | undefined;

/**
 * Ao cair numa entrada por `popstate`, o expo-router regrava o estado dela com `replaceState({ id })`, o que apagaria a
 * marca `folhaNivel` (e o fechar de uma Folha aninhada derrubaria a de baixo junto). Regravar a mesma tela sem a marca
 * passa a manter a marca da entrada; trocar de tela (outro `id`) não é afetado.
 */
function preservarMarcaDaEntrada() {
  const original = window.history.replaceState.bind(window.history);
  regravarSemEnvolver = original;
  window.history.replaceState = (estado: unknown, titulo: string, url?: string | URL | null) => {
    const atual = window.history.state as { id?: unknown } | null;
    const nivel = nivelDoEstado(atual);
    const novo = estado as { id?: unknown } | null;
    const mesmaTela = nivel > 0 && novo !== null && typeof novo === 'object' && novo.id !== undefined && novo.id === atual?.id;
    original(mesmaTela && nivelDoEstado(novo) === 0 ? { ...novo, folhaNivel: nivel } : estado, titulo, url);
  };
}

function registrar(folha: Aberta) {
  if (!escutando) { preservarMarcaDaEntrada(); window.addEventListener('popstate', aoVoltarOuAvancar); escutando = true; }
  abertas.push(folha);
  idAtual = idDoEstado();
  agendar();
  avisarOuvintes();
}

function remover(id: string) {
  const i = abertas.findIndex((a) => a.id === id);
  if (i >= 0) {
    // Saiu da tela com a Folha ainda aberta: a entrada dela ficou no histórico.
    const tela = abertas[i].tela;
    if (tela !== undefined && idDoEstado() !== tela) sobrando.set(tela, Math.max(sobrando.get(tela) ?? 0, i + 1));
    abertas.splice(i, 1);
  }
  nivelAoRemover = nivelDoEstado(window.history.state);
  idAtual = idDoEstado();
  agendar();
  avisarOuvintes();
}

/**
 * No celular as Folhas não entram no histórico, mas o "Sair sem salvar?" também precisa do portal da do topo.
 * `fechando` é marcado na hora do toque (antes da pintura): o efeito que tira a Folha da lista só roda depois, e o
 * Modal ainda anima. Sem essa marca o diálogo nascia dentro da Folha que está saindo e sumia com ela.
 */
const abertasNoNativo: { id: string; fechando: boolean; portal: () => PortalDaFolhaValor }[] = [];

/** Quantas Folhas já abriram no celular (só cresce): quem fecha uma vê se outra abriu enquanto esperava. */
let aberturasNoNativo = 0;
export const quantasFolhasJaAbriramNoNativo = () => aberturasNoNativo;

/** Portal da Folha aberta por último que não está fechando. Sem nenhuma, a raiz. Na web a lista nativa nem entra. */
export function portalDaFolhaDoTopo(): PortalDaFolhaValor | undefined {
  if (!web()) {
    for (let i = abertasNoNativo.length - 1; i >= 0; i--) {
      if (!abertasNoNativo[i].fechando) return abertasNoNativo[i].portal();
    }
    return undefined;
  }
  return abertas.findLast((a) => !a.guarda)?.portal();
}

/**
 * A Folha do topo está fechando. No celular o diálogo da guarda passa a usar a de baixo, ou a raiz. Na web não faz nada.
 * A Folha que não fechou (perguntou "Sair sem salvar?") continua sendo a do topo: a marca sai no instante seguinte.
 */
export function marcarFolhaDoTopoFechando() {
  const topo = abertasNoNativo.at(-1);
  if (!topo) return;
  topo.fechando = true;
  setTimeout(() => { topo.fechando = false; avisarOuvintes(); }, 0);
}

/** Quem se desenha por cima da Folha do topo precisa saber quando ela muda (abriu, fechou, o nó do portal chegou). */
const ouvintes = new Set<() => void>();
const avisarOuvintes = () => ouvintes.forEach((avisar) => avisar());
const ouvir = (avisar: () => void) => { ouvintes.add(avisar); return () => { ouvintes.delete(avisar); }; };
const semPortal = () => undefined;

/** O portal da Folha do topo, vivo: se ela fechar com a confirmação aberta, a confirmação passa para a de baixo ou para a raiz. */
export function usePortalDaFolhaDoTopo(ativo: boolean): PortalDaFolhaValor | undefined {
  return useSyncExternalStore(ouvir, ativo ? portalDaFolhaDoTopo : semPortal, semPortal);
}

/** Confirmações abertas (`PainelConfirmacao`), a última por cima, com o nome do portal da Folha em que estão. */
const confirmacoes: { portal: string | undefined; cancelar: () => void }[] = [];

export function useConfirmacaoPorCima(visivel: boolean, portal: string | undefined, aoCancelar: () => void) {
  const cancelar = useRef(aoCancelar);
  useEffect(() => { cancelar.current = aoCancelar; });
  useEffect(() => {
    if (!visivel) return;
    const esta = { portal, cancelar: () => cancelar.current() };
    confirmacoes.push(esta);
    avisarOuvintes();
    return () => { confirmacoes.splice(confirmacoes.indexOf(esta), 1); avisarOuvintes(); };
  }, [visivel, portal]);
}

const haJanelaAberta = () => abertas.length + abertasNoNativo.length + confirmacoes.length > 0;
const semJanela = () => false;
/** Alguma Folha, visualizador, editor pendente ou confirmação aberta: o que aparece sozinho (a comemoração da patente) espera. */
export const useJanelaAberta = (): boolean => useSyncExternalStore(ouvir, haJanelaAberta, semJanela);

/**
 * O voltar (do Android ou do navegador) chega à Folha, não à confirmação que está por cima dela: fecha só a confirmação e
 * devolve `true`. Sem confirmação sobre a Folha do topo, `false` e a Folha segue o caminho dela.
 */
export function cancelarConfirmacaoDoTopo(): boolean {
  const topo = confirmacoes.at(-1);
  const folha = portalDaFolhaDoTopo();
  if (!topo || !folha || topo.portal !== folha.nome) return false;
  topo.cancelar();
  return true;
}

/** Chamado pelo painel da Folha enquanto está aberto. `portal` devolve o valor atual (o elemento chega depois da montagem). */
export function useFolhaNoHistorico(aoFechar: () => void, portal: PortalDaFolhaValor) {
  const id = useId();
  const fechar = useRef(aoFechar);
  const valorPortal = useRef(portal);
  useEffect(() => {
    fechar.current = aoFechar;
    if (valorPortal.current === portal) return;
    valorPortal.current = portal;
    avisarOuvintes();
  });
  useEffect(() => {
    if (!web()) {
      aberturasNoNativo += 1;
      abertasNoNativo.push({ id, fechando: false, portal: () => valorPortal.current });
      avisarOuvintes();
      return () => {
        const i = abertasNoNativo.findIndex((a) => a.id === id);
        if (i >= 0) abertasNoNativo.splice(i, 1);
        avisarOuvintes();
      };
    }
    registrar({ id, tela: idDoEstado(), fechar: () => fechar.current(), portal: () => valorPortal.current });
    return () => remover(id);
  }, [id]);
}

/**
 * "Tela dentro da tela" (a edição dos Dados do aluno, 18/11): enquanto `ativo`, só na web, ocupa uma entrada do histórico
 * como uma Folha, sem portal (o "Sair sem salvar?" fica na raiz), e o voltar do navegador chama `aoVoltar`. Se `aoVoltar`
 * não desativar o passo (a pessoa ficou), a entrada volta a ser empilhada; desativar por código devolve a entrada. No
 * celular não faz nada: quem usa trata o voltar do aparelho.
 */
export function usePassoNoHistorico(ativo: boolean, aoVoltar: () => void) {
  const id = useId();
  const voltar = useRef(aoVoltar);
  useEffect(() => { voltar.current = aoVoltar; });
  useEffect(() => {
    if (!web() || !ativo) return;
    registrar({ id, tela: idDoEstado(), fechar: () => voltar.current(), portal: () => undefined });
    return () => remover(id);
  }, [id, ativo]);
}

/**
 * Editor com alteração pendente (só na web): o voltar do navegador pergunta antes de sair. `perguntar` abre o "Sair
 * sem salvar?" e, se a pessoa confirmar, chama a função `sair` que recebe (sai do editor num `history.go` só). Salvar (ou
 * descartar) tira a guarda e devolve a entrada, como fechar uma Folha pelo X.
 */
export function useGuardaNoHistorico(pendente: boolean, perguntar: (sair: () => void) => void) {
  const id = useId();
  const pergunta = useRef(perguntar);
  useEffect(() => { pergunta.current = perguntar; });
  useEffect(() => {
    if (!web() || !pendente) return;
    guardaPedida = { id, perguntar: (sair) => pergunta.current(sair) };
    registrarGuardaSePuder();
    agendar();
    return () => {
      if (guardaPedida?.id === id) guardaPedida = null;
      remover(id);
    };
  }, [id, pendente]);
}

/**
 * Toda saída confirmada do editor (seta, botão físico, menu, trilha) passa por aqui antes de navegar: com o histórico em
 * cima da entrada da guarda, um `router.back()` só desfaria essa entrada e sobraria uma com o endereço da tela anterior
 * (o voltar seguinte não sairia do lugar). A guarda é retirada e a entrada devolvida primeiro; `depois` (a navegação) corre
 * quando o `popstate` chega. Sem guarda no histórico (ou fora da web) `depois` corre na hora. Quem chama mantém a saída
 * liberada até `depois` terminar.
 */
export function devolverGuardaDoHistorico(depois: () => void) {
  const i = web() ? abertas.findIndex((a) => a.guarda) : -1;
  if (i < 0 || nivelDoEstado(window.history.state) === 0) { depois(); return; }
  if (guardaPedida?.id === abertas[i].id) guardaPedida = null;
  abertas.splice(i, 1);
  nivelAoRemover = 0;
  // Encadeia, não substitui: um Aplicar de filtros que já espera o histórico (`depoisDeFecharAsFolhas`) corre antes da saída
  // e não se perde (a trava da barra ficaria presa, ou o filtro cairia na rota nova depois de sair).
  const anterior = aoChegar;
  aoChegar = () => {
    try { anterior?.(); } finally { depois(); }
  };
  voltar(1);
}

/**
 * Roda `depois` (uma navegação que troca a URL) quando as Folhas que estão fechando já devolveram a entrada delas. Quem
 * escolhe algo numa Folha e grava a escolha no endereço chama isto: um `router.replace` feito com a Folha ainda aberta
 * cairia na entrada dela e o fechar voltaria para a URL antiga. Só na web e com Folha aberta há o que esperar; sem isso
 * `depois` corre na hora. Com uma volta a caminho, espera o `popstate` dela, mesmo que demore (navegador lento), até a espera
 * máxima da volta; sem volta a caminho (a Folha não fechou), corre em até um segundo.
 */
export function depoisDeFecharAsFolhas(depois: () => void) {
  if (!web() || !(abertas.some((a) => !a.guarda) || agendado || aguardando || voltaPendente !== null)) { depois(); return; }
  let feito = false;
  const uma = () => { if (!feito) { feito = true; depois(); } };
  const anterior = aoChegar;
  aoChegar = () => { anterior?.(); uma(); };
  // A espera de 1 s não passa por cima de uma volta ainda a caminho: essa solta `aoChegar` quando chega (ou na espera
  // máxima). Se a espera máxima já passou (volta que nunca chegou), não há mais quem solte: segue aqui.
  setTimeout(() => { if (voltaPendente === null || esperaDaVolta === null) uma(); }, 1000);
}

/**
 * Sai de vez do editor (é o `sair` que `perguntar` recebe), já com a pessoa tendo confirmado: tira a guarda (se ainda
 * estiver registrada) sem reempilhar e volta as entradas dela e da tela num `history.go` só (um `router.back()` junto
 * disputaria com o acerto e voltaria duas telas). Quem chama mantém a saída liberada (`liberar`) até o `popstate` passar,
 * senão o `beforeRemove` do editor pergunta de novo. Pelo `GuardaDeSaida.sair` a guarda já foi devolvida antes
 * (`devolverGuardaDoHistorico`) e resta a entrada da própria tela.
 */
function sairDoEditorPeloNavegador(id: string) {
  if (!web()) return;
  if (guardaPedida?.id === id) guardaPedida = null;
  const i = abertas.findIndex((a) => a.id === id);
  if (i >= 0) abertas.splice(i, 1);
  nivelAoRemover = 0;
  voltar(passosParaSairDoEditor(nivelDoEstado(window.history.state)));
}
