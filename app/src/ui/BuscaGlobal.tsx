import { router, usePathname, type Href } from 'expo-router';
import { Search, Star } from 'lucide-react-native';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Pressable, StyleSheet, View, type PressableProps, type TextInput } from 'react-native';

import { listarAlunos } from '../api/rotas';
import { acaoDoAtalho } from '../dominio/atalhosDoMenu';
import { atalhosPadrao, buscarTelas, favoritosVisiveis, legendaDaTela, semAcento, telasPermitidas, type TelaDoCatalogo } from '../dominio/telas';
import { useSessao } from '../sessao/SessaoProvider';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../tema/tokens';
import { useAlunosRecentes } from './alunosRecentes';
import { Campo } from './Campo';
import { textoDoErro } from './erros';
import { MensagemErro } from './Estados';
import { Folha } from './Folha';
import { useSaidaGuardada } from './GuardaDeSaida';
import { ATALHO_DA_BUSCA, BotaoDoTopo, useMenuLateral } from './Navegacao';
import { useAlvoDoPasseio } from './Passeio';
import { propsDeLink } from './propsDeLink';
import { sobre } from './sobre';
import { Texto } from './Texto';
import { useAtrasado, useCarregar } from './useCarregar';
import { useFavoritos } from './useFavoritos';
import { useTeclado } from './usoWeb';

const Contexto = createContext<{ abrir: () => void; favoritos: readonly string[] } | null>(null);

/** Alunos por busca: cabem na folha junto das telas; passando disso, a pessoa digita mais do nome. */
const ALUNOS_POR_BUSCA = 8;

/** Abre a busca global (o "Buscar" do menu lateral e, no celular, a lupa do Início e o "Buscar telas" do Perfil) e diz as telas favoritas (os atalhos do Perfil); `null` fora do provedor. */
export const useBuscaGlobal = () => useContext(Contexto);

/**
 * Dona da busca global do treinador (guia de 11/11, D2 e D6): uma `Folha` só, aberta pelo "Buscar" do menu lateral, pela
 * lupa do Início no celular, pelo "Buscar telas" do Perfil e por Ctrl+K / Cmd+K em qualquer tela (web). Os favoritos ficam lidos aqui, fora da folha, para a
 * lista não piscar ao abrir. Fechar desmonta o conteúdo: reabrir começa com o campo vazio.
 */
export function ProvedorDaBuscaGlobal({ children }: { children: ReactNode }) {
  const [aberta, setAberta] = useState(false);
  const { favoritos, alternar } = useFavoritos();
  const campo = useRef<TextInput>(null);
  // Com o foco num campo de texto o atalho fica com o campo (`acaoDoAtalho`); `preventDefault` só quando agiu.
  useTeclado(true, (tecla) => {
    if (acaoDoAtalho(tecla) !== 'buscar') return undefined;
    // Já aberta: o atalho volta o foco ao campo (de uma estrela ou de um resultado).
    if (aberta) campo.current?.focus();
    else setAberta(true);
    return true;
  });
  const valor = useMemo(() => ({ abrir: () => setAberta(true), favoritos }), [favoritos]);
  const fechar = () => setAberta(false);
  return (
    <Contexto.Provider value={valor}>
      {children}
      <Folha visivel={aberta} titulo="Buscar" aoFechar={fechar}>
        <PainelDaBusca campo={campo} favoritos={favoritos} alternar={alternar} aoFechar={fechar} />
      </Folha>
    </Contexto.Provider>
  );
}

/**
 * "Buscar" do menu lateral (ícones ao lado do logo, 24/11): no menu aberto, a lupa à direita do recolher, na linha da marca;
 * minimizado (72), a lupa sob o "Expandir barra lateral". Nos dois, só ícone (`BotaoDoTopo`), com "Buscar" e o atalho na
 * dica e no nome acessível. Trilho do tablet (88): a lupa com "Buscar" embaixo, como os itens. Abre a folha da busca.
 */
