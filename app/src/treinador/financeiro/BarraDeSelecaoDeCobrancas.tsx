import { Ban, Check, ChevronDown, Download, Handshake, Link2, MessageCircle, type LucideIcon } from 'lucide-react-native';
import { forwardRef, useEffect, useState, type RefObject } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import type { CobrancaResponse } from '../../api/financeiroTipos';
import { acoesDaBarra, arranjoDaBarra, resumoDaSelecao, type AcaoDaBarra, type ChaveDaAcaoDaBarra } from '../../dominio/barraDeSelecaoDeCobrancas';
import { estadoDaPaginaNoLote } from '../../dominio/financeiro';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { DicaDoBotao } from '../../ui/DicaDoBotao';
import { Texto } from '../../ui/Texto';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';
import { FolhaDeAcoes } from '../FolhaDeAcoes';
import type { OcupacaoDoLote } from './AcoesDoLote';

const ICONES: Record<ChaveDaAcaoDaBarra, LucideIcon> = {
  REGISTRAR: Check, LINKS: Link2, WHATSAPP: MessageCircle, RENEGOCIAR: Handshake, EXPORTAR: Download, CANCELAR: Ban,
};
/** O que o item diz no "Mais" (o menu tem espaço para explicar; o botão da barra fica curto). */
const DETALHES: Partial<Record<ChaveDaAcaoDaBarra, string>> = {
  REGISTRAR: 'Revise a data e a forma antes de registrar.',
  LINKS: 'Um link de pagamento para cada uma, para mandar ao aluno.',
  WHATSAPP: 'Abre um por vez, na ordem da lista, com o lembrete pronto.',
  RENEGOCIAR: 'Junta as cobranças de um aluno num acordo, em parcelas.',
  EXPORTAR: 'Baixa um CSV só com as selecionadas.',
  CANCELAR: 'As selecionadas deixam de valer. Não tem volta.',
};

/** O nome do "Mais" e o título do menu que ele abre (diferente do "Mais ações" do modal da cobrança). */
const MAIS = 'Mais ações com as selecionadas';
/** Abaixo disto (a largura da própria compacta) a contagem, "Registrar pagamento (N)" e "Mais" não cabem numa linha (celular). */
const LARGURA_DA_COMPACTA_EM_UMA_LINHA = 480;

interface Props {
  lote: readonly CobrancaResponse[];
  /** As cobranças desta página (para "Selecionar todas desta página" e o "N em outra página"). */
  pagina: readonly CobrancaResponse[];
  comLink: boolean;
  comExportar: boolean;
  ocupado: OcupacaoDoLote;
  aoMarcarPagina: (marcar: boolean) => void;
  aoLimpar: () => void;
  aoAcao: (acao: ChaveDaAcaoDaBarra) => void;
  /** A flutuante do rodapé: uma linha, a contagem curta, a principal e o resto no "Mais". */
  compacta?: boolean;
}

/**
 * Barra de seleção das Cobranças (D18), no topo da lista: à esquerda "N cobranças selecionadas · R$ total" (a soma exata
 * dos valores mostrados, em fonte tabular), "Limpar seleção" e "Selecionar todas desta página"; à direita as ações, nesta
 * ordem: "Registrar pagamento (N)" (a principal, abre a revisão), "Gerar links", "Lembrar no WhatsApp", "Renegociar",
 * "Exportar", um divisor e "Cancelar" (perigo). A que não vale agora fica apagada e diz o motivo na dica (web com o menu
 * lateral) ou embaixo; o que não cabe na largura vai para "Mais" (`dominio/barraDeSelecaoDeCobrancas`). Sem nada marcado,
 * diz como começar. A contagem é anunciada ao mudar.
 */
