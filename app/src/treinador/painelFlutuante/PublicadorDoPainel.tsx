import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import { listarCompromissos } from '../../api/rotas';
import {
  EVENTO_DO_ABRIR, EVENTO_DO_PAINEL, EVENTO_DO_PEDIDO, lerPainel, limparPainel, publicarNoPainel, responderAoPainel, rotuloDaJanela,
  type RetratoDoPainel,
} from '../../desktop/painelFlutuante';
import { somarDias } from '../../dominio/formatos';
import { DIAS_DOS_COMPROMISSOS, montarResumo, ROTA_DO_PAINEL, type DestinoDoPainel, type PedidoDoPainel, type ResumoDoPainel } from '../../dominio/painelFlutuante';
import { analisarTarefa, formularioDaTarefa } from '../../dominio/tarefas';
import { copiaDoInicio } from '../../offline/copiaDoInicio';
import { ouvirEventoDesktop } from '../../plataforma/ponteDesktop';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { buscarNaRede, idadeNaSessao, useCarregarDaSessao } from '../../ui/cacheDaSessao';
import { erroDeConexao, textoDoErro } from '../../ui/erros';
import { useSaidaGuardada } from '../../ui/GuardaDeSaida';
import { revalidarContadoresDoMenu } from '../contadoresDoMenu';
import { buscarTarefas, CHAVE_DAS_TAREFAS, escritasDeTarefas, useTarefas } from '../tarefas/useTarefas';

const ATUALIZAR_A_CADA = 60_000;
const COPIA = 'painel:resumo';

interface Numeros { paraRevisar: number | null; naoLidas: number | null; interessados: number | null }

/**
 * A ponta da janela principal do painel flutuante: busca (com as consultas que o app já usa), publica o resumo, executa os
 * pedidos e leva ao lugar certo. Só a principal; fechado o painel, nada é buscado.
 */
export function PublicadorDoPainel(numeros: Numeros) {
  const { usuario, suporte } = useSessao();
  return usuario && !suporte && rotuloDaJanela() === 'main' ? <Ponte key={usuario.id} numeros={numeros} /> : null;
}

function Ponte({ numeros }: { numeros: Numeros }) {
  const [aberto, setAberto] = useState(false);
  useEffect(() => {
    let vivo = true;
    let soltar: (() => void) | null = null;
    const ver = ({ preferencias }: RetratoDoPainel) => { if (vivo) setAberto(preferencias.aberto); };
    void (async () => {
      const parar = await ouvirEventoDesktop<RetratoDoPainel>(EVENTO_DO_PAINEL, ver);
      if (!vivo) { parar(); return; }
      soltar = parar;
      ver(await lerPainel());
    })().catch(() => undefined);
    return () => {
      vivo = false;
      soltar?.();
    };
  }, []);
  useAtenderOPainel();
  return aberto ? <Resumo numeros={numeros} /> : null;
}

/** O que o painel pede e para onde manda ir. Os ouvintes ficam sempre ligados: o pedido chega com o painel já aberto. */
function useAtenderOPainel() {
  const hoje = useHojeEmBrasilia();
  const { confirmar } = useSaidaGuardada();
  const atender = useRef<(pedido: PedidoDoPainel) => Promise<unknown>>(null);
  const irPara = useRef<(destino: DestinoDoPainel) => void>(null);
  useEffect(() => {
    atender.current = async (pedido) => {
      if (pedido.tipo !== 'CRIAR_TAREFA') return escritasDeTarefas[pedido.tipo === 'CONCLUIR_TAREFA' ? 'concluir' : 'reabrir'](pedido.id);
      const { dados, erros } = analisarTarefa(formularioDaTarefa(null, { titulo: pedido.titulo }), hoje);
      if (!dados) throw new Error(Object.values(erros)[0]);
      return escritasDeTarefas.criar({ ...dados, pedidoId: pedido.pedidoId });
    };
    // "Sair sem salvar?": a tela com algo escrito pergunta antes de trocar. Com uma folha ou pergunta aberta, que não entra
    // na guarda, a janela só vem à frente: trocar de tela por baixo dela perderia o que foi escrito.
    irPara.current = (destino) => {
      if (!document.querySelector('[role="dialog"], [role="alertdialog"]')) confirmar(() => router.navigate(ROTA_DO_PAINEL[destino] as never));
    };
  });
  useEffect(() => {
    let vivo = true;
    const limpezas: (() => void)[] = [];
    const guardar = (soltar: () => void) => { if (vivo) limpezas.push(soltar); else soltar(); };
    void (async () => {
      guardar(await ouvirEventoDesktop<{ id: number; pedido: PedidoDoPainel }>(EVENTO_DO_PEDIDO, ({ id, pedido }) => {
        void (async () => {
          let erro: string | null = null;
          try {
            await atender.current!(pedido);
          } catch (e) {
            erro = textoDoErro(e);
          }
          await responderAoPainel(id, erro).catch(() => undefined);
        })();
      }));
      guardar(await ouvirEventoDesktop<DestinoDoPainel>(EVENTO_DO_ABRIR, (destino) => irPara.current?.(destino)));
    })().catch(() => undefined);
    return () => {
      vivo = false;
      for (const soltar of limpezas) soltar();
    };
  }, []);
}

