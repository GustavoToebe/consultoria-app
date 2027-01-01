import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Share2 } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { paginaDaConsultoria, queroConversarComAConsultoria, type PaginaDaConsultoria } from '../../api/paginaDaConsultoria';
import { codigoDaLoja, NAO_ENCONTRADA, ROTULO_TENTAR_DE_NOVO } from '../../dominio/loja';
import { CAMINHO_DAS_CONSULTORIAS, linkDaConsultoria } from '../../dominio/paginaDaConsultoria';
import { falhaPublica } from '../../dominio/profissionais';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_FAIXA_NORMAL, LARGURA_LEITURA_DO_ALUNO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Esqueleto } from '../../ui/Esqueleto';
import { LinksDosTermos } from '../../ui/LinksDosTermos';
import { LinkTexto } from '../../ui/LinkTexto';
import { Tela } from '../../ui/Tela';
import { BotaoPublico, TelaPublica } from '../../ui/TelaPublica';
import { useCarregar } from '../../ui/useCarregar';
import { useLinkDaPagina } from '../profissionais/linkDaPagina';
import { ContatoDoPerfil } from '../profissionais/PerfilDoProfissional';
import { QueroConversar } from '../profissionais/QueroConversar';
import { PaginaPublicaDaConsultoria } from './PaginaDaConsultoria';

/** `position: sticky` existe no react-native-web (CSS), mas não no tipo do React Native. */
const grudado = (lado: object) => (Platform.OS === 'web' ? { position: 'sticky', ...lado } : {}) as unknown as ViewStyle;

/**
 * Página pública de uma consultoria (`/consultorias/<codigo>`), sem conta. Mesma casca da página do profissional: contato ao lado no
 * computador e no rodapé no celular. Página retirada, inexistente ou com a chave desligada dão o mesmo "Página não encontrada.".
 */
export default function TelaDaConsultoria() {
  const { codigo: bruto } = useLocalSearchParams<{ codigo?: string }>();
  const codigo = codigoDaLoja(bruto);
  const carga = useCarregar(codigo ? `consultoria:${codigo}` : null, () => paginaDaConsultoria(codigo ?? ''));
  const pagina = carga.dadosDeOutraChave ? undefined : carga.dados;

  const nome = pagina?.marca.nome;
  useEffect(() => {
    if (Platform.OS === 'web') document.title = nome ? `Consultoria · ${nome}` : 'Consultoria';
  }, [nome]);

  if (!codigo || carga.erro) {
    const falha = codigo ? falhaPublica(carga.erro) : { ...NAO_ENCONTRADA, podeTentarDeNovo: false };
    return (
      <TelaPublica titulo={falha.titulo} subtitulo={falha.texto}>
        {falha.podeTentarDeNovo ? <BotaoPublico rotulo={ROTULO_TENTAR_DE_NOVO} aoTocar={carga.recarregar} /> : null}
        <LinkTexto href={CAMINHO_DAS_CONSULTORIAS} texto="Ver outras consultorias" />
        <LinksDosTermos />
      </TelaPublica>
    );
  }
  if (!pagina) return <Tela largura={LARGURA_LEITURA_DO_ALUNO}><Esqueleto texto="Carregando a página" /></Tela>;
  return <Pagina key={pagina.codigo} pagina={pagina} />;
}

function Pagina({ pagina }: { pagina: PaginaDaConsultoria }) {
  const { cores } = useTema();
  const { width } = useWindowDimensions();
  const margem = useSafeAreaInsets();
  const [conversando, setConversando] = useState(false);
  const { compartilhar } = useLinkDaPagina(pagina.codigo, pagina.marca.nome, linkDaConsultoria);
  const lado = width >= LARGURA_FAIXA_NORMAL;
  // Quem veio da busca volta a ela com a aba e os filtros; quem abriu o link direto não tem para onde voltar.
  const temVolta = router.canGoBack();
  const conversar = () => setConversando(true);

  const conteudo = (
    <PaginaPublicaDaConsultoria pagina={pagina} largo={lado}
      compartilhar={<Botao rotulo="Compartilhar" tipo="secundario" Icone={Share2} aoTocar={() => void compartilhar()} />} />
  );
  return (
    <View style={[estilos.raiz, { backgroundColor: cores.fundo }]}>
      <Tela largura={lado ? undefined : LARGURA_LEITURA_DO_ALUNO} bordas={lado ? ['top', 'bottom'] : ['top']}>
        <View style={estilos.pagina}>
          <Botao rotulo={temVolta ? 'Voltar' : 'Ver outras consultorias'} tipo="fantasma" Icone={ArrowLeft}
            aoTocar={() => (temVolta ? router.back() : router.navigate(CAMINHO_DAS_CONSULTORIAS))} />
          {lado ? (
            <View style={estilos.colunas}>
              <View style={estilos.principal}>{conteudo}</View>
              <View style={[estilos.aoLado, grudado({ top: espaco(2) })]}><ContatoDoPerfil perfil={pagina} aoConversar={conversar} /></View>
            </View>
          ) : conteudo}
        </View>
        <LinksDosTermos />
      </Tela>
      {lado ? null : (
        <View testID="rodape-da-consultoria" style={[estilos.rodape, grudado({ bottom: 0 }), {
          backgroundColor: cores.superficie, borderTopColor: cores.divisor, paddingBottom: espaco(1.5) + margem.bottom,
        }]}>
          <ContatoDoPerfil emLinha perfil={pagina} aoConversar={conversar} />
        </View>
      )}
      <QueroConversar aberto={conversando} aoFechar={() => setConversando(false)} enviar={queroConversarComAConsultoria}
        perfil={{ codigo: pagina.codigo, nome: pagina.marca.nome, marca: pagina.marca, textoConsentimento: pagina.textoConsentimento }} />
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  pagina: { gap: espaco(1) },
  colunas: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(3) },
  principal: { flex: 1, minWidth: 0 },
  aoLado: { width: 344, flexShrink: 0 },
  rodape: { borderTopWidth: 1, paddingHorizontal: espaco(2), paddingTop: espaco(1.5) },
});
