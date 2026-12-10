import * as Clipboard from 'expo-clipboard';
import { Copy } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import {
  linkDoWhatsAppDaAnamnese, mensagemDaAnamneseNoWhatsApp, MOTIVO_SEM_TELEFONE_DA_ANAMNESE, ROTULO_COPIAR_LINK,
  ROTULO_ENVIAR_NO_WHATSAPP,
} from '../../dominio/anamnese';
import { primeiroNome } from '../../dominio/inscricoes';
import { montarLinkWaMe, renderizarTags } from '../../dominio/tagsDeLayout';
import { useLayoutsAtivos } from '../layouts/useLayoutsAtivos';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { iconeWhatsApp } from '../../ui/IconeWhatsApp';
import { Texto } from '../../ui/Texto';

/** Contato do aluno para a mensagem do WhatsApp; `undefined` = ainda carregando. */
export type ContatoDoAluno = { nome: string; telefone?: string | null } | undefined;

/** Copia o link; devolve se deu certo (o navegador pode recusar a área de transferência depois de uma espera). */
export const copiarLink = (link: string): Promise<boolean> => Clipboard.setStringAsync(link).then((ok) => ok !== false, () => false);

/**
 * O link de uso único da anamnese, só no estado da folha que o mostra (fechou, sumiu; nada no aparelho nem em log): o endereço
 * para selecionar, "Copiar link" e "Enviar no WhatsApp" (`wa.me/55...` com a mensagem pronta, fora do app). Os dois botões são
 * toques novos da pessoa, então o navegador não barra a área de transferência nem a janela do WhatsApp. Sem telefone no
 * cadastro, o WhatsApp fica desabilitado com o motivo e o link continua copiável.
 */
export function PainelDoLink({ link, contato, consultoria, copiado = null }: {
  link: string; contato: ContatoDoAluno; consultoria: string | null | undefined; copiado?: boolean | null;
}) {
  const { cores } = useTema();
  const { avisar } = useAviso();
  const { padrao: layoutAnamnese, carregando = false } = useLayoutsAtivos('ANAMNESE', 'WHATSAPP');
  // O resultado da cópia fica na folha, embaixo dos botões: o aviso flutuante cairia por cima deles (fica logo acima do rodapé da folha).
  const [copia, setCopia] = useState<boolean | null>(copiado);
  const doLayout = layoutAnamnese
    ? renderizarTags(layoutAnamnese.conteudo, {
        '#PESSOA.PRIMEIRO_NOME#': primeiroNome(contato?.nome),
        '#PESSOA.NOME#': contato?.nome ?? '',
        '#CONSULTORIA.NOME#': consultoria ?? '',
        '#LINK.ANAMNESE#': link,
      })
    : null;
  // Layout sem a tag do link: o link vai no fim, senão o aluno não teria como responder.
  const mensagem = doLayout === null ? mensagemDaAnamneseNoWhatsApp({ nome: contato?.nome, consultoria, link })
    : doLayout.includes(link) ? doLayout : `${doLayout}\n\n${link}`;
  // Enquanto o layout carrega não há link: a mensagem fixa só vale quando a consultoria não tem layout.
  const whatsapp = contato && !carregando
    ? (montarLinkWaMe(contato.telefone, mensagem) ?? linkDoWhatsAppDaAnamnese(contato.telefone, mensagem, link))
    : null;
  const copiar = () => {
    void copiarLink(link).then(setCopia);
  };
  const abrirWhatsApp = () => {
    if (whatsapp) Linking.openURL(whatsapp).catch(() => avisar('Não foi possível abrir o WhatsApp.', 'perigo'));
  };
  return (
    <View style={estilos.corpo}>
      <View style={[estilos.link, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
        <Texto variante="pequeno">Link da anamnese</Texto>
        <Texto selectable style={estilos.url}>{link}</Texto>
        <Texto variante="pequeno">Vale uma vez, sem login. Deixa de valer quando o aluno responder, se você gerar outro ou dispensar a anamnese.</Texto>
      </View>
      <View style={estilos.acoes}>
        <Botao rotulo={ROTULO_COPIAR_LINK} tipo="secundario" Icone={Copy} aoTocar={copiar} />
        <Botao rotulo={ROTULO_ENVIAR_NO_WHATSAPP} rotuloAcessivel={`${ROTULO_ENVIAR_NO_WHATSAPP}: abrir o WhatsApp com o link`} tipo="acao"
          Icone={iconeWhatsApp(!!whatsapp)} desabilitado={!whatsapp} motivo={!contato ? 'Carregando o telefone do aluno.' : carregando ? 'Carregando a mensagem…' : MOTIVO_SEM_TELEFONE_DA_ANAMNESE}
          aoTocar={abrirWhatsApp} />
      </View>
      {copia === null ? null : (
        <Texto variante="pequeno" cor={copia ? undefined : cores.perigo} accessibilityLiveRegion="polite">
          {copia ? 'Link copiado.' : 'Não foi possível copiar. Selecione o link e copie à mão.'}
        </Texto>
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(1.5) },
  link: { borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5), gap: espaco(0.5) },
  url: { fontSize: 14 },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
});
