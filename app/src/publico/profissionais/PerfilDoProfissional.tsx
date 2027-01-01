import { router } from 'expo-router';
import { Image } from 'expo-image';
import {
  BadgeCheck, CalendarDays, ChevronRight, CircleCheck, ClipboardCheck, Dumbbell, MapPin, MessageCircle, Smartphone, TrendingUp, UserRound,
  UsersRound, Utensils, Video, type LucideIcon,
} from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { urlDaApi } from '../../api/cliente';
import { caminhoDaCapaDoProfissional, caminhoDaFotoDoProfissional, type IconeDaOferta, type PerfilPublico } from '../../api/profissionais';
import { lojaPublica } from '../../api/rotas';
import type { ItemDaLojaPublica } from '../../api/vitrineTipos';
import { plataformaDoApp } from '../../dominio/financeiro';
import { itemDaLojaParaMostrar, linkDaLoja } from '../../dominio/loja';
import { coresDaMarcaNaPagina, planoEmPartes, precoNoCartao, secoesDoPerfil, type SecaoDoPerfil } from '../../dominio/paginaDoProfissional';
import { cidadeDoPerfil, listaDeEspecialidades, seloDoRegistro } from '../../dominio/profissionais';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, LARGURA_TEXTO_CORRIDO, RAIO, RAIO_CONTROLE } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { ColunasLivres } from '../../ui/ColunasLivres';
import { LogoDaConsultoria } from '../../ui/EntrarComo';
import { Grade } from '../../ui/Grade';
import { ListaComIcones } from '../../ui/ListaComIcones';
import { propsDeLink } from '../../ui/propsDeLink';
import { Selo } from '../../ui/Selo';
import { sobre } from '../../ui/sobre';
import { BotaoPublico } from '../../ui/TelaPublica';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { CartaoDaLoja } from '../loja/CartaoDaLoja';

const plataforma = plataformaDoApp(Platform.OS);

const DESENHO_DA_OFERTA: Record<IconeDaOferta, LucideIcon> = {
  TREINO: Dumbbell, DIETA: Utensils, ACOMPANHAMENTO: ClipboardCheck, CONVERSA: MessageCircle, VIDEO: Video, AGENDA: CalendarDays,
  EVOLUCAO: TrendingUp, APLICATIVO: Smartphone, OUTRO: CircleCheck,
};

/** Itens da loja que aparecem antes de "Mostrar todos": a página é do profissional, não da loja. */
const PRODUTOS_NO_COMECO = 4;
/** Produtos lado a lado quando cabem 300 px para cada um. */
const colunasDosProdutos = (largura: number) => Math.min(PRODUTOS_NO_COMECO, Math.max(1, Math.floor((largura + espaco(3)) / (300 + espaco(3)))));

/**
 * Foto pública, sem token (`urlDaApi`), reduzida pela API; sem foto, ou se ela não carregar, o quadro neutro com o ícone. `principal`
 * (a do topo do perfil) baixa antes do resto; as da busca, só ao chegar perto da tela.
 */
export function FotoPublicaDoProfissional({ codigo, nome, temFoto, versao, style, principal }: {
  codigo: string; nome: string; temFoto: boolean; versao: string | null; style: StyleProp<ViewStyle>; principal?: boolean;
}) {
  const { cores } = useTema();
  const [falhou, setFalhou] = useState(false);
  return (
    <View style={[estilos.foto, { backgroundColor: cores.superficie2 }, style]}>
      {falhou || !temFoto ? (
        <UserRound size={40} color={cores.textoSuave} strokeWidth={1.75} aria-hidden />
      ) : (
        <Image source={{ uri: urlDaApi(caminhoDaFotoDoProfissional(codigo, versao, 480)) }} style={StyleSheet.absoluteFill}
          loading={principal ? 'eager' : 'lazy'} priority={principal ? 'high' : 'normal'} contentFit="cover" accessibilityLabel={`Foto de ${nome}`}
          onError={() => setFalhou(true)} />
      )}
    </View>
  );
}

