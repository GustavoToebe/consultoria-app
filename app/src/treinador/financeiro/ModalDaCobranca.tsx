import { ChevronLeft, ChevronRight, SearchX } from 'lucide-react-native';
import { useEffect, useRef } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { CobrancaResponse } from '../../api/financeiroTipos';
import { buscarRecebimentoOnline } from '../../api/rotas';
import type { AlunoDetalhe } from '../../api/tipos';
import { ehCobradaPelaKiwify } from '../../dominio/kiwify';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { Carregando, MensagemErro, Vazio } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { useCarregar } from '../../ui/useCarregar';
import { DetalheDaCobranca } from './DetalheDaCobranca';

/** Largura do modal da cobrança no PC (D18, 14/12): cabem os dois blocos lado a lado e a linha do tempo deitada. */
export const LARGURA_DO_MODAL_DA_COBRANCA = 760;

/** Largura do corpo pela janela (sem medir: nada salta ao abrir): a folha centralizada no PC, a tela inteira no celular. */
export function larguraDoCorpoDoModal(larguraDaJanela: number): number {
  const margem = 2 * espaco(2);
  const painel = larguraDaJanela >= LARGURA_MENU_LATERAL ? Math.min(LARGURA_DO_MODAL_DA_COBRANCA, larguraDaJanela - margem) : larguraDaJanela;
  return Math.max(0, painel - margem);
}

export interface PropsDoModalDaCobranca {
  cobrancaId: string;
  /** Os ids da lista filtrada, na ordem mostrada: ← e → (e os botões do topo) vão à anterior e à próxima; nas pontas, param. */
  idsDaLista: readonly string[];
  aoTrocar: (id: string) => void;
  aoFechar: () => void;
  /** O modal mudou algo (baixa, cancelamento, vencimento, acesso…): quem abriu recarrega a lista e os totais. */
  aoMudou: () => void;
  /**
   * As cobranças de onde `cobrancaId` sai (a página que quem abriu já tem; `undefined` = ainda carregando). A API não tem
   * leitura de uma cobrança pelo id: o link direto abre a que está na lista carregada, e a que não está vira "não encontrada".
   */
  cobrancas: readonly CobrancaResponse[] | undefined;
  /** Falha ao carregar `cobrancas`: o modal mostra o erro com "Tentar de novo" (`aoTentarDeNovo`). */
  erro?: unknown;
  aoTentarDeNovo?: () => void;
  /** Padrão: `FINANCEIRO_ALTERAR` da sessão (a ficha passa falso para o aluno anonimizado). */
  podeAlterar?: boolean;
  /** Abre direto no "Registrar pagamento" (atalho da lista de inadimplentes); "Voltar" fecha o modal. */
  abrirEmBaixa?: boolean;
  /** "Abrir ficha" no topo; padrão sim (na própria ficha, não). */
  mostrarFicha?: boolean;
  alunoAcessoMotivo?: AlunoDetalhe['acessoDesativadoMotivo'];
  aoAlterarAluno?: (aluno: AlunoDetalhe) => void;
}

/**
 * Uma cobrança num modal único (D18, 14/12; no lugar da `FolhaDaCobranca` e do painel fixo da tela ultralarga): ~760 px
 * centralizado no PC e a tela inteira no celular, com o título "Cobrança · <aluno>". A `Folha` fica montada ao trocar de
 * cobrança (← →, os botões do topo): só o corpo remonta, o foco vai ao título a cada uma e, ao fechar (X, Esc, fora), volta
 * a quem abriu. Estados: carregando, erro com "Tentar de novo" e não encontrada (também a de outra consultoria).
 */
