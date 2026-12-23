import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { dataComDiaDaSemana, miniCalendario, type VisaoDoCalendario } from '../../dominio/agendaCalendario';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco } from '../../tema/tokens';
import { IconeBotao } from '../../ui/IconeBotao';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { NumeroDoDia } from './NumeroDoDia';

interface Props {
  visao: VisaoDoCalendario;
  data: string;
  hoje: string;
  /** Leva a visão aberta para o dia tocado (sem trocar de visão). */
  aoEscolher: (data: string) => void;
  /** Os dias com algo marcado: ganham o pontinho. */
  diasComItem: ReadonlySet<string>;
  /** O mês folheado pelas setas (`AAAA-MM-01`), para os pontinhos dele também estarem carregados. */
  aoFolhear?: (mes: string) => void;
}

const maiuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1);

/**
 * Mini calendário da lateral do PC, nas proporções do Google Agenda (F20 de 12/11): sem moldura nem faixa, o mês num título
 * discreto e as setas leves (alvo de 44, desenho compacto), semanas baixas (dias de 34 px de altura na largura da lateral,
 * acima dos 32 px pedidos para o PC). As setas trocam só o mês mostrado; o dia tocado leva a visão aberta para ele. A data
 * aberta é a seleção neutra, hoje é o círculo cheio (`NumeroDoDia`), o período da visão (a semana, o mês) fica com o fundo do item.
 * Mudar a data por fora para outro mês (setas da barra, "Hoje") traz o mini junto: o mês folheado só vale enquanto a data
 * aberta segue no mês em que ele foi folheado. Um mês só, com o pontinho nos dias que têm item (22/12). A altura das semanas
 * é fixa: a coluna fica igual nas quatro visões (21/12).
 */
export function MiniCalendario({ visao, data, hoje, diasComItem, aoEscolher, aoFolhear }: Props) {
  const { cores } = useTema();
  // O mês folheado pelas setas e o mês da data aberta em que ele vale. A data foi para outro mês por fora: o folheado é
  // esquecido (ajuste durante o render, sem efeito) e o mini volta a acompanhar a data.
  const [folheado, setFolheado] = useState<{ para: string; vale: string } | null>(null);
  const mesDaData = data.slice(0, 7);
  if (folheado && folheado.vale !== mesDaData) setFolheado(null);
  const m = miniCalendario(folheado?.vale === mesDaData ? folheado.para : data, visao, data, hoje);
  const folhear = (para: string) => { setFolheado({ para, vale: mesDaData }); aoFolhear?.(para); };
  return (
    <View style={estilos.mini}>
      <View style={estilos.topo}>
        <Texto variante="subtitulo" nivel={2} style={estilos.titulo}>{maiuscula(m.titulo)}</Texto>
        <View style={estilos.setas}>
          <IconeBotao Icone={ChevronLeft} rotulo="Mês anterior no mini calendário" aoTocar={() => folhear(m.anterior)} compacto />
          <IconeBotao Icone={ChevronRight} rotulo="Próximo mês no mini calendário" aoTocar={() => folhear(m.proximo)} compacto />
        </View>
      </View>
      <View style={estilos.semana} aria-hidden>
        {m.cabecalho.map((d) => <View key={d} style={estilos.letra}><Texto variante="pequeno" cor={cores.textoSuave}>{d.slice(0, 1).toUpperCase()}</Texto></View>)}
      </View>
      {m.semanas.map((semana) => (
        <View key={semana[0].data} style={estilos.semana}>
          {semana.map((c) => {
            const comItem = diasComItem.has(c.data);
            return (
              <Pressable key={c.data} accessibilityRole="button" accessibilityState={{ selected: c.selecionado }} aria-current={c.selecionado ? 'date' : undefined}
                accessibilityLabel={`${dataComDiaDaSemana(c.data)}${c.hoje ? ', hoje' : ''}${comItem ? ', com itens' : ''}`} onPress={() => aoEscolher(c.data)}
                style={[estilos.dia, c.destaque && { backgroundColor: cores.superficie2 }]}>
                {(e) => <>
                  <NumeroDoDia dia={c.dia} hoje={c.hoje} marcado={c.selecionado} apagado={!c.doMes} fundo={sobre(e) ? cores.sobre : undefined} />
                  {comItem ? <View aria-hidden style={[estilos.ponto, { backgroundColor: c.hoje ? cores.sobreAcao : cores.textoSuave }]} /> : null}
                </>}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/**
 * Largura da lateral da agenda no PC (F20: 240 a 280 px; 272 = 7 dias de ~39 px e o filtro "Compromissos: 2 selecionados" inteiro). Fixa: sem moldura no mini, as bordas
 * reforçadas não a alargam; o que sobra vai para a grade.
 */
export const LARGURA_DA_LATERAL = 272;

const estilos = StyleSheet.create({
  mini: { alignSelf: 'stretch' },
  topo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1), minHeight: ALVO_TOQUE, paddingLeft: espaco(1) },
  titulo: { flexShrink: 1 },
  // As setas encostam: o desenho de 32 fica dentro do alvo de 44.
  setas: { flexDirection: 'row', marginRight: -espaco(0.75) },
  semana: { flexDirection: 'row' },
  letra: { flex: 1, height: 20, alignItems: 'center', justifyContent: 'center' },
  dia: { flex: 1, height: 32, alignItems: 'center', justifyContent: 'center' },
  // Dentro do círculo, embaixo do número.
  ponto: { position: 'absolute', bottom: 4, width: 4, height: 4, borderRadius: 2 },
});
