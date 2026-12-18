import { Check, ChevronLeft, ChevronRight, Contrast } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import { LARGURA_DA_GRADE, LARGURA_MINIMA_DO_LADO } from '../dominio/arranjoDoInicioLargo';
import { somarDias } from '../dominio/formatos';
import { LETRAS_DA_SEMANA } from '../dominio/historicoDoAluno';
import {
  detalheDoDia, montarMes, outroMes, resumoDoMes, rotuloDoDia, tituloDoMes, type DiaDoMes, type DiasPrevistos, type TreinoDoDia,
} from '../dominio/mapaDeTreinos';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO_CONTROLE, type Cores } from '../tema/tokens';
import { Cartao } from '../ui/Cartao';
import { Esqueleto } from '../ui/Esqueleto';
import { IconeBotao } from '../ui/IconeBotao';
import { LinkTexto } from '../ui/LinkTexto';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';
import { coresDoMapa } from './coresDoMapa';
import { useMapaDeTreinos } from './useMapaDeTreinos';

const VAO = espaco(3);
/** Deslize que troca de mês: o gesto só começa com 24 px de lado e desiste com 12 de altura (a rolagem da tela continua). */
const DESLIZE = 48;
const DICA = 'Toque num dia para ver o treino e o resultado.';

/**
 * Dias de treino do aluno (plano `calendario-do-mes-18-12`; trocou o mapa anual, que confundia): o calendário de um mês,
 * segunda a domingo como o "Sua semana", com "‹ Dezembro 2026 ›" para andar entre os meses (também deslizando), do primeiro
 * mês com treino até o de hoje. Cada dia diz o estado pelo desenho e pelo sinal, não só pela cor (`coresDoMapa`): "Fiz tudo"
 * = fundo verde com ✓; "Fiz em parte" = contorno verde com ◐; sem treino = só o número; hoje = anel; futuro = número
 * suave e sem toque; dia previsto no plano (dia fixo) = ponto embaixo do número. Tocar num dia (ou andar pelas setas com a
 * grade em foco, na web) mostra o treino abaixo, com "Ver no Histórico". A grade não passa de `LARGURA_DA_GRADE`; com o
 * cartão largo, legenda e dia tocado vão para a coluna ao lado. Sem props: usa o hook por dentro e some com o retorno
 * desligado (também no topo do perfil do aluno na Comunidade).
 */
export function MapaDeTreinos() {
  const dados = useMapaDeTreinos();
  if (!dados.visivel) return null;
  if (dados.carregando) return <Esqueleto texto="Carregando seus dias de treino" cartoes={1} />;
  return <CalendarioDoMes {...dados} />;
}

