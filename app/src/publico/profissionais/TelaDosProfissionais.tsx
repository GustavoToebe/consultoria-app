import { UFS } from '@plataforma/web';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { BadgeCheck, UsersRound } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { buscarProfissionais, type CartaoDoProfissional } from '../../api/profissionais';
import { plataformaDoApp } from '../../dominio/financeiro';
import { centavosDaTela, centavosParaTela, mascaraDeMoeda } from '../../dominio/formatos';
import { ROTULO_TENTAR_DE_NOVO } from '../../dominio/loja';
import {
  BUSCA_VAZIA, buscaDoEndereco, enderecoDaBusca, filtrosDaPagina, precoNoCartao, ROTULO_DA_BUSCA, type AtendimentoDaBusca, type BuscaDaPagina,
} from '../../dominio/paginaDoProfissional';
import {
  caminhoDoProfissional, contagemDeProfissionais, falhaPublica, juntarProfissionais, mostraPreco, ondeAtende, seloDoRegistro,
  TEXTO_DO_TOPO_DA_BUSCA, TITULO_DA_BUSCA,
} from '../../dominio/profissionais';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, RAIO } from '../../tema/tokens';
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
import { FotoPublicaDoProfissional } from './PerfilDoProfissional';

const plataforma = plataformaDoApp(Platform.OS);
const OPCOES_UF = [{ valor: '', rotulo: 'Todos os estados' }, ...UFS.map((uf) => ({ valor: uf as string, rotulo: uf as string }))];
const ATENDIMENTOS: { valor: AtendimentoDaBusca; rotulo: string }[] = [
  { valor: 'todos', rotulo: 'Todos' }, { valor: 'online', rotulo: 'Online' }, { valor: 'presencial', rotulo: 'Presencial' },
];

/** Cartões de no mínimo 340 px, até seis por linha (o 21:9). */
const colunasDaBusca = (largura: number) => Math.min(6, Math.max(1, Math.floor((largura + espaco(2)) / (340 + espaco(2)))));

/** O que o "Carregar mais" trouxe, preso à busca (`chave`): resposta de uma busca antiga não entra na nova. */
interface Mais { chave: string; profissionais: CartaoDoProfissional[]; pagina: number; carregando: boolean; erro: unknown }
const nadaAMais = (chave: string): Mais => ({ chave, profissionais: [], pagina: 0, carregando: false, erro: null });

/** O que fica no painel "Filtros"; a busca e o atendimento estão sempre à vista. */
type NoPainel = Pick<BuscaDaPagina, 'uf' | 'precoAte'>;
const SEM_PAINEL: NoPainel = { uf: null, precoAte: null };

/**
 * Busca pública de profissionais (`/profissionais`, sem conta). O endereço é o dono dos filtros (voltar do perfil não perde a busca);
 * só o texto digitado fica aqui até a pessoa parar de escrever. Quem decide quem aparece, e em que ordem (alfabética), é a API.
 */
