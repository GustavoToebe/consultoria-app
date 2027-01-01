import { PersonStanding } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { PreviaDaArte } from '../../arte/PreviaDaArte';
import { ALTURAS, FORMATOS_DA_ARTE, LARGURA_DA_ARTE, type Arte, type FormatoDaArte } from '../../dominio/arte';
import type { MolduraDaImagem } from '../../dominio/comparacaoDeFotos';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { GradeDeAmostras, OpcaoDeAmostra } from '../../treinador/marca/GradeDeAmostras';
import { Interruptor } from '../../ui/Campos';
import { Escolha } from '../../ui/Escolha';
import { Texto } from '../../ui/Texto';

export const NOMES_DOS_FORMATOS: Record<FormatoDaArte, string> = { QUADRADO: 'Quadrado', FEED: 'Feed', STORIES: 'Stories' };
const MEDIDAS: Record<FormatoDaArte, string> = { QUADRADO: '1:1', FEED: 'vertical, 4:5', STORIES: '9:16' };

const MOLDURAS: { valor: MolduraDaImagem | null; nome: string; dica: string }[] = [
  { valor: null, nome: 'Nenhuma', dica: 'As fotos coladas, com a logo numa faixa embaixo.' },
  { valor: 'MARCA', nome: 'Marca', dica: 'Fundo na cor da consultoria, com título.' },
  { valor: 'ESCURA', nome: 'Escura', dica: 'Fundo escuro, com título.' },
  { valor: 'CLARA', nome: 'Clara', dica: 'Fundo branco, com título.' },
];
const MINIATURA = { minima: 48, maxima: 96, raio: 6 } as const;
/** O anel de seleção em volta da miniatura, dos dois lados. */
const ANEL = 8;

/** Aba "Modelo" da folha "Criar imagem": a moldura (em miniaturas, na `Arte` de verdade), o formato e a logo ou o nome da consultoria. */
export function AbaDoModelo({ moldura, amostra, formato, todosOsFormatos, comMarca, temLogo, aoMudarMoldura, aoMudarFormato, aoMudarTodos, aoMudarMarca }: {
  moldura: MolduraDaImagem | null;
  /** A imagem de duas fotos em cada moldura, com o título e a marca de agora. */
  amostra: (moldura: MolduraDaImagem | null) => { arte: Arte; logoUrl: string | null };
  formato: FormatoDaArte;
  todosOsFormatos: boolean;
  comMarca: boolean;
  temLogo: boolean;
  aoMudarMoldura: (moldura: MolduraDaImagem | null) => void;
  aoMudarFormato: (formato: FormatoDaArte) => void;
  aoMudarTodos: (todos: boolean) => void;
  aoMudarMarca: (ligada: boolean) => void;
}) {
  const { cores } = useTema();
  const [medida, setMedida] = useState(0);
  const n = MOLDURAS.length;
  const lado = Math.max(MINIATURA.minima, Math.min(MINIATURA.maxima, Math.floor((medida - (n - 1) * espaco(0.5) - 1) / n) - ANEL));
  // Sem logo e sem moldura não há onde pôr a marca: o interruptor fica desligado, com o porquê.
  const podeMarca = temLogo || moldura !== null;
  return (
    <View style={estilos.aba} onLayout={(e) => setMedida(e.nativeEvent.layout.width)}>
      <GradeDeAmostras rotulo="Moldura" rotuloVisivel minimo={MINIATURA.minima} maximo={n}>
        {MOLDURAS.map(({ valor, nome, dica }) => {
          const { arte, logoUrl } = amostra(valor);
          return (
            <OpcaoDeAmostra key={nome} nome={nome} dica={dica} selecionada={moldura === valor} largura={lado} altura={lado} raio={MINIATURA.raio} aoEscolher={() => aoMudarMoldura(valor)}>
              {medida > 0 ? (
                <View aria-hidden importantForAccessibility="no-hide-descendants" style={[estilos.miniatura, { borderColor: cores.divisor }]}>
                  <PreviaDaArte arte={arte} largura={lado - 2} nome="Exemplo" logoUrl={logoUrl}
                    desfocada={() => <View style={[StyleSheet.absoluteFill, { backgroundColor: cores.textoSuave }]} />}
                    foto={(i, { backgroundColor: _, ...lugar }) => (
                      <View key={`foto-${i}`} style={[estilos.foto, lugar, { backgroundColor: i === 0 ? cores.bordaCampo : cores.textoSuave }]}>
                        <PersonStanding size={Math.round(lugar.height * 0.6)} color={cores.fundo} strokeWidth={1.5} />
                      </View>
                    )} />
                </View>
              ) : null}
            </OpcaoDeAmostra>
          );
        })}
      </GradeDeAmostras>
      <View style={estilos.formato}>
        <Escolha rotulo="Formato" valor={formato} aoMudar={aoMudarFormato} distribuida="larguraToda" segmentosIguais
          opcoes={FORMATOS_DA_ARTE.map((f) => ({ valor: f, rotulo: NOMES_DOS_FORMATOS[f] }))} />
        <Texto variante="pequeno">{NOMES_DOS_FORMATOS[formato]} {MEDIDAS[formato]} · {LARGURA_DA_ARTE} × {ALTURAS[formato]} px</Texto>
      </View>
      <View>
        <Interruptor rotulo="Baixar os três formatos" valor={todosOsFormatos} aoMudar={aoMudarTodos} />
        <Interruptor rotulo={temLogo || !podeMarca ? 'Com a logo da consultoria' : 'Com o nome da consultoria'} valor={comMarca && podeMarca}
          aoMudar={(v) => { if (podeMarca) aoMudarMarca(v); }} ajuda={podeMarca ? undefined : 'A consultoria não tem logo. Com moldura, o nome dela aparece embaixo.'} />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  aba: { gap: espaco(2) },
  formato: { gap: espaco(1) },
  miniatura: { width: '100%', height: '100%', borderWidth: 1, borderRadius: MINIATURA.raio, overflow: 'hidden' },
  foto: { position: 'absolute', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
