import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { RespostaDaConversa } from '../api/automacoes';
import { MAXIMO_DA_MENSAGEM } from '../dominio/automacoes';
import { dataHoraParaTela } from '../dominio/formatos';
import { novoUid } from '../dominio/uid';
import { useTema } from '../tema/TemaProvider';
import { espaco, RAIO } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Campo } from '../ui/Campo';
import { textoDoErro } from '../ui/erros';
import { Texto } from '../ui/Texto';

/** As respostas de uma conversa das Automações (equipe e aluno veem a mesma). */
export function Respostas({ respostas, souAluno }: { respostas: RespostaDaConversa[]; souAluno: boolean }) {
  const { cores } = useTema();
  return respostas.map((r) => (
    <View key={r.id} style={[estilos.resposta, { borderColor: cores.borda, backgroundColor: cores.superficie2 }]}>
      <Texto variante="pequeno">{`${r.doAluno === souAluno ? 'Você' : r.doAluno ? 'Aluno' : 'Equipe'} · ${dataHoraParaTela(r.criadaEm)}`}</Texto>
      <Texto>{r.texto}</Texto>
    </View>
  ));
}

/** O id da resposta nasce aqui e só troca depois de enviar: tentar de novo não duplica. */
export function CaixaDeResposta({ rotulo, aoEnviar }: { rotulo: string; aoEnviar: (resposta: { id: string; texto: string }) => Promise<void> }) {
  const [texto, setTexto] = useState('');
  const [id, setId] = useState(novoUid);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const enviar = () => {
    if (enviando || !texto.trim()) return;
    setEnviando(true);
    setErro(null);
    aoEnviar({ id, texto: texto.trim() }).then(
      () => { setTexto(''); setId(novoUid()); setEnviando(false); },
      (e: unknown) => { setErro(textoDoErro(e)); setEnviando(false); },
    );
  };
  return (
    <View style={estilos.caixa}>
      <Campo rotulo={rotulo} valor={texto} aoMudar={setTexto} linhas={2} maxLength={MAXIMO_DA_MENSAGEM} erro={erro ?? undefined} />
      <Botao rotulo="Responder" tipo="secundario" carregando={enviando} desabilitado={!texto.trim()} motivo={!texto.trim() ? 'Escreva a resposta.' : undefined}
        aoTocar={enviar} style={estilos.botao} />
    </View>
  );
}

const estilos = StyleSheet.create({
  resposta: { borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5), gap: espaco(0.5) },
  caixa: { gap: espaco(1) },
  botao: { alignSelf: 'flex-start' },
});
