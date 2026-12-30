import type { Href } from 'expo-router';
import { Check, Share2, Trophy } from 'lucide-react-native';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { comemoracaoDoCardio, rotuloDoRitmo, semanaDoCardio } from '../../dominio/evolucaoDoCardio';
import { chaveDoCardio, distanciaDoRegistro, ehDoPlano, ritmoDoRegistro, tempoDoCardio } from '../../dominio/registroDeCardio';
import { useAluno } from '../../offline/AlunoProvider';
import type { RegistroCardioLocal } from '../../offline/repositorioLocal';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { Texto } from '../../ui/Texto';
import { caminhoDaSessao } from '../caminhosDoTreino';
import { useHojeEmBrasilia } from '../useDiaDeHoje';
import { caminhoDaImagem, rotuloDoTipo } from './alvoDoCardio';
import { ALTURA_DO_BOTAO, EtapaDaJanela } from './EtapaDaJanela';
import { NumerosDaSemana } from './SemanaDoCardio';

/**
 * O cardio novo, na hora em que foi salvo (antes do envio, também sem internet): o número grande, a semana e, se bateu, o recorde.
 * Recorde e "Seu primeiro na esteira" só com o histórico inteiro carregado; sem ele, o resumo não fala disso.
 */
export function CardioSalvo({ registro, historico, noExercicio, aoFechar, aoIrPara }: {
  registro: RegistroCardioLocal;
  /** Nulo = não chegou inteiro. */
  historico: RegistroCardioLocal[] | null;
  noExercicio: boolean;
  aoFechar: () => void;
  aoIrPara: (caminho: Href) => void;
}) {
  const hoje = useHojeEmBrasilia();
  const { cores } = useTema();
  const { width } = useWindowDimensions();
  const { cardios, pacote } = useAluno();
  const comemoracao = historico ? comemoracaoDoCardio(historico, registro) : null;
  const recordes = comemoracao?.tipo === 'RECORDE' ? comemoracao.recordes : [];
  const [principal, ...outros] = recordes;
  const titulo = principal?.titulo ?? (comemoracao?.tipo === 'PRIMEIRO' ? comemoracao.titulo : 'Cardio salvo');
  // O recém-salvo entra uma vez só, já esteja ou não na lista.
  const semana = semanaDoCardio([...cardios.filter((c) => chaveDoCardio(c) !== chaveDoCardio(registro)), registro], hoje);
  const tempo = tempoDoCardio(registro.duracaoSeg);
  const [numero, unidade] = registro.distanciaM ? distanciaDoRegistro(registro.tipo, registro.distanciaM).split(' ') : [tempo];
  const ritmo = registro.distanciaM ? ritmoDoRegistro(registro.tipo, registro.duracaoSeg, registro.distanciaM) : null;
  const corpo = Math.min(64, (Math.min(width, 640) - espaco(8)) / (numero.length * 0.62 + (unidade ? 1 : 0)));
  // O plano mudou no meio: o exercício deste cardio pode não existir mais.
  const caminhoDoTreino = ehDoPlano(registro) && registro.planoVersaoId === pacote?.pacote.treino?.versaoId && registro.sessaoUid && registro.exercicioUid
    ? caminhoDaSessao(registro.sessaoUid, registro.data, registro.exercicioUid) : null;
  const criarImagem = (tipo: 'acaoCheia' | 'secundario') => (
    <Botao rotulo="Criar imagem" Icone={Share2} tipo={tipo} cheio style={estilos.botao} aoTocar={() => aoIrPara(caminhoDaImagem(registro))} />
  );
  return (
    <EtapaDaJanela noMeio largura={560}
      rodape={caminhoDoTreino ? (
        <>
          <Botao rotulo="Voltar ao treino" tipo="acaoCheia" cheio style={estilos.botao} aoTocar={() => (noExercicio ? aoFechar() : aoIrPara(caminhoDoTreino))} />
          {criarImagem('secundario')}
        </>
      ) : (
        <>
          {criarImagem('acaoCheia')}
          <Botao rotulo="Pronto" tipo="secundario" cheio style={estilos.botao} aoTocar={aoFechar} />
        </>
      )}>
      <View style={estilos.topo}>
        <View aria-hidden style={[estilos.circulo, principal ? { backgroundColor: cores.conquistaSuave, borderColor: cores.conquista } : { backgroundColor: cores.sucessoSuave, borderColor: cores.sucesso }]}>
          {principal ? <Trophy size={40} color={cores.conquista} strokeWidth={2.25} /> : <Check size={40} color={cores.sucesso} strokeWidth={3} />}
        </View>
        <View accessibilityLiveRegion="polite" style={estilos.textos}>
          <Texto variante="titulo" nivel={1} style={estilos.centro}>{titulo}</Texto>
          <Texto variante="suave" numerico style={estilos.centro}>{principal?.detalhe ?? rotuloDoTipo(registro.tipo)}</Texto>
          {outros.map((r) => <Texto key={r.titulo} numerico style={estilos.centro}><Texto cor={cores.conquista} style={estilos.forte}>{r.titulo}</Texto> {r.detalhe}</Texto>)}
        </View>
      </View>
      <View style={[estilos.cartao, { backgroundColor: cores.superficie, borderColor: cores.divisor }]}>
        <View style={estilos.numeroGrande} accessible accessibilityLabel={unidade ? `Distância: ${numero} ${unidade}` : `Tempo: ${numero}`}>
          <Texto numerico style={{ fontFamily: fontes.negrito, fontSize: corpo, lineHeight: corpo * 1.15 }}>{numero}</Texto>
          {unidade ? <Texto style={estilos.unidade}>{unidade}</Texto> : null}
        </View>
        {unidade ? (
          <View style={[estilos.colunas, { borderTopColor: cores.divisor }]}>
            <Coluna rotulo="Tempo" valor={tempo} />
            {ritmo ? <Coluna rotulo={rotuloDoRitmo(registro.tipo) ?? ''} valor={ritmo} comFilete /> : null}
          </View>
        ) : null}
      </View>
      {semana ? <Cartao><NumerosDaSemana semana={semana} /></Cartao> : null}
    </EtapaDaJanela>
  );
}

function Coluna({ rotulo, valor, comFilete }: { rotulo: string; valor: string; comFilete?: boolean }) {
  const { cores } = useTema();
  return (
    <View style={[estilos.coluna, comFilete ? { borderLeftWidth: 1, borderLeftColor: cores.divisor } : null]}>
      <Texto variante="suave">{rotulo}</Texto>
      <Texto numerico style={estilos.valor}>{valor}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  topo: { alignItems: 'center', gap: espaco(2) },
  circulo: { width: 88, height: 88, borderRadius: 44, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  textos: { alignItems: 'center', gap: espaco(0.5) },
  centro: { textAlign: 'center' },
  forte: { fontFamily: fontes.semi },
  cartao: { borderWidth: 1, borderRadius: RAIO, overflow: 'hidden' },
  numeroGrande: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: espaco(0.75), paddingVertical: espaco(2), paddingHorizontal: espaco(2) },
  unidade: { fontFamily: fontes.semi, fontSize: 22, lineHeight: 28 },
  colunas: { flexDirection: 'row', borderTopWidth: 1 },
  coluna: { flex: 1, minWidth: 0, alignItems: 'center', gap: 2, paddingVertical: espaco(1.5), paddingHorizontal: espaco(1) },
  valor: { fontFamily: fontes.semi, fontSize: 18, lineHeight: 24 },
  botao: { minHeight: ALTURA_DO_BOTAO },
});
