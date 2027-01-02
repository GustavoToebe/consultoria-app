import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { AvaliacaoDaMensagem, MotivoDaAvaliacao } from '../../api/tipos';
import { COMENTARIO_MAXIMO_DA_AVALIACAO, MOTIVOS_DA_AVALIACAO } from '../../dominio/agente';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { CampoQueCresce } from '../../ui/CampoQueCresce';
import { ChipsDeUmaOpcao } from '../../ui/ChipsDeFiltro';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Texto } from '../../ui/Texto';
import { focarNaConversa, useAgente } from './agente';

/** "Ajudou" vai num toque; "Não ajudou" abre o motivo pronto e o comentário, os dois opcionais. */
export function AvaliacaoDaResposta({ mensagemId, ajudou }: { mensagemId: string; ajudou?: boolean }) {
  const { avaliar } = useAgente()!;
  const [aberto, setAberto] = useState(false);
  const [motivo, setMotivo] = useState<MotivoDaAvaliacao | ''>('');
  const [comentario, setComentario] = useState('');
  const [enviando, setEnviando] = useState(false);

  const enviar = async (avaliacao: AvaliacaoDaMensagem) => {
    if (enviando) return;
    setEnviando(true);
    const ok = await avaliar(mensagemId, avaliacao);
    setEnviando(false);
    // os botões dão lugar à frase: o foco volta à conversa
    if (ok) focarNaConversa();
  };

  if (ajudou !== undefined) return <View role="status"><Texto variante="pequeno">Avaliação enviada: {ajudou ? 'ajudou' : 'não ajudou'}.</Texto></View>;
  if (!aberto) {
    return (
      <LinhaDeAcoes>
        <Botao rotulo="Ajudou" tipo="fantasma" tamanho="pequeno" cheio={false} desabilitado={enviando} aoTocar={() => void enviar({ ajudou: true })} />
        <Botao rotulo="Não ajudou" tipo="fantasma" tamanho="pequeno" cheio={false} desabilitado={enviando} aoTocar={() => setAberto(true)} />
      </LinhaDeAcoes>
    );
  }
  return (
    <View role="group" aria-label="Por que não ajudou" style={estilos.motivo}>
      <ChipsDeUmaOpcao<MotivoDaAvaliacao | ''> rotulo="O que houve? (opcional)" opcoes={MOTIVOS_DA_AVALIACAO} valor={motivo} todos="" aoMudar={setMotivo} />
      <CampoQueCresce rotulo="Comentário (opcional)" valor={comentario} aoMudar={setComentario} linhas={2} maximoDeLinhas={4} maxLength={COMENTARIO_MAXIMO_DA_AVALIACAO}
        ajuda="Não escreva dados de aluno." />
      <LinhaDeAcoes>
        <Botao rotulo="Enviar avaliação" tamanho="pequeno" cheio={false} carregando={enviando}
          aoTocar={() => void enviar({ ajudou: false, motivo: motivo || undefined, comentario: comentario.trim() || undefined })} />
        <Botao rotulo="Cancelar" tipo="fantasma" tamanho="pequeno" cheio={false} desabilitado={enviando} aoTocar={() => setAberto(false)} />
      </LinhaDeAcoes>
    </View>
  );
}

const estilos = StyleSheet.create({ motivo: { gap: espaco(1.5) } });