function CalendarioDoMes({ porDia, limites, previstos, semanasSeguidas, hoje }: {
  porDia: ReadonlyMap<string, TreinoDoDia[]>; limites: { primeiro: string; ultimo: string }; previstos: DiasPrevistos | null;
  semanasSeguidas: number; hoje: string;
}) {
  const { cores } = useTema();
  const [mes, setMes] = useState(limites.ultimo);
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const [largura, setLargura] = useState(0);
  const [focada, setFocada] = useState(false);

  const calendario = montarMes(mes, porDia, hoje, previstos);
  const dias = calendario.semanas.flat().filter((d): d is DiaDoMes => !!d);
  const selecionado = dias.find((d) => d.data === escolhida && !d.futuro) ?? null;
  const anterior = outroMes(mes, -1, limites);
  const proximo = outroMes(mes, 1, limites);
  const titulo = tituloDoMes(mes);
  const lado = largura >= LARGURA_DA_GRADE + VAO + LARGURA_MINIMA_DO_LADO;
  const vazio = porDia.size === 0;

  const irPara = (alvo: string | null) => { if (alvo) { setMes(alvo); setEscolhida(null); } };
  const deslize = Gesture.Pan().runOnJS(true).activeOffsetX([-24, 24]).failOffsetY([-12, 12]).onEnd((e) => {
    if (e.translationX <= -DESLIZE) irPara(proximo);
    else if (e.translationX >= DESLIZE) irPara(anterior);
  });

  // Setas na web: ← → andam um dia, ↑ ↓ uma semana; passar da borda do mês troca de mês, sem sair dos limites nem passar de hoje.
  const andar = (evento: { key: string; preventDefault?: () => void }) => {
    const salto = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[evento.key];
    if (salto === undefined) return;
    evento.preventDefault?.();
    const alvo = somarDias(selecionado?.data ?? (mes === hoje.slice(0, 7) ? hoje : `${mes}-01`), salto);
    if (alvo > hoje || alvo.slice(0, 7) < limites.primeiro) return;
    setMes(alvo.slice(0, 7));
    setEscolhida(alvo);
  };
  const teclado = Platform.OS === 'web'
    ? {
        tabIndex: 0 as const,
        onKeyDown: andar,
        onFocus: () => { setFocada(true); if (!selecionado) setEscolhida(dias.filter((d) => !d.futuro).at(-1)?.data ?? null); },
        onBlur: () => setFocada(false),
      }
    : {};

  const detalhe = selecionado ? detalheDoDia(selecionado) : null;

  return (
    <Cartao titulo="Dias de treino">
      <View style={[estilos.corpo, lado ? estilos.lado : null]} onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
        <View style={[estilos.calendario, lado ? { width: LARGURA_DA_GRADE } : null]}>
          <View style={estilos.navegacao}>
            <IconeBotao Icone={ChevronLeft} rotulo="Mês anterior" aoTocar={() => irPara(anterior)}
              desabilitado={!anterior} motivo={vazio ? 'Ainda não há treino em outro mês.' : 'Sem treinos antes deste mês.'} />
            <Texto variante="subtitulo" numerico style={estilos.mes} accessibilityLiveRegion="polite">{titulo}</Texto>
            <IconeBotao Icone={ChevronRight} rotulo="Próximo mês" aoTocar={() => irPara(proximo)}
              desabilitado={!proximo} motivo="Este é o mês atual." />
          </View>
          <Texto numerico cor="suave">{resumoDoMes(calendario, mes === limites.ultimo ? semanasSeguidas : null)}</Texto>
          <GestureDetector gesture={deslize}>
            <View
              {...teclado}
              accessibilityLabel={`Calendário de treinos: ${titulo}`}
              accessibilityHint={Platform.OS === 'web' ? 'Use as setas para andar pelos dias.' : undefined}
              style={[estilos.grade, { outlineColor: cores.anelFoco, outlineStyle: 'solid', outlineWidth: focada ? 2 : 0, outlineOffset: 2 }]}>
              <View style={estilos.semana} aria-hidden>
                {LETRAS_DA_SEMANA.map((letra, i) => (
                  <Texto key={i} variante="pequeno" cor="suave" style={estilos.letra}>{letra}</Texto>
                ))}
              </View>
              {calendario.semanas.map((semana, i) => (
                <View key={i} style={estilos.semana}>
                  {semana.map((d, j) => (
                    <Dia key={d?.data ?? `vazio-${j}`} dia={d} cores={cores} selecionado={!!d && d.data === selecionado?.data}
                      aoTocar={() => d && setEscolhida(d.data)} />
                  ))}
                </View>
              ))}
            </View>
          </GestureDetector>
        </View>
        <View style={[estilos.apoio, lado ? estilos.apoioAoLado : null]}>
          <Legenda cores={cores} />
          <View style={estilos.detalhe} accessibilityLiveRegion="polite">
            {detalhe ? (
              <>
                <Texto numerico>{detalhe.titulo}</Texto>
                {detalhe.linhas.map((linha, i) => <Texto key={i} numerico>{linha}</Texto>)}
                {selecionado?.treinos.length ? <LinkTexto href="/aluno/historico" texto="Ver no Histórico" /> : null}
              </>
            ) : (
              <Texto cor="suave">{vazio ? 'Seus treinos concluídos aparecem marcados aqui.' : DICA}</Texto>
            )}
          </View>
        </View>
      </View>
    </Cartao>
  );
}

