import { router, type Href } from 'expo-router';
import { createContext, useContext, useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';

import { podeAcessarTela } from '../dominio/permissoes';
import { larguraDoPainelDoTutorial, passosVisiveisDoTutorial, posicaoParaContinuar, rotuloDoBotaoDoTutorial } from '../dominio/tutorial';
import { useSessao } from '../sessao/SessaoProvider';
import { useTema } from '../tema/TemaProvider';
import { LARGURA_MENU_LATERAL } from '../tema/tokens';
import { useDestaqueDoPasseio } from '../ui/Passeio';
import { textoDoItem, type Publico } from './conteudo';
import { PainelDoTutorial, type VistaDoTutorial } from './PainelDoTutorial';
import { passosDoTutorial } from './tutorial';

interface ValorDoTutorial {
  /** "Começar o tutorial" na Ajuda: abre no primeiro passo ou, com progresso guardado, pergunta se continua. */
  abrir: () => void;
  /** O rótulo do botão da Ajuda: "Começar o tutorial" ou "Continuar (passo N de M)". */
  rotulo: string;
}

const Contexto = createContext<ValorDoTutorial>({ abrir: () => undefined, rotulo: 'Começar o tutorial' });

export const useTutorial = (): ValorDoTutorial => useContext(Contexto);

/**
 * Dono do Tutorial passo a passo da Ajuda (11/12, `docs/planos/tutorial-painel-lateral-11-12.md`). Mora no layout da área,
 * em volta do conteúdo (ao lado do menu), para continuar aberto enquanto os passos trocam de tela. A árvore é a mesma com o
 * painel aberto ou fechado: abrir não remonta a tela. No PC e no tablet o painel fica à direita e a tela encolhe para caber
 * ao lado (nada fica escondido embaixo dele); no celular é uma folha embaixo, até metade da altura, com a tela em cima.
 *
 * Cada passo (Próximo, Anterior, segmento) abre a tela do passo e destaca o elemento dele com o anel do "Conhecer o menu"
 * (`useDestaqueDoPasseio`); passo de tela que o perfil não abre fica de fora e a contagem conta só os visíveis. O
 * progresso é só o índice do passo, nas preferências deste aparelho (`Preferencias.passoDoTutorial`): ✕ e Esc guardam,
 * "Concluir" e "Pular tutorial" esquecem.
 */
export function ProvedorDoTutorial({ publico, children }: { publico: Publico; children: ReactNode }) {
  const { pode, pagamentosHabilitados, perfilEquipe, vitrineHabilitada, soAlunosProprios, cicloHabilitado, cicloPeloSexo } = useSessao();
  const { preferencias, escolherPreferencia } = useTema();
  const destacar = useDestaqueDoPasseio();
  const { width, height } = useWindowDimensions();
  const lateral = width >= LARGURA_MENU_LATERAL;
  const [vista, setVista] = useState<VistaDoTutorial | null>(null);
  const tela = useRef<View>(null);

  const todos = passosDoTutorial(publico);
  // O aluno abre todas as abas; o treinador, o que o perfil e as chaves deixam (a mesma regra do menu e da guarda).
  const podeAbrir = (rota: string) => publico === 'aluno'
    || podeAcessarTela(rota, pode, pagamentosHabilitados, !!perfilEquipe?.acessoTotal, vitrineHabilitada, soAlunosProprios);
  const visiveis = passosVisiveisDoTutorial(todos, podeAbrir);
  // A frase do ciclo segue a regra dos assuntos da Ajuda (`TelaAjuda`).
  const passos = visiveis.map((i) => ({ ...todos[i], texto: textoDoItem(todos[i].texto, cicloHabilitado && (publico !== 'aluno' || cicloPeloSexo)) }));
  const guardado = preferencias.passoDoTutorial;

  const irPara = (posicao: number) => {
    const passo = passos[posicao];
    if (!passo) return;
    setVista({ tipo: 'passo', posicao });
    escolherPreferencia({ passoDoTutorial: visiveis[posicao] });
    if (passo.rota) router.navigate(passo.rota as Href);
    destacar(passo.alvos ?? null);
  };
  const abrir = () => {
    const posicao = posicaoParaContinuar(visiveis, guardado);
    if (posicao !== null && posicao > 0) {
      destacar(null);
      setVista({ tipo: 'retomar', posicao });
    } else irPara(0);
  };
  const fechar = () => {
    setVista(null);
    destacar(null);
    // O botão focado (✕, Concluir, Pular) some com o painel: o foco vai ao título da tela aberta, não se perde no `body`.
    if (Platform.OS === 'web' && typeof requestAnimationFrame !== 'undefined') requestAnimationFrame(() => focarOTitulo(tela.current));
  };
  const encerrar = () => {
    fechar();
    escolherPreferencia({ passoDoTutorial: null });
  };

  const valor: ValorDoTutorial = { abrir, rotulo: rotuloDoBotaoDoTutorial(visiveis, guardado) };
  return (
    <Contexto.Provider value={valor}>
      <View style={lateral ? estilos.linha : estilos.coluna}>
        <View ref={tela} style={estilos.tela}>{children}</View>
        {vista ? (
          <PainelDoTutorial vista={vista} passos={passos} lateral={lateral} largura={larguraDoPainelDoTutorial(width)} alturaMaxima={height / 2}
            irPara={irPara} fechar={fechar} encerrar={encerrar} />
        ) : null}
      </View>
    </Contexto.Provider>
  );
}

/** Na web, o h1 visível da tela (o título do `Cabecalho`, sem ref), como em `useFocoAoEntrar`; só se o foco se perdeu. */
function focarOTitulo(raiz: View | null) {
  const ativo = document.activeElement;
  if (ativo && ativo !== document.body) return;
  const titulos = (raiz as unknown as HTMLElement | null)?.querySelectorAll<HTMLElement>('h1, [role="heading"][aria-level="1"]') ?? [];
  const titulo = Array.from(titulos).find((t) => t.getClientRects().length > 0);
  if (!titulo) return;
  if (!titulo.hasAttribute('tabindex')) titulo.setAttribute('tabindex', '-1');
  titulo.focus({ preventScroll: true });
}

const estilos = StyleSheet.create({
  linha: { flex: 1, flexDirection: 'row' },
  coluna: { flex: 1 },
  tela: { flex: 1, minWidth: 0, minHeight: 0 },
});