export function BotaoDaBusca() {
  const busca = useBuscaGlobal();
  const { trilho } = useMenuLateral();
  const { cores } = useTema();
  const alvo = useAlvoDoPasseio('menu:busca');
  if (!busca) return null;
  const nome = `Buscar telas e ações, atalho ${ATALHO_DA_BUSCA}`;
  if (!trilho) return <BotaoDoTopo Icone={Search} rotulo="Buscar" nome={nome} atalho={ATALHO_DA_BUSCA} aoTocar={busca.abrir} aoMontar={alvo} />;
  return (
    <Pressable
      ref={alvo}
      accessibilityRole="button"
      accessibilityLabel={nome}
      onPress={busca.abrir}
      style={(estado) => [estilos.gatilhoTrilho, sobre(estado) && { backgroundColor: cores.superficie2 }]}>
      <Search size={20} color={cores.textoSuave} strokeWidth={2} />
      <Texto numberOfLines={1} style={[estilos.rotuloTrilho, { color: cores.textoSuave }]}>Buscar</Texto>
    </Pressable>
  );
}

/** Uma linha da lista: tela ou ação do catálogo, ou aluno. `favorito` só na tela (ação e aluno não viram favorito). */
interface Resultado { chave: string; rotulo: string; legenda: string; href?: Href; abrir: () => void; favorito?: string }

/**
 * Conteúdo da folha: o campo e a lista. Campo vazio mostra os últimos alunos abertos (`alunosRecentes`, só em memória) e os
 * favoritos (ou, sem nenhum, atalhos do dia a dia); digitando, as telas e ações do catálogo (`dominio/telas.ts`) que o perfil
 * pode abrir e, embaixo, os alunos pelo nome (31/12; com `ALUNO_LER`, 2 letras ou mais, pela mesma lista da API que já
 * respeita quem só vê os próprios). As telas vêm antes porque são na hora: a resposta dos alunos não troca de lugar o que o
 * Enter ou o clique ia abrir. Cada tela tem a estrela de favorito ao lado. Nunca lista o catálogo inteiro agrupado. Com o
 * foco no campo, setas escolhem e Enter abre; Esc fecha pela própria folha.
 */
