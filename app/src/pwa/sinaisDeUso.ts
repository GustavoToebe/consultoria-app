import { motivosDeOcupacao, ocupadoAte, type MotivoDeOcupacao } from '../plataforma/ocupado';
import { pendenciasMarcadas } from '../plataforma/pendenciasDaJanela';

/**
 * Só web: o que dá para saber sem cada tela avisar. Toque e digitação, formulário sem guarda, janela aberta, escolha de
 * arquivo, vídeo tocando e chamada que grava no servidor. Some a isso as marcas de `plataforma/ocupado`.
 * Só liga no export com a meta de versão: app de computador, celular e desenvolvimento ficam como estavam.
 */
const TOQUES = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
type Campo = HTMLInputElement | HTMLTextAreaElement;

let vigiando = false;
let toqueEm = -1;
/** Digitou, marcou ou escolheu arquivo nesta tela (some ao trocar de tela). */
let mexeu = false;
let escolhendoArquivo = false;
/** Valor de cada campo antes de a pessoa mexer; os editados ficam à parte e valem mesmo depois de trocar de tela. */
let originais = new WeakMap<Campo, string>();
const editados = new Set<Campo>();

const ehCampo = (alvo: unknown): alvo is Campo => {
  const tag = (alvo as Element | null)?.tagName;
  return tag === 'TEXTAREA' || (tag === 'INPUT' && !['file', 'checkbox', 'radio'].includes((alvo as HTMLInputElement).type));
};

function aoTocar() {
  toqueEm = Date.now();
}

function aoClicar(e: Event) {
  const alvo = e.target as HTMLInputElement | null;
  if (alvo?.tagName === 'INPUT' && alvo.type === 'file') {
    // O seletor do sistema (arquivo, galeria, câmera) tira o app da frente: até escolher ou cancelar, ocupado.
    escolhendoArquivo = true;
    const fim = () => { escolhendoArquivo = false; };
    alvo.addEventListener('change', () => { fim(); if (alvo.files?.length) mexeu = true; }, { once: true });
    alvo.addEventListener('cancel', fim, { once: true });
  } else if (alvo?.closest?.('[role="radio"],[role="checkbox"],[role="switch"]')) {
    mexeu = true;
  }
}

function aoFocar(e: Event) {
  if (ehCampo(e.target) && !originais.has(e.target)) originais.set(e.target, e.target.value);
}

function aoDigitar(e: Event) {
  toqueEm = Date.now();
  mexeu = true;
  if (ehCampo(e.target)) editados.add(e.target);
}

function aoSoltar() {
  mexeu = true;
}

export function vigiarUso(): void {
  if (vigiando || typeof document === 'undefined' || !document.querySelector?.('meta[name="overtraining-version"]')) return;
  if (typeof document.addEventListener !== 'function' || typeof window === 'undefined') return;
  vigiando = true;
  const captura = { capture: true, passive: true };
  for (const tipo of TOQUES) document.addEventListener(tipo, aoTocar, captura);
  document.addEventListener('click', aoClicar, captura);
  document.addEventListener('focusin', aoFocar, captura);
  document.addEventListener('input', aoDigitar, captura);
  document.addEventListener('drop', aoSoltar, captura);
  // Toda chamada que grava (inclusive a renovação da sessão, que gira o cookie, e o envio de arquivo ao bucket) segura o
  // recarregar até a resposta. Aqui, e não no `api/cliente`, para pegar também as públicas e o PUT do vídeo.
  const original = globalThis.fetch;
  if (typeof original !== 'function') return;
  globalThis.fetch = function fetchContado(entrada: RequestInfo | URL, opcoes?: RequestInit) {
    const metodo = (opcoes?.method ?? (entrada as Partial<Request>).method ?? 'GET').toUpperCase();
    const resposta = original.call(globalThis, entrada, opcoes);
    return metodo === 'GET' || metodo === 'HEAD' ? resposta : ocupadoAte('envio', resposta);
  };
}

export const ultimoToque = (): number => toqueEm;

export function mudouDeTela(): void {
  mexeu = false;
  escolhendoArquivo = false;
}

function camposPorSalvar(): boolean {
  for (const campo of editados) {
    if (!campo.isConnected) editados.delete(campo);
    else if (campo.value !== (originais.get(campo) ?? '')) return true;
  }
  return false;
}

/** A tela (ou alguém) pede para não sair: a `GuardaDeSaida` e os formulários públicos já respondem ao `beforeunload`. */
function pedeParaNaoSair(): boolean {
  const pergunta = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(pergunta);
  return pergunta.defaultPrevented;
}

function janelaAberta(): boolean {
  for (const el of document.querySelectorAll('[role="dialog"],[role="alertdialog"],[aria-modal="true"]')) {
    if (el.getAttribute('data-testid') !== 'janela-versao-obrigatoria' && el.getClientRects().length > 0) return true;
  }
  return false;
}

function tocandoMidia(): boolean {
  if (document.activeElement?.tagName === 'IFRAME') return true;
  return [...document.querySelectorAll<HTMLMediaElement>('video,audio')].some((m) => !m.paused && !m.muted);
}

/** Por que não dá para recarregar agora; nulo = livre. */
export function motivoDaOcupacao(): MotivoDeOcupacao | null {
  const marcado = motivosDeOcupacao()[0];
  if (marcado) return marcado;
  if (escolhendoArquivo) return 'envio';
  if (mexeu || pendenciasMarcadas() > 0 || camposPorSalvar() || pedeParaNaoSair() || janelaAberta() || tocandoMidia()) return 'alteracao';
  return null;
}

/** Só para os testes: volta ao começo. */
export function esquecerSinais(): void {
  vigiando = false;
  toqueEm = -1;
  originais = new WeakMap();
  editados.clear();
  mudouDeTela();
}
