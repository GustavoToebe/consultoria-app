import { router, usePathname } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated';

import { dataParaTela } from '../dominio/formatos';
import { lembretePodeAbrir } from '../dominio/passeio';
import { espaco, LARGURA_FOLHA_LARGA, LARGURA_MENU_LATERAL } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Folha } from '../ui/Folha';
import { useSaidaGuardada } from '../ui/GuardaDeSaida';
import { useJanelaAberta } from '../ui/historicoDasFolhas';
import { LinhaDeAcoes } from '../ui/LinhaDeAcoes';
import { usePasseio } from '../ui/Passeio';
import { Selo } from '../ui/Selo';
import { Texto } from '../ui/Texto';
import { useMovimentoReduzido } from '../ui/useMovimentoReduzido';
import { CartaoDasOutras } from './CartaoDasOutras';
import { useNovidades } from './estadoDasNovidades';
import type { Novidade } from './leitura';
import { NavegacaoDaJanela } from './NavegacaoDaJanela';
import { AbrirNoApp, ChipDaArea, SeloDoTipo } from './PartesDaNovidade';
import { conteudoDaJanela, irPara, janelaDeveAbrir, ROTA_DAS_NAO_VISTAS } from './regras';
import { textoDosDestaques } from './regrasDaJanela';
import { VideoDaNovidade } from './VideoDaNovidade';

const PAGINA = '/treinador/novidades';

/**
 * Janela de entrada das Novidades ("O que há de novo"): os destaques ainda não vistos, um por vez, mais recente primeiro.
 * Abre uma vez por sessão do painel, só depois dos termos (está dentro da `GuardaDePapel`) e do passeio (a mesma regra do
 * lembrete: uma pergunta de cada vez), e nunca na própria página das Novidades. O conteúdo fica congelado ao abrir: marcar
 * como visto não muda a contagem no meio. Esc, ✕ e voltar valem "Lembrar amanhã".
 */
export function JanelaDeNovidades() {
  const { lista, estado, marcarVistas, adiar } = useNovidades();
  const { situacao } = usePasseio();
  const caminho = usePathname();
  const { confirmar } = useSaidaGuardada();
  const haJanela = useJanelaAberta();
  const { width } = useWindowDimensions();
  const reduzido = useMovimentoReduzido();
  const [jaAbriu, setJaAbriu] = useState(false);
  const [aberta, setAberta] = useState<{ destaques: Novidade[]; outras: number } | null>(null);
  const [indice, setIndice] = useState(0);

  // Ajuste de estado na renderização (o padrão do React para "abrir quando a condição passa a valer"), sem efeito.
  if (!jaAbriu && !haJanela && caminho !== PAGINA && lembretePodeAbrir(situacao) && janelaDeveAbrir(lista, estado)) {
    setJaAbriu(true);
    setAberta(conteudoDaJanela(lista, estado));
  }
  if (!aberta) return null;

  const total = aberta.destaques.length;
  const atual = aberta.destaques[irPara(indice, total)];
  const largo = width >= LARGURA_MENU_LATERAL;
  const fechar = () => setAberta(null);
  const lembrarAmanha = () => { adiar(); fechar(); };
  const entendi = () => { marcarVistas(aberta.destaques.map((n) => n.id)); fechar(); };
  const irParaPagina = (rota: typeof PAGINA | typeof ROTA_DAS_NAO_VISTAS) => { fechar(); confirmar(() => router.navigate(rota)); };

  // Trocar de novidade entra com um esmaecer curto (orienta que o conteúdo mudou); com movimento reduzido, troca seco.
  const item = (
    <Animated.View key={atual.id} entering={reduzido ? undefined : FadeIn.duration(160).reduceMotion(ReduceMotion.System)} style={estilos.item}>
      <View style={estilos.metadados}>
        <SeloDoTipo tipo={atual.tipo} />
        <ChipDaArea area={atual.area} />
        <Texto variante="suave" numerico>{dataParaTela(atual.data)}</Texto>
      </View>
      <Texto variante="titulo" nivel={3}>{atual.titulo}</Texto>
      <Texto>{atual.resumo}</Texto>
      {atual.video ? <VideoDaNovidade key={atual.id} url={atual.video} capitulos={atual.capitulos} titulo={atual.titulo} /> : null}
      <LinhaDeAcoes><AbrirNoApp novidade={atual} antes={() => { marcarVistas([atual.id]); fechar(); }} /></LinhaDeAcoes>
    </Animated.View>
  );

  return (
    <Folha visivel titulo="O que há de novo" aoFechar={lembrarAmanha} largura={LARGURA_FOLHA_LARGA}
      acaoNoTopo={<Selo texto={textoDosDestaques(total)} pilula />}
      rodape={
        // Dois grupos: "Lembrar amanhã" à esquerda no PC; no celular as filas viram coluna, com "Entendi" em cima.
        <LinhaDeAcoes alinhar="entre" style={estilos.rodape}>
          <Botao rotulo="Lembrar amanhã" tipo="fantasma" aoTocar={lembrarAmanha} />
          <LinhaDeAcoes alinhar="fim">
            <Botao rotulo="Ver todas as novidades" tipo="secundario" aoTocar={() => irParaPagina(PAGINA)} />
            <Botao rotulo="Entendi" rotuloAcessivel={total > 1 ? `Entendi, já vi as ${total} novidades` : 'Entendi, já vi esta novidade'} aoTocar={entendi} />
          </LinhaDeAcoes>
        </LinhaDeAcoes>
      }>
      <View style={estilos.conteudo}>
        {total > 1
          ? <NavegacaoDaJanela indice={irPara(indice, total)} total={total} aoMudar={(i) => setIndice(irPara(i, total))} largo={largo}>{item}</NavegacaoDaJanela>
          : item}
        {aberta.outras > 0 ? <CartaoDasOutras quantas={aberta.outras} aoTocar={() => irParaPagina(ROTA_DAS_NAO_VISTAS)} /> : null}
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  conteudo: { gap: espaco(3) },
  item: { gap: espaco(1.5) },
  metadados: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  rodape: { flexGrow: 1 },
});
