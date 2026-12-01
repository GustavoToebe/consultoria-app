import { Copy } from 'lucide-react-native';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { NAO_INFORMADO } from '../dominio/cadastroDoAluno';
import { NENHUMA_REDE, nomeDaLinhaDeRede, type LinhaDeRede } from '../dominio/redesNaFicha';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes } from '../tema/tokens';
import { abrirLinkExterno } from '../ui/abrirLinkExterno';
import { useAviso } from '../ui/Aviso';
import { IconeBotao } from '../ui/IconeBotao';
import { ICONE_DA_REDE } from '../ui/IconesDeRedes';
import { LinhaDeDado, ListaDeDados } from '../ui/ListaDeDados';
import { Texto } from '../ui/Texto';
import { copiarTexto } from './financeiro/comum';

const WEB = Platform.OS === 'web';

/**
 * Conteúdo do cartão "Redes sociais" da ficha (lote 01/12, item 12; linhas de `dominio/redesNaFicha`): uma `LinhaDeDado`
 * por rede, como o "Contato e endereço" logo acima. Rótulo = a rede; valor = o glifo e o identificador visível, tocável
 * (abre o perfil ou a conversa fora do app pelo `abrirLinkExterno`, sem token), cortado com reticências e inteiro no nome
 * acessível e no `title` da web; à direita, o "Copiar" do Telefone. Sem nenhuma, "Nenhuma rede informada" no tom do
 * "Não informado". Peça própria só porque a `LinhaDeDado` não tem valor tocável; nenhuma cor nem medida nova.
 */
export function RedesDaFicha({ linhas }: { linhas: LinhaDeRede[] }) {
  if (!linhas.length) return <Texto variante="suave">{NENHUMA_REDE}</Texto>;
  return (
    <ListaDeDados>
      {linhas.map((linha) => (
        <LinhaDeDado key={linha.marca} rotulo={linha.nome} valor={linha.identificador} vazio={NAO_INFORMADO}
          conteudo={<AbrirRede linha={linha} />} acoes={<View style={estilos.acoes}><CopiarRede linha={linha} /></View>} />
      ))}
    </ListaDeDados>
  );
}

/** O glifo da rede e o identificador sublinhado (o desenho do `LinkTexto`), num alvo de 44 de altura. */
function AbrirRede({ linha }: { linha: LinhaDeRede }) {
  const { cores } = useTema();
  const { avisar } = useAviso();
  const Icone = ICONE_DA_REDE[linha.marca];
  // O react-native-web não repassa `title`: vai direto no elemento (como a `dica` da `LinhaDeDado`).
  const comTitulo = (el: View | null) => {
    if (WEB && el && 'setAttribute' in el && typeof el.setAttribute === 'function') el.setAttribute('title', linha.identificador);
  };
  const falha = linha.marca === 'whatsapp' ? 'Não foi possível abrir o WhatsApp. Copie o telefone e chame pelo aplicativo.' : 'Não foi possível abrir o link. Tente de novo.';
  // Papel de botão, como a fileira antiga: no react-native-web um link sem `href` não responde ao Enter.
  return (
    <Pressable ref={comTitulo} accessibilityRole="button" accessibilityLabel={nomeDaLinhaDeRede(linha, WEB)} style={estilos.abrir}
      onPress={() => { void abrirLinkExterno(linha.url).then((ok) => { if (!ok) avisar(falha, 'perigo'); }); }}>
      <Icone size={16} color={cores.texto} />
      <Texto numberOfLines={1} numerico={linha.marca === 'whatsapp'} style={[estilos.identificador, { color: cores.texto }]}>{linha.identificador}</Texto>
    </Pressable>
  );
}

function CopiarRede({ linha }: { linha: LinhaDeRede }) {
  const { avisar } = useAviso();
  const copiar = () => {
    void copiarTexto(linha.copiar).then((ok) => avisar(ok ? `${linha.nome} copiado.` : 'Não foi possível copiar. Selecione e copie à mão.', ok ? 'sucesso' : 'perigo'));
  };
  return <IconeBotao Icone={Copy} moldura compacto rotulo={`Copiar ${linha.nome}`} aoTocar={copiar} />;
}

const estilos = StyleSheet.create({
  // O alvo de 44 entra 6 px no respiro da linha (como as ações da `ListaDeDados`): a linha fica com os 48 de sempre.
  abrir: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: ALVO_TOQUE, marginVertical: -espaco(0.75), alignSelf: 'flex-start', maxWidth: '100%' },
  identificador: { flexShrink: 1, fontFamily: fontes.semi, textDecorationLine: 'underline' },
  // O desenho compacto (32) no alvo de 44: -6 alinha a borda dele à do "Copiar telefone" do cartão de cima.
  acoes: { marginRight: -espaco(0.75) },
});
