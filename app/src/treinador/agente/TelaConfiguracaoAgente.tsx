import { router, useLocalSearchParams, type Href } from 'expo-router';
import { CircleHelp, SlidersHorizontal } from 'lucide-react-native';
import type { ReactNode } from 'react';

import { identidadeDoAgente } from '../../api/rotas';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco, LARGURA_FORMULARIO } from '../../tema/tokens';
import { caminhoDoItem } from '../../dominio/rotasDasConfiguracoes';
import { NOME_DO_AGENTE, podeVerPreferencias } from '../../dominio/agente';
import { Abas } from '../../ui/Abas';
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
import { CHAVE_DA_IDENTIDADE, useAgente } from './agente';
import { AreaDasFontes } from './fontes/AreaDasFontes';
import { FormularioDaIdentidade } from './FormularioDaIdentidade';
import { AreaDasSugestoes } from './sugestoes/AreaDasSugestoes';
import { AreaComoEuTrabalho } from './trabalho/AreaComoEuTrabalho';

function JeitoDeResponder() {
  const { pode } = useSessao();
  const carga = useCarregarDaSessao(CHAVE_DA_IDENTIDADE, () => identidadeDoAgente());
  if (carga.dados) return <FormularioDaIdentidade dados={carga.dados} podeAlterar={pode('MARCA_ALTERAR')} />;
  if (carga.erro) return <MensagemErro texto={`Não foi possível carregar o assistente. ${textoDoErro(carga.erro)}`} erro={carga.erro} tentarDeNovo={carga.recarregar} />;
  return <Esqueleto texto="Carregando o assistente" cartoes={2} />;
}

type Aba = 'fontes' | 'trabalho' | 'percebeu';
const ABAS: { valor: Aba; rotulo: string }[] = [
  { valor: 'fontes', rotulo: 'Fontes' }, { valor: 'trabalho', rotulo: 'Como eu trabalho' }, { valor: 'percebeu', rotulo: `O que o ${NOME_DO_AGENTE} percebeu` },
];
const AREAS: Readonly<Record<Aba, () => ReactNode>> = { fontes: AreaDasFontes, trabalho: AreaComoEuTrabalho, percebeu: AreaDasSugestoes };

const ENDERECO = caminhoDoItem('assistente-de-ia') as Href;
const APARENCIA = `Aparência do ${NOME_DO_AGENTE}`;

/** Dentro da `Tela`, que é quem mede a largura útil. */
function Conteudo() {
  const agente = useAgente();
  const { pode } = useSessao();
  const { ver, aba } = useLocalSearchParams<{ ver?: string; aba?: string }>();
  const { confirmar } = useSaidaGuardada();
  const estreita = useAreaDaTela().largura < LARGURA_FORMULARIO;
  const comAbas = podeVerPreferencias(pode);
  const ativa = ABAS.find((a) => a.valor === aba)?.valor ?? 'fontes';
  const Area = AREAS[ativa];
  const naAparencia = comAbas && ver === 'aparencia';
  const ajuda = agente ? { rotulo: `Como usar o ${NOME_DO_AGENTE}`, Icone: CircleHelp, aoTocar: agente.abrirGuia } : null;
  const comoUsar = ajuda ? <Botao {...ajuda} tipo="secundario" /> : undefined;
  if (naAparencia || !comAbas) {
    return (
      <>
        {naAparencia
          ? <Cabecalho key="aparencia" titulo={APARENCIA} descricao={`Como o ${NOME_DO_AGENTE} responde à equipe. O aluno não o vê.`} voltar={ENDERECO} acoes={comoUsar} />
          : <Cabecalho key="assistente" titulo="Assistente de IA" descricao={`Como o ${NOME_DO_AGENTE}, o assistente da equipe, responde. O aluno não o vê.`} acoes={comoUsar} />}
        <JeitoDeResponder />
      </>
    );
  }
  return (
    <>
      <Cabecalho key="assistente" titulo="Assistente de IA" descricao={`O que o ${NOME_DO_AGENTE}, o assistente da equipe, leu, o que você combinou com ele e o que ele percebeu. O aluno não o vê.`}
        acoes={<>
          <Botao rotulo={APARENCIA} tipo="secundario" Icone={SlidersHorizontal} aoTocar={() => confirmar(() => router.push({ pathname: ENDERECO as string, params: { ver: 'aparencia' } } as Href))} />
          {/* No celular os dois botões não cabem numa linha: a ajuda vira ícone. */}
          {ajuda && estreita ? <IconeBotao {...ajuda} moldura /> : comoUsar}
        </>} />
      {/* `manual`: trocar com texto não salvo pergunta antes. O `fonte` (a citação do chat) sai junto, para não reabrir ao voltar. */}
      <Abas abas={ABAS} ativa={ativa} ativacao="manual" vao={espaco(2)}
        aoMudar={(a) => confirmar(() => router.setParams({ aba: a === 'fontes' ? undefined : a, fonte: undefined }))}>
        <Area />
      </Abas>
    </>
  );
}

/**
 * Configurações › Assistente de IA (passo 4 de `docs/planos/assistente-operacional-ia.md` e A1 de `over-do-treinador-24-12.md`):
 * tela só de Configurações, no próprio endereço também no celular. O cartão só existe com a chave ligada e `AGENTE_USAR`
 * (`dominio/configuracoes`). Três abas no endereço (`?aba=`): Fontes, Como eu trabalho e O que o Over percebeu (A3); o jeito de
 * responder fica em `?ver=aparencia`, com o voltar do navegador e do aparelho. Quem não vê as fontes fica direto nele.
 */
export function TelaConfiguracaoAgente() {
  return (
    <Tela bordas={['top']}>
      <BlocoComPrevia testID="configuracao-do-agente"><Conteudo /></BlocoComPrevia>
    </Tela>
  );
}
