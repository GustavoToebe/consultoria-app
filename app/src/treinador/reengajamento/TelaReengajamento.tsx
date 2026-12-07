import { BellPlus, Lock } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { reengajamentoConfiguracao } from '../../api/rotas';
import { larguraDoApoioDaFaixa, VAO_DA_PRINCIPAL } from '../../dominio/arranjoPrincipalComApoio';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco, LARGURA_FORMULARIO } from '../../tema/tokens';
import { Cabecalho } from '../../ui/Cabecalho';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Tela, useAlinhamentoDoBloco, useFaixaDaTela } from '../../ui/Tela';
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
      <Bloco>
        <Cabecalho titulo={TITULO_DO_REENGAJAMENTO} descricao={DESCRICAO} />
        {corpo()}
      </Bloco>
    </Tela>
  );
}

/**
 * O bloco da página, com o cabeçalho junto (ele termina onde o conteúdo termina). Na faixa compacta, o formulário de uma coluna
 * (até 640). Da normal em diante (área de 1024 ou mais) cabem o formulário de 640 e a prévia ao lado (`PrincipalComApoio`
 * abre a partir de 972): o teto é a soma dos dois e do vão, sem esticar campo; a sobra fica à direita, com o bloco colado à
 * lista de Configurações (06/12). Dentro da `Tela`, para ler a faixa dela.
 */
function Bloco({ children }: { children: ReactNode }) {
  const faixa = useFaixaDaTela();
  const alinhamento = useAlinhamentoDoBloco();
  const teto = faixa === 'compacta' ? LARGURA_FORMULARIO : LARGURA_FORMULARIO + VAO_DA_PRINCIPAL + larguraDoApoioDaFaixa(faixa);
  return <View testID="bloco-do-aviso" style={[estilos.bloco, { maxWidth: teto, alignSelf: alinhamento }]}>{children}</View>;
}

const estilos = StyleSheet.create({ bloco: { width: '100%', gap: espaco(3) } });
