import { router, useLocalSearchParams, type Href } from 'expo-router';
import { CircleHelp, SlidersHorizontal } from 'lucide-react-native';

import { identidadeDoAgente } from '../../api/rotas';
import { useSessao } from '../../sessao/SessaoProvider';
import { LARGURA_FORMULARIO } from '../../tema/tokens';
import { caminhoDoItem } from '../../dominio/rotasDasConfiguracoes';
import { NOME_DO_AGENTE, podeVerPreferencias } from '../../dominio/agente';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { IconeBotao } from '../../ui/IconeBotao';
import { useCarregarDaSessao } from '../../ui/cacheDaSessao';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { useSaidaGuardada } from '../../ui/GuardaDeSaida';
import { Tela } from '../../ui/Tela';
import { useAreaDaTela } from '../../ui/useAreaDaTela';
import { BlocoComPrevia } from '../configuracoes/BlocoComPrevia';
import { AbasDoOver } from './AbasDoOver';
import { CHAVE_DA_IDENTIDADE, useAgente } from './agente';
import { FormularioDaIdentidade } from './FormularioDaIdentidade';

function JeitoDeResponder() {
  const { pode } = useSessao();
  const carga = useCarregarDaSessao(CHAVE_DA_IDENTIDADE, () => identidadeDoAgente());
  if (carga.dados) return <FormularioDaIdentidade dados={carga.dados} podeAlterar={pode('MARCA_ALTERAR')} />;
  if (carga.erro) return <MensagemErro texto={`Não foi possível carregar o assistente. ${textoDoErro(carga.erro)}`} erro={carga.erro} tentarDeNovo={carga.recarregar} />;
  return <Esqueleto texto="Carregando o assistente" cartoes={2} />;
}

const ENDERECO = caminhoDoItem('assistente-de-ia') as Href;
const FORCA_E_JEITO = `Força e jeito do ${NOME_DO_AGENTE}`;

/** Dentro da `Tela`, que é quem mede a largura útil. */
function Conteudo() {
  const agente = useAgente();
  const { pode } = useSessao();
  const { ver } = useLocalSearchParams<{ ver?: string }>();
  const { confirmar } = useSaidaGuardada();
  const estreita = useAreaDaTela().largura < LARGURA_FORMULARIO;
  const comAbas = podeVerPreferencias(pode);
  const naAparencia = comAbas && ver === 'aparencia';
  const ajuda = agente ? { rotulo: `Como usar o ${NOME_DO_AGENTE}`, Icone: CircleHelp, aoTocar: agente.abrirGuia } : null;
  const comoUsar = ajuda ? <Botao {...ajuda} tipo="secundario" /> : undefined;
  if (naAparencia || !comAbas) {
    return (
      <>
        {naAparencia
          ? <Cabecalho key="aparencia" titulo={FORCA_E_JEITO} descricao="O padrão da consultoria. Na conversa e em cada post dá para trocar a força." voltar={ENDERECO} acoes={comoUsar} />
          : <Cabecalho key="assistente" titulo="Assistente de IA" descricao={`Como o ${NOME_DO_AGENTE}, o assistente da equipe, responde. O aluno não o vê.`} acoes={comoUsar} />}
        <JeitoDeResponder />
      </>
    );
  }
  return (
    <>
      <Cabecalho key="assistente" titulo="Assistente de IA" descricao={`O que o ${NOME_DO_AGENTE}, o assistente da equipe, leu, o que você combinou com ele e o que ele percebeu. O aluno não o vê.`}
        acoes={<>
          <Botao rotulo={FORCA_E_JEITO} tipo="secundario" Icone={SlidersHorizontal} aoTocar={() => confirmar(() => router.push({ pathname: ENDERECO as string, params: { ver: 'aparencia' } } as Href))} />
          {/* No celular os dois botões não cabem numa linha: a ajuda vira ícone. */}
          {ajuda && estreita ? <IconeBotao {...ajuda} moldura /> : comoUsar}
        </>} />
      <AbasDoOver />
    </>
  );
}

/**
 * Configurações › Assistente de IA (passo 4 de `docs/planos/assistente-operacional-ia.md` e A1 de `over-do-treinador-24-12.md`):
 * tela só de Configurações, no próprio endereço também no celular. O cartão só existe com a chave ligada e `AGENTE_USAR`
 * (`dominio/configuracoes`). Três abas no endereço (`?aba=`, `AbasDoOver`): Fontes, Como eu trabalho e O que o Over percebeu (A3); a força e o jeito de
 * responder ficam em `?ver=aparencia`, com o voltar do navegador e do aparelho. Quem não vê as fontes fica direto nele.
 */
export function TelaConfiguracaoAgente() {
  return (
    <Tela bordas={['top']}>
      <BlocoComPrevia testID="configuracao-do-agente"><Conteudo /></BlocoComPrevia>
    </Tela>
  );
}
