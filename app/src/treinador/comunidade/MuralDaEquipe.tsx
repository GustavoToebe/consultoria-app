import { ArrowUp } from 'lucide-react-native';
import { useEffect, useRef } from 'react';
import { Platform, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { baixarCapaDaEquipe, baixarFotoDoMuralDaEquipe, baixarFotoDoVotanteDaEquipe } from '../../api/comunidade';
import type { PostDoMural } from '../../api/comunidadeTipos';
import { BarraDoMural } from '../../comunidade/BarraDoMural';
import { CartaoDaPublicacao } from '../../comunidade/CartaoDaPublicacao';
import { arranjoDoMuralDaEquipe, VAO_DO_MURAL } from '../../dominio/arranjoDoMuralDaEquipe';
import { MURAL_SEM_FILTRO, opcoesDoTipoDoMural } from '../../dominio/comunidade';
import { ORDENS_DO_MURAL, pesoDaPublicacao, rotuloDasNovas, temMais, textoSemPublicacoes } from '../../dominio/publicacoesDoMural';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes } from '../../tema/tokens';
import { AlvoDeRolagem } from '../../ui/AlvoDeRolagem';
import { elementoDaWeb } from '../../ui/Balao';
import { Botao } from '../../ui/Botao';
import { ColunasLivres } from '../../ui/ColunasLivres';
import { Escolha } from '../../ui/Escolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { observarChegada } from '../../ui/observarChegada';
import { useRolagem } from '../../ui/RolagemComTopo';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';
import { AvisosRecolhidos, CartaoDoAviso, ColunaDeAvisos } from './AvisosDoMural';
import { SeletorDoMural } from './SeletorDoMural';
import type { MuralDaEquipeNaTela } from './useMuralDaEquipe';

const TIPOS_DO_FILTRO = opcoesDoTipoDoMural().filter((o) => o.valor !== 'AVISO');
const INICIO_DAS_PUBLICACOES = 'inicio-das-publicacoes';
/** A próxima página começa a vir quando faltam uns dois cartões para o fim. */
const ANTES_DO_FIM = 800;

/**
 * A aba Mural da equipe (22/12): a barra numa linha, as publicações em colunas independentes e os avisos à direita (no
 * estreito, em cima e recolhidos). O arranjo sai da largura da área (`dominio/arranjoDoMuralDaEquipe`).
 */
export function MuralDaEquipe({ v, podePublicar, aoComentarios, aoVotos, aoAbrirFora }: {
  v: MuralDaEquipeNaTela;
  podePublicar: boolean;
  aoComentarios: (post: PostDoMural) => void;
  aoVotos: (post: PostDoMural) => void;
  aoAbrirFora: (url: string) => void;
}) {
  const area = useFaixaDeLargura();
  const arranjo = arranjoDoMuralDaEquipe(area.largura || null);
  const doPost = (post: PostDoMural, acoes: MuralDaEquipeNaTela['acoes'], larguraDaColuna: number) => ({
    post, larguraDaColuna, baixarFoto: baixarFotoDoMuralDaEquipe, podeComentar: podePublicar,
    aoComentarios: () => aoComentarios(post),
    aoAbrirMenu: podePublicar ? () => v.setMenuDe(post) : undefined,
    aoReagir: acoes.aoReagir ? (codigo: Parameters<NonNullable<typeof acoes.aoReagir>>[1], ligar: boolean) => acoes.aoReagir?.(post.id, codigo, ligar) : undefined,
    ocupado: acoes.ocupados.has(post.id),
  });
  const avisos = {
    avisos: v.avisos,
    aoNovoAviso: podePublicar ? () => v.compor('AVISO') : undefined,
    filtrado: v.filtro.denunciados || !!v.busca.trim(),
  };
  return (
    <View style={estilos.blocos} onLayout={area.aoMedir}>
      <BarraDoMural opcoesDoTipo={TIPOS_DO_FILTRO} filtro={v.filtro} aoFiltrar={v.setFiltro} busca={v.busca} aoBuscar={v.setBusca} comDenunciados={podePublicar}
        depois={<>
          <SeletorDoMural grupos={v.grupos.dados ?? []} valor={v.grupo?.id ?? null} aoMudar={v.setGrupo}
            travado={v.filtro.denunciados ? 'As denunciadas vêm de todos os grupos.' : undefined} />
          <Escolha rotulo="Ordenar por" opcoes={[...ORDENS_DO_MURAL]} valor={v.ordem} aoMudar={v.setOrdem} />
        </>} />
      {!arranjo ? <Esqueleto /> : (
        <View style={arranjo.avisos === 'lado' ? estilos.linha : estilos.pilha}>
          {arranjo.avisos === 'topo' ? (
            <AvisosRecolhidos {...avisos}>{(a) => <CartaoDoAviso key={a.id} {...doPost(a, v.acoesDosAvisos, arranjo.larguraDaColuna)} />}</AvisosRecolhidos>
          ) : null}
          <View testID="publicacoes-do-mural" role="region" aria-label="Publicações" style={arranjo.avisos === 'lado' ? estilos.principal : undefined}>
            <NovasPublicacoes quantas={v.novas} aoMostrar={v.recomecar} />
            <Publicacoes v={v} colunas={arranjo.colunas}>
              {(post) => (
                <CartaoDaPublicacao {...doPost(post, v.acoes, arranjo.larguraDaColuna)} baixarCapa={baixarCapaDaEquipe} aoAbrirFora={aoAbrirFora}
                  aoVotar={v.acoes.aoVotar ? (ids) => v.acoes.aoVotar?.(post.id, ids) : undefined} aoMostrarVotos={() => aoVotos(post)}
                  baixarFotoDoVotante={baixarFotoDoVotanteDaEquipe} />
              )}
            </Publicacoes>
          </View>
          {arranjo.avisos === 'lado' ? (
            <ColunaDeAvisos largura={arranjo.larguraDosAvisos} {...avisos}>
              {(a) => <CartaoDoAviso key={a.id} {...doPost(a, v.acoesDosAvisos, arranjo.larguraDosAvisos)} />}
            </ColunaDeAvisos>
          ) : null}
        </View>
      )}
    </View>
  );
}

