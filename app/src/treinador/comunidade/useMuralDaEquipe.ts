import { useState } from 'react';

import {
  alternarFixadoDoPost, dispensarDenuncias, listarMuralDaEquipe, listarPods, reagirComoEquipe, removerApelidoDoAutor, removerPostDoMural, votarComoEquipe,
} from '../../api/comunidade';
import type { PostDoMural } from '../../api/comunidadeTipos';
import { ErroApi } from '../../api/cliente';
import { useAcoesDoPost } from '../../comunidade/useAcoesDoPost';
import { chaveDoMural, usePaginasDoMural, usePublicacoesNovas } from '../../comunidade/usePaginasDoMural';
import { type FiltroDoMural, filtrosParaApi, MURAL_SEM_FILTRO, type RascunhoDoPost, TIPO_PADRAO_DO_POST } from '../../dominio/comunidade';
import { type OrdemDoMural, TIPOS_DOS_AVISOS, tiposDasPublicacoes } from '../../dominio/publicacoesDoMural';
import { useAviso } from '../../ui/Aviso';
import { textoDoErro } from '../../ui/erros';
import { useAtrasado, useCarregar } from '../../ui/useCarregar';

export type MuralDaEquipeNaTela = ReturnType<typeof useMuralDaEquipe>;

const RASCUNHO_VAZIO: RascunhoDoPost = { tipo: TIPO_PADRAO_DO_POST, texto: '' };
export interface Composicao { rascunho: RascunhoDoPost; inicial: RascunhoDoPost }

/**
 * O estado da aba Mural da equipe: a busca, os filtros, o grupo e a ordem; as duas listas (publicações e avisos, cada uma com
 * as suas páginas); e o que se faz com uma publicação. Busca, grupo e "Só denunciadas" valem para as duas listas; o tipo e a
 * ordem, só para as publicações. `comGrupos`: a tela precisa da lista de grupos (o Mural e os Campeonatos).
 */
