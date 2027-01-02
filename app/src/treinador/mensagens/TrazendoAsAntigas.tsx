import { CircleCheck, Clock3, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { historicoDasConversas } from '../../api/rotas';
import type { HistoricoDasConversas, SituacaoDaConexaoDoWhatsApp } from '../../api/tipos';
import { inteiroComMilhar } from '../../dominio/formatos';
import { temNumeroConectado } from '../../dominio/mensagens';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { BarraProgresso } from '../../ui/BarraProgresso';
import { Alerta } from '../../ui/Estados';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { usePeriodico } from './usePeriodico';

/** O andamento das conversas antigas, acima da lista e da conversa. Dá para sair da tela: quem traz é o servidor. */
export function TrazendoAsAntigas({ situacao }: { situacao: SituacaoDaConexaoDoWhatsApp | undefined }) {
  return temNumeroConectado(situacao) ? <Andamento /> : null;
}

function Andamento() {
  const { cores, bordas } = useTema();
  const { dados: h, recarregar } = useCarregar('historico-das-conversas', historicoDasConversas);
  const andando = h?.situacao === 'PEDIDA' || h?.situacao === 'TRAZENDO';
  usePeriodico(andando ? 10_000 : 60_000, recarregar);
  if (h?.situacao === 'RECUSADA') {
    return <Alerta tom="atencao" titulo="As conversas antigas não vieram." texto="O compartilhamento do histórico foi recusado no celular. Para trazê-las, desconecte em Configurar, conecte de novo e aceite compartilhar. As mensagens novas chegam normalmente." />;
  }
  if (h?.situacao === 'FALHOU') {
    return <Alerta tom="atencao" titulo="Não deu para trazer as conversas antigas." texto="Para tentar outra vez, desconecte em Configurar e conecte de novo. As mensagens novas chegam normalmente." />;
  }
  if (!h || !andando) return null;
  return (
    <View role="status" style={[estilos.caixa, { backgroundColor: cores.superficie, borderColor: cores.divisor, borderWidth: bordas.bloco }]}>
      <View style={estilos.topo}>
        <Texto variante="subtitulo">Trazendo as suas conversas</Texto>
        <Texto variante="subtitulo">{h.progresso}%</Texto>
      </View>
      <BarraProgresso feitas={h.progresso} total={100} rotulo="Conversas antigas trazidas" valorEmTexto={`${h.progresso}%`} />
      <View style={estilos.fases}>
        {fases(h).map((f) => <Fase key={f.titulo} {...f} />)}
      </View>
      <Texto variante="pequeno">Pode usar o app normalmente e até sair desta tela. Abra o WhatsApp Business no celular para não parar.</Texto>
    </View>
  );
}

/** A Meta manda primeiro o mais recente; uma fase acaba quando a seguinte começa a chegar. */
function fases(h: HistoricoDasConversas): { titulo: string; texto: string; feita: boolean }[] {
  return [
    { titulo: 'Contatos', texto: h.contatos ? `${inteiroComMilhar(h.contatos)} no celular` : 'Chegando', feita: h.contatos > 0 },
    { titulo: 'Últimos 3 meses', texto: `${inteiroComMilhar(h.conversas)} ${h.conversas === 1 ? 'conversa' : 'conversas'}`, feita: h.fase >= 2 },
    { titulo: 'De 3 a 6 meses atrás', texto: h.fase >= 2 ? 'Chegando aos poucos' : 'Depois dos últimos 3 meses', feita: false },
  ];
}

function Fase({ titulo, texto, feita }: { titulo: string; texto: string; feita: boolean }) {
  const { cores } = useTema();
  const Icone: LucideIcon = feita ? CircleCheck : Clock3;
  return (
    <View style={estilos.fase}>
      <Icone size={18} color={feita ? cores.sucesso : cores.textoSuave} aria-label={feita ? 'Concluído' : 'Aguardando'} />
      <View>
        <Texto variante="pequeno" cor={cores.texto}>{titulo}</Texto>
        <Texto variante="pequeno">{texto}</Texto>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  caixa: { borderRadius: RAIO, padding: espaco(1.5), gap: espaco(1) },
  topo: { flexDirection: 'row', justifyContent: 'space-between', gap: espaco(1) },
  fases: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(3), rowGap: espaco(1) },
  fase: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
});
