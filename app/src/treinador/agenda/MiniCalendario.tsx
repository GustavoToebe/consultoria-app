import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { dataComDiaDaSemana, miniCalendarios, type MiniMesDaPilha, type VisaoDoCalendario } from '../../dominio/agendaCalendario';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes } from '../../tema/tokens';
import { IconeBotao } from '../../ui/IconeBotao';
import { coresDaSelecao } from '../../ui/selecao';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { TracoDeHoje } from '../../ui/TracoDeHoje';

interface Props {
  visao: VisaoDoCalendario;
  data: string;
  hoje: string;
  /** Leva a visão aberta para o dia tocado (sem trocar de visão). */
  aoEscolher: (data: string) => void;
  /**
   * Quantos meses empilhados (sem faixa vazia, 08/12; `mesesNoMiniCalendario`): o visível e os seguintes, quando a lateral
   * tem altura sobrando. Padrão 1, o mini de sempre.
   */
  meses?: number;
  /**
   * A lateral vai até a base da grade (Dia e Semana; sem faixa vazia embaixo das colunas, 09/12): os meses crescem e as
   * semanas dividem o que sobra (poucos px cada), o que leva "Minhas agendas" até a base.
   */
  esticar?: boolean;
}

const maiuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1);

/**
 * Mini calendário da lateral do PC, nas proporções do Google Agenda (F20 de 12/11): sem moldura nem faixa, o mês num título
 * discreto e as setas leves (alvo de 44, desenho compacto), semanas baixas (dias de 34 px de altura na largura da lateral,
 * acima dos 32 px pedidos para o PC). As setas trocam só o mês mostrado; o dia tocado leva a visão aberta para ele. A data
 * aberta é a seleção neutra, hoje é o número na cor da marca com o traço embaixo, o período da visão (a semana, o mês) fica com o fundo do item.
 * Mudar a data por fora para outro mês (setas da barra, "Hoje") traz o mini junto: o mês folheado só vale enquanto a data
 * aberta segue no mês em que ele foi folheado. Com `meses` > 1 os meses seguintes vêm embaixo (só o título, sem setas: as
 * do primeiro andam a pilha toda) e o dia de outro mês só aparece nas pontas da pilha; tocar um dia de um mês de baixo não
 * mexe na pilha.
 */
export function MiniCalendario({ visao, data, hoje, aoEscolher, meses = 1, esticar = false }: Props) {
  // O mês folheado pelas setas (`para`) e os meses da data aberta em que ele vale. A data foi para outro mês por fora: o
  // folheado é esquecido (ajuste durante o render, sem efeito) e o mini volta a acompanhar a data.
  const [folheado, setFolheado] = useState<{ para: string; vale: readonly string[] } | null>(null);
  const mesDaData = data.slice(0, 7);
  if (folheado && !folheado.vale.includes(mesDaData)) setFolheado(null);
  const visivel = folheado?.vale.includes(mesDaData) ? folheado.para : data;
  const pilha = miniCalendarios(visivel, meses, visao, data, hoje);
  const primeiro = pilha[0];
  return (
    <View style={[estilos.pilha, esticar && estilos.cresce]}>
      {pilha.map((m, i) => (
        <View key={m.mes} style={[estilos.mini, esticar && estilos.cresce]}>
          <View style={estilos.topo}>
            <Texto variante="subtitulo" nivel={2} style={estilos.titulo}>{maiuscula(m.titulo)}</Texto>
            {i === 0 ? (
              <View style={estilos.setas}>
                <IconeBotao Icone={ChevronLeft} rotulo="Mês anterior no mini calendário" aoTocar={() => setFolheado({ para: primeiro.anterior, vale: [mesDaData] })} compacto />
                <IconeBotao Icone={ChevronRight} rotulo="Próximo mês no mini calendário" aoTocar={() => setFolheado({ para: primeiro.proximo, vale: [mesDaData] })} compacto />
              </View>
            ) : null}
          </View>
          <DiasDoMini mini={m} esticar={esticar}
            // Dia de um mês de baixo: a pilha fica onde está (vale no mês de agora e no do dia tocado, para onde a data vai).
            aoEscolher={i === 0 ? aoEscolher : (dia) => { setFolheado({ para: primeiro.mes, vale: [mesDaData, dia.slice(0, 7)] }); aoEscolher(dia); }} />
        </View>
      ))}
    </View>
  );
}

