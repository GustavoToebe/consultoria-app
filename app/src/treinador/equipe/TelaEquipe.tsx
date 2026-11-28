import { router, useLocalSearchParams } from 'expo-router';

import { catalogoPermissoes, membrosEquipe, perfisEquipe } from '../../api/rotas';
import { espaco, LARGURA_LISTA } from '../../tema/tokens';
import { Abas } from '../../ui/Abas';
import { Cabecalho } from '../../ui/Cabecalho';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Tela } from '../../ui/Tela';
import { useCarregar } from '../../ui/useCarregar';
import { PerfisEquipe } from './PerfisEquipe';
import { UsuariosEquipe } from './UsuariosEquipe';

export type AbaDaEquipe = 'membros' | 'perfis';
const ABAS: { valor: AbaDaEquipe; rotulo: string }[] = [
  { valor: 'membros', rotulo: 'Membros' },
  { valor: 'perfis', rotulo: 'Perfis' },
];

/** Título e explicação de cada parte quando ela abre sozinha, dentro de Configurações (os do cartão do catálogo). */
const SOZINHA: Record<AbaDaEquipe, { titulo: string; descricao: string }> = {
  membros: { titulo: 'Membros e convites', descricao: 'Quem trabalha com você e os convites pendentes.' },
  perfis: { titulo: 'Perfis e permissões', descricao: 'O que cada perfil pode ver e fazer no app.' },
};

/**
 * Equipe: membros e perfis de acesso. Na rota inteira a aba mora no endereço (`?aba=`), então o voltar do navegador a desfaz.
 * `so` (28/11): aberta dentro de Configurações, mostra só aquela parte, sem as abas (cada uma é um item da coluna da esquerda).
 */
export function TelaEquipe({ so }: { so?: AbaDaEquipe }) {
  const { aba: pedida } = useLocalSearchParams<{ aba?: string }>();
  const aba: AbaDaEquipe = so ?? ABAS.find((a) => a.valor === pedida)?.valor ?? 'membros';
  const setAba = (valor: AbaDaEquipe) => { if (valor !== aba) router.push({ pathname: '/treinador/equipe', params: { aba: valor } }); };
  const { dados, erro, carregando, recarregar } = useCarregar('equipe', async () => {
    const [membros, perfis, catalogo] = await Promise.all([membrosEquipe(), perfisEquipe(), catalogoPermissoes()]);
    return { membros, perfis, catalogo };
  });
  const corpo = (
    <>
      {erro ? <MensagemErro texto={textoDoErro(erro)} tentarDeNovo={recarregar} erro={erro} /> : null}
      {!dados && carregando ? <Esqueleto /> : null}
      {dados ? (aba === 'membros' ? <UsuariosEquipe {...dados} recarregar={recarregar} /> : <PerfisEquipe {...dados} recarregar={recarregar} />) : null}
    </>
  );
  return (
    <Tela largura={LARGURA_LISTA} bordas={['top']}>
      {so ? <Cabecalho {...SOZINHA[so]} /> : <Cabecalho titulo="Equipe" descricao="Quem trabalha com você e o que cada perfil pode fazer no app." />}
      {so ? corpo : <Abas abas={ABAS} ativa={aba} aoMudar={setAba} vao={espaco(3)}>{corpo}</Abas>}
    </Tela>
  );
}
