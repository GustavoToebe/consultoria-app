import { UFS } from '@plataforma/web';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { BadgeCheck, ShoppingBag, Store, UsersRound } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { buscarConsultorias, type CartaoDaConsultoria } from '../../api/paginaDaConsultoria';
import { buscarProfissionais, type CartaoDoProfissional, type FiltrosDeProfissionais } from '../../api/profissionais';
import { lojasPublicas } from '../../api/rotas';
import type { LojaDoMarketplace } from '../../api/vitrineTipos';
import { plataformaDoApp } from '../../dominio/financeiro';
import { centavosDaTela, centavosParaTela, mascaraDeMoeda } from '../../dominio/formatos';
import { colunasPorLargura } from '../../dominio/grade';
import { ROTULO_TENTAR_DE_NOVO } from '../../dominio/loja';
import { lojaDoMarketplaceParaMostrar, LOJAS_POR_PAGINA, TEXTO_DO_TOPO_DA_LISTA } from '../../dominio/marketplace';
import { abaDoEndereco, abasDaEntrada, contagemDeConsultorias, type AbaDaBusca } from '../../dominio/paginaDaConsultoria';
import {
  BUSCA_VAZIA, buscaDoEndereco, enderecoDaBusca, filtrosDaPagina, precoNoCartao, ROTULO_DA_BUSCA, type AtendimentoDaBusca, type BuscaDaPagina,
} from '../../dominio/paginaDoProfissional';
import {
  caminhoDoProfissional, contagemDeProfissionais, falhaPublica, juntarPorCodigo, mostraPreco, ondeAtende, seloDoRegistro,
  TEXTO_DO_TOPO_DA_BUSCA, TITULO_DA_BUSCA,
} from '../../dominio/profissionais';
import { tituloDaPagina } from '../../dominio/telas';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, RAIO } from '../../tema/tokens';
import { Abas } from '../../ui/Abas';
import { BarraDeFiltros, GrupoDoPainel } from '../../ui/BarraDeFiltros';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Escolha } from '../../ui/Escolha';
import { EscolhaEmFolha } from '../../ui/EscolhaEmFolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { Grade } from '../../ui/Grade';
import { LinksDosTermos } from '../../ui/LinksDosTermos';
import { propsDeLink } from '../../ui/propsDeLink';
import { Selo } from '../../ui/Selo';
import { sobre } from '../../ui/sobre';
import { Tela } from '../../ui/Tela';
import { TelaPublica, TopoDoProduto } from '../../ui/TelaPublica';
import { Texto } from '../../ui/Texto';
import { useAtrasado, useCarregar } from '../../ui/useCarregar';
import { CartaoDaConsultoria as CartaoDaLojaNaBusca } from '../consultorias/CartaoDaConsultoria';
import { CartaoDaConsultoriaNaBusca } from './CartaoDaConsultoriaNaBusca';
import { FotoPublicaDoProfissional } from './PerfilDoProfissional';

const plataforma = plataformaDoApp(Platform.OS);
const OPCOES_UF = [{ valor: '', rotulo: 'Todos os estados' }, ...UFS.map((uf) => ({ valor: uf as string, rotulo: uf as string }))];
const ATENDIMENTOS: { valor: AtendimentoDaBusca; rotulo: string }[] = [
  { valor: 'todos', rotulo: 'Todos' }, { valor: 'online', rotulo: 'Online' }, { valor: 'presencial', rotulo: 'Presencial' },
];

/** Cartões de no mínimo 340 px, até seis por linha (o 21:9). */
const colunasDaBusca = (largura: number) => Math.min(6, Math.max(1, Math.floor((largura + espaco(2)) / (340 + espaco(2)))));

type Item = CartaoDoProfissional | CartaoDaConsultoria | LojaDoMarketplace;
interface Pagina { aba: AbaDaBusca; itens: Item[]; total: number; tamanho: number }

/** O que o "Carregar mais" trouxe, preso à busca (`chave`): resposta de uma busca antiga não entra na nova. */
interface Mais { chave: string; itens: Item[]; pagina: number; carregando: boolean; erro: unknown }
const nadaAMais = (chave: string): Mais => ({ chave, itens: [], pagina: 0, carregando: false, erro: null });

