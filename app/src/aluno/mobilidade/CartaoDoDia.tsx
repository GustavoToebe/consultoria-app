import { Play, Trophy } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { dataCurta } from '../../dominio/formatos';
import { textoDaContagem } from '../../dominio/mobilidadeFeita';
import { acaoDoDia, textoDoQueFalta, textoDosFeitos } from '../../dominio/mobilidadePassoAPasso';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { BarraProgresso } from '../../ui/BarraProgresso';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { Texto } from '../../ui/Texto';
import { FileiraDeDias } from './FileiraDeDias';

const ROTULO = { comecar: 'Começar mobilidade', continuar: 'Continuar mobilidade', resumo: 'Ver resumo' } as const;
/** Do cartão (não da janela): daqui para cima os dias e o progresso ficam lado a lado. */
const LARGURA_LADO_A_LADO = 640;

/** O topo da mobilidade num cartão só: os dias, quanto já foi feito no dia aberto e o botão do passo a passo. */
export function CartaoDoDia({ datas, hoje, data, contagem, comAlgoFeito, aoAbrirDia, aoComecar, secundario }: {
  datas: readonly string[];
  hoje: string;
  /** O dia aberto. */
  data: string;
  contagem: { feitos: number; total: number };
  comAlgoFeito: (data: string) => boolean;
  aoAbrirDia: (data: string) => void;
  aoComecar: () => void;
  /** Na aba Treino do computador o botão cheio da tela é o do treino. */
  secundario: boolean;
}) {
  const { cores } = useTema();
  const [largura, setLargura] = useState(0);
  const acao = acaoDoDia(contagem);
  const falta = contagem.total - contagem.feitos;
  return (
    <Cartao>
      <View style={largura >= LARGURA_LADO_A_LADO ? estilos.lado : estilos.pilha} onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
        <View style={largura >= LARGURA_LADO_A_LADO ? estilos.metade : null}>
          <FileiraDeDias datas={datas} hoje={hoje} aberto={data} comAlgoFeito={comAlgoFeito} aoAbrir={aoAbrirDia} />
        </View>
        <View style={[estilos.progresso, largura >= LARGURA_LADO_A_LADO ? estilos.metade : null]}>
          <View style={estilos.contagem}>
            <Texto numerico style={estilos.feitos} accessibilityLiveRegion="polite">{textoDosFeitos(contagem)}</Texto>
            <Texto numerico variante="suave">{falta ? textoDoQueFalta(falta) : 'Tudo feito'}</Texto>
          </View>
          <BarraProgresso feitas={contagem.feitos} total={contagem.total} trilho={cores.superficie3}
            rotulo="Mobilidade feita no dia" valorEmTexto={textoDaContagem(contagem, data === hoje, dataCurta(data))} />
          <Botao rotulo={ROTULO[acao]} tipo={secundario ? 'secundario' : 'acaoCheia'} cheio Icone={acao === 'resumo' ? Trophy : Play} aoTocar={aoComecar} />
        </View>
      </View>
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  pilha: { gap: espaco(2) },
  lado: { flexDirection: 'row', alignItems: 'center', gap: espaco(4) },
  metade: { flex: 1, minWidth: 0 },
  progresso: { gap: espaco(1.5) },
  contagem: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: espaco(1) },
  feitos: { fontFamily: fontes.semi, fontSize: 16 },
});