export const BarraDeSelecaoDeCobrancas = forwardRef<View, Props>(function BarraDeSelecaoDeCobrancas(
  { lote, pagina, comLink, comExportar, ocupado, aoMarcarPagina, aoLimpar, aoAcao, compacta = false },
  ref,
) {
  const { cores, fatorTexto } = useTema();
  const { largura, aoMedir } = useFaixaDeLargura();
  const [mais, setMais] = useState(false);
  const estado = estadoDaPaginaNoLote(lote, pagina);
  const n = lote.length;
  if (n === 0) {
    if (estado === null || compacta) return null;
    // Mede já aqui: o mesmo nó vira a barra com seleção, e o RN Web só observa a largura de quem nasceu com `onLayout`.
    return (
      <View ref={ref} onLayout={aoMedir} style={estilos.barra}>
        <View style={estilos.contagem} aria-live="polite">
          <Texto variante="rotulo">Registrar vários pagamentos</Texto>
          <Texto variante="suave">Marque as cobranças em aberto para registrar o pagamento, gerar links, lembrar no WhatsApp, renegociar, exportar ou cancelar várias de uma vez.</Texto>
        </View>
        <Botao tipo="secundario" rotulo="Selecionar todas desta página" aoTocar={() => aoMarcarPagina(true)} />
      </View>
    );
  }

  const resumo = resumoDaSelecao(lote);
  const idsDaPagina = new Set(pagina.map((c) => c.id));
  const emOutras = lote.filter((c) => !idsDaPagina.has(c.id)).length;
  const acoes = acoesDaBarra(lote, { comLink, comExportar });
  const arranjo = arranjoDaBarra(acoes, largura, fatorTexto, compacta);
  const ocupada = (a: AcaoDaBarra) => (a.chave === 'LINKS' && ocupado === 'LINK') || (a.chave === 'EXPORTAR' && ocupado === 'EXPORTAR') || (a.chave === 'CANCELAR' && ocupado === 'CANCELAR');
  const botao = (a: AcaoDaBarra, i: number, cheio = false) => (
    <View key={a.chave} style={cheio ? estilos.acaoCheia : estilos.acao}>
      {a.chave === 'CANCELAR' && i > 0 ? <View aria-hidden style={[estilos.divisor, { backgroundColor: cores.divisor }]} /> : null}
      <DicaDoBotao rotulo={a.rotulo} motivo={a.motivo ?? undefined}>
        {(noBotao) => (
          <Botao rotulo={a.rotulo} tipo={a.chave === 'REGISTRAR' ? 'primario' : a.chave === 'CANCELAR' ? 'perigo' : 'secundario'}
            desabilitado={!!a.motivo} motivo={noBotao} carregando={ocupada(a)} aoTocar={() => aoAcao(a.chave)} cheio={cheio || undefined} />
        )}
      </DicaDoBotao>
    </View>
  );

  const botaoMais = arranjo.mais.length > 0 ? (
    <Botao tipo="secundario" rotulo="Mais" rotuloAcessivel={MAIS} Icone={ChevronDown}
      carregando={arranjo.mais.some(ocupada)} aoTocar={() => setMais(true)} />
  ) : null;
  // A compacta no celular: a contagem e o "Mais" numa linha, a principal cheia na de baixo (nada passa da borda nem some).
  const estreita = compacta && largura > 0 && largura < LARGURA_DA_COMPACTA_EM_UMA_LINHA;
  const contagem = (
      <View style={compacta ? estilos.contagemCompacta : [estilos.contagem, arranjo.umaLinha ? null : estilos.contagemEmpilhada]}>
        <Texto variante="rotulo" numberOfLines={compacta ? 1 : undefined} aria-live="polite">
          {compacta ? resumo.curta : resumo.contagem}
          <Texto variante="rotulo" numerico>{` · ${resumo.total}`}</Texto>
        </Texto>
        {compacta ? null : (
          <View style={estilos.links}>
            <Botao tipo="fantasma" tamanho="pequeno" rotulo="Limpar seleção" aoTocar={aoLimpar} />
            {estado !== null ? (
              <Botao tipo="fantasma" tamanho="pequeno" rotulo={estado === 'todas' ? 'Desmarcar as desta página' : 'Selecionar todas desta página'}
                aoTocar={() => aoMarcarPagina(estado !== 'todas')} />
            ) : null}
            {emOutras > 0 ? <Texto variante="pequeno">{emOutras === 1 ? '1 está em outra página.' : `${emOutras} estão em outra página.`}</Texto> : null}
          </View>
        )}
      </View>
  );

  if (estreita) {
    return (
      <View ref={ref} onLayout={aoMedir} role="group" aria-label="Cobranças selecionadas" style={estilos.compactaEstreita}>
        <View style={estilos.linhaDaContagem}>{contagem}{botaoMais}</View>
        {arranjo.visiveis.map((a, i) => botao(a, i, true))}
        {mais ? <MenuDoMais acoes={arranjo.mais} aoAcao={aoAcao} aoFechar={() => setMais(false)} /> : null}
      </View>
    );
  }

  return (
    <View ref={ref} onLayout={aoMedir} role="group" aria-label="Cobranças selecionadas"
      style={[estilos.barra, compacta ? estilos.compacta : arranjo.umaLinha ? null : estilos.empilhada]}>
      {contagem}
      {/* Antes de medir a largura não se sabe o que cabe: as ações só entram depois (nunca um "Mais" que some em seguida). */}
      {largura === 0 && !compacta ? null : (
        <View style={estilos.acoes}>
          {arranjo.visiveis.map((a, i) => botao(a, i))}
          {botaoMais}
        </View>
      )}
      {mais ? <MenuDoMais acoes={arranjo.mais} aoAcao={aoAcao} aoFechar={() => setMais(false)} /> : null}
    </View>
  );
});

