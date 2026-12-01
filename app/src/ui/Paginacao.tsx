import type { ReactNode } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';

import { paginar, paginasVisiveis, textoDaPagina, textoDoIntervalo, TAMANHO_DA_PAGINA } from '../dominio/paginacao';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, LARGURA_MENU_LATERAL, RAIO_CONTROLE } from '../tema/tokens';
import { AlvoDeRolagem } from './AlvoDeRolagem';
import { Botao } from './Botao';
import { DicaDoBotao } from './DicaDoBotao';
import { useRolagem } from './RolagemComTopo';
import { coresDaSelecao } from './selecao';
import { Texto } from './Texto';

interface Props {
  /** Quantos itens a lista tem (já filtrada). */
  total: number;
  /** Página pedida (1 em diante); fora do intervalo vale a ponta mais próxima. */
  pagina: number;
  aoMudar: (pagina: number) => void;
  tamanho?: number;
  /** Nome da navegação para o leitor de tela: "Paginação dos modelos". */
  rotulo: string;
  /** Chave do `InicioDaPaginacao` da lista: ao trocar de página a tela rola até ele e o foco vai para ele. */
  alvo: string;
}

const PRIMEIRA = 'Esta já é a primeira página.';
const ULTIMA = 'Esta já é a última página.';

/**
 * Paginação de lista (T-006, 01/12), a mesma em todas as listas do Planejamento: "Anterior", números (a atual com a seleção
 * neutra e `aria-current`) e "Próxima", com "21–40 de 47" à esquerda. Com uma página só não aparece. Com o menu lateral
 * (768 px) fica numa linha; abaixo disso, compacta: "Página 2 de 3 · 21–40 de 47" e as duas pontas embaixo. As pontas
 * ficam desabilitadas com o motivo (dica no PC, escrito embaixo no celular), sem sumir. Regras em `dominio/paginacao`.
 */
export function Paginacao({ total, pagina, aoMudar, tamanho = TAMANHO_DA_PAGINA, rotulo, alvo }: Props) {
  const { cores } = useTema();
  const { rolarAte } = useRolagem();
  const larga = useWindowDimensions().width >= LARGURA_MENU_LATERAL;
  const p = paginar(total, pagina, tamanho);
  if (p.totalDePaginas <= 1) return null;

  const ir = (n: number) => {
    aoMudar(n);
    rolarAte([alvo]);
    // O foco vai para o começo da lista (texto "Página 2 de 3" só para o leitor), depois da rolagem do `rolarAte`.
    // shortcut: só na web; no nativo o foco do leitor fica no botão tocado, trocar por `AccessibilityInfo.setAccessibilityFocus` se o app nativo ganhar estas listas.
    if (Platform.OS === 'web') setTimeout(() => document.getElementById(alvo)?.focus({ preventScroll: true }), 120);
  };
  const ponta = (rotuloDaPonta: string, destino: number, motivo: string | null) => (
    <DicaDoBotao rotulo={rotuloDaPonta} motivo={motivo ?? undefined}>
      {(motivoNoBotao) => <Botao rotulo={rotuloDaPonta} tipo="secundario" cheio={!larga} desabilitado={motivo !== null} motivo={motivoNoBotao} aoTocar={() => ir(destino)} />}
    </DicaDoBotao>
  );
  const anterior = ponta('Anterior', p.pagina - 1, p.pagina === 1 ? PRIMEIRA : null);
  const proxima = ponta('Próxima', p.pagina + 1, p.pagina === p.totalDePaginas ? ULTIMA : null);
  const intervalo = <Texto variante="suave" numerico>{textoDoIntervalo(p)}</Texto>;

  // Celular: "Página 2 de 3 · 21–40 de 47" em cima e as duas pontas em metades iguais embaixo (o motivo centrado sob a
  // ponta desabilitada não desequilibra a linha).
  if (!larga) {
    return (
      <View role="navigation" aria-label={rotulo} style={estilos.compacta}>
        <View style={estilos.resumoCompacto}>
          <Texto variante="rotulo" numerico>{textoDaPagina(p)}</Texto>
          <Texto variante="suave" aria-hidden>·</Texto>
          {intervalo}
        </View>
        <View style={estilos.linhaCompacta}>
          <View style={estilos.metade}>{anterior}</View>
          <View style={estilos.metade}>{proxima}</View>
        </View>
      </View>
    );
  }
  const atual = coresDaSelecao(cores, true);
  return (
    <View role="navigation" aria-label={rotulo} style={estilos.larga}>
      {intervalo}
      <View style={estilos.controles}>
        {anterior}
        {paginasVisiveis(p.pagina, p.totalDePaginas).map((item, i) => item === 'reticencias'
          ? <Texto key={`r${i}`} aria-hidden style={estilos.reticencias}>…</Texto>
          : item === p.pagina
            ? <View key={item} aria-current="page" aria-label={`Página ${item}`} style={[estilos.numero, { backgroundColor: atual.fundo, borderColor: atual.borda }]}>
                <Texto numerico style={[estilos.textoDoNumero, { color: atual.texto }]}>{item}</Texto>
              </View>
            : <Botao key={item} rotulo={String(item)} rotuloAcessivel={`Página ${item}`} tipo="fantasma" style={estilos.botaoDoNumero} aoTocar={() => ir(item)} />)}
        {proxima}
      </View>
    </View>
  );
}

/**
 * Começo da lista paginada: destino da rolagem e do foco quando a página muda. O texto ("Semanas de treino, página 2 de 3")
 * só existe para o leitor de tela, que o lê ao receber o foco. Envolve o primeiro bloco da lista (sem `texto`, com uma
 * página só, não marca nada): por ser o próprio bloco, não soma vão na pilha com `gap` de quem o usa.
 */
export function InicioDaPaginacao({ chave, texto, children }: { chave: string; texto: string | null; children: ReactNode }) {
  if (!texto) return <>{children}</>;
  return (
    <AlvoDeRolagem chave={chave}>
      <View nativeID={chave} tabIndex={-1} style={estilos.soParaLeitor}><Texto>{texto}</Texto></View>
      {children}
    </AlvoDeRolagem>
  );
}

const estilos = StyleSheet.create({
  larga: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(2) },
  controles: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(0.5) },
  numero: { minWidth: ALVO_TOQUE, height: ALVO_TOQUE, paddingHorizontal: espaco(1), borderWidth: 1, borderRadius: RAIO_CONTROLE, alignItems: 'center', justifyContent: 'center' },
  textoDoNumero: { fontFamily: fontes.semi, fontSize: 15 },
  botaoDoNumero: { minWidth: ALVO_TOQUE, paddingHorizontal: espaco(1) },
  reticencias: { minWidth: espaco(3), textAlign: 'center' },
  compacta: { gap: espaco(1) },
  resumoCompacto: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'baseline', gap: espaco(1) },
  linhaCompacta: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1) },
  metade: { flex: 1 },
  soParaLeitor: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
});