function Dia({ dia, selecionado, cores, aoTocar }: { dia: DiaDoMes | null; selecionado: boolean; cores: Cores; aoTocar: () => void }) {
  if (!dia) return <View style={estilos.celula} />;
  const { tudo, sobreTudo } = coresDoMapa(cores);
  const cheio = dia.estado === 'TUDO';
  const parte = dia.estado === 'PARTE';
  const corDoNumero = dia.futuro ? cores.textoSuave : cheio ? sobreTudo : cores.texto;
  const marca = (
    <View style={[estilos.anel, dia.hoje ? { borderColor: cores.texto } : null]}>
      <View style={[estilos.marca, cheio ? { backgroundColor: tudo } : null, parte ? { borderColor: tudo } : null]}>
        <Texto numerico style={[estilos.numero, { color: corDoNumero }]}>{dia.dia}</Texto>
        {cheio ? <Check size={10} strokeWidth={3} color={sobreTudo} />
          : parte ? <Contrast size={10} strokeWidth={2.5} color={tudo} />
          : dia.previsto ? <View style={[estilos.ponto, { backgroundColor: cores.textoSuave }]} />
          : <View style={estilos.semSinal} />}
      </View>
    </View>
  );
  // Dia que ainda não chegou: só o número (e o ponto do previsto), sem toque.
  if (dia.futuro) return <View style={estilos.celula} accessible accessibilityLabel={rotuloDoDia(dia)}>{marca}</View>;
  return (
    <Pressable focusable={false} accessibilityRole="button" accessibilityLabel={rotuloDoDia(dia)} accessibilityState={{ selected: selecionado }}
      onPress={aoTocar}
      style={(estado) => [estilos.celula, selecionado ? { backgroundColor: cores.sobre, borderColor: cores.bordaCampo } : sobre(estado) ? { backgroundColor: cores.sobre } : null]}>
      {marca}
    </Pressable>
  );
}

function Legenda({ cores }: { cores: Cores }) {
  const { tudo, sobreTudo } = coresDoMapa(cores);
  return (
    <View style={estilos.legenda}>
      <View style={estilos.itemDaLegenda}>
        <View aria-hidden style={[estilos.amostra, { backgroundColor: tudo, borderColor: tudo }]}><Check size={10} strokeWidth={3} color={sobreTudo} /></View>
        <Texto variante="pequeno">Fiz tudo</Texto>
      </View>
      <View style={estilos.itemDaLegenda}>
        <View aria-hidden style={[estilos.amostra, { borderColor: tudo }]}><Contrast size={10} strokeWidth={2.5} color={tudo} /></View>
        <Texto variante="pequeno">Em parte</Texto>
      </View>
      <View style={estilos.itemDaLegenda}>
        <View aria-hidden style={estilos.amostra}><Texto variante="pequeno" numerico style={estilos.numeroDaAmostra}>7</Texto></View>
        <Texto variante="pequeno">Sem treino</Texto>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: VAO },
  lado: { flexDirection: 'row', alignItems: 'flex-start' },
  calendario: { gap: espaco(1), maxWidth: LARGURA_DA_GRADE, width: '100%' },
  navegacao: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  mes: { flex: 1, textAlign: 'center' },
  grade: { borderRadius: RAIO_CONTROLE },
  semana: { flexDirection: 'row' },
  letra: { flex: 1, textAlign: 'center' },
  // Sem vão entre os dias: em 360 px cada coluna fica com ~41 px, e o toque ocupa a coluna inteira.
  celula: { flex: 1, minWidth: 0, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center', borderRadius: RAIO_CONTROLE, borderWidth: 1, borderColor: 'transparent' },
  anel: { width: 40, height: 40, borderRadius: 20, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  marca: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  numero: { fontSize: 13, lineHeight: 15 },
  ponto: { width: 4, height: 4, borderRadius: 2, marginTop: 3, marginBottom: 3 },
  semSinal: { height: 10 },
  apoio: { gap: espaco(1.5) },
  apoioAoLado: { flex: 1, minWidth: 0, paddingTop: espaco(1) },
  legenda: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(2), rowGap: espaco(0.5) },
  itemDaLegenda: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  amostra: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  numeroDaAmostra: { fontSize: 12, lineHeight: 14 },
  detalhe: { gap: espaco(0.5), minHeight: 42 },
});