/** O que muda de uma aba para a outra; os filtros de profissionais e consultorias são os mesmos e passam de uma para a outra. */
const DA_ABA = {
  profissionais: {
    rotulo: 'Profissionais', colunas: colunasDaBusca,
    titulo: TITULO_DA_BUSCA, texto: TEXTO_DO_TOPO_DA_BUSCA, painel: 'Filtros de profissionais', carregando: 'Carregando os profissionais', lista: 'Profissionais',
    Icone: UsersRound, vazio: 'Nenhum profissional por aqui ainda', semResultado: 'Ninguém com essa busca', falhaAoCarregarMais: 'Não foi possível carregar mais profissionais.',
    contagem: (mostrados: number, total: number) => `${contagemDeProfissionais(mostrados, total)}, em ordem alfabética`,
    buscar: (filtros: FiltrosDeProfissionais, pagina: number): Promise<Pagina> =>
      buscarProfissionais(filtros, pagina).then((r) => ({ aba: 'profissionais', itens: r.profissionais, total: r.total, tamanho: r.tamanho })),
  },
  consultorias: {
    rotulo: 'Consultorias', colunas: colunasDaBusca,
    titulo: 'Encontre uma consultoria', texto: 'Consultorias de treino e dieta que publicaram a própria página.', painel: 'Filtros de consultorias',
    carregando: 'Carregando as consultorias', lista: 'Consultorias',
    Icone: Store, vazio: 'Nenhuma consultoria por aqui ainda', semResultado: 'Nenhuma consultoria com essa busca', falhaAoCarregarMais: 'Não foi possível carregar mais consultorias.',
    contagem: (mostradas: number, total: number) => `${contagemDeConsultorias(mostradas, total)}, as mais bem avaliadas primeiro`,
    buscar: (filtros: FiltrosDeProfissionais, pagina: number): Promise<Pagina> =>
      buscarConsultorias(filtros, pagina).then((r) => ({ aba: 'consultorias', itens: r.consultorias, total: r.total, tamanho: r.tamanho })),
  },
  loja: {
    // Uma consultoria só ocupa a largura toda (os itens dela é que ganham colunas), sem meia tela vazia ao lado.
    rotulo: 'Loja', colunas: (largura: number, quantas: number) => Math.min(colunasPorLargura(largura), quantas),
    titulo: 'Loja das consultorias', texto: TEXTO_DO_TOPO_DA_LISTA, painel: '', carregando: 'Carregando a loja', lista: 'Consultorias com itens na loja',
    Icone: ShoppingBag, vazio: 'Nenhum item por aqui ainda', semResultado: '', falhaAoCarregarMais: 'Não foi possível carregar mais consultorias.',
    contagem: (mostradas: number, total: number) => `${contagemDeConsultorias(mostradas, total)}, em ordem alfabética`,
    // Sem filtros: a rota não tem.
    buscar: (_: FiltrosDeProfissionais, pagina: number): Promise<Pagina> =>
      lojasPublicas(pagina, LOJAS_POR_PAGINA).then((r) => ({ aba: 'loja', itens: r.lojas, total: r.total, tamanho: r.tamanho })),
  },
} as const;

/** A primeira página das três, sem filtro: diz quais abas têm algo e já é o conteúdo delas. */
async function abrirAEntrada() {
  const [profissionais, consultorias, loja] = await Promise.allSettled([DA_ABA.profissionais.buscar({}, 0), DA_ABA.consultorias.buscar({}, 0), DA_ABA.loja.buscar({}, 0)]);
  return { profissionais, consultorias, loja };
}
const totalDe = (r: PromiseSettledResult<Pagina>) => (r.status === 'fulfilled' ? r.value.total : null);

/** O que fica no painel "Filtros"; a busca e o atendimento estão sempre à vista. */
type NoPainel = Pick<BuscaDaPagina, 'uf' | 'precoAte'>;
const SEM_PAINEL: NoPainel = { uf: null, precoAte: null };

