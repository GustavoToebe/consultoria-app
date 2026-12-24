import { CircleHelp } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { identidadeDoAgente } from '../../api/rotas';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco, LARGURA_FORMULARIO } from '../../tema/tokens';
import { NOME_DO_AGENTE } from '../../dominio/agente';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { useCarregarDaSessao } from '../../ui/cacheDaSessao';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Tela } from '../../ui/Tela';
import { useAreaDaTela } from '../../ui/useAreaDaTela';
import { BlocoComPrevia } from '../configuracoes/BlocoComPrevia';
import { CHAVE_DA_IDENTIDADE, useAgente } from './agente';
import { CartaoPreferenciasDoAgente } from './CartaoPreferenciasDoAgente';
import { FormularioDaIdentidade } from './FormularioDaIdentidade';

/** Largura útil em que os dois cartões ficam lado a lado sem apertar os campos (em 1280, com o menu de Configurações, sobram ~700). */
const LARGURA_LADO_A_LADO = LARGURA_FORMULARIO;

function Cartoes() {
  const { pode } = useSessao();
  const lado = useAreaDaTela().largura >= LARGURA_LADO_A_LADO;
  const carga = useCarregarDaSessao(CHAVE_DA_IDENTIDADE, () => identidadeDoAgente());
  const comPreferencias = pode('TREINO_ALTERAR') || pode('DIETA_ALTERAR') || pode('MARCA_ALTERAR');
  const coluna = lado ? estilos.coluna : estilos.pilha;
  return (
    <View style={lado ? estilos.lado : estilos.pilha}>
      <View style={coluna}>
        {carga.erro && !carga.dados
          ? <MensagemErro texto={`Não foi possível carregar o assistente. ${textoDoErro(carga.erro)}`} erro={carga.erro} tentarDeNovo={carga.recarregar} />
          : carga.dados ? <FormularioDaIdentidade dados={carga.dados} podeAlterar={pode('MARCA_ALTERAR')} /> : <Esqueleto texto="Carregando o assistente" cartoes={2} />}
      </View>
      {comPreferencias ? <View style={coluna}><CartaoPreferenciasDoAgente /></View> : null}
    </View>
  );
}

/**
 * Configurações › Assistente de IA (passo 4 de `docs/planos/assistente-operacional-ia.md`): tela só de Configurações, no próprio
 * endereço também no celular. O cartão só existe com a chave ligada e `AGENTE_USAR` (`dominio/configuracoes`).
 */
export function TelaConfiguracaoAgente() {
  const agente = useAgente();
  return (
    <Tela bordas={['top']}>
      <BlocoComPrevia testID="configuracao-do-agente">
        <Cabecalho titulo="Assistente de IA" descricao={`Como o ${NOME_DO_AGENTE}, o assistente da equipe, responde e o que ele leva em conta. O aluno não o vê.`}
          acoes={agente ? <Botao rotulo={`Como usar o ${NOME_DO_AGENTE}`} tipo="secundario" Icone={CircleHelp} aoTocar={agente.abrirGuia} /> : undefined} />
        <Cartoes />
      </BlocoComPrevia>
    </Tela>
  );
}

const estilos = StyleSheet.create({
  pilha: { gap: espaco(2) },
  lado: { flexDirection: 'row', alignItems: 'stretch', gap: espaco(2) },
  coluna: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0, gap: espaco(2) },
});
