import * as Clipboard from 'expo-clipboard';
import { Copy, MessageSquareText } from 'lucide-react-native';
import { Linking, StyleSheet, View } from 'react-native';

import type { InscricaoDetalhe } from '../../api/inscricoesTipos';
import { SEM_DADO } from '../../dominio/formatos';
import { linkDoWhatsApp } from '../../dominio/inscricoes';
import { linkDoPerfilDoAluno } from '../../dominio/redesSociais';
import { espaco } from '../../tema/tokens';
import { abrirLinkExterno } from '../../ui/abrirLinkExterno';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { IconeBotao } from '../../ui/IconeBotao';
import { ICONE_DA_REDE } from '../../ui/IconesDeRedes';
import { iconeWhatsApp } from '../../ui/IconeWhatsApp';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Texto } from '../../ui/Texto';

/**
 * Contato da inscrição: WhatsApp, e-mail e Instagram em grade (cada um com o seu "copiar") e, embaixo, as ações de
 * conversa. O app só prepara: abrir o WhatsApp não envia nada (o ⓘ ao lado do botão diz isso). Nada disto vai a log.
 */
export function ContatoDaInscricao({ dados, podeAlterar, aoResponder }: {
  dados: InscricaoDetalhe;
  podeAlterar: boolean;
  aoResponder: () => void;
}) {
  const { avisar } = useAviso();
  const whatsapp = linkDoWhatsApp(dados.whatsapp);
  // A API guarda só o usuário; o link é montado aqui e só abre https do Instagram (`abrirLinkExterno`, sem token).
  const linkDoInstagram = linkDoPerfilDoAluno('instagram', dados.instagram);
  const copiar = (texto: string, oque: string) => {
    Clipboard.setStringAsync(texto).then(
      () => avisar(`${oque} copiado.`, 'sucesso'),
      () => avisar('Não foi possível copiar. Selecione e copie à mão.', 'perigo'),
    );
  };
  const abrirWhatsApp = () => {
    if (!whatsapp) return;
    Linking.openURL(whatsapp).catch(() => avisar('Não foi possível abrir o WhatsApp neste aparelho.', 'perigo'));
  };
  const abrirInstagram = () => {
    void abrirLinkExterno(linkDoInstagram).then((ok) => { if (!ok) avisar('Não foi possível abrir o Instagram. Tente de novo.', 'perigo'); });
  };
  const instagram = dados.instagram ? `@${dados.instagram}` : null;
  return (
    <Cartao titulo="Contato" nivel={3}>
      <View style={estilos.grade}>
        <CampoDeContato rotulo="WhatsApp" valor={dados.whatsapp} aoCopiar={() => copiar(dados.whatsapp, 'WhatsApp')} />
        <CampoDeContato rotulo="E-mail" valor={dados.email} aoCopiar={() => dados.email && copiar(dados.email, 'E-mail')} />
        <CampoDeContato rotulo="Instagram" valor={instagram} aoCopiar={() => instagram && copiar(instagram, 'Instagram')} />
      </View>
      <LinhaDeAcoes>
        {podeAlterar ? <Botao rotulo="Responder com modelo" Icone={MessageSquareText} tipo="secundario" aoTocar={aoResponder} /> : null}
        <View style={estilos.comDica}>
          <Botao rotulo="Abrir WhatsApp" Icone={iconeWhatsApp(!!whatsapp)} tipo="secundario" aoTocar={abrirWhatsApp}
            desabilitado={!whatsapp} motivo="O número não tem DDD válido." />
          <DicaDeTexto rotulo="Sobre abrir o WhatsApp" texto="Abrir o WhatsApp não envia nada: registre o contato numa nota." />
        </View>
        {linkDoInstagram ? <Botao rotulo="Abrir Instagram" Icone={ICONE_DA_REDE.instagram} tipo="secundario" aoTocar={abrirInstagram} /> : null}
      </LinhaDeAcoes>
    </Cartao>
  );
}

/** Rótulo em cima e o valor embaixo (lidos juntos, "WhatsApp: …"), com o "copiar" ao lado do valor. Sem valor, "—" e sem botão. */
function CampoDeContato({ rotulo, valor, aoCopiar }: { rotulo: string; valor: string | null; aoCopiar: () => void }) {
  return (
    <View style={estilos.campo}>
      <View style={estilos.texto} accessibilityLabel={`${rotulo}: ${valor ?? SEM_DADO}`}>
        <Texto variante="rotulo">{rotulo}</Texto>
        <Texto selectable numerico={rotulo === 'WhatsApp'}>{valor ?? SEM_DADO}</Texto>
      </View>
      {valor ? <IconeBotao Icone={Copy} rotulo={`Copiar ${rotulo === 'E-mail' ? 'e-mail' : rotulo}`} aoTocar={aoCopiar} compacto /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  // Três colunas quando cabem (~200 px cada); abaixo, quebram e empilham.
  grade: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(3), rowGap: espaco(1.5) },
  campo: { flexGrow: 1, flexBasis: 200, minWidth: 0, flexDirection: 'row', alignItems: 'flex-end', gap: espaco(0.5) },
  texto: { flexShrink: 1, minWidth: 0, gap: 2 },
  comDica: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
});