function DiasDoMini({ mini: m, esticar, aoEscolher }: { mini: MiniMesDaPilha; esticar: boolean; aoEscolher: (data: string) => void }) {
  const { cores, marcaTexto } = useTema();
  // Como o `ui/Calendario`: o escolhido é o mais forte (`sobre` com contorno, sem inverter); hoje é o número na cor
  // da marca com o traço embaixo, que continua quando hoje é também o escolhido.
  const selecao = coresDaSelecao(cores, true);
  return (
    <>
      <View style={estilos.semana} aria-hidden>
        {m.cabecalho.map((d) => <View key={d} style={estilos.letra}><Texto variante="pequeno" cor={cores.textoSuave}>{d.slice(0, 1).toUpperCase()}</Texto></View>)}
      </View>
      {m.semanas.map((semana) => (
        <View key={semana[0].data} style={[estilos.semana, esticar && estilos.cresce]}>
          {semana.map((c) => {
            // Dia que já está no mês vizinho da pilha: a célula fica vazia.
            if (m.escondidos.has(c.data)) return <View key={c.data} style={estilos.dia} />;
            const marcado = c.selecionado;
            return (
              <Pressable key={c.data} accessibilityRole="button" accessibilityState={{ selected: marcado }} aria-current={marcado ? 'date' : undefined}
                accessibilityLabel={`${dataComDiaDaSemana(c.data)}${c.hoje ? ', hoje' : ''}`} onPress={() => aoEscolher(c.data)}
                style={[estilos.dia, c.destaque && { backgroundColor: cores.superficie2 }]}>
                {(e) => (
                  <View style={[estilos.numero, marcado ? { backgroundColor: selecao.fundo, borderWidth: 1, borderColor: selecao.borda }
                    : sobre(e) && { backgroundColor: cores.sobre }]}>
                    <Texto variante="pequeno" numerico style={c.hoje || marcado ? estilos.forte : undefined}
                      cor={marcado ? selecao.texto : c.hoje ? marcaTexto : c.doMes ? cores.texto : cores.textoSuave}>{String(c.dia)}</Texto>
                    {c.hoje ? <TracoDeHoje /> : null}
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      ))}
    </>
  );
}

/**
 * Largura da lateral da agenda no PC (F20: 240 a 280 px; 272 = 7 dias de ~39 px e o filtro "Compromissos: 2 selecionados" inteiro). Fixa: sem moldura no mini, as bordas
 * reforçadas não a alargam; o que sobra vai para a grade.
 */
export const LARGURA_DA_LATERAL = 272;

const estilos = StyleSheet.create({
  // 16 px entre os meses empilhados, o mesmo vão das seções da lateral.
  pilha: { alignSelf: 'stretch', gap: espaco(2) },
  mini: { alignSelf: 'stretch' },
  topo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1), minHeight: ALVO_TOQUE, paddingLeft: espaco(1) },
  titulo: { flexShrink: 1 },
  // As setas encostam: o desenho de 32 fica dentro do alvo de 44.
  setas: { flexDirection: 'row', marginRight: -espaco(0.75) },
  semana: { flexDirection: 'row' },
  letra: { flex: 1, height: 24, alignItems: 'center', justifyContent: 'center' },
  // `minHeight`: esticada, a semana cresce e o dia (com o fundo do período) vai junto, sem listras entre as semanas.
  dia: { flex: 1, minHeight: 34, alignItems: 'center', justifyContent: 'center' },
  cresce: { flexGrow: 1 },
  numero: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  forte: { fontFamily: fontes.semi },
});
