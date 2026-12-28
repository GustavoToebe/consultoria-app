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
  avisarFechando,
  avisarSaidaImpedida,
  bloquearEdicao,
  carregarEstado,
  ehJanelaPrincipal,
  EVENTO_ATUALIZACAO_ESTADO,
  EVENTO_ATUALIZACAO_PREPARAR,
  EVENTO_SAIDA_FECHANDO,
  EVENTO_SAIDA_IMPEDIDA,
  EVENTO_SAIDA_PREPARAR,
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

/** A pessoa confirmou "Sair sem salvar" e a saída está em curso: ao Rust, a guarda desta janela não conta. */
let saidaConfirmada = false;
let saindo = false;

/** Espera as gravações em curso e conta o que ainda não foi salvo nesta janela. `semGuarda`: só o que a guarda não pergunta. */
export async function prepararJanela(semGuarda = false): Promise<number> {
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
  const daGuarda = semGuarda || saidaConfirmada ? 0 : guardaAtiva().pendentes().length;
  return nosPaineis + gravacoesEmCurso() + daGuarda + pendenciasMarcadas() + camposDigitadosEmFolha();
}

async function responderPreparo(): Promise<void> {
  // Sem resposta o Rust adia a instalação: falha aqui nunca libera.
  await prepararJanela()
    .then((pendencias) => invocarComandoDesktop('atualizacao_janela_pronta', { pendencias }))
    .catch(() => undefined);
}

async function pedirSaida(confirmada: boolean): Promise<void> {
  if (saindo) return;
  saindo = true;
  saidaConfirmada = confirmada;
  avisarSaidaImpedida(null);
  let impedem: string[] | null | undefined;
  try {
    impedem = await invocarComandoDesktop<string[] | null | undefined>('sistema_encerrar_app');
  } catch {
    await invocarComandoDesktop<void>('janela_fechar').catch(() => undefined);
  } finally {
    saindo = false;
    saidaConfirmada = false;
  }
  if (impedem?.length) tratarSaidaImpedida(impedem, confirmada);
}

/** O que falta salvar aqui além do que a guarda pergunta: painel lado a lado, folha com texto, gravação em curso. */
const pendenciasAlemDaGuarda = () => prepararJanela(true);

/**
 * Só pergunta quando esta janela é a única que segura. Perguntar e depois cancelar por causa de outra deixaria o editor
 * sem a guarda do "voltar", que a confirmação retira do histórico. Pelo mesmo motivo, o resto desta janela é conferido
 * antes: o "Descartar" corre na resposta.
 */
function tratarSaidaImpedida(titulos: string[], confirmada = false): void {
  if (confirmada || titulos.length !== 1 || !guardaAtiva().pendentes().length) {
    avisarSaidaImpedida(titulos);
    return;
  }
  void pendenciasAlemDaGuarda().then((n) => {
    if (n) avisarSaidaImpedida(titulos);
    else guardaAtiva().confirmar(() => void pedirSaida(true));
  });
}

/** "Sair do Overtraining": o Rust confere todas as janelas; só esta com alteração, vem a pergunta de qualquer saída. */
export function sairDoOvertraining(): void {
  void pedirSaida(false);
}

/** Só durante a conferência: a pergunta não avisa quando a pessoa continua editando, e o X tem de voltar a valer. */
let conferindoFechamento = false;

/** X e Ctrl+W. Na principal a janela só some (ou o Rust recusa) e nada se perde; a auxiliar fecha, então confere antes. */
export function fecharEstaJanela(fechar: () => Promise<unknown>): void {
  const agora = () => fechar().then(() => undefined, () => undefined);
  if (ehJanelaPrincipal()) {
    void agora();
    return;
  }
  if (conferindoFechamento) return;
  const conferir = (seguir: () => void) => {
    conferindoFechamento = true;
    void pendenciasAlemDaGuarda()
      .finally(() => {
        conferindoFechamento = false;
      })
      .then((n) => (n ? avisarSaidaImpedida(['esta janela']) : seguir()));
  };
  // Depois da resposta confere de novo: o descarte do rascunho grava antes de a janela fechar.
  conferir(() => guardaAtiva().confirmar(() => conferir(() => void agora())));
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
    ouvirEventoDesktop(EVENTO_ATUALIZACAO_PREPARAR, () => {
      bloquearEdicao();
      void responderPreparo();
    }).then(guardar),
    ouvirEventoDesktop(EVENTO_SAIDA_PREPARAR, () => void responderPreparo()).then(guardar),
    ouvirEventoDesktop<boolean>(EVENTO_SAIDA_FECHANDO, avisarFechando).then(guardar),
    // O Rust manda só para a principal.
    ouvirEventoDesktop<string[]>(EVENTO_SAIDA_IMPEDIDA, (titulos) => tratarSaidaImpedida(titulos)).then(guardar),
  ])
    .then(() => (ativo ? carregarEstado() : undefined))
    .catch(() => undefined);
  return () => {
    ativo = false;
    for (const cancelar of canceladores) cancelar();
  };
}