/** Capa enviada, decorativa; se não carregar, fica a cor da consultoria que está atrás dela. */
export function CapaPublica({ codigo, versao, larga }: { codigo: string; versao: string | null; larga: boolean }) {
  const [falhou, setFalhou] = useState(false);
  if (falhou) return null;
  return (
    <Image source={{ uri: urlDaApi(caminhoDaCapaDoProfissional(codigo, versao, larga ? 1200 : 800)) }} style={StyleSheet.absoluteFill}
      priority="high" contentFit="cover" onError={() => setFalhou(true)} />
  );
}

/** Os itens públicos da loja, pedidos só com o perfil já na tela. Loja desligada ou que falhou = seção ausente, sem erro. */
export function useProdutosDoPerfil(codigoDaLoja: string | null | undefined): ItemDaLojaPublica[] {
  const loja = useCarregar(codigoDaLoja ? `loja-publica:${codigoDaLoja}` : null, () => lojaPublica(codigoDaLoja ?? ''));
  return codigoDaLoja && !loja.dadosDeOutraChave ? loja.dados?.itens ?? [] : [];
}

/** Preço e "Quero conversar", na cor da consultoria: rodapé fixo no celular (`emLinha`) e cartão ao lado no computador. */
export function ContatoDoPerfil({ perfil, aoConversar, emLinha }: { perfil: Pick<PerfilPublico, 'precoMensalCentavos' | 'marca'>; aoConversar: () => void; emLinha?: boolean }) {
  const { cores } = useTema();
  const preco = precoNoCartao(perfil.precoMensalCentavos, plataforma);
  const botao = <BotaoPublico rotulo="Quero conversar" cor={coresDaMarcaNaPagina(perfil.marca.corPrimaria, cores).botao.fundo} aoTocar={aoConversar} />;
  if (emLinha) {
    return (
      <View style={estilos.contatoEmLinha}>
        {preco ? <Texto variante="rotulo" cor={cores.texto} style={estilos.precoEmLinha}>{preco}</Texto> : null}
        <View style={estilos.botaoEmLinha}>{botao}</View>
      </View>
    );
  }
  return (
    <Cartao>
      {preco ? <Texto variante="bloco">{preco}</Texto> : null}
      {botao}
      <Texto variante="pequeno">Seu contato só é enviado com a sua autorização.</Texto>
    </Cartao>
  );
}

/**
 * O que a página mostra do profissional, na página pública e na prévia do editor (`previa`: títulos um nível abaixo e links sem ação).
 * `foto` e `capa` vêm de fora porque o endereço público só existe com o perfil no ar: a prévia baixa as próprias pela rota da equipe.
 * O preço e o que se vende seguem a regra das lojas (D6). `largo`: o nome ao lado da foto. `colunas`: as seções em colunas independentes,
 * com os produtos numa faixa própria (chegam depois e não mexem nas outras colunas).
 */