/** Enquanto o painel está aberto: os dados, de minuto em minuto, e a publicação a cada mudança. */
function Resumo({ numeros: { paraRevisar, naoLidas, interessados } }: { numeros: Numeros }) {
  const { usuario, marca, pode, perfilEquipe, offline } = useSessao();
  const { preferencias } = useTema();
  const hoje = useHojeEmBrasilia();
  const usuarioId = usuario!.id;
  // A mesma conta do banco local (`contaDoBanco`, no `SessaoProvider`).
  const consultoriaId = marca?.id?.trim() || usuarioId;
  const responsavel = perfilEquipe?.acessoTotal ? null : usuarioId;
  const chaveDaAgenda = pode('AGENDA_LER') ? `painel:compromissos:${usuarioId}:${hoje}:${responsavel ?? 'todos'}` : null;
  const buscarAgenda = useCallback(() => listarCompromissos({ de: hoje, ate: somarDias(hoje, DIAS_DOS_COMPROMISSOS), responsavel }), [hoje, responsavel]);
  const agenda = useCarregarDaSessao(chaveDaAgenda, buscarAgenda);
  const tarefas = useTarefas();
  // A carga guarda a lista da chave anterior: sem a permissão ou o acesso total, ela não pode continuar no painel.
  const compromissos = chaveDaAgenda && !agenda.dadosDeOutraChave ? agenda.dados ?? null : null;

  // O instante do último minuto: é ele que tira o compromisso que já acabou.
  const [agora, setAgora] = useState(() => Date.now());
  // Como foi a última busca do intervalo: o erro da primeira carga não se limpa sozinho. Nulo = ainda não houve.
  const [semRede, setSemRede] = useState<boolean | null>(null);
  useEffect(() => {
    const tique = setInterval(() => {
      setAgora(Date.now());
      revalidarContadoresDoMenu();
      // A falha fica calada: vale o último resumo, marcado como sem conexão.
      Promise.all([buscarNaRede(CHAVE_DAS_TAREFAS, buscarTarefas), chaveDaAgenda ? buscarNaRede(chaveDaAgenda, buscarAgenda) : null])
        .then(() => setSemRede(false), (e) => setSemRede(erroDeConexao(e)));
    }, ATUALIZAR_A_CADA);
    return () => clearInterval(tique);
  }, [chaveDaAgenda, buscarAgenda]);

  const { tema, contraste, corDeAcao, corDeAcaoPersonalizada, tamanhoTexto, bordasReforcadas } = preferencias;
  const temaPadrao = marca?.temaPadrao ?? null;
  const corPrimaria = marca?.corPrimaria ?? null;
  const semConexao = offline || (semRede ?? (erroDeConexao(tarefas.erro) || erroDeConexao(agenda.erro)));

  useEffect(() => {
    let vivo = true;
    void (async () => {
      const idades = [idadeNaSessao(CHAVE_DAS_TAREFAS), ...(chaveDaAgenda ? [idadeNaSessao(chaveDaAgenda)] : [])];
      const em = Number.isFinite(Math.max(...idades)) ? Date.now() - Math.max(...idades) : null;
      const aparencia = { preferencias: { tema, contraste, corDeAcao, corDeAcaoPersonalizada, tamanhoTexto, bordasReforcadas }, temaPadrao, corPrimaria };
      let resumo = montarResumo({
        hoje, agora, aparencia, semConexao, atualizadoEm: tarefas.dados ? em : null, paraRevisar, naoLidas, interessados,
        compromissos, tarefas: tarefas.dados ?? null,
      });
      const copia = copiaDoInicio();
      // Aberto sem internet: o último resumo guardado (no banco cifrado da conta), com a hora dele.
      if (semConexao && !tarefas.dados) {
        const guardado = await copia?.ler(COPIA);
        if (guardado) resumo = { ...(guardado.dados as ResumoDoPainel), aparencia, hoje, semConexao: true };
      } else if (!semConexao && tarefas.dados) {
        copia?.guardar(COPIA, resumo, em ?? Date.now());
      }
      if (vivo) await publicarNoPainel({ usuarioId, consultoriaId }, resumo);
    })().catch(() => undefined);
    return () => { vivo = false; };
  }, [hoje, agora, tema, contraste, corDeAcao, corDeAcaoPersonalizada, tamanhoTexto, bordasReforcadas, temaPadrao, corPrimaria, semConexao,
    paraRevisar, naoLidas, interessados, compromissos, tarefas.dados, chaveDaAgenda, usuarioId, consultoriaId]);

  // Fechado o painel ou saindo da conta, o resumo deixa a memória do programa.
  useEffect(() => () => { void limparPainel().catch(() => undefined); }, []);
  return null;
}
