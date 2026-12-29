import { X } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { opcoesDoInicio, textoDaDuracao, minutosDaHora } from '../../dominio/agendaPresencial';
import { DIAS_DA_SEMANA, mudarTrecho, tirarTrecho, type ErroDoTrecho, type HorariosEmEdicao, type Trecho } from '../../dominio/reservaOnline';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { MensagemDeErro } from '../../ui/Campo';
import { IconeBotao } from '../../ui/IconeBotao';
import { Texto } from '../../ui/Texto';
import { CampoDeHora, type OpcaoDeHora } from '../agenda/CampoDeHora';

/**
 * Um horário do dia (início, fim e ✕): numa pílula na linha do computador, ou com os rótulos em cima e o erro embaixo na
 * tela do dia. Na pílula, a mensagem do erro fica com a linha do dia.
 */
export function TrechoDoDia({ dia, ordem, trecho, erro, horarios, editar, conferir, naPilula }: {
  dia: number;
  /** Posição no dia (0 = o primeiro), para o nome acessível. */
  ordem: number;
  trecho: Trecho;
  erro: ErroDoTrecho | undefined;
  horarios: HorariosEmEdicao;
  editar: (h: HorariosEmEdicao) => void;
  conferir: (ids: readonly string[]) => void;
  naPilula?: boolean;
}) {
  const { cores } = useTema();
  const { id, inicio, fim } = trecho;
  const sufixo = `${DIAS_DA_SEMANA[dia]}${horarios.semana[dia].trechos.length > 1 ? `, horário ${ordem + 1}` : ''}`;
  const de = minutosDaHora(inicio);
  const inicios: OpcaoDeHora[] = opcoesDoInicio(inicio).map((o) => ({ valor: o.valor, hora: o.valor }));
  const fins = de === null ? inicios : opcoesDoInicio(fim).flatMap((o) => {
    const minutos = (minutosDaHora(o.valor) ?? 0) - de;
    return minutos > 0 ? [{ valor: o.valor, hora: o.valor, detalhe: textoDaDuracao(minutos) }] : [];
  });
  const campo = (qual: 'inicio' | 'fim') => {
    const nome = qual === 'inicio' ? 'Início' : 'Fim';
    const mudar = (valor: string) => editar(mudarTrecho(horarios, dia, id, { [qual]: valor }));
    return (
      <CampoDeHora rotulo={`${nome}, ${sufixo}`} titulo={`${nome}, ${DIAS_DA_SEMANA[dia].toLowerCase()}`} texto={trecho[qual]} naPilula={naPilula}
        opcoes={qual === 'inicio' ? inicios : fins} atual={trecho[qual]} erro={erro?.campo === qual ? erro.mensagem : null}
        aoDigitar={mudar} aoEscolher={mudar}
        // Sair do início com o fim ainda vazio não é erro: a pessoa está no meio.
        aoSair={() => { if (qual === 'fim' || fim) conferir([id]); }} />
    );
  };
  const remover = <IconeBotao Icone={X} rotulo={`Remover horário, ${sufixo}`} compacto aoTocar={() => editar(tirarTrecho(horarios, dia, id))} />;
  if (naPilula) {
    return (
      <View role="group" aria-label={sufixo} style={[estilos.pilula, { borderColor: erro ? cores.perigo : cores.bordaCampo, backgroundColor: cores.campo }]}>
        {campo('inicio')}
        <Texto variante="suave">às</Texto>
        {campo('fim')}
        <View style={estilos.colado}>{remover}</View>
      </View>
    );
  }
  return (
    <View role="group" aria-label={sufixo} style={estilos.bloco}>
      <View style={estilos.linha}>
        <View style={estilos.comRotulo}><Texto variante="rotulo" cor={cores.texto} aria-hidden>Início</Texto>{campo('inicio')}</View>
        <View style={estilos.comRotulo}><Texto variante="rotulo" cor={cores.texto} aria-hidden>Fim</Texto>{campo('fim')}</View>
        {remover}
      </View>
      {erro ? <MensagemDeErro erro={erro.mensagem} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  pilula: { flexDirection: 'row', alignItems: 'center', minHeight: ALVO_TOQUE, borderWidth: 1, borderRadius: RAIO_CONTROLE, paddingLeft: espaco(0.5) },
  // O desenho do ✕ (32) é menor que o alvo (44): a folga do alvo entra no campo ao lado.
  colado: { marginLeft: -4 },
  bloco: { gap: espaco(0.5) },
  linha: { flexDirection: 'row', alignItems: 'flex-end', gap: espaco(1) },
  comRotulo: { gap: espaco(0.5), flexShrink: 1 },
});
