import { TriangleAlert } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { MENSAGEM_FORA_DO_TESTE } from '../dominio/recursoForaDoTeste';
import { useSessao } from '../sessao/SessaoProvider';
import { useTema } from '../tema/TemaProvider';
import { espaco, RAIO } from '../tema/tokens';
import { LinkTexto } from './LinkTexto';
import { fundoPintado, superficiePintada } from './superficiePintada';
import { Texto } from './Texto';

/**
 * Aviso do teste grátis (logo, importação assistida e IA): "Disponível depois de assinar um plano." pintado em atenção
 * (`ui/superficiePintada`), com "Ver planos" (a Minha conta) só para quem tem `CONTA_LER`; os outros veem só o texto.
 * A tela desabilita os controles junto.
 */
export function AvisoForaDoTeste({ base = 'superficie2' }: { base?: 'superficie' | 'superficie2' } = {}) {
  const { cores, variante } = useTema();
  const { pode } = useSessao();
  const p = superficiePintada(cores.atencao, cores[base], variante, cores);
  return (
    <View
      testID="aviso-fora-do-teste"
      accessibilityRole="summary"
      style={[estilos.aviso, fundoPintado(p), { borderColor: p.borda }]}>
      <View style={estilos.icone}>
        <TriangleAlert size={18} color={cores.atencao} strokeWidth={2.25} aria-hidden />
      </View>
      <View style={estilos.conteudo}>
        <Texto cor={cores.texto}>{MENSAGEM_FORA_DO_TESTE}</Texto>
        {pode('CONTA_LER') ? <LinkTexto href="/treinador/minha-conta" texto="Ver planos" /> : null}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  aviso: { flexDirection: 'row', alignItems: 'flex-start', borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5), gap: espaco(1.25) },
  // O ícone acompanha a primeira linha do texto (mesmo alinhamento do `Alerta`).
  icone: { paddingTop: 2, flexShrink: 0 },
  conteudo: { flex: 1, minWidth: 0, gap: espaco(0.5), alignItems: 'flex-start' },
});
