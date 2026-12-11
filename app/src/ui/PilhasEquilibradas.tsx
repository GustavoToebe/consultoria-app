import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { assentarBloco, iniciarPilhas, pecasDaPilha, type MedidaDoBloco } from '../dominio/pilhasEquilibradas';

/** Tempo sem mudar de tamanho para a altura de um bloco valer (a carga troca o esqueleto pelo conteúdo em mais de um quadro). */
const ESTAVEL_MS = 150;
/** Teto da espera por um bloco que continua carregando: depois dele vale a altura que houver (nenhum bloco fica sem montar). */
const TETO_MS = 4000;
/** Carregamento em curso dentro do bloco: o `Esqueleto` e os quadros das imagens (`progressbar` sem valor; uma barra com valor é conteúdo). */
const CARREGANDO = '[role="progressbar"]:not([aria-valuenow])';

/**
 * Duas pilhas equilibradas pela altura medida (a Evolução da ficha do aluno, 28/11; regra e congelamento em
 * `dominio/pilhasEquilibradas`). Cada pilha é uma `View` própria, com os blocos dela em ordem: o DOM, o Tab e o leitor de
 * tela seguem a ordem visual (a esquerda de cima a baixo, depois a direita), sem `order` nem posição absoluta (por isso não
 * é a `Alvenaria`). Um bloco só monta quando a pilha dele está decidida e nunca troca de pilha depois de montado (trocar de
 * `View` remontaria o cartão, que buscaria tudo de novo); a exceção é a largura mudar, quando a distribuição é refeita e o
 * bloco que muda de lado remonta. Os blocos sem pilha ainda não aparecem: surgem no fim da sua, sem empurrar nada.
 * Com todos numa pilha, o último de cada uma recebe `esticar` e cresce até a base da mais alta (09/12, sem faixa vazia
 * embaixo das colunas): quem desenha o bloco aplica o crescimento ao próprio cartão. Bloco que não desenha nada (altura 0,
 * como as Trocas sem troca no Acompanhamento, 11/12) não estica nem leva vão: o vão é margem só entre os que aparecem
 * (`pecasDaPilha`), não o `gap` da pilha, que somaria um vão pela caixa vazia.
 */
export function PilhasEquilibradas<K extends string>({ blocos, vao, bloco }: {
  blocos: readonly K[];
  vao: number;
  bloco: (b: K, esticar: boolean) => ReactNode;
}) {
  const [estado, setEstado] = useState(() => iniciarPilhas(blocos, vao));
  // Ajuste na renderização (não efeito): outra lista de blocos (permissão mudou) recomeça a distribuição.
  if (estado.vao !== vao || estado.blocos.join() !== blocos.join()) setEstado(iniciarPilhas(blocos, vao));
  return (
    <View style={[estilos.pilhas, { gap: vao }]}>
      {(['esquerda', 'direita'] as const).map((lado) => (
        <View key={lado} style={estilos.pilha}>
          {pecasDaPilha(estado, lado).map(({ bloco: b, vaoAntes, esticar }) => (
            <MedidorDeBloco key={b} esticar={esticar} vaoAntes={vaoAntes ? vao : 0} aoAssentar={(medida) => setEstado((e) => assentarBloco(e, b, medida))}>
              {bloco(b, esticar)}
            </MedidorDeBloco>
          ))}
        </View>
      ))}
    </View>
  );
}

/**
 * Diz a altura do bloco quando ela assenta: `ESTAVEL_MS` sem mudar de tamanho e, na web, sem carregamento por dentro (até
 * `TETO_MS` de espera). Na web a medida sai do próprio elemento na hora (o `onLayout` chega um quadro depois).
 * Continua avisando a cada mudança (expandir, Lista/Gráfico): quem decide se a medida muda algo é a regra pura.
 * Esticado (o último da pilha, 09/12), avisa a largura nova com a última altura natural: a conta dos lados não lê a esticada.
 */
function MedidorDeBloco({ aoAssentar, esticar, vaoAntes, children }: { aoAssentar: (medida: MedidaDoBloco) => void; esticar: boolean; vaoAntes: number; children: ReactNode }) {
  const ref = useRef<View>(null);
  const relogio = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ultima = useRef<MedidaDoBloco | null>(null);
  // Conferências com o bloco ainda carregando: `TETO_MS / ESTAVEL_MS` delas e vale a altura que houver.
  const esperas = useRef(0);
  const avisar = useRef(aoAssentar);
  const esticado = useRef(esticar);
  // shortcut: a altura natural fica a de antes de esticar (expandir o último de uma pilha não entra na conta), troque se a redistribuição por largura precisar dela.
  const natural = useRef<number | null>(null);
  useEffect(() => {
    avisar.current = aoAssentar;
    esticado.current = esticar;
  });
  useEffect(() => () => {
    if (relogio.current) clearTimeout(relogio.current);
  }, []);
  const conferir = () => {
    relogio.current = null;
    // shortcut: só a web sabe se o bloco ainda carrega (o `progressbar` do DOM); no nativo vale só a estabilidade, e as duas pilhas só abrem com mais de 2000 px.
    const no = Platform.OS === 'web' ? (ref.current as unknown as HTMLElement | null) : null;
    if (no?.querySelector(CARREGANDO) && esperas.current < TETO_MS / ESTAVEL_MS) {
      esperas.current += 1;
      relogio.current = setTimeout(conferir, ESTAVEL_MS);
      return;
    }
    const caixa = no?.getBoundingClientRect();
    // Bloco que não desenha nada (o cartão devolveu `null`) vale altura 0, mesmo esticado: a caixa esticada mediria a sobra.
    const medida = caixa ? { largura: caixa.width, altura: no?.childElementCount === 0 ? 0 : caixa.height } : ultima.current;
    if (!medida) return;
    if (!esticado.current) natural.current = medida.altura;
    avisar.current(esticado.current && natural.current !== null ? { largura: medida.largura, altura: natural.current } : medida);
  };
  const aoMedir = (e: LayoutChangeEvent) => {
    ultima.current = { largura: e.nativeEvent.layout.width, altura: e.nativeEvent.layout.height };
    if (relogio.current) clearTimeout(relogio.current);
    relogio.current = setTimeout(conferir, ESTAVEL_MS);
  };
  // O `onLayout` mede a caixa sem a margem: o vão nunca entra na altura do bloco.
  return <View ref={ref} onLayout={aoMedir} style={[{ marginTop: vaoAntes }, esticar ? estilos.esticar : null]}>{children}</View>;
}

const estilos = StyleSheet.create({
  // As duas alinhadas pelo topo e da altura da mais alta (09/12): o último bloco de cada uma cresce até a base.
  pilhas: { flexDirection: 'row', alignItems: 'stretch' },
  pilha: { flex: 1, minWidth: 0 },
  esticar: { flexGrow: 1 },
});