/** O menu do "Mais": as ações que não couberam, com o detalhe (ou o motivo de estar apagada). */
function MenuDoMais({ acoes, aoAcao, aoFechar }: { acoes: readonly AcaoDaBarra[]; aoAcao: (acao: ChaveDaAcaoDaBarra) => void; aoFechar: () => void }) {
  return (
    <FolhaDeAcoes titulo={MAIS} aoFechar={aoFechar} acoes={acoes.map((a) => ({
      rotulo: a.rotulo, Icone: ICONES[a.chave], perigo: a.chave === 'CANCELAR', desabilitado: !!a.motivo,
      detalhe: a.motivo ?? DETALHES[a.chave], aoTocar: () => aoAcao(a.chave),
    }))} />
  );
}

/**
 * A barra do topo saiu inteira da janela (a pessoa rolou para baixo) enquanto `ativo`: a compacta do rodapé aparece. Só na
 * web, pelo `IntersectionObserver` (vale também dentro da rolagem da `Tela`).
 * shortcut: no celular nativo a compacta não aparece (a rolagem é da `Tela`, que não publica o `onScroll`); passar a ouvir a
 * rolagem se as Cobranças ganharem uso no aplicativo nativo.
 */
export function useForaDaVista(ref: RefObject<View | null>, ativo: boolean): boolean {
  const [fora, setFora] = useState(false);
  useEffect(() => {
    if (!ativo || Platform.OS !== 'web' || typeof IntersectionObserver === 'undefined') return undefined;
    const no = ref.current as unknown as Element | null;
    if (!no) return undefined;
    const observador = new IntersectionObserver(([e]) => setFora(!!e && !e.isIntersecting));
    observador.observe(no);
    return () => observador.disconnect();
  }, [ref, ativo]);
  return ativo && fora;
}

const estilos = StyleSheet.create({
  barra: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: espaco(2), rowGap: espaco(1.5) },
  // As ações descem para a linha de baixo, na largura toda e alinhadas ao início (como a contagem).
  empilhada: { flexDirection: 'column', alignItems: 'stretch' },
  compacta: { flexWrap: 'nowrap', columnGap: espaco(1.5) },
  compactaEstreita: { gap: espaco(1) },
  linhaDaContagem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1.5) },
  contagem: { flexGrow: 1, flexShrink: 1, flexBasis: 280, gap: 2, alignItems: 'flex-start' },
  // Empilhada (coluna), o `flexBasis` de 280 viraria altura: um vão vazio acima das ações no celular.
  contagemEmpilhada: { flexBasis: 'auto' },
  contagemCompacta: { flexShrink: 1, minWidth: 0 },
  // "Limpar seleção" e "Selecionar todas desta página" pequenos, sem fundo: o recuo do desenho alinha o texto à contagem.
  links: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), marginLeft: -espaco(1.25) },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  acao: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  acaoCheia: { alignItems: 'stretch' },
  divisor: { width: 1, height: 28 },
});