/**
 * A entrada pública (`/profissionais`, `?aba=consultorias`, `?aba=loja`; sem conta): profissionais, consultorias e os itens digitais das
 * lojas. Aba sem ninguém não aparece (`abasDaEntrada`). O endereço é o dono da aba e dos filtros (voltar do perfil não perde a busca); só
 * o texto digitado fica aqui até a pessoa parar de escrever. Quem decide quem aparece, e em que ordem, é a API.
 */
export default function TelaDosProfissionais() {
  const endereco = useLocalSearchParams<{ aba?: string; q?: string; atendimento?: string; uf?: string; precoAte?: string }>();
  const entrada = useCarregar('entrada', abrirAEntrada);
  const pedida = abaDoEndereco(endereco.aba);
  const { abas, ativa: aba } = entrada.dados
    ? abasDaEntrada(pedida, { profissionais: totalDe(entrada.dados.profissionais), consultorias: totalDe(entrada.dados.consultorias), loja: totalDe(entrada.dados.loja) })
    : { abas: [], ativa: pedida };
  const daAba = DA_ABA[aba];
  const busca = buscaDoEndereco(endereco);
  const naTela = useIsFocused();
  const [texto, setTexto] = useState(busca.busca);
  const digitado = useAtrasado(texto, 400);
  const mudar = (nova: Partial<BuscaDaPagina>) => router.setParams(enderecoDaBusca({ ...busca, busca: texto, ...nova }));
  const noEndereco = busca.busca;
  useEffect(() => {
    // Só o texto já assentado, e só com esta tela aberta: `setParams` vale para a rota em foco (o perfil recém-aberto).
    if (naTela && digitado === texto && digitado.trim() !== noEndereco.trim()) router.setParams({ q: digitado.trim() || undefined });
  }, [naTela, digitado, texto, noEndereco]);

  useEffect(() => {
    if (naTela && Platform.OS === 'web') document.title = tituloDaPagina(`/${aba}`, null);
  }, [naTela, aba]);

  const filtros: FiltrosDeProfissionais = aba === 'loja' ? {} : filtrosDaPagina(busca, plataforma);
  const filtrada = Object.values(filtros).some((v) => v !== undefined);
  const chave = `${aba}:${JSON.stringify(filtros)}`;
  const comFiltro = useCarregar(filtrada ? chave : null, () => daAba.buscar(filtros, 0));
  const [maisGuardado, setMais] = useState(() => nadaAMais(chave));
  const mais = maisGuardado.chave === chave ? maisGuardado : nadaAMais(chave);
  const daEntrada = entrada.dados?.[aba];
  const semFiltro = daEntrada?.status === 'fulfilled' ? daEntrada.value : undefined;
  const buscando = filtrada && comFiltro.carregando;
  // A lista da busca anterior continua à vista, apagada, até a nova chegar.
  const resposta = !filtrada ? semFiltro : comFiltro.dados?.aba === aba ? comFiltro.dados : buscando ? semFiltro : undefined;
  const lista = resposta ? (buscando ? resposta.itens : juntarPorCodigo(resposta.itens, mais.itens)) : null;
  const erro = filtrada ? comFiltro.erro : !entrada.carregando && daEntrada?.status === 'rejected' ? daEntrada.reason as unknown : null;
  const falha = erro ? falhaPublica(erro) : null;

  // Fora dos buscadores enquanto não há ninguém (23/12): o Google roda o JS e lê a meta. Sem `Disallow` no robots.txt, que o impediria de
  // ler. Nenhuma tela do app nem o site levam para cá.
  const semNinguem = !filtrada && ((resposta?.total === 0 && !buscando) || (!!falha && !falha.podeTentarDeNovo));
  useEffect(() => {
    if (Platform.OS !== 'web' || !semNinguem) return;
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, [semNinguem]);

  if (falha && !falha.podeTentarDeNovo) {
    return (
      <TelaPublica titulo={falha.titulo} subtitulo={falha.texto}>
        <LinksDosTermos />
      </TelaPublica>
    );
  }

  const limparTudo = () => {
    setTexto('');
    mudar(BUSCA_VAZIA);
  };
  const carregarMais = () => {
    const pagina = mais.pagina + 1;
    setMais({ ...mais, carregando: true, erro: null });
    daAba.buscar(filtros, pagina).then(
      (r) => setMais((m) => (m.chave === chave ? { ...m, itens: [...m.itens, ...r.itens], pagina, carregando: false } : m)),
      (erro: unknown) => setMais((m) => (m.chave === chave ? { ...m, carregando: false, erro } : m)),
    );
  };
  const temMais = !!resposta && !buscando && (mais.pagina + 1) * resposta.tamanho < resposta.total;
  const precoAte = mostraPreco(plataforma) ? busca.precoAte : null;
  const chips = [
    ...(busca.uf ? [{ chave: 'uf', texto: `Estado: ${busca.uf}` }] : []),
    ...(precoAte ? [{ chave: 'precoAte', texto: `Até ${centavosParaTela(precoAte)} por mês` }] : []),
  ];

  const conteudo = (
    <>
      {aba === 'loja' || semNinguem ? null : (
        <BarraDeFiltros<NoPainel>
          busca={{
            valor: texto, aoMudar: setTexto, rotulo: ROTULO_DA_BUSCA, placeholder: 'Ex.: corrida em Toledo', inputMode: 'search',
            campo: { maxLength: 100, returnKeyType: 'search', onSubmitEditing: () => mudar({}) },
          }}
          valor={{ uf: busca.uf, precoAte }} limpo={SEM_PAINEL} aoAplicar={mudar} chips={chips} aoTirar={(filtro) => mudar({ [filtro]: null })}
          painelLateral={{ titulo: daAba.painel }}
          depois={<Escolha descricao="Atendimento" opcoes={ATENDIMENTOS} valor={busca.atendimento} aoMudar={(atendimento) => mudar({ atendimento })} />}
          seletores={(atuais, aoMudar) => (
            <GrupoDoPainel titulo="Onde e quanto" primeiro>
              <EscolhaEmFolha<string> rotulo="Estado" titulo="Escolha o estado" valor={atuais.uf ?? ''} opcoes={OPCOES_UF}
                aoMudar={(uf) => aoMudar({ ...atuais, uf: uf || null })} rotuloEmCima />
              {mostraPreco(plataforma) ? (
                <CampoDePreco valor={atuais.precoAte} aoMudar={(preco) => aoMudar({ ...atuais, precoAte: preco })} />
              ) : null}
            </GrupoDoPainel>
          )} />
      )}
      {falha ? <MensagemErro texto={`${falha.titulo}. ${falha.texto}`} tentarDeNovo={filtrada ? comFiltro.recarregar : entrada.recarregar} /> : null}
      {!lista && !falha ? <Esqueleto texto={daAba.carregando} /> : null}
      {lista && lista.length === 0 && !buscando ? (
        <Vazio Icone={daAba.Icone} nivel={2} titulo={filtrada ? daAba.semResultado : daAba.vazio}
          texto={filtrada ? 'Tente outra palavra, outra cidade ou menos filtros.' : 'Volte mais tarde.'}
          acao={filtrada ? { rotulo: 'Limpar a busca', aoTocar: limparTudo } : undefined} />
      ) : null}
      {lista && (lista.length > 0 || buscando) ? (
        <View style={estilos.resultado} aria-busy={buscando}>
          <Texto variante="suave" accessibilityLiveRegion="polite">
            {buscando ? 'Buscando…' : daAba.contagem(lista.length, resposta?.total ?? lista.length)}
          </Texto>
          <View role="list" aria-label={daAba.lista} style={buscando ? estilos.apagada : null}>
            <Grade gap={espaco(2)} colunas={(l) => daAba.colunas(l, lista.length)}>
              {lista.map((i) => ('itens' in i ? <CartaoDaLojaNaBusca key={i.codigo} loja={lojaDoMarketplaceParaMostrar(i, plataforma)} />
                : 'marca' in i ? <CartaoDaConsultoriaNaBusca key={i.codigo} consultoria={i} /> : <CartaoDaBusca key={i.codigo} profissional={i} />))}
            </Grade>
          </View>
        </View>
      ) : null}
      {mais.erro ? <MensagemErro texto={daAba.falhaAoCarregarMais} /> : null}
      {temMais ? (
        <Botao rotulo={mais.erro ? ROTULO_TENTAR_DE_NOVO : 'Carregar mais'} tipo="secundario" carregando={mais.carregando} aoTocar={carregarMais}
          style={estilos.noCentro} />
      ) : null}
    </>
  );

  return (
    <Tela>
      <View style={estilos.topo}>
        <TopoDoProduto />
        <View style={estilos.titulos}>
          <Texto variante="titulo" nivel={1}>{daAba.titulo}</Texto>
          <Texto variante="suave">{daAba.texto}</Texto>
        </View>
      </View>
      {!entrada.dados ? <Esqueleto texto={daAba.carregando} />
        : abas.length > 1 ? (
          <Abas abas={abas.map((valor) => ({ valor, rotulo: DA_ABA[valor].rotulo }))} ativa={aba} vao={espaco(3)}
            aoMudar={(nova) => router.setParams({ aba: nova === 'profissionais' ? undefined : nova })}>
            {conteudo}
          </Abas>
        ) : <View style={estilos.semAbas}>{conteudo}</View>}
      <LinksDosTermos />
    </Tela>
  );
}

function CampoDePreco({ valor, aoMudar }: { valor: number | null; aoMudar: (centavos: number | null) => void }) {
  const texto = valor ? centavosParaTela(valor) : '';
  return (
    <Campo rotulo="Preço até (por mês)" valor={texto} numerico keyboardType="decimal-pad" inputMode="decimal"
      aoMudar={(t) => aoMudar(centavosDaTela(mascaraDeMoeda(texto, t)) || null)} ajuda="Só aparece quem informou o preço." />
  );
}

/** O cartão inteiro é o link para o perfil. */
function CartaoDaBusca({ profissional: p }: { profissional: CartaoDoProfissional }) {
  const { cores } = useTema();
  const caminho = caminhoDoProfissional(p.codigo);
  const onde = ondeAtende(p);
  const preco = precoNoCartao(p.precoMensalCentavos, plataforma);
  const selo = seloDoRegistro(p.registroConferidoEm);
  return (
    <View role="listitem" style={estilos.cresce}>
      <Pressable testID={`profissional-${p.codigo}`} accessibilityRole="link"
        accessibilityLabel={[`Ver perfil de ${p.nome}`, selo, onde, p.especialidades, preco].filter(Boolean).join('. ')}
        {...propsDeLink(caminho, () => router.push(caminho as never))}
        style={(estado) => [estilos.cartao, { backgroundColor: cores.superficie, borderColor: sobre(estado) ? cores.bordaCampo : cores.divisor, boxShadow: cores.sombra }]}>
        <FotoPublicaDoProfissional codigo={p.codigo} nome={p.nome} temFoto={p.temFoto} versao={p.fotoAtualizadaEm} style={estilos.foto} />
        <View style={estilos.textos}>
          <Texto variante="bloco" nivel={2} numberOfLines={3}>{p.nome}</Texto>
          {selo ? <Selo texto={selo} tipo="sucesso" Icone={BadgeCheck} /> : null}
          {onde ? <Texto variante="suave">{onde}</Texto> : null}
          {p.especialidades ? <Texto variante="suave" numberOfLines={2}>{p.especialidades}</Texto> : null}
          {preco ? <Texto style={estilos.preco}>{preco}</Texto> : null}
        </View>
      </Pressable>
    </View>
  );
}

const estilos = StyleSheet.create({
  topo: { gap: espaco(2), paddingTop: espaco(1) },
  titulos: { gap: espaco(0.5) },
  semAbas: { gap: espaco(3) },
  resultado: { gap: espaco(1.5) },
  apagada: { opacity: 0.6 },
  cresce: { flexGrow: 1 },
  cartao: { flexGrow: 1, flexDirection: 'row', borderWidth: 1, borderRadius: RAIO, overflow: 'hidden', minHeight: 144 },
  foto: { width: 120, borderRadius: 0 },
  textos: { flex: 1, minWidth: 0, gap: espaco(0.5), alignItems: 'flex-start', padding: espaco(1.5) },
  preco: { fontFamily: fontes.semi, marginTop: 'auto' },
  noCentro: { alignSelf: 'center' },
});
