import * as Clipboard from 'expo-clipboard';
import { Copy, ExternalLink, Mail, MessageSquareText } from 'lucide-react-native';
import { Linking, Platform, StyleSheet, View } from 'react-native';

import type { InscricaoDetalhe } from '../../api/inscricoesTipos';
import { dataHoraParaTela, SEM_DADO } from '../../dominio/formatos';
import { linkDoWhatsApp } from '../../dominio/inscricoes';
import { linkDoPerfilDoAluno, type MarcaDoBotao } from '../../dominio/redesSociais';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { abrirLinkExterno } from '../../ui/abrirLinkExterno';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { IconeBotao } from '../../ui/IconeBotao';
import { LinhaDeDado, ListaDeDados } from '../../ui/ListaDeDados';
import { QuadradoDaRede } from '../../ui/RedesSociais';
import { Texto } from '../../ui/Texto';

const WEB = Platform.OS === 'web';

/**
 * Contato da inscrição (15/12): uma linha por contato no molde do cartão "Redes sociais" da ficha (`RedesDaFicha`:
 * `LinhaDeDado` com o glifo e o valor, as ações à direita): WhatsApp com "Abrir" e "Copiar", e-mail com "Copiar" e
 * Instagram com "Abrir" e "Copiar". O valor fica numa linha só (o e-mail longo corta com reticências e vai inteiro na dica)
 * e "Responder com modelo" é a ação do cartão, embaixo. O app só prepara: abrir o WhatsApp não envia nada.
 * shortcut: sem a dica "Abrir o WhatsApp não envia nada: registre o contato numa nota." no "Abrir WhatsApp" até a prop
 * `dica` do `ui/IconeBotao` chegar à main (a Coordenação refaz as dicas); ligar aqui quando ela entrar. Nada disto vai a log.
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
      {dados.origemCadastro === 'MANUAL' ? (
        <Texto variante="pequeno">Cadastrado manualmente por {dados.criadaPorNome ?? SEM_DADO} em {dataHoraParaTela(dados.criadaEm)}.</Texto>
      ) : null}
      <ListaDeDados>
        <LinhaDeDado rotulo="WhatsApp" valor={dados.whatsapp} conteudo={<ValorDoContato marca="whatsapp" valor={dados.whatsapp} telefone />}
          acoes={(
            <View style={estilos.acoes}>
              <IconeBotao Icone={ExternalLink} moldura compacto rotulo="Abrir WhatsApp" aoTocar={abrirWhatsApp}
                desabilitado={!whatsapp} motivo="O número não tem DDD válido." />
              <IconeBotao Icone={Copy} moldura compacto rotulo="Copiar WhatsApp" aoTocar={() => copiar(dados.whatsapp, 'WhatsApp')} />
            </View>
          )} />
        <LinhaDeDado rotulo="E-mail" valor={dados.email} conteudo={dados.email ? <ValorDoContato marca="email" valor={dados.email} /> : undefined}
          acoes={dados.email ? (
            <View style={estilos.acoes}>
              <IconeBotao Icone={Copy} moldura compacto rotulo="Copiar e-mail" aoTocar={() => copiar(dados.email!, 'E-mail')} />
            </View>
          ) : undefined} />
        <LinhaDeDado rotulo="Instagram" valor={instagram} conteudo={instagram ? <ValorDoContato marca="instagram" valor={instagram} /> : undefined}
          acoes={instagram ? (
            <View style={estilos.acoes}>
              {linkDoInstagram ? <IconeBotao Icone={ExternalLink} moldura compacto rotulo="Abrir Instagram" aoTocar={abrirInstagram} /> : null}
              <IconeBotao Icone={Copy} moldura compacto rotulo="Copiar Instagram" aoTocar={() => copiar(instagram, 'Instagram')} />
            </View>
          ) : undefined} />
      </ListaDeDados>
      {podeAlterar ? (
        <View style={estilos.responder}>
          <Botao rotulo="Responder com modelo" Icone={MessageSquareText} tipo="acao" aoTocar={aoResponder} />
        </View>
      ) : null}
    </Cartao>
  );
}

/**
 * O glifo e o valor numa linha só: corta com reticências (nunca quebra no meio, como "gmail.co / m") e vai inteiro no
 * `title` da web. O telefone fica na fonte do app com algarismos tabulares (não na mono do `numerico`).
 */
function ValorDoContato({ marca, valor, telefone }: { marca: MarcaDoBotao | 'email'; valor: string; telefone?: boolean }) {
  const { cores } = useTema();
  // O react-native-web não repassa `title`: vai direto no elemento.
  const comTitulo = (el: View | null) => {
    if (WEB && el && 'setAttribute' in el && typeof el.setAttribute === 'function') el.setAttribute('title', valor);
  };
  return (
    <View style={estilos.valor}>
      {marca === 'email' ? (
        <View aria-hidden style={[estilos.quadrado, { borderColor: cores.bordaCampo, backgroundColor: cores.superficie2 }]}>
          <Mail size={16} color={cores.textoSuave} />
        </View>
      ) : <QuadradoDaRede marca={marca} pequeno />}
      <View ref={comTitulo} style={estilos.texto}>
        <Texto selectable numberOfLines={1} style={[estilos.textoDoValor, telefone ? estilos.telefone : null]}>{valor || SEM_DADO}</Texto>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  // O desenho compacto (32) no alvo de 44: -6 alinha a borda dele à das ações da ficha (`RedesDaFicha`).
  acoes: { flexDirection: 'row', alignItems: 'center', marginRight: -espaco(0.75) },
  valor: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minWidth: 0, maxWidth: '100%' },
  texto: { flexShrink: 1, minWidth: 0 },
  textoDoValor: { fontFamily: fontes.semi },
  telefone: { fontVariant: ['tabular-nums'] },
  // O mesmo quadrado do glifo da rede (`QuadradoDaRede pequeno`), neutro: o e-mail não tem cor de marca.
  quadrado: { width: 32, height: 32, borderRadius: 8, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  responder: { alignItems: 'flex-start' },
});
