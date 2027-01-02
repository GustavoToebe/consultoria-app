import { Plus } from 'lucide-react-native';
import { useEffect, useRef, type ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';

import { useTema } from '../tema/TemaProvider';
import { espaco, RAIO } from '../tema/tokens';
import { ErrosDoEnvio, type ErroDoEnvio } from './AreaDeEnvio';
import { sobre } from './sobre';
import { Texto } from './Texto';
import { useSoltarArquivos } from './useSoltarArquivos';

/**
 * Com algo já escolhido, a `AreaDeEnvio` dá lugar à grade, que inteira aceita soltar e mostra no topo o que não entrou. O último
 * quadro é o `AdicionarMais`. `focar`: ao montar, recebe o foco que estava no botão da área.
 */
export function GradeDeEnvio({ rotulo, aoSoltar, travada, erros, focar = true, testID, children }: {
  rotulo: string;
  aoSoltar: (arquivos: File[]) => void;
  travada: boolean;
  erros: readonly ErroDoEnvio[];
  focar?: boolean;
  testID?: string;
  children: (porCima: boolean) => ReactNode;
}) {
  const grade = useRef<View>(null);
  const porCima = useSoltarArquivos(grade, aoSoltar, travada);
  const focarAoMontar = useRef(focar);
  useEffect(() => { if (Platform.OS === 'web' && focarAoMontar.current) grade.current?.focus(); }, []);
  return (
    <View ref={grade} collapsable={false} tabIndex={-1} role="group" aria-label={rotulo} testID={testID} style={estilos.pilha}>
      <ErrosDoEnvio erros={erros} />
      {children(porCima)}
    </View>
  );
}

/** Fecha a grade: o quadro ao lado do último item ou, com `faixa`, uma linha baixa na largura toda. */
export function AdicionarMais({ rotulo, aoTocar, lendo, porCima, motivo, detalhe, faixa = false, compacto = false }: {
  /** Nome para o leitor de tela: "Adicionar mais fotos". */
  rotulo: string;
  aoTocar: () => void;
  lendo: boolean;
  porCima: boolean;
  /** Por que não dá para adicionar; trava o quadro e aparece nele. */
  motivo?: string;
  detalhe?: string;
  faixa?: boolean;
  /** Entre miniaturas: a altura é a da linha. */
  compacto?: boolean;
}) {
  const { cores } = useTema();
  const travado = lendo || !!motivo;
  const cor = porCima ? cores.acao : travado ? cores.textoSuave : cores.texto;
  const embaixo = motivo ?? (faixa ? undefined : detalhe);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={rotulo} accessibilityHint={motivo ?? detalhe} accessibilityState={{ disabled: travado, busy: lendo }} disabled={travado} onPress={aoTocar}
      style={(estado) => [estilos.mais, faixa && estilos.emFaixa, compacto && estilos.compacto,
        { borderColor: porCima ? cores.acao : cores.bordaCampo, backgroundColor: porCima ? cores.acaoSuave : sobre(estado) && !travado ? cores.sobre : cores.superficie2 }]}>
      {lendo ? <ActivityIndicator size="small" color={cor} /> : <Plus size={20} color={cor} strokeWidth={2} aria-hidden />}
      <Texto variante="rotulo" cor={cor} style={estilos.centro}>{porCima ? 'Solte aqui' : 'Adicionar mais'}</Texto>
      {embaixo ? <Texto variante="pequeno" style={estilos.centro}>{embaixo}</Texto> : null}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  pilha: { gap: espaco(2) },
  mais: { flexGrow: 1, minHeight: 120, borderWidth: 2, borderStyle: 'dashed', borderRadius: RAIO, padding: espaco(2), alignItems: 'center', justifyContent: 'center', gap: espaco(0.5) },
  emFaixa: { minHeight: 56, flexDirection: 'row', flexWrap: 'wrap', paddingVertical: espaco(1), gap: espaco(1) },
  compacto: { minHeight: 72, padding: espaco(1) },
  centro: { textAlign: 'center' },
});