export function PerfilDoProfissional({ perfil, produtos, foto, capa, largo, colunas = 1, compartilhar, previa }: {
  perfil: PerfilPublico;
  produtos: ItemDaLojaPublica[];
  foto: ReactNode;
  capa: ReactNode;
  largo?: boolean;
  colunas?: number;
  compartilhar?: ReactNode;
  previa?: boolean;
}) {
  const nivel = previa ? 3 : 2;
  const [todos, setTodos] = useState(false);
  const especialidades = listaDeEspecialidades(perfil.especialidades);
  const linhas = (t: string | null) => Math.ceil((t?.length ?? 0) / 60);
  const mostrados = todos ? produtos : produtos.slice(0, PRODUTOS_NO_COMECO);

  // `peso`: a altura estimada em linhas, que decide a coluna na tela larga.
  const secoes: Record<SecaoDoPerfil, { peso: number; desenho: () => ReactNode }> = {
    APRESENTACAO: { peso: 4 + linhas(perfil.apresentacao) + especialidades.length / 3, desenho: () => (
      <Cartao titulo={perfil.apresentacao ? 'Apresentação' : 'Especialidades'} nivel={nivel}>
        {perfil.apresentacao ? <Texto style={estilos.leitura}>{perfil.apresentacao}</Texto> : null}
        {especialidades.length ? <Etiquetas itens={especialidades} /> : null}
      </Cartao>
    ) },
    OFERTA: { peso: 4 + (perfil.oferta?.length ?? 0) * 2, desenho: () => (
      <Cartao titulo="O que você recebe" nivel={nivel}>
        <ListaComIcones compacta itens={(perfil.oferta ?? []).map((i) => ({ icone: DESENHO_DA_OFERTA[i.icone] ?? CircleCheck, texto: <Texto>{i.texto}</Texto> }))} />
      </Cartao>
    ) },
    PLANOS: { peso: 4 + perfil.planos.length * 4, desenho: () => (
      <Cartao titulo="Planos" nivel={nivel}>
        <View role="list" style={estilos.linhas}>
          {perfil.planos.map((p, i) => <Plano key={`${i}-${p.nome}`} plano={planoEmPartes(p, plataforma)} />)}
        </View>
      </Cartao>
    ) },
    AGENDA: { peso: 4 + (perfil.atendimentos?.length ?? 0) * 3, desenho: () => (
      <Cartao titulo="Agendar um horário" nivel={nivel}>
        <View style={estilos.linhas}>
          {perfil.atendimentos?.map((a) => (
            <LinhaLink key={a.codigo} destino={`/reservar/${a.codigo}`} rotulo={`Agendar ${a.nome}`} texto={`${a.nome} · ${a.duracaoMinutos} min`} parada={previa} />
          ))}
        </View>
      </Cartao>
    ) },
    PRODUTOS: { peso: 4 + mostrados.length * 7, desenho: () => (
      <Cartao titulo="Produtos e parceiros" nivel={nivel}>
        <View role="list">
          <Grade gap={espaco(3)} colunas={colunasDosProdutos}>
            {mostrados.map((item) => (
              <CartaoDaLoja key={item.id} compacto codigo={perfil.codigoDaLoja ?? ''} item={itemDaLojaParaMostrar(item, plataforma)} />
            ))}
          </Grade>
        </View>
        {mostrados.length < produtos.length ? (
          <Botao rotulo={`Mostrar todos (${produtos.length})`} tipo="secundario" aoTocar={() => setTodos(true)} />
        ) : null}
      </Cartao>
    ) },
    AVALIACAO: { peso: 4 + linhas(perfil.avaliacaoInicial), desenho: () => (
      <Cartao titulo="Avaliação inicial" nivel={nivel}><Texto style={estilos.leitura}>{perfil.avaliacaoInicial}</Texto></Cartao>
    ) },
    FORMACAO: { peso: 4 + linhas(perfil.formacao), desenho: () => (
      <Cartao titulo="Formação" nivel={nivel}><Texto style={estilos.leitura}>{perfil.formacao}</Texto></Cartao>
    ) },
    CONSULTORIA: { peso: 7, desenho: () => (
      <Cartao titulo="Atende pela consultoria" nivel={nivel}>
        <View style={estilos.consultoria}>
          <LogoDaConsultoria nome={perfil.marca.nome} logoUrl={perfil.marca.logoUrl} />
          <Texto style={estilos.nomeDaConsultoria}>{perfil.marca.nome}</Texto>
        </View>
        {perfil.codigoDaLoja ? (
          <LinhaLink destino={linkDaLoja(perfil.codigoDaLoja, '')} rotulo={`Ver página de ${perfil.marca.nome}`} texto="Ver página da consultoria" parada={previa} />
        ) : null}
      </Cartao>
    ) },
  };
  const visiveis = secoesDoPerfil(perfil, produtos.length);
  const depois: SecaoDoPerfil[] = ['AVALIACAO', 'FORMACAO', 'CONSULTORIA'];
  const faixas = colunas === 1 || !perfil.codigoDaLoja ? [visiveis] : [
    visiveis.filter((s) => s !== 'PRODUTOS' && !depois.includes(s)), visiveis.filter((s) => s === 'PRODUTOS'), visiveis.filter((s) => depois.includes(s)),
  ].filter((f) => f.length > 0);
  return (
    <View style={estilos.blocos}>
      <Topo perfil={perfil} foto={foto} capa={capa} largo={largo} compartilhar={compartilhar} previa={previa} />
      {faixas.map((faixa) => (
        <ColunasLivres key={faixa[0]} itens={faixa} chave={(s) => s} peso={(s) => secoes[s].peso} colunas={Math.min(colunas, faixa.length)} vao={espaco(2)}>
          {(s) => secoes[s].desenho()}
        </ColunasLivres>
      ))}
    </View>
  );
}

