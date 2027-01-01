import { ChevronDown, ChevronUp, X } from 'lucide-react-native';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import { posicoesDoTermo, proximoResultado } from '../dominio/buscaNaTela';
import { useTema } from '../tema/TemaProvider';
import { espaco, RAIO_CONTROLE } from '../tema/tokens';
import { Campo } from '../ui/Campo';
import { IconeBotao } from '../ui/IconeBotao';
import { Texto } from '../ui/Texto';

const TODOS = 'ovt-busca';
const ATUAL = 'ovt-busca-atual';
const FORA = 'script,style,noscript,[aria-hidden="true"],[data-busca="fora"]';

/** As marcas nativas do navegador (CSS Custom Highlight API): pintam o texto sem mexer na árvore que o React desenhou. */
function marcadores() {
  const global = globalThis as unknown as {
    CSS?: { highlights?: Map<string, unknown> };
    Highlight?: new (...trechos: Range[]) => unknown;
  };
  return global.CSS?.highlights && global.Highlight ? { registro: global.CSS.highlights, Marca: global.Highlight } : null;
}

// shortcut: acha trecho dentro de um mesmo nó de texto e só o que já foi desenhado (lista longa rola para desenhar o resto);
// juntar nós ou buscar na API quando alguém sentir falta.
export function acharNaTela(raiz: Node, termo: string): Range[] {
  const andar = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT, {
    acceptNode: (no) => {
      const pai = no.parentElement;
      if (!pai || pai.closest(FORA)) return NodeFilter.FILTER_REJECT;
      // Tela guardada atrás da atual (display none) não conta.
      return pai.checkVisibility?.({ visibilityProperty: true }) === false ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
    },
  });
  const achados: Range[] = [];
  for (let no = andar.nextNode(); no; no = andar.nextNode()) {
    for (const inicio of posicoesDoTermo(no.nodeValue ?? '', termo)) {
      const trecho = document.createRange();
      trecho.setStart(no, inicio);
      trecho.setEnd(no, inicio + termo.length);
      achados.push(trecho);
    }
  }
  return achados;
}

function pintar(achados: Range[], atual: number) {
  const nativo = marcadores();
  if (nativo) {
    nativo.registro.set(TODOS, new nativo.Marca(...achados));
    nativo.registro.set(ATUAL, new nativo.Marca(...(achados[atual] ? [achados[atual]] : [])));
  }
  // shortcut: sem a API (macOS anterior ao 14.2) a busca só rola até o trecho e conta.
  achados[atual]?.startContainer.parentElement?.scrollIntoView?.({ block: 'center', inline: 'nearest' });
}

function limpar() {
  const nativo = marcadores();
  nativo?.registro.delete(TODOS);
  nativo?.registro.delete(ATUAL);
}

/** Barra do Ctrl+F. `gatilho` muda a cada Ctrl+F: o foco volta ao campo com o texto selecionado. */
export function BuscaNaTela({ raiz, gatilho, aoFechar }: { raiz: RefObject<View | null>; gatilho: number; aoFechar: () => void }) {
  const { cores } = useTema();
  const [termo, setTermo] = useState('');
  const [posicao, setPosicao] = useState({ atual: 0, total: 0 });
  const campo = useRef<TextInput>(null);
  const [antes] = useState(() => (typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null));

  useEffect(() => {
    campo.current?.focus();
    (campo.current as unknown as HTMLInputElement | null)?.select?.();
  }, [gatilho]);

  useEffect(() => {
    const estilo = document.createElement('style');
    estilo.textContent = `::highlight(${TODOS}){background-color:${cores.atencaoSuave};color:${cores.texto}}`
      + `::highlight(${ATUAL}){background-color:${cores.acao};color:${cores.sobreAcao}}`;
    document.head.appendChild(estilo);
    return () => estilo.remove();
  }, [cores]);

  useEffect(() => limpar, []);

  const procurar = (texto: string, escolher: (total: number) => number) => {
    // No react-native-web o ref de uma `View` é o próprio elemento.
    const no = raiz.current as unknown as Node | null;
    const achados = no ? acharNaTela(no, texto) : [];
    const atual = achados.length ? escolher(achados.length) : 0;
    pintar(achados, atual);
    setPosicao({ atual, total: achados.length });
  };
  const andar = (passo: 1 | -1) => procurar(termo, (total) => proximoResultado(Math.min(posicao.atual, total - 1), total, passo));
  const fechar = () => {
    aoFechar();
    antes?.focus?.();
  };
  const situacao = !termo.trim() ? '' : posicao.total ? `${posicao.atual + 1} de ${posicao.total}` : 'Nada encontrado';

  return (
    <View
      {...({ dataSet: { busca: 'fora' } } as object)}
      testID="busca-na-tela"
      role="search"
      style={[estilos.barra, { backgroundColor: cores.superficie, borderColor: cores.borda }]}>
      <View style={estilos.campo}>
        <Campo
          ref={campo}
          rotulo="Buscar nesta tela"
          rotuloOculto
          placeholder="Buscar nesta tela"
          valor={termo}
          aoMudar={(texto) => {
            setTermo(texto);
            procurar(texto, () => 0);
          }}
          onKeyPress={(e) => {
            const tecla = e.nativeEvent as unknown as { key: string; shiftKey?: boolean };
            if (tecla.key !== 'Enter' && tecla.key !== 'Escape') return;
            e.preventDefault();
            e.stopPropagation();
            if (tecla.key === 'Escape') fechar();
            else andar(tecla.shiftKey ? -1 : 1);
          }}
        />
      </View>
      <View accessibilityLiveRegion="polite" style={estilos.situacao}>
        <Texto variante="pequeno" cor="suave">{situacao}</Texto>
      </View>
      <IconeBotao Icone={ChevronUp} rotulo="Resultado anterior" desabilitado={!posicao.total} aoTocar={() => andar(-1)} />
      <IconeBotao Icone={ChevronDown} rotulo="Próximo resultado" desabilitado={!posicao.total} aoTocar={() => andar(1)} />
      <IconeBotao Icone={X} rotulo="Fechar a busca" aoTocar={fechar} />
    </View>
  );
}

const estilos = StyleSheet.create({
  barra: {
    position: 'absolute', top: espaco(1), right: espaco(2), zIndex: 60, flexDirection: 'row', alignItems: 'center',
    gap: espaco(0.5), padding: espaco(1), borderWidth: 1, borderRadius: RAIO_CONTROLE,
  },
  campo: { width: 240 },
  situacao: { minWidth: 112, alignItems: 'center' },
});
