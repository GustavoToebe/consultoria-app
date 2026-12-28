import { useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { ANOTAR_AQUECIMENTO } from '../aluno/InterruptorDoAquecimento';
import { useEstadoDaPermissao } from '../aluno/treinoForaDoApp/permissao';
import { useAnotarAquecimento } from '../aluno/useAnotarAquecimento';
import type { Preferencias } from '../dominio/preferencias';
import type { AvisoDoDescanso, IntensidadeDaVibracao } from '../dominio/treinoForaDoApp';
import { Switch } from '../components/ui/switch';
import { useTema } from '../tema/TemaProvider';
import { espaco } from '../tema/tokens';
import { Botao } from './Botao';
import { Escolha } from './Escolha';
import { LinhaDeConfiguracao, SecaoDeConfiguracao } from './LinhaDeConfiguracao';
import { fundoPintado, superficiePintada } from './superficiePintada';
import { Texto } from './Texto';

const AVISOS: { valor: AvisoDoDescanso; rotulo: string }[] = [
  { valor: 'POR_CIMA', rotulo: 'Por cima da tela' },
  { valor: 'SO_BARRA', rotulo: 'Só na barra' },
  { valor: 'DESLIGADO', rotulo: 'Desligado' },
];
const VIBRACOES: { valor: IntensidadeDaVibracao; rotulo: string }[] = [
  { valor: 'FORTE', rotulo: 'Forte' },
  { valor: 'MEDIA', rotulo: 'Média' },
  { valor: 'FRACA', rotulo: 'Fraca' },
  { valor: 'SEM', rotulo: 'Sem vibração' },
];

export const NOTIFICACOES_DESLIGADAS = 'As notificações estão desligadas para este app no Android. Ligue nas configurações para ver o treino fora do app.';

/**
 * "Treino em andamento" (Preferências do aluno, 04/12; `docs/planos/treino-fora-do-app.md`): a notificação fixa, o aviso de
 * fim do descanso, a vibração e a barra dentro do app. As linhas das notificações só existem no Android; a Vibração em
 * qualquer celular (também vale dentro do app); a barra e "Anotar aquecimento e feeder" em todas as plataformas. Opção que depende de outra fica à vista,
 * desabilitada com o motivo, e o valor gravado não muda sozinho. Cada controle grava na hora (`escolherPreferencia`).
 */
export function PreferenciasDoTreino() {
  const { preferencias: p, escolherPreferencia } = useTema();
  // Chamado sempre (regra dos hooks): na web o módulo devolve 'indisponivel', e só o Android usa o estado.
  const permissao = useEstadoDaPermissao();
  const aquecimento = useAnotarAquecimento();
  const mudar = (parcial: Partial<Preferencias>) => escolherPreferencia(parcial);
  const android = Platform.OS === 'android';
  const celular = Platform.OS !== 'web';
  // A carga também aparece no aviso do fim do descanso: só não vale nada com os dois desligados.
  const semCarga = !p.notificacaoDoTreino && p.avisoDoDescanso === 'DESLIGADO';

  const linhas: ReactNode[] = [
    // Só os estados com algo a dizer entram: uma linha vazia deixaria o fio do divisor sozinho no topo.
    android && (permissao.estado === 'negada' || permissao.estado === 'pergunta') ? <AvisoDaPermissao key="permissao" {...permissao} /> : null,
    android ? (
      <Interruptor key="notificacao" nome="Notificação do treino em andamento" descricao="Fica fixa na barra de notificações enquanto você treina."
        valor={p.notificacaoDoTreino} aoMudar={(notificacaoDoTreino) => mudar({ notificacaoDoTreino })} />
    ) : null,
    android ? (
      <Interruptor key="carga" nome="Mostrar carga e repetições na tela de bloqueio" descricao='Desligado, mostra só o exercício e "Série 2 de 4", sem carga nem volume.'
        valor={p.cargaNoBloqueio} aoMudar={(cargaNoBloqueio) => mudar({ cargaNoBloqueio })}
        motivo={semCarga ? 'Ligue a notificação do treino ou o aviso de fim do descanso para usar.' : null} />
    ) : null,
    android ? (
      <Interruptor key="concluir" nome="Botão Concluir série na notificação" descricao="Abre o treino no exercício da vez para marcar a série. No descanso, traz também +15 s e Pular descanso."
        valor={p.botaoConcluirSerie} aoMudar={(botaoConcluirSerie) => mudar({ botaoConcluirSerie })}
        motivo={p.notificacaoDoTreino ? null : 'Ligue a notificação do treino para usar.'} />
    ) : null,
    android ? (
      <View key="aviso">
        <LinhaDeConfiguracao nome="Aviso de fim do descanso" descricao="Quando o descanso acaba e o app não está aberto.">
          <Escolha descricao="Aviso de fim do descanso" opcoes={AVISOS} valor={p.avisoDoDescanso} aoMudar={(avisoDoDescanso) => mudar({ avisoDoDescanso })} />
        </LinhaDeConfiguracao>
      </View>
    ) : null,
    android ? (
      <Interruptor key="som" nome="Som do aviso" descricao="O som de notificação do aparelho no fim do descanso."
        valor={p.somDoAviso} aoMudar={(somDoAviso) => mudar({ somDoAviso })}
        motivo={p.avisoDoDescanso === 'DESLIGADO' ? 'Ligue o aviso de fim do descanso para usar.' : null} />
    ) : null,
    // A vibração também vale dentro do app (marcar série, fim do descanso): fica em todo celular, nunca na web.
    celular ? (
      <View key="vibracao">
        <LinhaDeConfiguracao nome="Vibração"
          descricao={android ? 'Ao marcar série, no fim do descanso e no aviso fora do app.' : 'Ao marcar série e no fim do descanso.'}>
          <Escolha descricao="Vibração" opcoes={VIBRACOES} valor={p.vibracao} aoMudar={(vibracao) => mudar({ vibracao })} />
        </LinhaDeConfiguracao>
      </View>
    ) : null,
    <Interruptor key="barra" nome="Barra do treino dentro do app" descricao="Mostra o treino começado em qualquer tela, com o atalho para voltar a ele."
      valor={p.barraNoApp} aoMudar={(barraNoApp) => mudar({ barraNoApp })} />,
    <Interruptor key="aquecimento" nome={ANOTAR_AQUECIMENTO} descricao="Mostra carga, repetições e ✓ também nessas séries. Anotar é opcional."
      valor={aquecimento.ligado} aoMudar={aquecimento.mudar} />,
  ];
  return <SecaoDeConfiguracao titulo="Treino em andamento" linhas={linhas} />;
}

/** Linha de interruptor; com `motivo`, desabilitada e com o porquê na descrição e no leitor de tela (como `TrocaLivreDoAluno`). */
function Interruptor({ nome, descricao, valor, aoMudar, motivo }: {
  nome: string;
  descricao: string;
  valor: boolean;
  aoMudar: (valor: boolean) => void;
  motivo?: string | null;
}) {
  return (
    <View>
      <LinhaDeConfiguracao nome={nome} descricao={motivo ? `${descricao} ${motivo}` : descricao} forma="interruptor">
        <Switch checked={valor} onCheckedChange={aoMudar} disabled={!!motivo} accessibilityLabel={nome} accessibilityHint={motivo ?? undefined} />
      </LinhaDeConfiguracao>
    </View>
  );
}

/**
 * Topo da seção, só no Android: negada, o aviso pintado (âmbar, como o "Próximo passo", sem a faixa lateral) e o atalho para
 * as configurações, sem insistir nem reabrir sozinho; ainda não perguntada, o pedido (quem chama não monta os outros estados).
 */
function AvisoDaPermissao({ estado, pedir, abrirConfiguracoes }: ReturnType<typeof useEstadoDaPermissao>) {
  const { cores, variante } = useTema();
  const [pedindo, setPedindo] = useState(false);
  if (estado === 'negada') {
    const p = superficiePintada(cores.atencao, cores.superficie2, variante, cores);
    return (
      <View style={estilos.respiro}>
        <View testID="aviso-da-permissao" style={[estilos.aviso, fundoPintado(p), { borderColor: p.borda }]}>
          <View style={estilos.textoDoAviso}>
            <View aria-hidden style={[estilos.ponto, { backgroundColor: cores.atencao }]} />
            <Texto cor={cores.texto} style={estilos.frase}>{NOTIFICACOES_DESLIGADAS}</Texto>
          </View>
          <Botao tipo="secundario" rotulo="Abrir configurações do Android" aoTocar={abrirConfiguracoes} style={estilos.botao} />
        </View>
      </View>
    );
  }
  if (estado === 'pergunta') {
    return (
      <View style={[estilos.respiro, estilos.pedido]}>
        <Texto variante="pequeno" style={estilos.frase}>Permita as notificações para ver o treino fora do app.</Texto>
        <Botao tipo="secundario" rotulo="Permitir notificações" carregando={pedindo} style={estilos.botao}
          aoTocar={() => { setPedindo(true); void pedir().catch(() => undefined).finally(() => setPedindo(false)); }} />
      </View>
    );
  }
  return null;
}

const estilos = StyleSheet.create({
  respiro: { paddingVertical: espaco(1.5) },
  aviso: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1.5), borderWidth: 1, borderRadius: 12, padding: espaco(1.5) },
  textoDoAviso: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1), flexGrow: 1, flexShrink: 1, flexBasis: 220, minWidth: 0 },
  // Centro da bolinha na altura da primeira linha do texto.
  ponto: { width: 7, height: 7, borderRadius: 4, marginTop: 8 },
  frase: { flexShrink: 1 },
  pedido: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1.5) },
  botao: { marginLeft: 'auto' },
});