/** Capa, foto grande, nome, cidade, consultoria e selos. Nada se escreve sobre a capa: a imagem enviada pode ser de qualquer cor. */
function Topo({ perfil, foto, capa, largo, compartilhar, previa }: {
  perfil: PerfilPublico; foto: ReactNode; capa: ReactNode; largo?: boolean; compartilhar?: ReactNode; previa?: boolean;
}) {
  const { cores } = useTema();
  const cidade = cidadeDoPerfil(perfil);
  const selo = seloDoRegistro(perfil.registroConferidoEm);
  return (
    <Cartao style={estilos.topo}>
      <View testID="capa-do-perfil" style={[estilos.capa, largo && estilos.capaLarga, { backgroundColor: coresDaMarcaNaPagina(perfil.marca.corPrimaria, cores).capa.fundo }]}>
        {capa}
        {compartilhar ? <View style={estilos.compartilhar}>{compartilhar}</View> : null}
      </View>
      <View style={[estilos.identidade, largo && estilos.identidadeLarga]}>
        <View style={[estilos.molduraDaFoto, { backgroundColor: cores.superficie }]}>{foto}</View>
        <View style={[estilos.dados, largo && estilos.dadosAoLado]}>
          <View style={estilos.textos}>
            <Texto variante="titulo" nivel={previa ? 3 : 1}>{perfil.nome}</Texto>
            {cidade ? (
              <View style={estilos.cidade}>
                <MapPin size={16} color={cores.textoSuave} strokeWidth={2} aria-hidden />
                <Texto style={estilos.encolhe}>{cidade}</Texto>
              </View>
            ) : null}
            <Texto variante="suave">{perfil.marca.nome}</Texto>
          </View>
          <View style={estilos.etiquetas}>
            {perfil.atendeOnline ? <Selo texto="Online" pilula Icone={Video} /> : null}
            {perfil.atendePresencial ? <Selo texto="Presencial" pilula Icone={UsersRound} /> : null}
            {perfil.registroProfissional && selo ? <Selo texto={selo} tipo="sucesso" Icone={BadgeCheck} /> : null}
          </View>
          {perfil.registroProfissional ? (
            <View>
              <Texto variante="suave" cor={cores.texto}>{`Registro profissional: ${perfil.registroProfissional}`}</Texto>
              {selo ? null : <Texto variante="pequeno">Informado pelo profissional, ainda não conferido.</Texto>}
            </View>
          ) : null}
        </View>
      </View>
    </Cartao>
  );
}

