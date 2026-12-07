import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import type { Cores } from '../../tema/tokens';
import { disposicaoDaEscala } from '../../dominio/escalaNota';
import { faixaDaNota, NAO_SE_APLICA, NOTAS_DA_REGUA, rotuloDaNota, type FaixaDaNota, type NotaDaAreaNoRascunho } from '../../dominio/satisfacao';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { MensagemDeErro } from '../../ui/Campo';
import { Texto } from '../../ui/Texto';
import { vibrar } from '../../ui/vibrar';

type Focavel = { focus: () => void };

const VAO = espaco(1);
const FIO = 3;

/** As 5 faixas viram as 3 cores de situação que o tema já tem (sem cor nova): 0–4 perigo, 5–6 atenção, 7–10 sucesso. */
const corDaFaixa = (faixa: FaixaDaNota, cores: Cores): string =>
  faixa === 'muito-baixa' || faixa === 'baixa' ? cores.perigo : faixa === 'media' ? cores.atencao : cores.sucesso;

/**
 * Régua da pesquisa de satisfação: 0 a 10 (e "Não se aplica" nas áreas) como um `radiogroup` da APG, no desenho do
 * `ui/SeletorDeNota` (botões quadrados de 44 a 56 px em linhas equilibradas: 6 + 5 em 390, uma linha em 720). Seleção neutra
 * (`sobre` + contorno `bordaCampo` + negrito); a faixa da nota (`faixaDaNota`) é só um fio fino embaixo do número, sem texto
 * nem significado sozinho. Teclado: só a escolhida (ou a primeira) fica no Tab; as setas movem foco e escolha.
 */
export function ReguaDeNota({ rotulo, valor, aoMudar, naoSeAplica, rotuloMinimo, rotuloMaximo, erro, testID }: {
  rotulo: string;
  valor: NotaDaAreaNoRascunho | null;
  aoMudar: (valor: NotaDaAreaNoRascunho) => void;
  /** Mostra "Não se aplica" como última opção (as áreas). */
  naoSeAplica?: boolean;
  rotuloMinimo?: string;
  rotuloMaximo?: string;
  erro?: string | null;
  testID?: string;
}) {
  const { cores } = useTema();
  const [largura, setLargura] = useState(0);
  const radios = useRef<(Focavel | null)[]>([]);
  const opcoes: NotaDaAreaNoRascunho[] = naoSeAplica ? [...NOTAS_DA_REGUA, NAO_SE_APLICA] : [...NOTAS_DA_REGUA];
  const marcada = valor === null ? -1 : opcoes.indexOf(valor);
  const noTab = marcada >= 0 ? marcada : 0;
  const { porLinha, lado } = disposicaoDaEscala(NOTAS_DA_REGUA.length, largura, VAO);
  const larguraDaGrade = porLinha * lado + (porLinha - 1) * VAO;

  const escolher = (i: number, focar: boolean) => {
    const opcao = opcoes[i];
    if (opcao === undefined) return;
    if (opcao !== valor) { vibrar.leve(); aoMudar(opcao); }
    if (focar) radios.current[i]?.focus();
  };
  const aoTeclar = (i: number) => (e: { key: string; repeat?: boolean; preventDefault: () => void }) => {
    const n = opcoes.length;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') escolher((i + 1) % n, true);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') escolher((i - 1 + n) % n, true);
    else if (e.key === 'Home') escolher(0, true);
    else if (e.key === 'End') escolher(n - 1, true);
    else if (e.key === ' ') { if (!e.repeat) escolher(i, false); }
    else return;
    e.preventDefault();
  };

  return (
    <View style={estilos.campo} testID={testID}>
      <Texto variante="rotulo" cor={cores.texto}>{rotulo}</Texto>
      <View onLayout={(e: LayoutChangeEvent) => setLargura(e.nativeEvent.layout.width)} style={estilos.medida}>
        {/* Uma grade só: "Não se aplica" tem a largura da grade e cai sozinho na última linha. */}
        <View role="radiogroup" accessibilityLabel={rotulo} style={[estilos.grade, largura > 0 && { width: larguraDaGrade }]}>
          {opcoes.map((opcao, i) => {
            const ativo = i === marcada;
            const na = opcao === NAO_SE_APLICA;
            return (
              <Pressable key={String(opcao)}
                ref={(no) => { radios.current[i] = no as Focavel | null; }}
                accessibilityRole="radio" accessibilityState={{ checked: ativo }} aria-checked={ativo}
                accessibilityLabel={rotuloDaNota(opcao)}
                tabIndex={i === noTab ? 0 : -1}
                onPress={() => escolher(i, false)}
                {...({ onKeyDown: aoTeclar(i) } as object)}
                style={(estado) => [estilos.botao, na ? { height: ALVO_TOQUE, width: largura > 0 ? larguraDaGrade : '100%' } : { width: lado, height: lado }, {
                  // `hovered` só existe na web (react-native-web): o realce do mouse é o mesmo do apertado.
                  backgroundColor: ativo || estado.pressed || (estado as { hovered?: boolean }).hovered ? cores.sobre : cores.superficie2,
                  borderColor: ativo ? cores.bordaCampo : cores.divisor,
                  borderWidth: ativo ? 2 : 1,
                }]}>
                <Texto numerico={!na} style={[estilos.numero, { color: cores.texto }, ativo ? { fontFamily: fontes.negrito } : null]}>
                  {na ? 'Não se aplica' : String(opcao)}
                </Texto>
                {na ? null : <View aria-hidden style={[estilos.fio, { backgroundColor: corDaFaixa(faixaDaNota(opcao), cores) }]} />}
              </Pressable>
            );
          })}
        </View>
        {rotuloMinimo || rotuloMaximo ? (
          <View style={[estilos.pontas, largura > 0 && { width: larguraDaGrade }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            <Texto variante="pequeno" style={estilos.pontaInicio}>{rotuloMinimo ? `0 = ${rotuloMinimo}` : ''}</Texto>
            <Texto variante="pequeno" style={estilos.pontaFim}>{rotuloMaximo ? `10 = ${rotuloMaximo}` : ''}</Texto>
          </View>
        ) : null}
      </View>
      {erro ? <MensagemDeErro erro={erro} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  campo: { gap: espaco(1) },
  medida: { alignSelf: 'stretch', gap: espaco(0.75) },
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: VAO, maxWidth: '100%' },
  botao: { borderRadius: RAIO_CONTROLE, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  numero: { fontFamily: fontes.semi, fontSize: 16, lineHeight: 22 },
  fio: { position: 'absolute', left: 0, right: 0, bottom: 0, height: FIO },
  pontas: { flexDirection: 'row', justifyContent: 'space-between', gap: espaco(2), maxWidth: '100%' },
  pontaInicio: { flex: 1 },
  pontaFim: { flex: 1, textAlign: 'right' },
});
