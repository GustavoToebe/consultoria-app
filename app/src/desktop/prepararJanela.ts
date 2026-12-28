import { ehDesktop } from '../plataforma/ambiente';
import { pendenciasMarcadas } from '../plataforma/pendenciasDaJanela';
import {
  aoTerminarGravacoes,
  gravacoesEmCurso,
  invocarComandoDesktop,
  ouvirEventoDesktop,
} from '../plataforma/ponteDesktop';
import { guardaAtiva } from '../ui/GuardaDeSaida';
import {
  bloquearEdicao,
  carregarEstado,
  EVENTO_ATUALIZACAO_ESTADO,
  EVENTO_ATUALIZACAO_PREPARAR,
  receberEstado,
  type EstadoAtualizacao,
} from './estadoDaAtualizacao';

/** O Rust espera 10 s; em janela escondida o relógio pode atrasar até 1 s. */
const PRAZO_MS = 8_000;
/** Tempo para o campo que perdeu o foco e o editor que acabou de salvar redesenharem e se marcarem (ou desmarcarem). */
const ASSENTAR_MS = 100;

interface JanelaComPainel {
  __OVT_PREPARAR__?: () => Promise<number>;
}

const esperar = (ms: number) => new Promise<void>((resolver) => setTimeout(resolver, ms));

/** O painel dividido é um `iframe` do mesmo app, com a edição dele: quem responde ao Rust é só a janela de fora. */
export function emQuadro(): boolean {
  return typeof window !== 'undefined' && !!window.parent && window.parent !== window;
}

function paineis(): Promise<number>[] {
  if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return [];
  return Array.from(document.querySelectorAll('iframe')).map((quadro) => {
    try {
      return (quadro.contentWindow as JanelaComPainel | null)?.__OVT_PREPARAR__?.() ?? Promise.resolve(0);
    } catch {
      // Quadro de outra origem (vídeo, verificação humana): não tem edição nossa.
      return Promise.resolve(0);
    }
  });
}

const digitados = new Set<Element>();

/**
 * Campo de texto digitado numa folha que segue aberta: a folha fecha ao salvar, então o texto ainda não foi. Pega as folhas
 * que não têm aviso de saída próprio.
 */
function camposDigitadosEmFolha(): number {
  return [...digitados].filter((campo) => campo.isConnected && campo.closest('[role="dialog"]')).length;
}

function anotarDigitacao(): () => void {
  if (typeof document === 'undefined') return () => undefined;
  const anotar = (e: Event) => {
    for (const campo of digitados) if (!campo.isConnected) digitados.delete(campo);
    if (e.target instanceof Element) digitados.add(e.target);
  };
  document.addEventListener('input', anotar, true);
  return () => {
    document.removeEventListener('input', anotar, true);
    digitados.clear();
  };
}

/** Espera as gravações em curso e conta o que ainda não foi salvo nesta janela. */
export async function prepararJanela(): Promise<number> {
  const dosPaineis = Promise.all(paineis());
  let venceu = false;
  const prazo = esperar(PRAZO_MS).then(() => {
    venceu = true;
  });
  await esperar(ASSENTAR_MS);
  while (gravacoesEmCurso() > 0 && !venceu) {
    await Promise.race([aoTerminarGravacoes(), prazo]);
    await esperar(ASSENTAR_MS);
  }
  const nosPaineis = (await dosPaineis).reduce((soma, n) => soma + n, 0);
  return nosPaineis + gravacoesEmCurso() + guardaAtiva().pendentes().length + pendenciasMarcadas() + camposDigitadosEmFolha();
}

async function responderPreparo(): Promise<void> {
  bloquearEdicao();
  // Sem resposta o Rust adia a instalação: falha aqui nunca libera.
  await prepararJanela()
    .then((pendencias) => invocarComandoDesktop('atualizacao_janela_pronta', { pendencias }))
    .catch(() => undefined);
}

/** Liga esta janela ao atualizador. Devolve a limpeza. */
export function ligarAtualizacao(): () => void {
  if (emQuadro()) {
    const janela = window as JanelaComPainel;
    janela.__OVT_PREPARAR__ = prepararJanela;
    const pararDeAnotar = anotarDigitacao();
    return () => {
      pararDeAnotar();
      delete janela.__OVT_PREPARAR__;
    };
  }
  if (!ehDesktop()) return () => undefined;

  let ativo = true;
  const canceladores: (() => void)[] = [anotarDigitacao()];
  const guardar = (cancelar: () => void) => {
    if (ativo) canceladores.push(cancelar);
    else cancelar();
  };
  void Promise.all([
    ouvirEventoDesktop<EstadoAtualizacao>(EVENTO_ATUALIZACAO_ESTADO, receberEstado).then(guardar),
    ouvirEventoDesktop(EVENTO_ATUALIZACAO_PREPARAR, () => void responderPreparo()).then(guardar),
  ])
    .then(() => (ativo ? carregarEstado() : undefined))
    .catch(() => undefined);
  return () => {
    ativo = false;
    for (const cancelar of canceladores) cancelar();
  };
}
