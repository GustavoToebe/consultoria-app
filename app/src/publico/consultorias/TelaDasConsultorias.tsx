import { Store } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { lojasPublicas } from '../../api/rotas';
import type { LojaDoMarketplace, MarketplaceResposta } from '../../api/vitrineTipos';
import { plataformaDoApp } from '../../dominio/financeiro';
import { colunasPorLargura } from '../../dominio/grade';
import { ROTULO_TENTAR_DE_NOVO } from '../../dominio/loja';
import {
  contagemDaLista, estadoDaLista, juntarLojas, lojaDoMarketplaceParaMostrar, LOJAS_POR_PAGINA, proximaPaginaDaLista, ROTULO_CARREGAR_MAIS,
  TEXTO_DO_TOPO_DA_LISTA,
} from '../../dominio/marketplace';
import { NOME_DA_VITRINE_DE_CONSULTORIAS } from '../../dominio/produto';
import { espaco, LARGURA_EDITOR } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Carregando, MensagemErro, Vazio } from '../../ui/Estados';
import { Grade } from '../../ui/Grade';
import { LinksDosTermos } from '../../ui/LinksDosTermos';
import { Tela } from '../../ui/Tela';
import { BotaoPublico, LARGURA_PUBLICA, TelaPublica } from '../../ui/TelaPublica';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { CartaoDaConsultoria } from './CartaoDaConsultoria';

/** O que o "Carregar mais" trouxe depois da primeira página; `ultima` é a resposta que diz se há outra. */
interface Mais { lojas: LojaDoMarketplace[]; ultima: MarketplaceResposta | null; carregando: boolean; erro: unknown }
const NADA_A_MAIS: Mais = { lojas: [], ultima: null, carregando: false, erro: null };

/**
 * Vitrine de consultorias (`/consultorias`, F3 de `docs/planos/vitrine-e-loja.md`), sem conta: quem aceitou participar, com os
 * itens digitais que marcou. A API decide quem aparece (opt-in duplo, página ligada, não suspensa) e o preço; a compra continua
 * na página de cada uma. Chave desligada (503) = "Página não encontrada.", e até a resposta chegar a tela não diz o próprio nome.
 */
export default function TelaDasConsultorias() {
  const primeira = useCarregar('vitrine-de-consultorias', () => lojasPublicas(0, LOJAS_POR_PAGINA));
  const [mais, setMais] = useState(NADA_A_MAIS);
  const lojas = primeira.dados ? juntarLojas(primeira.dados.lojas, mais.lojas) : null;
  // 429: o cliente ainda não repassa o `Retry-After` ("…em instantes").
  const estado = estadoDaLista({ lojas, erro: primeira.erro ?? mais.erro, esperaSegundos: null });
  // Fora dos buscadores enquanto não há ninguém (23/12): o Google roda o JS e lê a meta. Sem `Disallow` no robots.txt, que o
  // impediria de ler. Nenhuma tela do app nem o site levam para cá.
  const semNinguem = estado.tipo === 'vazia' || estado.tipo === 'indisponivel';
  useEffect(() => {
    if (Platform.OS !== 'web' || !semNinguem) return;
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, [semNinguem]);

  if (estado.tipo === 'carregando') return <Tela largura={LARGURA_PUBLICA}><Carregando texto={estado.texto} /></Tela>;
  if (estado.tipo === 'vazia') {
    return (
      <TelaPublica titulo={NOME_DA_VITRINE_DE_CONSULTORIAS}>
        <Vazio Icone={Store} titulo={estado.titulo} texto={estado.texto} nivel={2} />
        <LinksDosTermos />
      </TelaPublica>
    );
  }
  if (estado.tipo !== 'pronta') {
    return (
      <TelaPublica titulo={estado.titulo} subtitulo={estado.texto}>
        {estado.tipo !== 'indisponivel' ? <BotaoPublico rotulo={ROTULO_TENTAR_DE_NOVO} aoTocar={primeira.recarregar} /> : null}
        <LinksDosTermos />
      </TelaPublica>
    );
  }

  const ultima = mais.ultima ?? primeira.dados;
  const proxima = ultima ? proximaPaginaDaLista({ ...ultima, carregadas: estado.lojas.length }) : null;
  const carregarMais = (pagina: number) => {
    setMais((m) => ({ ...m, carregando: true, erro: null }));
    lojasPublicas(pagina, LOJAS_POR_PAGINA).then(
      (r) => setMais((m) => ({ lojas: [...m.lojas, ...r.lojas], ultima: r, carregando: false, erro: null })),
      (erro: unknown) => setMais((m) => ({ ...m, carregando: false, erro })),
    );
  };
  const plataforma = plataformaDoApp(Platform.OS);
  const falha = estado.falhaAoCarregarMais;
  return (
    <TelaPublica titulo={NOME_DA_VITRINE_DE_CONSULTORIAS} subtitulo={TEXTO_DO_TOPO_DA_LISTA} largura={LARGURA_EDITOR}>
      <View role="list" aria-label="Consultorias">
        {/* Uma consultoria só ocupa a largura toda (os itens dela é que ganham colunas), sem meia tela vazia ao lado. */}
        <Grade gap={espaco(2)} colunas={(l) => Math.min(colunasPorLargura(l), estado.lojas.length)}>
          {estado.lojas.map((l) => <CartaoDaConsultoria key={l.codigo} loja={lojaDoMarketplaceParaMostrar(l, plataforma)} />)}
        </Grade>
      </View>
      {ultima && (proxima !== null || mais.ultima) ? (
        <View style={estilos.rodapeDaLista}>
          <Texto variante="suave" accessibilityLiveRegion="polite">{contagemDaLista(estado.lojas.length, ultima.total, proxima !== null)}</Texto>
          {falha ? <MensagemErro texto={`${falha.titulo}. ${falha.texto}`} /> : null}
          {proxima !== null ? (
            <Botao rotulo={falha ? ROTULO_TENTAR_DE_NOVO : ROTULO_CARREGAR_MAIS} tipo="secundario" carregando={mais.carregando}
              aoTocar={() => carregarMais(proxima)} style={estilos.noCentro} />
          ) : null}
        </View>
      ) : null}
      <LinksDosTermos />
    </TelaPublica>
  );
}

const estilos = StyleSheet.create({
  rodapeDaLista: { alignItems: 'center', gap: espaco(1.5) },
  noCentro: { alignSelf: 'center' },
});
