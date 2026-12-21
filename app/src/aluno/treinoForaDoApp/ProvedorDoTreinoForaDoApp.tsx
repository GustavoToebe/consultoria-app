import { useEffect, useMemo, useRef } from 'react';
import { AppState, Platform } from 'react-native';

import { textoDoVolumeAoVivo, volumeDaSessao } from '../../dominio/treinoAoVivo';
import { planoDeNotificacoes, type PlanoDeNotificacoes, type ReacaoAoToque } from '../../dominio/treinoForaDoApp';
import { useAluno } from '../../offline/AlunoProvider';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { useUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';
import { useTreinoEmAndamentoAtual, type ValorDoTreinoEmAndamento } from '../barra/TreinoEmAndamento';
import { agendarLembreteDeTreinoEsquecido, cancelarLembreteDeTreinoEsquecido } from './lembreteDeTreinoEsquecido';
import { aplicarPlanoDeNotificacoes, ouvirToqueDoTreino, removerNotificacoesDoTreino } from './notificacoes';
import { permissaoNuncaPedida, useEstadoDaPermissao } from './permissao';

/** Quanto tempo um toque que chegou antes de o treino existir (partida a frio) espera por ele. */
export const VALIDADE_DO_TOQUE_PENDENTE_MS = 15_000;
/** Folga depois do fim do descanso, para o relógio do aparelho já ter passado do instante. */
const FOLGA_DO_FIM_MS = 50;

/** Volta à execução no exercício em que o aluno está agora; `false` sem treino em andamento. */
function abrirNoTreino(em: ValorDoTreinoEmAndamento | null): boolean {
  if (!em?.andamento) return false;
  em.voltarAoTreino(em.exercicioAtual(em.andamento.sessao.uid, em.andamento.data) ?? null);
  return true;
}

/**
 * Treino em andamento fora do app (04/12; `docs/planos/treino-fora-do-app.md`), sem tela: mantém a notificação fixa e o aviso
 * do fim do descanso em dia com o treino (`planoDeNotificacoes`, regra pura) e trata o toque nelas. Só existe treino em
 * andamento com a chave "Concluir treino" da consultoria (D10), então sem ela nada é mostrado. O toque nunca marca série
 * (D2: só a tela do exercício grava): abre a execução no exercício em foco; "+15 s" e "Pular descanso" e o "+30 s" do
 * aviso só mexem no descanso. A fixa é a do módulo nativo (cronômetros nativos, `docs/planos/notificacao-treino-ao-vivo.md`):
 * só é reapresentada quando algo muda, nunca por segundo. Sem módulo nativo (Expo Go) a camada `./notificacoes` não faz nada.
 * Só Android: no iPhone as preferências que desligam isto não aparecem.
 */
export function ProvedorDoTreinoForaDoApp() {
  return Platform.OS === 'android' ? <ProvedorNoAndroid /> : null;
}

function ProvedorNoAndroid() {
  const em = useTreinoEmAndamentoAtual();
  const { descanso, ajustarDescanso, pularDescanso, carregando, registros } = useAluno();
  const { preferencias, marca } = useTema();
  const unidade = useUnidadeDeCarga();
  const { usuario } = useSessao();
  const { estado, pedir, atualizar } = useEstadoDaPermissao();
  const usuarioId = usuario?.id ?? null;
  const emAndamento = !!em?.andamento;
  const serie = em?.serieEmFoco ?? null;
  const terminaEm = descanso?.terminaEm ?? null;
  const permitido = estado === 'concedida';
  const permissaoLida = estado !== null;
  const treino = em?.andamento?.sessao.nome ?? '';
  const inicio = em?.andamento?.inicio ?? null;
  const inicioDoTreinoMs = inicio ? Date.parse(inicio) || null : null;
  const corDaMarca = marca;
  // Volume da fixa (com a carga liberada no bloqueio): muda a cada ✓ e a cada carga editada numa série feita.
  const volume = useMemo(() => {
    const a = em?.andamento;
    if (!a || !preferencias.cargaNoBloqueio) return null;
    const dasSeries = new Map(registros.filter((r) => r.planoVersaoId === a.versaoId && r.sessaoUid === a.sessao.uid && r.data === a.data).map((r) => [r.serieUid, r]));
    const texto = textoDoVolumeAoVivo(volumeDaSessao(a.sessao, (uid) => dasSeries.get(uid)), unidade);
    return texto === '—' ? null : texto;
  }, [em?.andamento, registros, unidade, preferencias.cargaNoBloqueio]);

  // O que o toque lê na hora em que chega (o ouvinte nasce uma vez só).
  const recente = useRef({ em, descanso, ajustarDescanso, pularDescanso });
  useEffect(() => { recente.current = { em, descanso, ajustarDescanso, pularDescanso }; });
  const toquePendenteEm = useRef<number | null>(null);
  const tinhaAndamento = useRef(false);
  const jaPediu = useRef(false);
  const conferiuSobraDe = useRef<string | null>(null);

  // Mantém as notificações no plano: reaplica quando muda série, descanso, preferência ou permissão, no fim do descanso e
  // ao voltar ao primeiro plano (no Android 14+ o usuário pode ter dispensado a fixa).
  useEffect(() => {
    if (!usuarioId) return undefined;
    if (!emAndamento) {
      // Só na saída do treino (concluir, descartar): remover a cada passagem aqui apagaria a fixa na partida a frio, antes
      // de os registros carregarem.
      if (tinhaAndamento.current) void removerNotificacoesDoTreino(usuarioId).catch(() => undefined);
      tinhaAndamento.current = false;
      return undefined;
    }
    tinhaAndamento.current = true;
    // Antes da primeira leitura da permissão o plano sairia vazio: tiraria a fixa e cancelaria o aviso a cada abertura do app.
    if (!permissaoLida) return undefined;
    const montar = (): PlanoDeNotificacoes => planoDeNotificacoes({
      emAndamento, permitido, serie, descansoTerminaEm: terminaEm, agora: Date.now(), preferencias, treino, inicioDoTreinoMs, volume, corDaMarca,
    });
    const aplicar = (plano: PlanoDeNotificacoes, forcar = false) => {
      void aplicarPlanoDeNotificacoes(usuarioId, plano, forcar ? { forcar: true } : undefined).catch(() => undefined);
    };
    const planoDeAgora = montar();
    aplicar(planoDeAgora);
    // O descanso acabou: a fixa deixa de dizer "Descanso até". O aviso do fim (agendado para este instante) fica como estava,
    // para a camada não o tirar da barra no momento em que ele aparece; a próxima mudança qualquer o limpa.
    const falta = terminaEm !== null ? terminaEm - Date.now() : 0;
    const relogio = falta > 0 ? setTimeout(() => aplicar({ ...montar(), fim: planoDeAgora.fim }), falta + FOLGA_DO_FIM_MS) : undefined;
    const ouvinte = AppState.addEventListener('change', (e) => { if (e === 'active') aplicar(montar(), true); });
    return () => {
      if (relogio) clearTimeout(relogio);
      ouvinte.remove();
    };
  }, [usuarioId, emAndamento, permissaoLida, permitido, serie, terminaEm, preferencias, treino, inicioDoTreinoMs, volume, corDaMarca]);

  // Lembrete local unico 90 min depois da ultima atividade do treino aberto; some ao concluir ou descartar.
  const ultimaAtividade = em?.andamento ? (em.andamento.ultimaSerieEm ?? em.andamento.inicio) : null;
  useEffect(() => {
    if (!usuarioId || !permissaoLida) return;
    const ms = ultimaAtividade ? Date.parse(ultimaAtividade) : NaN;
    if (!emAndamento || Number.isNaN(ms)) {
      void cancelarLembreteDeTreinoEsquecido().catch(() => undefined);
      return;
    }
    if (permitido) void agendarLembreteDeTreinoEsquecido(ms).catch(() => undefined);
  }, [usuarioId, emAndamento, permissaoLida, permitido, ultimaAtividade]);

  // Partida: com os registros já lidos e sem treino em andamento, tira de uma vez o que sobrou de antes (app morto no meio do
  // treino e reaberto dias depois, "Concluir treino" desligado pela consultoria). Antes de carregar apagaria a fixa do treino que
  // ainda vai aparecer.
  useEffect(() => {
    if (!usuarioId || carregando || conferiuSobraDe.current === usuarioId) return;
    conferiuSobraDe.current = usuarioId;
    if (!emAndamento) void removerNotificacoesDoTreino(usuarioId).catch(() => undefined);
  }, [usuarioId, carregando, emAndamento]);

  // Sair da área do aluno (logout, trava do contrato) leva as notificações junto.
  useEffect(() => {
    if (!usuarioId) return undefined;
    return () => { void removerNotificacoesDoTreino(usuarioId).catch(() => undefined); };
  }, [usuarioId]);

  // Pergunta única da permissão (D9): no primeiro treino em andamento, se alguma notificação está ligada e o aparelho nunca
  // perguntou. Depois de uma recusa só o botão das preferências pede de novo.
  const algumaLigada = preferencias.notificacaoDoTreino || preferencias.avisoDoDescanso !== 'DESLIGADO';
  useEffect(() => {
    if (!emAndamento || estado !== 'pergunta' || !algumaLigada || jaPediu.current) return;
    jaPediu.current = true;
    void permissaoNuncaPedida().then((nunca) => (nunca ? pedir().then(() => atualizar()) : undefined)).catch(() => undefined);
  }, [emAndamento, estado, algumaLigada, pedir, atualizar]);

  // Toque na notificação. Na partida a frio ele chega antes de o treino existir: fica pendente até haver `andamento`.
  useEffect(() => {
    const reagir = (r: ReacaoAoToque) => {
      const agora = recente.current;
      if (r.tipo === 'MAIS_DESCANSO') {
        if (agora.descanso) agora.ajustarDescanso(r.segundos);
      } else if (r.tipo === 'PULAR_DESCANSO') {
        if (agora.descanso) agora.pularDescanso();
      } else if (r.tipo === 'ABRIR_NO_TREINO' && !abrirNoTreino(agora.em)) {
        toquePendenteEm.current = Date.now();
      }
    };
    return ouvirToqueDoTreino(reagir);
  }, []);
  useEffect(() => {
    if (!emAndamento || toquePendenteEm.current === null) return;
    const idade = Date.now() - toquePendenteEm.current;
    toquePendenteEm.current = null;
    if (idade <= VALIDADE_DO_TOQUE_PENDENTE_MS) abrirNoTreino(recente.current.em);
  }, [emAndamento]);

  return null;
}
