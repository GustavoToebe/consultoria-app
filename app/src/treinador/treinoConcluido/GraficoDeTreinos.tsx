import { useId, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Defs, G, Line, Path, Pattern, Rect, Text as SvgTexto } from 'react-native-svg';

import { corDaLetra, letraDaDivisaoNoHistorico } from '../../dominio/historicoDoAluno';
import { escalar, fatorDoGrafico } from '../../dominio/preferencias';
import type { PontoPorTreino } from '../../dominio/treinoConcluidoEvolucao';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Texto } from '../../ui/Texto';

const ALTURA = 200;
const MARGEM_BASE = { topo: 10, base: 40, esq: 52, dir: 8 };
const LARGURA_DA_BARRA = 48;
const LARGURA_DA_DICA = 200;

/**
 * Uma barra por treino, do mais antigo ao mais recente (22/12): a cor e a letra embaixo são as da sessão, e "Fiz em parte" é
 * listrada (cor nunca é a única diferença). O balão abre ao passar o mouse, tocar ou focar; o teclado anda com as setas e o Esc
 * fecha. Os valores estão também na tabela do cartão.
 */
export function GraficoDeTreinos({ pontos, letras, marcas, unidade, descricao, rotuloDaData, dica }: {
  pontos: readonly PontoPorTreino[];
  /** Vazio: barras neutras, sem letra. `letrasDasDivisoes` de todas as sessões do cartão, para a letra ser a mesma nos dois gráficos e na legenda. */
  letras: ReadonlyMap<string, string>;
  /** Do zero ao topo. */
  marcas: readonly number[];
  unidade: string;
  descricao: string;
  rotuloDaData: (iso: string) => string;
  dica: (p: PontoPorTreino) => string[];
}) {
  const { cores, identificacao, fatorTexto } = useTema();
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [largura, setLargura] = useState(0);
  const [ativo, setAtivo] = useState<number | null>(null);
  const alvos = useRef<(View | null)[]>([]);
  const fator = fatorDoGrafico(fatorTexto);
  const fonte = escalar(11, fator);
  const margem = { ...MARGEM_BASE, base: escalar(MARGEM_BASE.base, fator), esq: unidade ? escalar(MARGEM_BASE.esq, fator) : 28 };
  const topo = marcas[marcas.length - 1];
  const areaW = Math.max(largura - margem.esq - margem.dir, 1);
  const areaH = ALTURA - margem.topo - margem.base;
  const faixa = areaW / pontos.length;
  const barra = Math.max(Math.min(faixa * 0.6, LARGURA_DA_BARRA), 2);
  const y = (v: number) => margem.topo + (1 - v / topo) * areaH;
  const centro = (i: number) => margem.esq + faixa * (i + 0.5);
  const comLetra = faixa >= 14;
  const passo = Math.max(1, Math.ceil(pontos.length / Math.max(Math.floor(areaW / 60), 1)));
  const corDe = (p: PontoPorTreino) => {
    const letra = letraDaDivisaoNoHistorico(letras, p.sessao);
    return { letra, cor: letra ? identificacao[corDaLetra(letra)].cor : cores.textoSuave };
  };
  const listras = [...new Set(pontos.filter((p) => p.parcial).map((p) => corDe(p).cor))];
  // O período pode mudar com um balão aberto: o índice que não existe mais não abre nada.
  const emFoco = ativo === null ? null : (pontos[ativo] ?? null);
  const linhas = emFoco ? dica(emFoco) : [];
  const larguraDaDica = Math.min(escalar(LARGURA_DA_DICA, fatorTexto), Math.max(largura - 8, 1));
  const andar = (i: number) => (e: { key: string; preventDefault?: () => void; stopPropagation?: () => void }) => {
    if (e.key === 'Escape') {
      if (ativo === null) return;
      e.stopPropagation?.();
      setAtivo(null);
      return;
    }
    const destino = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? pontos.length - 1 : null;
    if (destino === null) return;
    e.preventDefault?.();
    alvos.current[Math.min(pontos.length - 1, Math.max(0, destino))]?.focus();
  };
  return (
    <View onLayout={(e: LayoutChangeEvent) => setLargura(e.nativeEvent.layout.width)} style={estilos.caixa}>
      {largura > 0 ? (
        <>
          <View accessible accessibilityRole="image" accessibilityLabel={descricao}>
            <Svg width={largura} height={ALTURA} aria-hidden>
              <Defs>
                {listras.map((cor, i) => (
                  <Pattern key={cor} id={`${id}l${i}`} width={7} height={7} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                    <Path d="M0 0V7" stroke={cor} strokeWidth={6} />
                  </Pattern>
                ))}
              </Defs>
              {marcas.map((m) => (
                <G key={m}>
                  <Line x1={margem.esq} x2={largura - margem.dir} y1={y(m)} y2={y(m)} stroke={cores.borda} strokeWidth={1} />
                  <SvgTexto x={margem.esq - 6} y={y(m) + 4} fontSize={fonte} fill={cores.textoSuave} textAnchor="end">{`${String(m).replace('.', ',')}${unidade ? ` ${unidade}` : ''}`}</SvgTexto>
                </G>
              ))}
              {pontos.map((p, i) => {
                const { letra, cor } = corDe(p);
                const alto = Math.max(y(0) - y(p.valor), 1);
                return (
                  <G key={p.chave}>
                    <Rect x={centro(i) - barra / 2} y={y(0) - alto} width={barra} height={alto} rx={Math.min(3, barra / 3)}
                      fill={p.parcial ? `url(#${id}l${listras.indexOf(cor)})` : cor} stroke={i === ativo ? cores.texto : p.parcial ? cor : 'none'} strokeWidth={i === ativo ? 2 : 1} />
                    {comLetra && letra ? <SvgTexto x={centro(i)} y={y(0) + fonte + 4} fontSize={fonte} fill={cores.texto} textAnchor="middle">{letra}</SvgTexto> : null}
                    {i % passo === 0 ? <SvgTexto x={centro(i)} y={ALTURA - 6} fontSize={fonte} fill={cores.textoSuave} textAnchor="middle">{rotuloDaData(p.data)}</SvgTexto> : null}
                  </G>
                );
              })}
            </Svg>
          </View>
          {pontos.map((p, i) => (
            <Pressable key={p.chave} ref={(no) => { alvos.current[i] = no; }} accessibilityRole="button" accessibilityLabel={dica(p).join('. ')}
              {...({ onKeyDown: andar(i), ...(Platform.OS === 'web' ? { tabIndex: i === (emFoco ? ativo : pontos.length - 1) ? 0 : -1 } : null) } as object)}
              onHoverIn={() => setAtivo(i)} onHoverOut={() => setAtivo((a) => (a === i ? null : a))}
              onFocus={() => setAtivo(i)} onBlur={() => setAtivo((a) => (a === i ? null : a))} onPress={() => setAtivo(i)}
              style={[estilos.alvo, { left: centro(i) - faixa / 2, width: faixa, top: margem.topo, height: areaH }]} />
          ))}
          {emFoco && ativo !== null ? (
            <View pointerEvents="none" style={[estilos.dica, {
              width: larguraDaDica, backgroundColor: cores.superficie, borderColor: cores.borda,
              left: Math.max(4, Math.min(centro(ativo) - larguraDaDica / 2, largura - larguraDaDica - 4)),
              // Barra alta: o balão para no topo do gráfico, por cima dela.
              top: Math.max(0, y(emFoco.valor) - 16 - linhas.length * escalar(18, fatorTexto)),
            }]}>
              {linhas.map((l, i) => <Texto key={i} numerico variante="pequeno" cor={cores.texto} style={estilos.textoDaDica}>{l}</Texto>)}
            </View>
          ) : null}
        </>
      ) : <View style={{ height: ALTURA }} />}
    </View>
  );
}

const estilos = StyleSheet.create({
  caixa: { position: 'relative' },
  alvo: { position: 'absolute', cursor: 'pointer' },
  dica: { position: 'absolute', zIndex: 10, borderWidth: 1, borderRadius: 6, paddingHorizontal: espaco(1), paddingVertical: 4 },
  textoDaDica: { textAlign: 'center' },
});