export function Etiquetas({ itens }: { itens: string[] }) {
  const { cores } = useTema();
  return (
    <View role="list" aria-label="Especialidades" style={estilos.etiquetas}>
      {itens.map((e, i) => (
        <View role="listitem" key={`${i}-${e}`} style={[estilos.etiqueta, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
          <Texto variante="suave" cor={cores.texto}>{e}</Texto>
        </View>
      ))}
    </View>
  );
}

function Plano({ plano }: { plano: ReturnType<typeof planoEmPartes> }) {
  const { cores } = useTema();
  return (
    <View role="listitem" style={[estilos.plano, { backgroundColor: cores.superficie2, borderColor: plano.destaque ? cores.bordaCampo : cores.divisor }]}>
      <View style={estilos.textosDoPlano}>
        {plano.destaque ? <Selo texto="Em destaque" pilula /> : null}
        <Texto variante="subtitulo">{plano.nome}</Texto>
        {plano.periodo ? <Texto variante="suave">{plano.periodo}</Texto> : null}
      </View>
      {plano.valor ? <Texto variante="subtitulo" numerico>{plano.valor}</Texto> : null}
    </View>
  );
}

/** Linha inteira que leva a outra página; `parada` (a prévia) só mostra. */
export function LinhaLink({ destino, rotulo, texto, parada }: { destino: string; rotulo: string; texto: string; parada?: boolean }) {
  const { cores } = useTema();
  const conteudo = (
    <>
      <Texto style={estilos.rotulo}>{texto}</Texto>
      <ChevronRight size={18} color={cores.texto} strokeWidth={2} aria-hidden />
    </>
  );
  if (parada) return <View style={[estilos.link, { backgroundColor: cores.superficie2, borderColor: cores.borda }]}>{conteudo}</View>;
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={rotulo} {...propsDeLink(destino as never, () => router.push(destino as never))}
      style={(estado) => [estilos.link, { backgroundColor: cores.superficie2, borderColor: sobre(estado) ? cores.bordaCampo : cores.borda }]}>
      {conteudo}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  blocos: { gap: espaco(2) },
  leitura: { maxWidth: LARGURA_TEXTO_CORRIDO },
  encolhe: { flexShrink: 1 },
  foto: { borderRadius: RAIO, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  topo: { padding: 0, gap: 0, overflow: 'hidden' },
  capa: { height: 144, overflow: 'hidden' },
  compartilhar: { position: 'absolute', top: espaco(1.5), right: espaco(1.5) },
  identidade: { padding: espaco(2), paddingTop: 0, gap: espaco(1.5) },
  // A foto sobe sobre a capa; a moldura na cor do cartão separa as duas em qualquer imagem.
  molduraDaFoto: { alignSelf: 'flex-start', marginTop: -espaco(8), padding: espaco(0.5), borderRadius: RAIO + espaco(0.5) },
  dados: { gap: espaco(1.5) },
  capaLarga: { height: 200 },
  identidadeLarga: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(2) },
  dadosAoLado: { flex: 1, minWidth: 0, paddingTop: espaco(2) },
  textos: { gap: espaco(0.5) },
  cidade: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  etiquetas: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  etiqueta: { borderWidth: 1, borderRadius: 999, paddingVertical: espaco(0.5), paddingHorizontal: espaco(1.5), maxWidth: '100%' },
  linhas: { gap: espaco(1) },
  plano: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: espaco(2), rowGap: espaco(0.5),
    borderWidth: 1, borderRadius: RAIO_CONTROLE, padding: espaco(1.5),
  },
  textosDoPlano: { flexShrink: 1, gap: espaco(0.25) },
  consultoria: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5) },
  nomeDaConsultoria: { flex: 1, minWidth: 0, fontFamily: fontes.semi },
  link: {
    minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1), borderWidth: 1,
    borderRadius: RAIO_CONTROLE, paddingHorizontal: espaco(1.5), paddingVertical: espaco(0.75),
  },
  rotulo: { fontFamily: fontes.semi, fontSize: 15, flexShrink: 1 },
  contatoEmLinha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5) },
  precoEmLinha: { flex: 1, minWidth: 0 },
  botaoEmLinha: { flexGrow: 1.4, flexShrink: 1, flexBasis: 0, minWidth: 150 },
});
