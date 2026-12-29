import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { TextosDasFases } from '../api/tipos';
import { SEMANAS_DA_FAIXA, textoDaFase, textoDoTrecho, type FaixaDasSemanas } from '../dominio/cicloDoTreinador';
import { PREVISAO_DA_MENSTRUACAO, ROTULO_DA_FASE, type FaseDoCiclo, type SegmentoDaFaixa } from '../dominio/cicloMenstrual';
import { dataCurta, somarDias } from '../dominio/formatos';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE, textoSobre, type Cores } from '../tema/tokens';
import { IconeBotao } from './IconeBotao';
import { sobre } from './sobre';
import { Texto } from './Texto';
import { TextoFormatado } from './TextoFormatado';

export function corDaFase(cores: Cores, fase: FaseDoCiclo): string {
  if (fase === 'MENSTRUAL') return cores.fase1;
  if (fase === 'FOLICULAR') return cores.fase2;
  if (fase === 'OVULATORIA') return cores.fase3;
  return cores.fase4;
}

/** O nome entra no trecho quando cabe nele (letra de 12 px); senão vai para a legenda. */
const cabeONome = (nome: string, largura: number, fatorTexto: number) => largura >= (nome.length * 7 + 12) * fatorTexto;

/**
 * As próximas semanas do ciclo: cada fase estimada na data certa, a janela da previsão tracejada e os dias sem estimativa vazios.
 * Tocar num trecho diz as datas dele e o texto que o próprio treinador escreveu para a fase. As setas passam por todos os trechos: o da
 * ovulatória fica estreito demais para o dedo no celular. Só informa: nada aqui muda o plano.
 */