function PainelDaBusca({ campo, favoritos, alternar, aoFechar }: {
  campo: RefObject<TextInput | null>;
  favoritos: readonly string[];
  alternar: (id: string) => void;
  aoFechar: () => void;
}) {
  const { pode, perfilEquipe, soAlunosProprios, funcionalidadesDoPlano, pagamentosHabilitados, vitrineHabilitada, contratosHabilitados } = useSessao();
  const administrador = !!perfilEquipe?.acessoTotal;
  const permitidas = useMemo(
    () => telasPermitidas(pode, undefined, funcionalidadesDoPlano, pagamentosHabilitados, administrador, vitrineHabilitada, soAlunosProprios, contratosHabilitados),
    [pode, funcionalidadesDoPlano, pagamentosHabilitados, administrador, vitrineHabilitada, soAlunosProprios, contratosHabilitados],
  );
  const comAlunos = pode('ALUNO_LER');
  const [texto, setTexto] = useState('');
  const [ativo, setAtivo] = useState(0);
  const [noCampo, setNoCampo] = useState(false);
  const { confirmar } = useSaidaGuardada();
  const caminho = usePathname();
  const recentes = useAlunosRecentes();

  // Quem abre a busca vai digitar: o foco entra no campo também no celular, onde a `Folha` o poria no X (o tique espera por ela).
  useEffect(() => {
    const relogio = setTimeout(() => campo.current?.focus(), 0);
    return () => clearTimeout(relogio);
  }, [campo]);

  const termo = texto.trim();
  const digitando = termo.length > 0;
  const procura = comAlunos && termo.length >= 2;
  const pedido = useAtrasado(termo);
  const busca = useCarregar(comAlunos && pedido.length >= 2 ? `busca-alunos:${pedido}` : null,
    () => listarAlunos({ busca: pedido, situacao: 'TODOS', tamanho: ALUNOS_POR_BUSCA }));
  const emDia = pedido === termo && !busca.carregando;
  const falhou = procura && emDia && !!busca.erro;
  const procurando = procura && !emDia;
  // Enquanto a resposta nova não chega ficam só os de antes que ainda têm o texto: a lista não pisca nem mostra o nome errado.
  const achados = procura && !busca.erro ? (busca.dados?.itens ?? []).filter((a) => emDia || semAcento(a.nome).includes(semAcento(termo))) : [];
  const total = procura && emDia ? busca.dados?.total ?? 0 : 0;

  const linhaDoAluno = (a: { id: string; nome: string; ativo?: boolean }): Resultado => {
    const href = `/treinador/alunos/${a.id}` as const;
    return {
      chave: `aluno:${a.id}`, rotulo: a.nome, legenda: a.ativo === false ? 'Aluno inativo' : 'Aluno', href,
      // `push`: a ficha de outro aluno nasce do zero, e o voltar retorna à de antes. A que já está aberta só fecha a busca.
      abrir: () => { aoFechar(); if (caminho !== href) confirmar(() => router.push(href)); },
    };
  };
  const linhaDaTela = (t: TelaDoCatalogo): Resultado => ({
    chave: t.id, rotulo: t.rotulo, legenda: legendaDaTela(t), href: t.acao ? undefined : (t.href as Href), favorito: t.acao ? undefined : t.id,
    abrir: () => { aoFechar(); confirmar(() => router.navigate(t.href as Href)); },
  });

  const marcados = favoritosVisiveis(favoritos, permitidas);
  const telas = (digitando ? buscarTelas(texto, permitidas) : marcados.length > 0 ? marcados : atalhosPadrao(permitidas)).map(linhaDaTela);
  const alunos = (digitando ? achados : comAlunos ? recentes.filter((a) => caminho !== `/treinador/alunos/${a.id}`) : []).map(linhaDoAluno);
  // Na ordem da tela: é por ela que as setas andam.
  const resultados = digitando ? [...telas, ...alunos] : [...alunos, ...telas];
  const indice = Math.min(ativo, Math.max(resultados.length - 1, 0));

  // Setas e Enter só aceleram quando o foco está no campo; fora dele, Tab percorre os links e as estrelas.
  useTeclado(noCampo, ({ key }) => {
    if ((key === 'ArrowDown' || key === 'ArrowUp') && resultados.length > 0) {
      setAtivo((indice + (key === 'ArrowDown' ? 1 : resultados.length - 1)) % resultados.length);
      return true;
    }
    if (key === 'Enter' && resultados[indice]) {
      resultados[indice].abrir();
      return true;
    }
    return undefined;
  });

  const quantos = telas.length + Math.max(total, alunos.length);
  const situacao = quantos > 0 ? `${quantos} ${quantos === 1 ? 'resultado' : 'resultados'}`
    : procurando ? 'Procurando alunos…'
      : falhou ? 'Nenhuma tela encontrada.' : 'Nada encontrado. Tente outra palavra.';

  const daLista = {
    indice: noCampo ? indice : null, favoritos, aoApontar: setAtivo,
    aoFavoritar: (id: string, favorita: boolean) => {
      alternar(id);
      // Sem texto, a linha do favorito desmarcado some: o foco volta ao campo em vez de cair no fim da página.
      if (!digitando && favorita) campo.current?.focus();
    },
  };

  return (
    <View style={estilos.painel}>
      <Campo
        ref={campo}
        rotulo={comAlunos ? 'Aluno, tela ou ação' : 'Tela ou ação'}
        rotuloAcessivel={comAlunos ? 'Buscar aluno, tela ou ação' : 'Buscar tela ou ação'}
        role="searchbox"
        placeholder={comAlunos ? 'Ex.: nome do aluno, faturas' : 'Ex.: alunos, faturas, novo modelo'}
        valor={texto}
        aoMudar={(t) => {
          setTexto(t);
          setAtivo(0);
        }}
        onFocus={() => setNoCampo(true)}
        onBlur={() => setNoCampo(false)}
        autoCorrect={false}
        autoComplete="off"
      />
      {digitando ? (
        <>
          <Texto variante="suave" accessibilityLiveRegion="polite">{situacao}</Texto>
          {telas.length > 0 ? <ListaDaBusca itens={telas} aPartirDe={0} {...daLista} /> : null}
          {alunos.length > 0 ? (
            <View style={estilos.grupo}>
              <Texto variante="rotulo">Alunos</Texto>
              <ListaDaBusca itens={alunos} aPartirDe={telas.length} {...daLista} />
              {total > alunos.length ? <Texto variante="pequeno">{`Mostrando ${alunos.length} de ${total} alunos. Digite mais do nome.`}</Texto> : null}
            </View>
          ) : null}
          {falhou ? <MensagemErro texto={`Não foi possível procurar alunos. ${textoDoErro(busca.erro)}`} erro={busca.erro} tentarDeNovo={busca.recarregar} /> : null}
        </>
      ) : (
        <>
          {alunos.length > 0 ? (
            <View style={estilos.grupo}>
              <Texto variante="rotulo">Últimos alunos</Texto>
              <ListaDaBusca itens={alunos} aPartirDe={0} {...daLista} />
            </View>
          ) : null}
          <View style={estilos.grupo}>
            <View style={estilos.cabeca}>
              <Texto variante="rotulo" accessibilityLiveRegion="polite">{marcados.length > 0 ? 'Favoritos' : 'Atalhos'}</Texto>
              {marcados.length === 0 ? <Texto variante="pequeno">Marque a estrela de uma tela para ela aparecer aqui.</Texto> : null}
            </View>
            <ListaDaBusca itens={telas} aPartirDe={alunos.length} {...daLista} />
          </View>
        </>
      )}
    </View>
  );
}

