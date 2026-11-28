import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { assentarBloco, blocosDasPilhas, iniciarPilhas, type MedidaDoBloco } from '../dominio/pilhasEquilibradas';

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
 */
export function PilhasEquilibradas<K extends string>({ blocos, vao, bloco }: {
  blocos: readonly K[];
  vao: number;
  bloco: (b: K) => ReactNode;
}) {
  const [estado, setEstado] = useState(() => iniciarPilhas(blocos, vao));
  // Ajuste na renderização (não efeito): outra lista de blocos (permissão mudou) recomeça a distribuição.
  if (estado.vao !== vao || estado.blocos.join() !== blocos.join()) setEstado(iniciarPilhas(blocos, vao));
  const pilhas = blocosDasPilhas(estado);
  return (
    <View style={[estilos.pilhas, { gap: vao }]}>
      {(['esquerda', 'direita'] as const).map((lado) => (
        <View key={lado} style={[estilos.pilha, { gap: vao }]}>
          {pilhas[lado].map((b) => (
            <MedidorDeBloco key={b} aoAssentar={(medida) => setEstado((e) => assentarBloco(e, b, medida))}>{bloco(b)}</MedidorDeBloco>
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
 */
function MedidorDeBloco({ aoAssentar, children }: { aoAssentar: (medida: MedidaDoBloco) => void; children: ReactNode }) {
  const ref = useRef<View>(null);
  const relogio = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ultima = useRef<MedidaDoBloco | null>(null);
  // Conferências com o bloco ainda carregando: `TETO_MS / ESTAVEL_MS` delas e vale a altura que houver.
  const esperas = useRef(0);
  const avisar = useRef(aoAssentar);
  useEffect(() => {
    avisar.current = aoAssentar;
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
    const medida = caixa ? { largura: caixa.width, altura: caixa.height } : ultima.current;
    if (medida) avisar.current(medida);
  };
  const aoMedir = (e: LayoutChangeEvent) => {
    ultima.current = { largura: e.nativeEvent.layout.width, altura: e.nativeEvent.layout.height };
    if (relogio.current) clearTimeout(relogio.current);
    relogio.current = setTimeout(conferir, ESTAVEL_MS);
  };
  return <View ref={ref} onLayout={aoMedir}>{children}</View>;
}

const estilos = StyleSheet.create({
  // As duas alinhadas pelo topo, cada uma com a própria altura (o mesmo arranjo das pilhas do Acompanhamento).
  pilhas: { flexDirection: 'row', alignItems: 'flex-start' },
  pilha: { flex: 1, minWidth: 0 },
});
