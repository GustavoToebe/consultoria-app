import { router } from 'expo-router';
import { SearchX } from 'lucide-react-native';

import { catalogoPermissoes, perfisEquipe } from '../../api/rotas';
import { catalogoDaInstalacao } from '../../dominio/permissoes';
import { motivoSemEditarPerfil, podeEditarPerfil } from '../../dominio/perfilEquipe';
import { useSessao } from '../../sessao/SessaoProvider';
import { LARGURA_LISTA } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Esqueleto } from '../../ui/Esqueleto';
import { Bloqueado, MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Tela } from '../../ui/Tela';
import { useCarregar } from '../../ui/useCarregar';
import { EditorDePerfil, LISTA_DE_PERFIS, TRILHA_DOS_PERFIS } from './EditorDePerfil';
import { useAtorEquipe } from './useAtorEquipe';

const voltarParaALista = () => router.replace(LISTA_DE_PERFIS);

/**
 * `/treinador/equipe/perfis/<id>` e `/treinador/equipe/perfis/novo` (11/12): carrega os perfis e o catálogo e decide o que
 * mostrar. A guarda da rota já pediu PERFIL_ALTERAR; aqui ficam os casos do link direto que a lista nunca oferece (perfil
 * que não existe, perfil que quem edita não pode alterar, criar fora do plano), cada um com o motivo e a volta à lista.
 */
export function TelaDoPerfil({ id, secoesAbertas }: { id: string; secoesAbertas: readonly string[] }) {
  const novo = id === 'novo';
  const ator = useAtorEquipe();
  const { temFuncionalidade, whatsappConversasHabilitado } = useSessao();
  const { dados, erro, recarregar } = useCarregar('perfil-de-acesso', async () => {
    const [perfis, catalogo] = await Promise.all([perfisEquipe(), catalogoPermissoes()]);
    return { perfis, catalogo };
  });
  const perfil = novo ? null : dados?.perfis.find((p) => p.id === id);

  if (dados && (novo ? temFuncionalidade('EQUIPE') : perfil && podeEditarPerfil(ator, perfil))) {
    return <EditorDePerfil key={id} inicial={perfil ?? null} catalogo={catalogoDaInstalacao(dados.catalogo, whatsappConversasHabilitado)} secoesAbertas={secoesAbertas} />;
  }

  const titulo = novo ? 'Novo perfil' : 'Editar perfil';
  const voltar = { rotulo: 'Voltar para os perfis', aoTocar: voltarParaALista };
  let corpo;
  if (!dados) corpo = erro ? <MensagemErro texto={textoDoErro(erro)} tentarDeNovo={recarregar} erro={erro} /> : <Esqueleto />;
  else if (novo) corpo = <Vazio titulo="Criar perfis não está no plano" texto="O plano da consultoria não inclui a equipe: os perfis que já existem continuam valendo, mas não dá para criar outro." acao={voltar} />;
  else if (!perfil) corpo = <Vazio Icone={SearchX} titulo="Perfil não encontrado" texto="Ele pode ter sido excluído. Volte para a lista e escolha outro." acao={voltar} />;
  else corpo = <Bloqueado titulo={`Não dá para editar ${perfil.nome}`} texto={motivoSemEditarPerfil(ator, perfil) ?? undefined}
    acao={<Botao rotulo={voltar.rotulo} tipo="secundario" aoTocar={voltarParaALista} />} />;

  return (
    <Tela largura={LARGURA_LISTA} bordas={['top']}>
      <Cabecalho titulo={titulo} voltar={LISTA_DE_PERFIS} setaNaTrilha trilha={[...TRILHA_DOS_PERFIS, { rotulo: perfil?.nome ?? titulo }]} />
      {corpo}
    </Tela>
  );
}
