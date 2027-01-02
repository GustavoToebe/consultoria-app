import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Share2 } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { perfilPublicoDoProfissional, type PerfilPublico } from '../../api/profissionais';
import { codigoDaLoja, NAO_ENCONTRADA, ROTULO_TENTAR_DE_NOVO } from '../../dominio/loja';
import { linkDoProfissional } from '../../dominio/paginaDoProfissional';
import { CAMINHO_DA_BUSCA, falhaPublica } from '../../dominio/profissionais';
import { tituloDaPagina } from '../../dominio/telas';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_FAIXA_NORMAL, LARGURA_LEITURA_DO_ALUNO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Esqueleto } from '../../ui/Esqueleto';
import { LinksDosTermos } from '../../ui/LinksDosTermos';
import { LinkTexto } from '../../ui/LinkTexto';
import { Tela } from '../../ui/Tela';
import { BotaoPublico, TelaPublica } from '../../ui/TelaPublica';
import { useCarregar } from '../../ui/useCarregar';
import { useLinkDaPagina } from './linkDaPagina';
import { CapaPublica, ContatoDoPerfil, FotoPublicaDoProfissional, PerfilDoProfissional, useProdutosDoPerfil } from './PerfilDoProfissional';
import { QueroConversar } from './QueroConversar';

/** `position: sticky` existe no react-native-web (CSS), mas não no tipo do React Native (o mesmo da `LayoutDaInscricao`). */
const grudado = (lado: object) => (Platform.OS === 'web' ? { position: 'sticky', ...lado } : {}) as unknown as ViewStyle;

/** Colunas das seções pela janela (o que sobra ao lado do cartão de contato): cada uma com 560 a 900 px, sem faixa vazia no 21:9. */
const colunasDaJanela = (largura: number) => (largura >= 3000 ? 4 : largura >= 2300 ? 3 : largura >= 1600 ? 2 : 1);

/**
 * Página pública de um profissional (`/profissionais/<codigo>`), sem conta; quem está logado vê a mesma. Perfil retirado, inexistente, de
 * consultoria suspensa ou chave desligada dão o mesmo "Página não encontrada.". Nada fica guardado: retirar do ar vale na próxima visita.
 */
export default function TelaDoProfissional({ codigoDoEndereco }: { codigoDoEndereco?: string }) {
  const parametros = useLocalSearchParams<{ codigo?: string }>();
  // Em `/t/<nome>` o código vem de quem resolveu o nome (`TelaDoEndereco`).
  const bruto = codigoDoEndereco ?? parametros.codigo;
  // O mesmo formato do código da loja: malformado não chama a API.
  const codigo = codigoDaLoja(bruto);
  const pagina = useCarregar(codigo ? `profissional:${codigo}` : null, () => perfilPublicoDoProfissional(codigo ?? ''));
  const perfil = pagina.dadosDeOutraChave ? undefined : pagina.dados;

  const nome = perfil?.nome;
  useEffect(() => {
    if (Platform.OS === 'web') document.title = tituloDaPagina('/profissionais', nome);
  }, [nome]);

  if (!codigo || pagina.erro) {
    const falha = codigo ? falhaPublica(pagina.erro) : { ...NAO_ENCONTRADA, podeTentarDeNovo: false };
    return (
      <TelaPublica titulo={falha.titulo} subtitulo={falha.texto}>
        {falha.podeTentarDeNovo ? <BotaoPublico rotulo={ROTULO_TENTAR_DE_NOVO} aoTocar={pagina.recarregar} /> : null}
        <LinkTexto href={CAMINHO_DA_BUSCA} texto="Ver outros profissionais" />
        <LinksDosTermos />
      </TelaPublica>
    );
  }
  if (!perfil) return <Tela largura={LARGURA_LEITURA_DO_ALUNO}><Esqueleto texto="Carregando o perfil" /></Tela>;
  return <Pagina key={perfil.codigo} perfil={perfil} />;
}

function Pagina({ perfil }: { perfil: PerfilPublico }) {
  const { cores } = useTema();
  const { width } = useWindowDimensions();
  const margem = useSafeAreaInsets();
  const [conversando, setConversando] = useState(false);
  const produtos = useProdutosDoPerfil(perfil.codigoDaLoja);
  const { compartilhar } = useLinkDaPagina(perfil.codigo, perfil.nome, (c, origem) => linkDoProfissional(c, origem, perfil.endereco));
  const lado = width >= LARGURA_FAIXA_NORMAL;
  // Quem veio da busca volta a ela com os filtros; quem abriu o link direto não tem para onde voltar.
  const temVolta = router.canGoBack();

  const conteudo = (
    <PerfilDoProfissional perfil={perfil} produtos={produtos} largo={lado} colunas={colunasDaJanela(width)}
      foto={<FotoPublicaDoProfissional principal codigo={perfil.codigo} nome={perfil.nome} temFoto={perfil.temFoto} versao={perfil.fotoAtualizadaEm}
        style={lado ? estilos.fotoGrande : estilos.foto} />}
      capa={perfil.temCapa ? <CapaPublica codigo={perfil.codigo} versao={perfil.capaAtualizadaEm} larga={lado} /> : null}
      compartilhar={<Botao rotulo="Compartilhar" tipo="secundario" Icone={Share2} aoTocar={() => void compartilhar()} />} />
  );
  const conversar = () => setConversando(true);
  return (
    <View style={[estilos.raiz, { backgroundColor: cores.fundo }]}>
      <Tela largura={lado ? undefined : LARGURA_LEITURA_DO_ALUNO} bordas={lado ? ['top', 'bottom'] : ['top']}>
        <View style={estilos.pagina}>
          <Botao rotulo={temVolta ? 'Voltar' : 'Ver outros profissionais'} tipo="fantasma" Icone={ArrowLeft}
            aoTocar={() => (temVolta ? router.back() : router.navigate(CAMINHO_DA_BUSCA))} />
          {lado ? (
            <View style={estilos.colunas}>
              <View style={estilos.principal}>{conteudo}</View>
              <View style={[estilos.aoLado, grudado({ top: espaco(2) })]}><ContatoDoPerfil perfil={perfil} aoConversar={conversar} /></View>
            </View>
          ) : conteudo}
        </View>
        <LinksDosTermos />
      </Tela>
      {lado ? null : (
        <View testID="rodape-do-perfil" style={[estilos.rodape, grudado({ bottom: 0 }), {
          backgroundColor: cores.superficie, borderTopColor: cores.divisor, paddingBottom: espaco(1.5) + margem.bottom,
        }]}>
          <ContatoDoPerfil emLinha perfil={perfil} aoConversar={conversar} />
        </View>
      )}
      <QueroConversar aberto={conversando} aoFechar={() => setConversando(false)} perfil={perfil} />
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  pagina: { gap: espaco(1) },
  colunas: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(3) },
  principal: { flex: 1, minWidth: 0 },
  aoLado: { width: 344, flexShrink: 0 },
  foto: { width: 120, height: 120 },
  fotoGrande: { width: 168, height: 168 },
  rodape: { borderTopWidth: 1, paddingHorizontal: espaco(2), paddingTop: espaco(1.5) },
});
