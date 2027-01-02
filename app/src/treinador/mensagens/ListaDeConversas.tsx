import { Eye, MessagesSquare, SearchX, X } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import type { ConversaResumo, FiltroDasConversas, SituacaoDaConexaoDoWhatsApp } from '../../api/tipos';
import { plural } from '../../dominio/formatos';
import { filtrosDasConversas, nomeDaConversa, nomeNoCirculo, previaDaConversa, quandoFoi, VAZIO_DO_FILTRO, VINCULOS } from '../../dominio/mensagens';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { ChipsDeUmaOpcao } from '../../ui/ChipsDeFiltro';
import { textoDoErro } from '../../ui/erros';
import { Carregando, MensagemErro, Vazio } from '../../ui/Estados';
import { FaixaDeChips } from '../../ui/FaixaDeChips';
import { IniciaisDePerfil } from '../../ui/FotoDePerfil';
import { IconeBotao } from '../../ui/IconeBotao';
import { RolagemComTopo } from '../../ui/RolagemComTopo';
import { Selo } from '../../ui/Selo';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { AntesDeConectar } from './AntesDeConectar';
import { ContadorDeNaoLidas } from './ContadorDeNaoLidas';
import type { useListaDeConversas } from './useListaDeConversas';

interface Props {
  lista: ReturnType<typeof useListaDeConversas>;
  filtro: FiltroDasConversas;
  aoFiltrar: (f: FiltroDasConversas) => void;
  busca: string;
  aoBuscar: (texto: string) => void;
  /** O termo que a lista mostra agora (a busca espera a pessoa parar de digitar). */
  termo: string;
  veInteressados: boolean;
  /** Quem responde é quem esconde: só ele tem o filtro Escondidas. */
  responde: boolean;
  /** A escondida que está voltando. */
  trazendo: string | null;
  aoTrazer: (c: ConversaResumo) => void;
  naoLidas: number;
  situacao: SituacaoDaConexaoDoWhatsApp | undefined;
  aberta: string | null;
  hoje: string;
  aoAbrir: (c: ConversaResumo) => void;
  /** Só para o Administrador: abre a conexão do número. */
  aoConectar?: () => void;
}

/** Busca, filtros e conversas, da mais recente para a mais antiga. */
export function ListaDeConversas({ lista, filtro, aoFiltrar, busca, aoBuscar, termo, veInteressados, responde, trazendo, aoTrazer, naoLidas, situacao, aberta, hoje, aoAbrir, aoConectar }: Props) {
  const { cores } = useTema();
  const { conversas } = lista;
  return (
    <View style={estilos.raiz}>
      <View style={[estilos.topo, { borderBottomColor: cores.divisor }]}>
        <Campo rotulo="Buscar nome ou telefone" rotuloOculto placeholder="Buscar nome ou telefone" valor={busca} aoMudar={aoBuscar} maxLength={100} autoComplete="off" autoCorrect={false}
          acao={busca ? <IconeBotao Icone={X} rotulo="Limpar busca" aoTocar={() => aoBuscar('')} /> : undefined} />
        {/* A busca olha todas as conversas, também as arquivadas: os filtros saem enquanto ela vale. */}
        {busca.trim() ? <Texto variante="pequeno">A busca inclui as conversas arquivadas.</Texto> : (
          <FaixaDeChips fundo={cores.superficie}>
            <ChipsDeUmaOpcao rotulo="Mostrar" rotuloVisivel={false} valor={filtro} aoMudar={aoFiltrar}
              opcoes={filtrosDasConversas(veInteressados, responde).map((o) => (o.valor === 'NAO_LIDAS' && naoLidas ? { ...o, contagem: naoLidas } : o))} />
          </FaixaDeChips>
        )}
      </View>
      <RolagemComTopo preencher contentContainerStyle={estilos.conteudo}>
        {!conversas ? (
          <View style={estilos.estado}>
            {lista.erro ? <MensagemErro texto={textoDoErro(lista.erro)} erro={lista.erro} tentarDeNovo={lista.recarregar} /> : <Carregando texto="Carregando as conversas" />}
          </View>
        ) : conversas.length === 0 ? (
          <View style={estilos.estado}>{lista.trocando ? <Carregando /> : <ListaVazia filtro={filtro} termo={termo} situacao={situacao} aoConectar={aoConectar} />}</View>
        ) : (
          <View role="list" aria-label="Conversas" aria-busy={lista.trocando} style={lista.trocando ? estilos.trocando : null}>
            {conversas.map((c) => (lista.escondidas
              ? <LinhaEscondida key={c.id} conversa={c} hoje={hoje} trazendo={trazendo === c.id} aoTrazer={() => aoTrazer(c)} />
              : <LinhaDaConversa key={c.id} conversa={c} aberta={c.id === aberta} hoje={hoje} aoAbrir={() => aoAbrir(c)} />))}
          </View>
        )}
        {lista.temMais && conversas?.length ? (
          <View style={estilos.mais}>
            {lista.erroDeMais ? <Texto variante="pequeno" cor={cores.perigo} role="alert">Não deu para carregar mais conversas.</Texto> : null}
            <Botao rotulo={lista.erroDeMais ? 'Tentar de novo' : 'Carregar mais'} rotuloAcessivel={lista.erroDeMais ? undefined : 'Carregar mais conversas'} tipo="secundario"
              carregando={lista.carregandoMais} aoTocar={lista.carregarMais} />
          </View>
        ) : null}
      </RolagemComTopo>
    </View>
  );
}

