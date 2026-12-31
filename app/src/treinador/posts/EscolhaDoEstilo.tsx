import { Check, Type } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { usarEstiloEmTudo, type DocumentoDoPost, type EstiloDoPost } from '../../api/posts';
import { ALTURAS, LARGURA_DA_ARTE } from '../../dominio/arte';
import { comEstilo, ESTILOS_DO_POST, paginaParaMostrar, type MarcaDoPost } from '../../dominio/post';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { textoDoErro } from '../../ui/erros';
import { ItemDeLista } from '../../ui/ItemDeLista';
import { ListaComIcones } from '../../ui/ListaComIcones';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { GradeDeAmostras, OpcaoDeAmostra } from '../marca/GradeDeAmostras';
import { PreviaDaPagina } from './PreviaDaPagina';

/** A partir desta largura os seis cabem numa linha; abaixo (o celular), três por linha, sem rolar para o lado. */
const SEIS_EM_LINHA = 500;
/** O anel de seleção em volta da miniatura, dos dois lados. */
const ANEL = 8;
const MINIATURA = { minima: 48, maxima: 96, raio: 6 } as const;
const DA_GRADE = ESTILOS_DO_POST.filter((e) => e.valor !== 'TEXTO');
const POST_DE_TEXTO = ESTILOS_DO_POST.find((e) => e.valor === 'TEXTO')!;

/**
 * A página aberta desenhada em cada estilo; em branco, com um texto de exemplo. O "Post de texto" muda o que a página leva, e diz.
 * Trocar de estilo não gasta créditos; "Usar este estilo em tudo" guarda o padrão da consultoria.
 */
export function EscolhaDoEstilo({ documento, indice, marca, baixar, aoMudar }: {
  documento: DocumentoDoPost;
  indice: number;
  marca: MarcaDoPost;
  baixar: (imagemId: string) => Promise<Blob>;
  aoMudar: (mudanca: Partial<DocumentoDoPost>) => void;
}) {
  const { cores } = useTema();
  const [medida, setMedida] = useState(0);
  const { marca: daSessao, atualizarMarca } = useSessao();
  const { avisar } = useAviso();
  const [guardando, setGuardando] = useState(false);
  const porLinha = medida >= SEIS_EM_LINHA ? DA_GRADE.length : 3;
  const largura = Math.max(MINIATURA.minima, Math.min(MINIATURA.maxima, Math.floor((medida - (porLinha - 1) * espaco(0.5) - 1) / porLinha) - ANEL));
  const altura = Math.round((largura * ALTURAS.FEED) / LARGURA_DA_ARTE);
  const pagina = paginaParaMostrar(documento.paginas[indice]);
  const escolher = (estilo: EstiloDoPost) => { const { fonte } = comEstilo(documento, estilo, marca); aoMudar({ estilo, fonte }); };
  const amostra = (estilo: EstiloDoPost): ReactNode => medida === 0 ? null : (
    <View aria-hidden importantForAccessibility="no-hide-descendants" style={[estilos.amostra, { borderColor: cores.divisor }]}>
      <PreviaDaPagina documento={{ ...comEstilo(documento, estilo, marca), formato: 'FEED' }} pagina={pagina} marca={marca} largura={largura - 2} nome="Exemplo" baixar={baixar} />
    </View>
  );
  const deTexto = documento.estilo === POST_DE_TEXTO.valor;
  const nomeDoEstilo = ESTILOS_DO_POST.find((e) => e.valor === documento.estilo)?.rotulo;
  const usarEmTudo = async () => {
    setGuardando(true);
    try {
      await usarEstiloEmTudo(documento.estilo);
      if (daSessao) atualizarMarca({ ...daSessao, estiloDosPosts: documento.estilo });
      avisar(`Os próximos posts começam em ${nomeDoEstilo}.`, 'sucesso');
    } catch (e) {
      avisar(textoDoErro(e), 'perigo');
    } finally {
      setGuardando(false);
    }
  };
  return (
    <View style={estilos.bloco} onLayout={(e) => setMedida(e.nativeEvent.layout.width)}>
      <GradeDeAmostras rotulo="Estilo" rotuloVisivel minimo={MINIATURA.minima} maximo={DA_GRADE.length} colunas={porLinha}
        depois={(
          <Pressable accessibilityRole="radio" accessibilityState={{ checked: deTexto }} aria-checked={deTexto} accessibilityLabel={`${POST_DE_TEXTO.rotulo}. ${SOBRE_O_POST_DE_TEXTO}`}
            onPress={() => escolher(POST_DE_TEXTO.valor)}
            style={(estado) => [estilos.linha, { backgroundColor: deTexto ? cores.superficie3 : sobre(estado) ? cores.sobre : 'transparent', borderColor: deTexto ? cores.texto : cores.divisor }]}>
            <View style={{ width: largura, height: altura }}>{amostra(POST_DE_TEXTO.valor)}</View>
            <View aria-hidden style={estilos.textos}>
              <Texto style={{ fontFamily: deTexto ? fontes.semi : fontes.medio }}>{POST_DE_TEXTO.rotulo}</Texto>
              <Texto variante="suave">{SOBRE_O_POST_DE_TEXTO}</Texto>
            </View>
            {deTexto ? <Check aria-hidden size={20} color={cores.texto} strokeWidth={3} /> : null}
          </Pressable>
        )}>
        {DA_GRADE.map(({ valor, rotulo }) => (
          <OpcaoDeAmostra key={valor} nome={rotulo} selecionada={documento.estilo === valor} largura={largura} altura={altura} raio={MINIATURA.raio} aoEscolher={() => escolher(valor)}>
            {amostra(valor)}
          </OpcaoDeAmostra>
        ))}
      </GradeDeAmostras>
      {deTexto ? null : (marca.estiloDosPosts ?? 'MINIMALISTA') === documento.estilo ? (
        <ListaComIcones itens={[{ icone: Check, nome: `${nomeDoEstilo} é o estilo padrão`, texto: 'Os posts novos começam nele.' }]} />
      ) : (
        <ItemDeLista Icone={Check} titulo="Usar este estilo em tudo" detalhe="Os posts novos começam nele. Os já criados não mudam."
          desabilitado={guardando} aoTocar={() => void usarEmTudo()} direita={<View />} />
      )}
      <ListaComIcones itens={[{ icone: Type, nome: 'Trocar de estilo não gasta créditos', texto: 'As cores do post começam nas da sua marca.' }]} />
    </View>
  );
}

const SOBRE_O_POST_DE_TEXTO = 'Foto ou logo, nome e @ no alto, como uma nota. Sem a marca embaixo.';

const estilos = StyleSheet.create({
  bloco: { gap: espaco(2) },
  amostra: { width: '100%', height: '100%', borderWidth: 1, borderRadius: MINIATURA.raio, overflow: 'hidden' },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), padding: espaco(1), borderWidth: 1, borderRadius: RAIO_CONTROLE },
  textos: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
});
