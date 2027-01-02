import { Flag, Pause, Play, RotateCcw } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { usePassou } from '../../desktop/relogioDesktop';
import { cronometroEmTexto, type VisaoDoRelogio, voltasComDuracao } from '../../dominio/relogio';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { PrincipalComApoio } from '../../ui/PrincipalComApoio';
import { MostrarMais, useMostrarMais } from '../../ui/MostrarMais';
import { Texto } from '../../ui/Texto';
import { useAgirNoRelogio } from './useAgirNoRelogio';

export function AbaCronometro({ visao: { cronometro } }: { visao: VisaoDoRelogio }) {
  const agir = useAgirNoRelogio();
  const { rodando, decorridoMs } = cronometro;
  const comecou = rodando || decorridoMs > 0;
  return (
    <PrincipalComApoio rotuloDoApoio="Voltas" apoio={<Voltas voltas={cronometro.voltas} />} principal={(
      <Cartao titulo="Cronômetro" style={estilos.cartao}>
        <View style={estilos.centro}>
          <Tempo cronometro={cronometro} />
          <View style={estilos.botoes}>
            <Botao rotulo={rodando ? 'Pausar' : comecou ? 'Continuar' : 'Iniciar'} Icone={rodando ? Pause : Play} aoTocar={() => void agir({ tipo: rodando ? 'CRONOMETRO_PAUSAR' : 'CRONOMETRO_INICIAR' })} />
            {rodando ? <Botao rotulo="Marcar volta" tipo="secundario" Icone={Flag} aoTocar={() => void agir({ tipo: 'CRONOMETRO_VOLTA' })} /> : null}
            {comecou && !rodando ? <Botao rotulo="Zerar" tipo="secundario" Icone={RotateCcw} aoTocar={() => void agir({ tipo: 'CRONOMETRO_ZERAR' })} /> : null}
          </View>
        </View>
      </Cartao>
    )} />
  );
}

function Tempo({ cronometro: { rodando, decorridoMs } }: Pick<VisaoDoRelogio, 'cronometro'>) {
  const passou = usePassou(rodando, 100);
  return <Texto numerico style={estilos.tempo} accessibilityRole="timer">{cronometroEmTexto(decorridoMs + passou)}</Texto>;
}

function Voltas({ voltas }: { voltas: number[] }) {
  const { cores } = useTema();
  const { limite, mostrarMais } = useMostrarMais('voltas');
  return (
    <Cartao titulo={voltas.length ? `Voltas · ${voltas.length}` : 'Voltas'}>
      {voltas.length ? (
        <View role="list">
          {voltasComDuracao(voltas).slice(0, limite).map((v, i) => (
            <View key={v.numero} role="listitem" style={[estilos.volta, i ? { borderTopWidth: 1, borderTopColor: cores.divisor } : null]}>
              <Texto variante="suave" style={estilos.nome}>{`Volta ${v.numero}`}</Texto>
              <Texto variante="numero">{cronometroEmTexto(v.duracaoMs)}</Texto>
              <Texto variante="suave" numerico style={estilos.total}>{cronometroEmTexto(v.totalMs)}</Texto>
            </View>
          ))}
        </View>
      ) : <Texto variante="suave">As voltas que você marcar com o cronômetro andando aparecem aqui.</Texto>}
      <MostrarMais limite={limite} total={voltas.length} aoMostrarMais={mostrarMais} />
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  cartao: { gap: espaco(3) },
  centro: { alignItems: 'center', gap: espaco(3), paddingVertical: espaco(4) },
  tempo: { fontSize: 56, lineHeight: 64 },
  botoes: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: espaco(1) },
  volta: { flexDirection: 'row', alignItems: 'center', gap: espaco(2), minHeight: 44 },
  nome: { flex: 1 },
  total: { minWidth: 88, textAlign: 'right' },
});
