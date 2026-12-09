import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { TextosDasFases } from '../../api/tipos';
import { ROTULO_DA_FASE } from '../../dominio/cicloMenstrual';
import { PREVIA_DEITADA } from '../../dominio/colunasDoAcompanhamento';
import { FASES_DOS_TEXTOS, type ChaveDaFase } from '../../dominio/padroesDoAcompanhamento';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { Cartao } from '../../ui/Cartao';
import { Escolha } from '../../ui/Escolha';
import { Texto } from '../../ui/Texto';
import { TextoFormatado } from '../../ui/TextoFormatado';

/** Largura de um celular: a prévia mostra o cartão como a aluna o vê, não esticado na coluna. */
const LARGURA_DA_PREVIA = 400;
const OPCOES = FASES_DOS_TEXTOS.map(({ chave, rotulo }) => ({ valor: chave, rotulo }));

/**
 * "Como a aluna vê" (Padrões do acompanhamento, 28/11): as quatro fases em chips de escolha única (trocam a fase sem
 * passar pelo campo) e o topo do cartão da fase do app da aluna (`app/aluno/ciclo.tsx`, `Conteudo`), com as mesmas peças
 * (`Cartao`, linha `destaque` e o texto por `TextoFormatado`, aparado), sobre um fundo de tela. Sem dado de aluna: no
 * lugar do "Dia N do ciclo" fica só o nome da fase, e a previsão e os botões não entram. O título ("Como a aluna vê") é de
 * quem usa: rótulo dentro do cartão do ciclo, título do cartão próprio nas três colunas.
 * shortcut: o cartão da aluna mora dentro da rota; quando virar peça própria, esta prévia passa a usá-la por props.
 * O desenho só olha: fora do leitor de tela (o texto já está no campo) e sem nada para tocar. Larga (embaixo das fases, nas
 * duas colunas, 30/11), os chips ficam à esquerda e a "tela" de 400 à direita, na largura toda do cartão; estreita (a
 * coluna própria, o celular), os chips em cima. A "tela" tem a altura do cartão de dentro: nunca estica com a coluna.
 * `todas` (08/12, `previaDeTodasAsFases`): na coluna própria ao lado do ciclo de uma fase por linha, as quatro "telas" uma
 * embaixo da outra, na ordem das caixas, sem os chips (não há o que escolher); a coluna fica cheia até a base das caixas.
 */
export function PreviaDaFaseDaAluna({ chave, textos, aoEscolher, todas = false }: {
  chave: ChaveDaFase;
  textos: TextosDasFases;
  aoEscolher: (chave: ChaveDaFase) => void;
  todas?: boolean;
}) {
  const { cores } = useTema();
  const fase = FASES_DOS_TEXTOS.find((f) => f.chave === chave)?.fase ?? 'MENSTRUAL';
  const texto = textos[chave];
  const [largura, setLargura] = useState(0);
  const deitada = largura >= PREVIA_DEITADA;
  if (todas) {
    return (
      <View testID="previa-de-todas-as-fases" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={estilos.bloco}>
        {FASES_DOS_TEXTOS.map((f) => (
          <View key={f.chave} testID={`previa-da-fase-${f.chave}`} style={[estilos.tela, { backgroundColor: cores.fundo, borderColor: cores.divisor }]}>
            <Cartao>
              <Texto variante="destaque">{`Fase ${ROTULO_DA_FASE[f.fase].toLowerCase()}`}</Texto>
              {textos[f.chave] ? <TextoFormatado texto={textos[f.chave]!} /> : <Texto variante="suave">Sem texto nesta fase: a aluna não vê orientação aqui.</Texto>}
            </Cartao>
          </View>
        ))}
      </View>
    );
  }
  return (
    // A medida é da largura que a prévia tem para ocupar (a caixa de fora), não da de 400 que ela usa em pé.
    <View style={estilos.medida} onLayout={(e) => setLargura(Math.round(e.nativeEvent.layout.width))}>
      <View style={deitada ? estilos.deitada : estilos.bloco}>
        <View style={deitada ? estilos.chipsAoLado : null}>
          <Escolha chips descricao="Fase na prévia" opcoes={OPCOES} valor={chave} aoMudar={aoEscolher} />
        </View>
        <View testID="previa-da-fase" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
          style={[estilos.tela, deitada ? estilos.telaAoLado : null, { backgroundColor: cores.fundo, borderColor: cores.divisor }]}>
          <Cartao>
            <Texto variante="destaque">{`Fase ${ROTULO_DA_FASE[fase].toLowerCase()}`}</Texto>
            {texto ? <TextoFormatado texto={texto} /> : <Texto variante="suave">Sem texto nesta fase: a aluna não vê orientação aqui.</Texto>}
          </Cartao>
        </View>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  medida: { width: '100%' },
  bloco: { gap: espaco(1.5), maxWidth: LARGURA_DA_PREVIA, width: '100%' },
  deitada: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(3), width: '100%' },
  chipsAoLado: { flex: 1, minWidth: 0 },
  tela: { borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5) },
  telaAoLado: { width: LARGURA_DA_PREVIA, flexShrink: 0 },
});
