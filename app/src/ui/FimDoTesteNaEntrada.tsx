import { Redirect } from 'expo-router';
import { Dumbbell, LogIn, ShieldCheck } from 'lucide-react-native';
import { useEffect, useRef } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import type { Marca } from '../api/tipos';
import { linkParaFalarComOTreinador } from '../dominio/contatoDaConsultoria';
import { MENSAGEM_DO_ALUNO_PAUSADO, TEXTOS_DO_FIM_NA_ENTRADA } from '../dominio/testeEncerrado';
import { useSessao } from '../sessao/SessaoProvider';
import { espaco } from '../tema/tokens';
import { useAviso } from './Aviso';
import { Botao } from './Botao';
import { Cartao } from './Cartao';
import { IconeWhatsApp } from './IconeWhatsApp';
import { LinksDosTermos } from './LinksDosTermos';
import { comIcones, ListaComIcones } from './ListaComIcones';
import { TelaPublica } from './TelaPublica';

/**
 * O teste da consultoria acabou e quem tentou entrar não é quem assina (`bloqueioDoTeste`): no lugar do formulário de entrar ou de
 * aceitar o convite. A equipe lê que o teste acabou e fala com o administrador; o aluno lê só que o acesso está pausado e, com o
 * WhatsApp da consultoria (só vem na entrada com a credencial conferida), fala com o treinador. Quem diz se é aluno é a conta,
 * não a entrada usada. Quem tem `CONTA_LER` entra e vê a `TelaTesteEncerrado`, com os planos. Sem enfeites de fim de ano.
 */
export function FimDoTesteNaEntrada({ aluno, whatsappDoTreinador, marca, aoVoltar }: {
  aluno: boolean;
  whatsappDoTreinador: string | null;
  /** A da consultoria, quando a tela já a conhece (convites). */
  marca?: Marca | null;
  aoVoltar: () => void;
}) {
  const { situacao } = useSessao();
  const { avisar } = useAviso();
  const titulo = useRef<View>(null);
  // O formulário sumiu sem trocar de página: o foco do teclado e do leitor de tela vai para o título.
  useEffect(() => titulo.current?.focus?.(), []);
  if (situacao === 'autenticado') return <Redirect href="/" />;
  const textos = aluno ? TEXTOS_DO_FIM_NA_ENTRADA.aluno : TEXTOS_DO_FIM_NA_ENTRADA.equipe;
  const conversa = aluno ? linkParaFalarComOTreinador(whatsappDoTreinador, MENSAGEM_DO_ALUNO_PAUSADO) : null;
  return (
    <TelaPublica semFesta refDoTitulo={titulo} marca={marca} titulo={textos.titulo} subtitulo={textos.subtitulo}>
      <Cartao>
        <ListaComIcones compacta itens={comIcones(textos.itens, [aluno ? Dumbbell : ShieldCheck, LogIn])} />
        <View style={estilos.acoes}>
          {conversa ? (
            <Botao rotulo="Falar com o treinador" rotuloAcessivel="Falar com o treinador pelo WhatsApp" Icone={IconeWhatsApp} tipo="primario" cheio
              aoTocar={() => void Linking.openURL(conversa).catch(() => avisar('Não foi possível abrir o WhatsApp.', 'perigo'))} />
          ) : null}
          <Botao rotulo="Entrar com outra conta" tipo="secundario" cheio aoTocar={aoVoltar} />
        </View>
      </Cartao>
      <LinksDosTermos />
    </TelaPublica>
  );
}

const estilos = StyleSheet.create({
  acoes: { gap: espaco(1.5) },
});