export function FaixaDoCiclo({ faixa, textos }: {
  faixa: FaixaDasSemanas;
  /** Ausente enquanto não carregou (ou sem acesso): a faixa não diz que falta texto. */
  textos?: TextosDasFases | null;
}) {
  const { cores, fatorTexto } = useTema();
  const [largura, setLargura] = useState(0);
  const lidos = faixa.trechos.filter((t) => t.fase || t.previsao);
  // Pela data, não pela fase: em seis semanas a mesma fase aparece mais de uma vez. Abre no de hoje, ou no primeiro que vier.
  const [de, setDe] = useState<string | null>(null);
  const i = Math.max(0, lidos.findIndex((t) => t.de === de));
  const aberto = lidos.at(i);
  const larguraDe = (t: SegmentoDaFaixa) => (t.dias / (SEMANAS_DA_FAIXA * 7)) * largura;
  const comNome = (t: SegmentoDaFaixa) => !!t.fase && cabeONome(ROTULO_DA_FASE[t.fase], larguraDe(t), fatorTexto);
  // Na legenda, só o que a faixa não escreveu nela mesma.
  const legenda = [...new Set(lidos.map((t) => t.fase))].filter((f) => !lidos.some((t) => t.fase === f && comNome(t)));
  const nomeDe = (f: FaseDoCiclo | null) => (f ? ROTULO_DA_FASE[f] : PREVISAO_DA_MENSTRUACAO);
  const amostra = (f: FaseDoCiclo | null) => (
    <View aria-hidden style={[estilos.amostra, f ? { backgroundColor: corDaFase(cores, f), borderColor: corDaFase(cores, f) } : { borderColor: cores.fase1, borderStyle: 'dashed' }]} />
  );
  const texto = aberto?.fase ? textoDaFase(textos, aberto.fase) : null;
  return (
    <View style={estilos.bloco}>
      {aberto ? (
        <>
          <View style={estilos.faixa}>
            <View aria-hidden style={estilos.semanas}>
              {Array.from({ length: SEMANAS_DA_FAIXA }, (_, n) => (
                <Texto key={n} variante="pequeno" numerico numberOfLines={1} style={estilos.semana}>{dataCurta(somarDias(faixa.de, n * 7))}</Texto>
              ))}
            </View>
            <View style={[estilos.trilho, { backgroundColor: cores.superficie2 }]} onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
              {faixa.trechos.map((t) => {
                const tamanho = { width: `${(t.dias / (SEMANAS_DA_FAIXA * 7)) * 100}%` } as const;
                if (!t.fase && !t.previsao) return <View key={t.de} aria-hidden style={tamanho} />;
                const fundo = t.fase ? corDaFase(cores, t.fase) : undefined;
                const marcado = t === aberto;
                return (
                  <Pressable key={t.de} accessibilityRole="button" accessibilityLabel={textoDoTrecho(t, faixa)} accessibilityState={{ selected: marcado }}
                    aria-pressed={marcado} onPress={() => setDe(t.de)} style={[estilos.alvo, tamanho]}>
                    {(estado) => (
                      <View style={[estilos.trecho, fundo ? { backgroundColor: fundo, borderColor: fundo } : { borderColor: cores.fase1, borderStyle: 'dashed' },
                        marcado ? { borderColor: cores.texto, borderStyle: fundo ? 'solid' : 'dashed' } : sobre(estado) ? { borderColor: cores.bordaCampo } : null]}>
                        {comNome(t) ? <Texto variante="pequeno" numberOfLines={1} style={[estilos.nome, { color: textoSobre(fundo!) }]}>{ROTULO_DA_FASE[t.fase!]}</Texto> : null}
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>
          </View>
          {legenda.length ? (
            <View style={estilos.legenda}>
              {legenda.map((f) => <View key={f ?? 'previsao'} style={estilos.item}>{amostra(f)}<Texto variante="pequeno">{nomeDe(f)}</Texto></View>)}
            </View>
          ) : null}
          <View style={[estilos.detalhe, { borderTopColor: cores.divisor }]}>
            <View style={estilos.topoDoDetalhe}>
              <View accessibilityLiveRegion="polite" style={estilos.titulo}>{amostra(aberto.fase)}<Texto numerico style={estilos.forte}>{textoDoTrecho(aberto, faixa)}</Texto></View>
              <View style={estilos.setas}>
                <IconeBotao Icone={ChevronLeft} rotulo="Fase anterior" desabilitado={i === 0} motivo="É a primeira da faixa." aoTocar={() => setDe(lidos[i - 1].de)} />
                <IconeBotao Icone={ChevronRight} rotulo="Próxima fase" desabilitado={i === lidos.length - 1} motivo="É a última da faixa." aoTocar={() => setDe(lidos[i + 1].de)} />
              </View>
            </View>
            {texto ? <TextoFormatado texto={texto} />
              : aberto.fase && textos !== undefined ? <Texto variante="pequeno">Você ainda não escreveu um texto para esta fase em Padrões do acompanhamento.</Texto> : null}
          </View>
        </>
      ) : null}
      <Texto variante="pequeno" numerico>{faixa.texto}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1.5) },
  faixa: { gap: espaco(0.5) },
  semanas: { flexDirection: 'row' },
  semana: { flex: 1, minWidth: 0 },
  trilho: { flexDirection: 'row', borderRadius: RAIO_CONTROLE, height: ALVO_TOQUE, alignItems: 'center' },
  // O alvo tem 44 de altura; o desenho é a faixa fina de 32 dentro dele.
  alvo: { height: ALVO_TOQUE, justifyContent: 'center', paddingHorizontal: 1 },
  trecho: { height: 32, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  nome: { fontFamily: fontes.semi },
  legenda: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(2), rowGap: espaco(0.5) },
  item: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  amostra: { width: 12, height: 12, borderRadius: 6, borderWidth: 1 },
  detalhe: { borderTopWidth: 1, paddingTop: espaco(0.5), gap: espaco(0.5) },
  topoDoDetalhe: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  titulo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), flexShrink: 1 },
  forte: { fontFamily: fontes.semi, flexShrink: 1 },
  setas: { flexDirection: 'row', flexShrink: 0 },
});
