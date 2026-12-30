import { router } from 'expo-router';
import { ChevronRight, Copy, ExternalLink, TriangleAlert } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { SituacaoGoogleAgenda } from '../../api/tipos';
import { ENDERECO_DO_GOOGLE_AGENDA, situacaoNaAgenda } from '../../dominio/googleAgenda';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { abrirLinkExterno } from '../../ui/abrirLinkExterno';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { copiarOuFalhar } from '../../ui/copiarOuFalhar';
import { Alerta } from '../../ui/Estados';
import { propsDeLink } from '../../ui/propsDeLink';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';

/** O "G" do Google numa cor só, para o item sincronizado. Caminho do Simple Icons 16.38.1 (CC0), como em `ui/IconesDeRedes`. */
const G = 'M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z';

/** Decorativo: quem usa diz "Google Agenda" no texto ou no nome acessível. */
export function IconeDoGoogle({ size = 16, color }: { size?: number; color: string }) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden><Path d={G} fill={color} /></Svg>;
}

/** A página inicial do Google Agenda ou, com `endereco`, o evento. Em outra aba, sem token nem cookie nosso. */
export function AbrirNoGoogle({ rotulo = 'Abrir no Google Agenda', endereco = ENDERECO_DO_GOOGLE_AGENDA }: { rotulo?: string; endereco?: string }) {
  const { avisar } = useAviso();
  return <Botao rotulo={rotulo} tipo="secundario" Icone={ExternalLink}
    aoTocar={() => void abrirLinkExterno(endereco).then((ok) => { if (!ok) avisar('Não foi possível abrir o Google Agenda.', 'perigo'); })} />;
}

/**
 * A linha "Google Agenda" junto das agendas, na lateral e na folha "Agendas": a situação escrita (a cor só repete) e o toque que
 * abre a tela da conta. `aoAbrir` recebe a navegação, para quem está numa folha fechá-la antes. O e-mail da conta não aparece.
 */
export function GoogleAgendaNaLateral({ situacao, aoAbrir }: { situacao: SituacaoGoogleAgenda | undefined; aoAbrir: (navegar: () => void) => void }) {
  const { cores } = useTema();
  const estado = situacaoNaAgenda(situacao);
  const cor = estado?.tipo === 'sucesso' ? cores.sucesso : estado?.tipo === 'atencao' ? cores.atencao : cores.textoSuave;
  const href = '/treinador/google-agenda';
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={estado ? `Google Agenda: ${estado.texto}` : 'Google Agenda'}
      {...propsDeLink(href, () => aoAbrir(() => router.push(href)))}
      style={(e) => [estilos.linha, { borderColor: sobre(e) ? cores.bordaCampo : cores.borda, backgroundColor: cores.superficie2 }]}>
      <IconeDoGoogle color={cores.textoSuave} />
      <View style={estilos.textos}>
        <Texto style={estilos.nome}>Google Agenda</Texto>
        {estado ? <View style={estilos.estado}>
          {estado.tipo === 'atencao' ? <TriangleAlert size={14} color={cor} strokeWidth={2.25} aria-hidden /> : null}
          <Texto variante="pequeno" cor={cor} style={estilos.textos}>{estado.texto}</Texto>
        </View> : null}
      </View>
      <ChevronRight size={18} color={cores.textoSuave} aria-hidden />
    </Pressable>
  );
}

/** O que houve, o que fazer e o código curto do registro no servidor, com "Copiar código". */
export function AvisoComCodigo({ mensagem, oQueFazer, codigo }: { mensagem: string; oQueFazer?: string; codigo: string | null }) {
  const { avisar } = useAviso();
  const copiar = (c: string) => copiarOuFalhar(c).then(() => avisar('Código copiado.', 'sucesso'), () => avisar('Não foi possível copiar. Selecione e copie à mão.', 'perigo'));
  return (
    <Alerta tom="atencao" titulo={mensagem} texto={oQueFazer}>
      {codigo ? <View style={estilos.codigo}>
        <Texto numerico selectable>{`Código: ${codigo}`}</Texto>
        <Botao rotulo="Copiar código" tipo="secundario" tamanho="pequeno" Icone={Copy} aoTocar={() => void copiar(codigo)} />
      </View> : null}
    </Alerta>
  );
}

const estilos = StyleSheet.create({
  codigo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1.5) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), minHeight: ALVO_TOQUE, paddingHorizontal: espaco(1.5), paddingVertical: espaco(0.5), borderWidth: 1, borderRadius: RAIO_CONTROLE },
  textos: { flex: 1, minWidth: 0 },
  nome: { fontFamily: fontes.semi },
  estado: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
});