function ListaVazia({ filtro, termo, situacao, aoConectar }: { filtro: FiltroDasConversas; termo: string; situacao: SituacaoDaConexaoDoWhatsApp | undefined; aoConectar?: () => void }) {
  if (termo) return <Vazio Icone={SearchX} titulo="Nenhuma conversa encontrada" texto="Confira o nome ou busque só os últimos números do telefone." />;
  if (filtro === 'TODAS' && situacao === 'NAO_CONECTADA') return <AntesDeConectar aoConectar={aoConectar} />;
  return <Vazio Icone={MessagesSquare} {...VAZIO_DO_FILTRO[filtro]} />;
}

function LinhaDaConversa({ conversa: c, aberta, hoje, aoAbrir }: { conversa: ConversaResumo; aberta: boolean; hoje: string; aoAbrir: () => void }) {
  const { cores } = useTema();
  const nome = nomeDaConversa(c);
  const previa = previaDaConversa(c);
  const quando = quandoFoi(c.ultimaMensagemEm, hoje);
  const selo = c.arquivada ? 'Arquivada' : VINCULOS[c.vinculo];
  const naoLida = c.naoLidas > 0;
  return (
    <View role="listitem">
      <Pressable accessibilityRole="button" aria-current={aberta ? 'true' : undefined} onPress={aoAbrir}
        accessibilityLabel={[nome, naoLida ? plural(c.naoLidas, 'não lida', 'não lidas') : null, selo, previa, quando].filter(Boolean).join(', ')}
        style={(estado) => [estilos.linha, { borderBottomColor: cores.divisor, backgroundColor: aberta || sobre(estado) ? cores.sobre : cores.superficie }]}>
        {aberta ? <View aria-hidden style={[estilos.marca, { backgroundColor: cores.acao }]} /> : null}
        <IniciaisDePerfil nome={nomeNoCirculo(c)} tamanho={40} />
        <View style={estilos.textos}>
          <View style={estilos.par}>
            <Texto numberOfLines={1} style={[estilos.cresce, { fontFamily: naoLida ? fontes.semi : fontes.medio }]}>{nome}</Texto>
            <Texto variante="pequeno" numerico>{quando}</Texto>
          </View>
          <View style={estilos.par}>
            <Texto variante="suave" numberOfLines={1} cor={naoLida ? cores.texto : undefined} style={estilos.cresce}>{previa}</Texto>
            {naoLida ? <ContadorDeNaoLidas total={c.naoLidas} /> : <Selo texto={selo} />}
          </View>
        </View>
      </Pressable>
    </View>
  );
}

/** Escondida não abre (a API responde 404): a única ação é trazer de volta. */
function LinhaEscondida({ conversa: c, hoje, trazendo, aoTrazer }: { conversa: ConversaResumo; hoje: string; trazendo: boolean; aoTrazer: () => void }) {
  const { cores } = useTema();
  const nome = nomeDaConversa(c);
  return (
    <View role="listitem" style={[estilos.linha, { borderBottomColor: cores.divisor }]}>
      <IniciaisDePerfil nome={nomeNoCirculo(c)} tamanho={40} />
      <View style={estilos.textos}>
        <View style={estilos.par}>
          <Texto numberOfLines={1} style={[estilos.cresce, { fontFamily: fontes.medio }]}>{nome}</Texto>
          <Texto variante="pequeno" numerico>{quandoFoi(c.ultimaMensagemEm, hoje)}</Texto>
        </View>
        <Texto variante="suave" numberOfLines={1}>{previaDaConversa(c)}</Texto>
        <View style={estilos.trazer}>
          <Botao rotulo="Trazer de volta" rotuloAcessivel={`Trazer de volta ${nome}`} Icone={Eye} tipo="secundario" tamanho="pequeno" cheio={false} carregando={trazendo} aoTocar={aoTrazer} />
        </View>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  trazer: { flexDirection: 'row', paddingTop: espaco(0.5) },
  raiz: { flex: 1, minHeight: 0 },
  topo: { padding: espaco(1.5), gap: espaco(1), borderBottomWidth: 1 },
  conteudo: { flexGrow: 1 },
  estado: { flexGrow: 1, justifyContent: 'center', padding: espaco(2) },
  trocando: { opacity: 0.6 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), minHeight: 72, paddingHorizontal: espaco(1.5), paddingVertical: espaco(1.25), borderBottomWidth: 1 },
  marca: { position: 'absolute', left: 0, top: espaco(1), bottom: espaco(1), width: 3, borderRadius: 2 },
  textos: { flex: 1, minWidth: 0, gap: 2 },
  par: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: 22 },
  cresce: { flex: 1, minWidth: 0 },
  mais: { padding: espaco(2), gap: espaco(1), alignItems: 'center' },
});