export function useMuralDaEquipe({ ativa, comGrupos, podePublicar, podeVotar }: { ativa: boolean; comGrupos: boolean; podePublicar: boolean; podeVotar: boolean }) {
  const { avisar } = useAviso();
  const [filtro, setFiltro] = useState<FiltroDoMural>(MURAL_SEM_FILTRO);
  const [busca, setBusca] = useState('');
  const [ordem, setOrdem] = useState<OrdemDoMural>('RECENTES');
  const buscaAtrasada = useAtrasado(busca);
  // Grupos (pods): só com COMUNIDADE_MODERAR (a API recusa o resto). "Só denunciadas" vem de todos os grupos e a API ignora
  // o `podId`, então o seletor trava com o motivo.
  const grupos = useCarregar(podePublicar && comGrupos ? 'treinador-comunidade-pods' : null, () => listarPods());
  const [grupoEscolhido, setGrupo] = useState<string | null>(null);
  const grupo = filtro.denunciados ? null : grupos.dados?.find((p) => p.id === grupoEscolhido) ?? null;

  const comuns = filtrosParaApi({ ...filtro, tipo: null }, buscaAtrasada, grupo?.id);
  const chaveDasPublicacoes = ativa ? chaveDoMural({ ...comuns, tipos: tiposDasPublicacoes(filtro), ordem }) : null;
  const chaveDosAvisos = ativa ? chaveDoMural({ ...comuns, tipos: TIPOS_DOS_AVISOS }) : null;
  const publicacoes = usePaginasDoMural(chaveDasPublicacoes, listarMuralDaEquipe);
  const avisos = usePaginasDoMural(chaveDosAvisos, listarMuralDaEquipe);
  const novas = usePublicacoesNovas(chaveDasPublicacoes, publicacoes.pagina?.lidoEm);
  const reagir = podePublicar ? reagirComoEquipe : undefined;
  const votar = podeVotar ? votarComoEquipe : undefined;
  const acoes = useAcoesDoPost({ mural: publicacoes.mural, reagir, votar });
  const acoesDosAvisos = useAcoesDoPost({ mural: avisos.mural, reagir });

  const recarregar = () => { publicacoes.recarregar(); avisos.recarregar(); };
  const recomecar = () => { publicacoes.recomecar(); avisos.recomecar(); };

  const [compondo, setCompondo] = useState<Composicao | null>(null);
  const [configurando, setConfigurando] = useState(false);
  const [menuDe, setMenuDe] = useState<PostDoMural | null>(null);
  const [removerPost, setRemoverPost] = useState<PostDoMural | null>(null);
  const [removendoPost, setRemovendoPost] = useState(false);
  const [removerApelidoDe, setRemoverApelidoDe] = useState<{ autorId: string; autorNome: string; autorApelido: string } | null>(null);
  const [removendoApelido, setRemovendoApelido] = useState(false);

  const compor = (tipo: 'AVISO' | 'CONVERSA') => {
    const inicial: RascunhoDoPost = { ...RASCUNHO_VAZIO, tipo };
    setCompondo({ rascunho: inicial, inicial });
  };

  const publicado = (podId: string | null) => {
    // Só a lista em que ela entra recomeça: um aviso novo não encurta as publicações de quem está lendo mais embaixo.
    (compondo?.rascunho.tipo === 'AVISO' ? avisos : publicacoes).recomecar();
    setCompondo(null);
    const nome = podId ? grupos.dados?.find((p) => p.id === podId)?.nome : null;
    avisar(nome ? `Publicado no grupo ${nome}.` : grupos.dados?.length ? 'Publicado no mural Geral.' : 'Publicado no mural.', 'sucesso');
  };

  // Fixar, desafixar e dispensar: o aviso confirma e o mural vem de novo (404 = o post já saiu, e some ao recarregar).
  const moderar = async (acao: () => Promise<void>, feito: string) => {
    try {
      await acao();
      avisar(feito, 'sucesso');
    } catch (e) {
      avisar(textoDoErro(e), 'perigo');
    }
    recarregar();
  };

  const confirmarRemoverPost = async () => {
    if (!removerPost) return;
    setRemovendoPost(true);
    try {
      await removerPostDoMural(removerPost.id);
      avisar('Publicação removida.', 'sucesso');
    } catch (e) {
      if (!(e instanceof ErroApi && e.status === 404)) { avisar(textoDoErro(e), 'perigo'); setRemovendoPost(false); return; }
    }
    setRemovendoPost(false);
    setRemoverPost(null);
    recarregar();
  };

  const confirmarRemoverApelido = async () => {
    if (!removerApelidoDe) return;
    setRemovendoApelido(true);
    try {
      await removerApelidoDoAutor(removerApelidoDe.autorId);
      setRemoverApelidoDe(null);
      avisar('Apelido removido.', 'sucesso');
      recarregar();
    } catch (e) {
      avisar(textoDoErro(e), 'perigo');
      // 404: o aluno saiu (conta excluída ou anonimizada) depois de o mural carregar; o botão some ao recarregar.
      if (e instanceof ErroApi && e.status === 404) {
        setRemoverApelidoDe(null);
        recarregar();
      }
    } finally {
      setRemovendoApelido(false);
    }
  };

  return {
    filtro, setFiltro, busca, setBusca, ordem, setOrdem, grupos, grupo, setGrupo,
    /** Alguma coisa além do grupo está escondendo publicações. */
    filtrado: !!filtro.tipo || filtro.denunciados || !!busca.trim(),
    publicacoes, avisos, novas, acoes, acoesDosAvisos, recarregar, recomecar,
    compondo, setCompondo, compor, publicado,
    configurando, setConfigurando,
    // Grupo excluído (a folha já recarregou a lista de grupos): as publicações dele saíram e o mural volta ao Geral se era ele.
    aoExcluirGrupo: (id: string) => {
      if (grupoEscolhido === id) setGrupo(null);
      recarregar();
    },
    menuDe, setMenuDe,
    fixar: (p: PostDoMural) => void moderar(() => alternarFixadoDoPost(p.id), p.fixado ? 'Publicação desafixada.' : 'Publicação fixada.'),
    dispensar: (p: PostDoMural) => void moderar(() => dispensarDenuncias(p.id), 'Denúncias dispensadas.'),
    removerPost, setRemoverPost, removendoPost, confirmarRemoverPost: () => void confirmarRemoverPost(),
    removerApelidoDe, setRemoverApelidoDe, removendoApelido, confirmarRemoverApelido: () => void confirmarRemoverApelido(),
  };
}