export default function TelaDosProfissionais() {
  const busca = buscaDoEndereco(useLocalSearchParams<{ q?: string; atendimento?: string; uf?: string; precoAte?: string }>());
  const naTela = useIsFocused();
  const [texto, setTexto] = useState(busca.busca);
  const digitado = useAtrasado(texto, 400);
  const mudar = (nova: Partial<BuscaDaPagina>) => router.setParams(enderecoDaBusca({ ...busca, busca: texto, ...nova }));
  const noEndereco = busca.busca;
  useEffect(() => {
    // Só o texto já assentado, e só com esta tela aberta: `setParams` vale para a rota em foco (o perfil recém-aberto).
    if (naTela && digitado === texto && digitado.trim() !== noEndereco.trim()) router.setParams({ q: digitado.trim() || undefined });
  }, [naTela, digitado, texto, noEndereco]);

  const filtros = filtrosDaPagina(busca, plataforma);
  const chave = `profissionais:${JSON.stringify(filtros)}`;
  const primeira = useCarregar(chave, () => buscarProfissionais(filtros, 0));
  const [maisGuardado, setMais] = useState(() => nadaAMais(chave));
  const mais = maisGuardado.chave === chave ? maisGuardado : nadaAMais(chave);
  // A lista da busca anterior continua à vista, apagada, até a nova chegar.
  const resposta = primeira.dados;
  const buscando = primeira.dadosDeOutraChave;
  const lista = resposta ? (buscando ? resposta.profissionais : juntarProfissionais(resposta.profissionais, mais.profissionais)) : null;
  const falha = primeira.erro ? falhaPublica(primeira.erro) : null;
  const filtrada = Object.keys(filtros).some((k) => filtros[k as keyof typeof filtros] !== undefined);

  // Fora dos buscadores enquanto não há ninguém, como a vitrine de consultorias.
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
    buscarProfissionais(filtros, pagina).then(
      (r) => setMais((m) => (m.chave === chave ? { ...m, profissionais: [...m.profissionais, ...r.profissionais], pagina, carregando: false } : m)),
      (erro: unknown) => setMais((m) => (m.chave === chave ? { ...m, carregando: false, erro } : m)),
    );
  };
  const temMais = !!resposta && !buscando && (mais.pagina + 1) * resposta.tamanho < resposta.total;
  const precoAte = mostraPreco(plataforma) ? busca.precoAte : null;
  const chips = [
    ...(busca.uf ? [{ chave: 'uf', texto: `Estado: ${busca.uf}` }] : []),
    ...(precoAte ? [{ chave: 'precoAte', texto: `Até ${centavosParaTela(precoAte)} por mês` }] : []),
  ];

  return (
    <Tela>
      <View style={estilos.topo}>
        <TopoDoProduto />
        <View style={estilos.titulos}>
          <Texto variante="titulo" nivel={1}>{TITULO_DA_BUSCA}</Texto>
          <Texto variante="suave">{TEXTO_DO_TOPO_DA_BUSCA}</Texto>
        </View>
        <BarraDeFiltros<NoPainel>
          busca={{
            valor: texto, aoMudar: setTexto, rotulo: ROTULO_DA_BUSCA, placeholder: 'Ex.: corrida em Toledo', inputMode: 'search',
            campo: { maxLength: 100, returnKeyType: 'search', onSubmitEditing: () => mudar({}) },
          }}
          valor={{ uf: busca.uf, precoAte }} limpo={SEM_PAINEL} aoAplicar={mudar} chips={chips} aoTirar={(filtro) => mudar({ [filtro]: null })}
          painelLateral={{ titulo: 'Filtros de profissionais' }}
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
      </View>

      {falha ? <MensagemErro texto={`${falha.titulo}. ${falha.texto}`} tentarDeNovo={primeira.recarregar} /> : null}
      {!lista && !falha ? <Esqueleto texto="Carregando os profissionais" /> : null}
      {lista && lista.length === 0 && !buscando ? (
        <Vazio Icone={UsersRound} nivel={2} titulo={filtrada ? 'Ninguém com essa busca' : 'Nenhum profissional por aqui ainda'}
          texto={filtrada ? 'Tente outra palavra, outra cidade ou menos filtros.' : 'Volte mais tarde.'}
          acao={filtrada ? { rotulo: 'Limpar a busca', aoTocar: limparTudo } : undefined} />
      ) : null}
      {lista && (lista.length > 0 || buscando) ? (
        <View style={estilos.resultado} aria-busy={buscando}>
          <Texto variante="suave" accessibilityLiveRegion="polite">
            {buscando ? 'Buscando…' : `${contagemDeProfissionais(lista.length, resposta?.total ?? lista.length)}, em ordem alfabética`}
          </Texto>
          <View role="list" aria-label="Profissionais" style={buscando ? estilos.apagada : null}>
            <Grade gap={espaco(2)} colunas={colunasDaBusca}>
              {lista.map((p) => <CartaoDaBusca key={p.codigo} profissional={p} />)}
            </Grade>
          </View>
        </View>
      ) : null}
      {mais.erro ? <MensagemErro texto="Não foi possível carregar mais profissionais." /> : null}
      {temMais ? (
        <Botao rotulo={mais.erro ? ROTULO_TENTAR_DE_NOVO : 'Carregar mais'} tipo="secundario" carregando={mais.carregando} aoTocar={carregarMais}
          style={estilos.noCentro} />
      ) : null}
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
  resultado: { gap: espaco(1.5) },
  apagada: { opacity: 0.6 },
  cresce: { flexGrow: 1 },
  cartao: { flexGrow: 1, flexDirection: 'row', borderWidth: 1, borderRadius: RAIO, overflow: 'hidden', minHeight: 144 },
  foto: { width: 120, borderRadius: 0 },
  textos: { flex: 1, minWidth: 0, gap: espaco(0.5), alignItems: 'flex-start', padding: espaco(1.5) },
  preco: { fontFamily: fontes.semi, marginTop: 'auto' },
  noCentro: { alignSelf: 'center' },
});