export function ModalDaCobranca({
  cobrancaId, idsDaLista, aoTrocar, aoFechar, aoMudou, cobrancas, erro, aoTentarDeNovo, podeAlterar: podeAlterarPedido, abrirEmBaixa,
  mostrarFicha = true, alunoAcessoMotivo, aoAlterarAluno,
}: PropsDoModalDaCobranca) {
  const { pode, recebimentoOnlineHabilitado } = useSessao();
  const podeAlterar = podeAlterarPedido ?? pode('FINANCEIRO_ALTERAR');
  const cobranca = cobrancas?.find((c) => c.id === cobrancaId) ?? null;
  // O estado do recebimento online só é buscado quando o link pode ser gerado (em aberto, com permissão e a InfinitePay
  // ligada); fica aqui, fora do corpo, para não buscar de novo a cada cobrança. A de saída não tem link nesta fase e a
  // cobrada pela Kiwify também não (D18 do financeiro): um link ao lado da assinatura faria o aluno pagar duas vezes.
  const querLink = !!cobranca && cobranca.situacao === 'ABERTA' && cobranca.tipo !== 'SAIDA' && !ehCobradaPelaKiwify(cobranca)
    && podeAlterar && recebimentoOnlineHabilitado;
  const recebimento = useCarregar(querLink ? 'recebimento-online|folha' : null, () => buscarRecebimentoOnline());
  const { width } = useWindowDimensions();
  const indice = idsDaLista.indexOf(cobrancaId);
  const anterior = indice > 0 ? idsDaLista[indice - 1] : null;
  const proxima = indice >= 0 && indice < idsDaLista.length - 1 ? idsDaLista[indice + 1] : null;
  const ancora = useRef<View>(null);

  // O foco vai ao título ao abrir e a cada cobrança (o efeito de quem está por fora roda depois do da `Folha`, que poria o
  // foco no primeiro botão do corpo). Na web; no nativo o leitor de tela anuncia o diálogo pelo nome.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const titulo = dialogoDe(ancora.current)?.querySelector<HTMLElement>('[role="heading"]');
    if (!titulo) return;
    titulo.tabIndex = -1;
    titulo.focus();
  }, [cobrancaId]);

  // ← e →: só com o foco neste modal (nunca num menu, confirmação ou folha por cima) e fora de campo de texto.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const aoTeclar = (e: KeyboardEvent) => {
      if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const alvo = e.target instanceof HTMLElement ? e.target : null;
      const dialogo = dialogoDe(ancora.current);
      if (!alvo || !dialogo?.contains(alvo) || alvo.closest('input, textarea, select, [contenteditable="true"]')) return;
      const destino = e.key === 'ArrowLeft' ? anterior : proxima;
      if (!destino) return;
      e.preventDefault();
      aoTrocar(destino);
    };
    document.addEventListener('keydown', aoTeclar);
    return () => document.removeEventListener('keydown', aoTeclar);
  }, [anterior, proxima, aoTrocar]);

  // Esc numa confirmação por cima: ela fecha no keydown e o keyup do mesmo Esc chegaria ao Modal desta Folha (o RN Web fecha
  // no keyup), fechando o modal junto. O keyup desse Esc para aqui.
  // shortcut: a correção de raiz é na `ui/Folha` (vale para toda Folha com `PainelConfirmacao`); trocar quando ela vier.
  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    let daConfirmacao = false;
    // Esc segurado repete o keydown: a repetição (a confirmação já fechou) não pode desarmar a guarda do primeiro.
    const desceu = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.repeat) daConfirmacao = !!document.querySelector('[role="alertdialog"]'); };
    const subiu = (e: KeyboardEvent) => { if (e.key === 'Escape' && daConfirmacao) { daConfirmacao = false; e.stopPropagation(); } };
    window.addEventListener('keydown', desceu, true);
    window.addEventListener('keyup', subiu, true);
    return () => { window.removeEventListener('keydown', desceu, true); window.removeEventListener('keyup', subiu, true); };
  }, []);

  const navegar = idsDaLista.length > 1 && indice >= 0 ? (
    <View style={estilos.navegar}>
      <IconeBotao Icone={ChevronLeft} rotulo="Cobrança anterior" aoTocar={() => anterior && aoTrocar(anterior)} desabilitado={!anterior}
        motivo="Esta é a primeira da lista." moldura />
      <IconeBotao Icone={ChevronRight} rotulo="Próxima cobrança" aoTocar={() => proxima && aoTrocar(proxima)} desabilitado={!proxima}
        motivo="Esta é a última da lista." moldura />
    </View>
  ) : undefined;

  const larguraDoCorpo = larguraDoCorpoDoModal(width);
  let corpo;
  if (cobranca) {
    // A chave recomeça as perguntas e os painéis a cada cobrança e a cada versão (depois de uma mudança).
    corpo = (
      <DetalheDaCobranca key={`${cobranca.id}:${cobranca.versao}:${abrirEmBaixa ? 'b' : 'd'}`} cobranca={cobranca} podeAlterar={podeAlterar}
        abrirEmBaixa={!!abrirEmBaixa} mostrarFicha={mostrarFicha} alunoAcessoMotivo={alunoAcessoMotivo} aoAlterarAluno={aoAlterarAluno}
        querLink={querLink} recebimento={recebimento.dados} larguraDoCorpo={larguraDoCorpo} aoFechar={aoFechar} aoMudar={aoMudou} />
    );
  } else if (erro && cobrancas === undefined) {
    corpo = <MensagemErro texto="Não foi possível carregar a cobrança." erro={erro} tentarDeNovo={aoTentarDeNovo} />;
  } else if (cobrancas === undefined) {
    corpo = <Carregando texto="Carregando a cobrança…" />;
  } else {
    corpo = (
      <Vazio Icone={SearchX} titulo="Cobrança não encontrada"
        texto="Ela não está nesta lista: pode ter mudado de situação, ter sido removida ou não ser desta consultoria."
        acao={{ rotulo: 'Fechar', aoTocar: aoFechar }} />
    );
  }

  return (
    <Folha visivel titulo={cobranca ? `Cobrança · ${cobranca.alunoNome ?? '—'}` : 'Cobrança'} largura={LARGURA_DO_MODAL_DA_COBRANCA}
      telaCheiaNoCelular acaoNoTopo={navegar} aoFechar={aoFechar}>
      <View ref={ancora} collapsable={false}>{corpo}</View>
    </Folha>
  );
}

/** O diálogo da `Folha` em volta de um nó (web). */
function dialogoDe(no: View | null): HTMLElement | null {
  const elemento = no as unknown as HTMLElement | null;
  return elemento?.closest?.<HTMLElement>('[role="dialog"]') ?? null;
}

const estilos = StyleSheet.create({
  navegar: { flexDirection: 'row', gap: espaco(0.5) },
});
