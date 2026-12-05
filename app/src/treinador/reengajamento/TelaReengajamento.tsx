import { BellPlus, Lock } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { reengajamentoConfiguracao } from '../../api/rotas';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco, LARGURA_FORMULARIO } from '../../tema/tokens';
import { Cabecalho } from '../../ui/Cabecalho';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Tela } from '../../ui/Tela';
import { useCarregar } from '../../ui/useCarregar';
import { FormularioDoReengajamento } from './FormularioDoReengajamento';

export const TITULO_DO_REENGAJAMENTO = 'Aviso para quem sumiu';
const DESCRICAO = 'Uma notificação automática no celular do aluno que parou de registrar treinos, para chamá-lo de volta.';

/** Status de erro do `ApiError` (403 = o perfil não lê; 503 = recurso desligado nesta instalação). */
const statusDoErro = (erro: unknown): number | undefined =>
  typeof erro === 'object' && erro !== null && 'status' in erro && typeof erro.status === 'number' ? erro.status : undefined;

/**
 * Configurações › Aviso para quem sumiu (reengajamento automático, 05/12): tela só de Configurações (no celular abre no
 * próprio endereço), na casca de `TelaRegrasDeAtencao`. Só o administrador com `MARCA_ALTERAR` (a regra da
 * Marca, na rota e na API; o texto vai a todos os alunos e não é assunto do Financeiro). 503 = recurso desligado: diz isso, sem erro.
 */
export function TelaReengajamento() {
  const { pode } = useSessao();
  const carga = useCarregar('reengajamento', () => reengajamentoConfiguracao());

  const corpo = () => {
    if (carga.erro && !carga.dados) {
      const status = statusDoErro(carga.erro);
      if (status === 503) return <Vazio Icone={BellPlus} titulo="O aviso para quem sumiu não está ativo" texto="Este recurso não está ativo nesta instalação do app." />;
      if (status === 403) {
        return <Vazio Icone={Lock} titulo="Sem acesso a este aviso" texto="Seu perfil não tem permissão para ver o aviso para quem sumiu. Peça a quem administra a consultoria." />;
      }
      return <MensagemErro texto={`Não foi possível carregar o aviso. ${textoDoErro(carga.erro)}`} erro={carga.erro} tentarDeNovo={carga.recarregar} />;
    }
    if (!carga.dados) return <Esqueleto texto="Carregando o aviso para quem sumiu" cartoes={2} />;
    // A chave é a versão: salvar (ou recarregar depois de um conflito) traz outra e o formulário nasce de novo, sem resto.
    return (
      <FormularioDoReengajamento key={carga.dados.versao ?? 'novo'} dados={carga.dados} podeAlterar={pode('MARCA_ALTERAR')}
        aoSalvar={carga.definir} aoRecarregar={carga.recarregar} />
    );
  };

  return (
    <Tela bordas={['top']}>
      <View style={estilos.bloco}>
        <Cabecalho titulo={TITULO_DO_REENGAJAMENTO} descricao={DESCRICAO} />
        {corpo()}
      </View>
    </Tela>
  );
}

// Teto de formulário, centralizado (como Padrões do acompanhamento): o cabeçalho termina onde o conteúdo termina.
const estilos = StyleSheet.create({ bloco: { width: '100%', maxWidth: LARGURA_FORMULARIO, alignSelf: 'center', gap: espaco(3) } });