/** Um grupo de resultados; `aPartirDe` é o lugar do primeiro na lista inteira, por onde as setas andam (`indice`; nulo = foco fora do campo). */
function ListaDaBusca({ itens, aPartirDe, indice, favoritos, aoApontar, aoFavoritar }: {
  itens: readonly Resultado[]; aPartirDe: number; indice: number | null; favoritos: readonly string[];
  aoApontar: (indice: number) => void; aoFavoritar: (id: string, favorita: boolean) => void;
}) {
  return (
    <View style={estilos.lista}>
      {itens.map((r, i) => (
        <LinhaDaBusca key={r.chave} resultado={r} ativo={aPartirDe + i === indice} aoApontar={() => aoApontar(aPartirDe + i)}
          favorita={!!r.favorito && favoritos.includes(r.favorito)} aoFavoritar={aoFavoritar} />
      ))}
    </View>
  );
}

/** Uma linha: o nome e onde fica (ou "Aluno"), e a estrela nas telas. */
function LinhaDaBusca({ resultado: r, ativo, favorita, aoApontar, aoFavoritar }: {
  resultado: Resultado; ativo: boolean; favorita: boolean; aoApontar: () => void; aoFavoritar: (id: string, favorita: boolean) => void;
}) {
  const { cores } = useTema();
  const { favorito } = r;
  return (
    <View style={estilos.linha}>
      <LinkDaBusca
        href={r.href}
        navegar={r.abrir}
        accessibilityLabel={`${r.rotulo}, ${r.legenda}`}
        onHoverIn={aoApontar}
        style={(estado) => [estilos.resultado, sobre(estado) && { backgroundColor: cores.superficie2 }, ativo && { backgroundColor: cores.sobre }]}>
        <Texto style={estilos.nome} numberOfLines={1}>{r.rotulo}</Texto>
        <Texto variante="pequeno" numberOfLines={1}>{r.legenda}</Texto>
      </LinkDaBusca>
      {favorito ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={favorita ? `Tirar ${r.rotulo} dos favoritos` : `Favoritar ${r.rotulo}`}
          onPress={() => aoFavoritar(favorito, favorita)}
          style={(estado) => [estilos.estrela, sobre(estado) && { backgroundColor: cores.superficie2 }]}>
          <Star size={20} color={favorita ? cores.atencao : cores.textoSuave} fill={favorita ? cores.atencao : 'transparent'} strokeWidth={2} />
        </Pressable>
      ) : (
        <View style={estilos.semEstrela} />
      )}
    </View>
  );
}

/**
 * Resultado da busca. Tela e aluno (com `href`) são link (`<a href>` na web, abre em outra guia com Ctrl/Cmd); ação segue como
 * botão. A navegação entra por prop e só é chamada no clique (regra do React Compiler).
 */
function LinkDaBusca({ href, navegar, ...resto }: PressableProps & { href?: Href; navegar: () => void }) {
  return <Pressable {...resto} {...(href ? propsDeLink(href, navegar) : { accessibilityRole: 'button' as const, onPress: navegar })} />;
}

const estilos = StyleSheet.create({
  gatilhoTrilho: { alignItems: 'center', justifyContent: 'center', minHeight: ALVO_TOQUE, borderRadius: RAIO_CONTROLE, gap: 2, paddingVertical: espaco(0.5) },
  rotuloTrilho: { alignSelf: 'stretch', textAlign: 'center', fontSize: 12, lineHeight: 16, fontFamily: fontes.medio },
  painel: { gap: espaco(1.5) },
  cabeca: { gap: 2 },
  grupo: { gap: espaco(0.75) },
  lista: { gap: 2 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  resultado: { flex: 1, minWidth: 0, minHeight: ALVO_TOQUE, justifyContent: 'center', paddingHorizontal: espaco(1.5), paddingVertical: espaco(0.75), borderRadius: RAIO_CONTROLE },
  nome: { fontFamily: fontes.semi, fontSize: 15 },
  estrela: { width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center', borderRadius: RAIO_CONTROLE },
  semEstrela: { width: ALVO_TOQUE },
});