function Publicacoes({ v, colunas, children }: { v: MuralDaEquipeNaTela; colunas: number; children: (post: PostDoMural) => React.ReactNode }) {
  const { posts, erro, pagina, carregandoMais, erroAoCarregarMais, carregarMais } = v.publicacoes;
  if (erro) return <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={v.publicacoes.recarregar} />;
  if (!posts) return <Esqueleto texto="Carregando as publicações" />;
  if (!posts.length) {
    return (
      <Vazio texto={textoSemPublicacoes(v.filtro, v.busca, v.grupo?.nome ?? null)}
        acao={v.filtro.tipo || v.filtro.denunciados ? { rotulo: 'Limpar filtros', aoTocar: () => v.setFiltro(MURAL_SEM_FILTRO) }
          : v.busca.trim() ? { rotulo: 'Limpar busca', aoTocar: () => v.setBusca('') } : undefined} />
    );
  }
  return (
    <View style={estilos.lista}>
      <ColunasLivres itens={posts} chave={(p) => p.id} peso={pesoDaPublicacao} colunas={colunas} vao={VAO_DO_MURAL}>{children}</ColunasLivres>
      {erroAoCarregarMais ? (
        <MensagemErro texto={`Não deu para carregar mais publicações. ${textoDoErro(erroAoCarregarMais)}`} erro={erroAoCarregarMais} tentarDeNovo={carregarMais} />
      ) : temMais(pagina) ? <CarregarMais quantas={posts.length} carregando={carregandoMais} aoCarregar={carregarMais} /> : null}
    </View>
  );
}

/** O fim da lista: na web a próxima página vem sozinha ao chegar perto; o botão serve ao teclado e ao celular. */
function CarregarMais({ quantas, carregando, aoCarregar }: { quantas: number; carregando: boolean; aoCarregar: () => void }) {
  const pe = useRef<View>(null);
  const carregar = useRef(aoCarregar);
  useEffect(() => { carregar.current = aoCarregar; });
  // `quantas` recomeça a observação: página curta, que deixa o fim ainda à vista, chama a seguinte.
  useEffect(() => observarChegada(pe.current, ANTES_DO_FIM, () => carregar.current()), [quantas]);
  return (
    <View ref={pe} collapsable={false} style={estilos.pe}>
      <Botao rotulo="Carregar mais" tipo="secundario" carregando={carregando} aoTocar={aoCarregar} style={estilos.centro} />
    </View>
  );
}

/**
 * "3 novas publicações": flutua por cima do começo da lista, sem empurrar nada, e acompanha a rolagem na web. Tocar traz as
 * novas e sobe até elas; o foco vai junto para o começo da lista (o botão some).
 * shortcut: no celular nativo não há `sticky`, ela fica no começo da lista; trocar por uma camada da `Tela` se fizer falta.
 */
function NovasPublicacoes({ quantas, aoMostrar }: { quantas: number; aoMostrar: () => void }) {
  const { cores } = useTema();
  const { rolarAte } = useRolagem();
  const inicio = useRef<View>(null);
  return (
    <>
      <AlvoDeRolagem chave={INICIO_DAS_PUBLICACOES}><View ref={inicio} tabIndex={-1} /></AlvoDeRolagem>
      <View role="status" aria-live="polite" pointerEvents="box-none" style={[estilos.novas, FLUTUA]}>
        {quantas > 0 ? (
          <Pressable accessibilityRole="button"
            onPress={() => {
              aoMostrar();
              rolarAte([INICIO_DAS_PUBLICACOES]);
              elementoDaWeb(inicio.current)?.focus({ preventScroll: true });
            }}
            style={(e) => [estilos.pilula, { backgroundColor: sobre(e) ? cores.superficie3 : cores.superficie, borderColor: cores.bordaCampo }]}>
            <ArrowUp size={16} color={cores.texto} aria-hidden />
            <Texto style={estilos.textoDaPilula}>{rotuloDasNovas(quantas)}</Texto>
          </Pressable>
        ) : null}
      </View>
    </>
  );
}

/** Metade da pílula no vão acima da lista, metade sobre ela. */
const SUBIDA = VAO_DO_MURAL + espaco(1);
const FLUTUA = (Platform.OS === 'web' ? { position: 'sticky', top: SUBIDA + espaco(2) } : {}) as unknown as ViewStyle;

const estilos = StyleSheet.create({
  // 24 px entre blocos; 16 px dentro do cartão e do item.
  blocos: { gap: espaco(3) },
  pilha: { gap: espaco(2) },
  // `flex-start`: sem ele a coluna de avisos estica até a altura das publicações e o `sticky` não tem para onde andar.
  linha: { flexDirection: 'row', alignItems: 'flex-start', gap: VAO_DO_MURAL },
  principal: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  lista: { gap: VAO_DO_MURAL },
  pe: { alignItems: 'center' },
  centro: { alignSelf: 'center' },
  novas: { height: 0, alignItems: 'center', zIndex: 5 },
  pilula: { position: 'absolute', top: -SUBIDA, flexDirection: 'row', alignItems: 'center', gap: espaco(0.75), minHeight: ALVO_TOQUE, paddingHorizontal: espaco(2), borderWidth: 1, borderRadius: ALVO_TOQUE / 2 },
  textoDaPilula: { fontFamily: fontes.semi },
});
