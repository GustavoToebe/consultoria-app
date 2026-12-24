import { router, useLocalSearchParams, type Href } from 'expo-router';
import { CircleHelp, SlidersHorizontal } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { identidadeDoAgente } from '../../api/rotas';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco, LARGURA_FORMULARIO } from '../../tema/tokens';
import { caminhoDoItem } from '../../dominio/rotasDasConfiguracoes';
import { NOME_DO_AGENTE, podeVerPreferencias } from '../../dominio/agente';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { IconeBotao } from '../../ui/IconeBotao';
import { useCarregarDaSessao } from '../../ui/cacheDaSessao';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Tela } from '../../ui/Tela';
import { useAreaDaTela } from '../../ui/useAreaDaTela';
import { BlocoComPrevia } from '../configuracoes/BlocoComPrevia';
import { CHAVE_DA_IDENTIDADE, useAgente } from './agente';
import { CartaoPreferenciasDoAgente } from './CartaoPreferenciasDoAgente';
import { AreaDasFontes } from './fontes/AreaDasFontes';
import { FormularioDaIdentidade } from './FormularioDaIdentidade';

/** Largura útil em que os dois cartões ficam lado a lado sem apertar os campos (em 1280, com o menu de Configurações, sobram ~700). */
const LARGURA_LADO_A_LADO = LARGURA_FORMULARIO;

function Cartoes() {
  const { pode } = useSessao();
  const lado = useAreaDaTela().largura >= LARGURA_LADO_A_LADO;
  const carga = useCarregarDaSessao(CHAVE_DA_IDENTIDADE, () => identidadeDoAgente());
  const comPreferencias = podeVerPreferencias(pode);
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

const ENDERECO = caminhoDoItem('assistente-de-ia') as Href;
const APARENCIA = `Aparência do ${NOME_DO_AGENTE}`;

/** Dentro da `Tela`, que é quem mede a largura útil. */
function Conteudo() {
  const agente = useAgente();
  const { pode } = useSessao();
  const { ver } = useLocalSearchParams<{ ver?: string }>();
  const estreita = useAreaDaTela().largura < LARGURA_FORMULARIO;
  const comFontes = podeVerPreferencias(pode);
  const naAparencia = comFontes && ver === 'aparencia';
  const ajuda = agente ? { rotulo: `Como usar o ${NOME_DO_AGENTE}`, Icone: CircleHelp, aoTocar: agente.abrirGuia } : null;
  const comoUsar = ajuda ? <Botao {...ajuda} tipo="secundario" /> : undefined;
  if (naAparencia || !comFontes) {
    return (
      <>
        {naAparencia
          ? <Cabecalho key="aparencia" titulo={APARENCIA} descricao={`Como o ${NOME_DO_AGENTE} responde à equipe e o que ele leva em conta. O aluno não o vê.`} voltar={ENDERECO} acoes={comoUsar} />
          : <Cabecalho key="assistente" titulo="Assistente de IA" descricao={`Como o ${NOME_DO_AGENTE}, o assistente da equipe, responde e o que ele leva em conta. O aluno não o vê.`} acoes={comoUsar} />}
        <Cartoes />
      </>
    );
  }
  return (
    <>
      <Cabecalho key="assistente" titulo="Assistente de IA" descricao={`Os materiais que o ${NOME_DO_AGENTE}, o assistente da equipe, leu e como ele responde. O aluno não o vê.`}
        acoes={<>
          <Botao rotulo={APARENCIA} tipo="secundario" Icone={SlidersHorizontal} aoTocar={() => router.push({ pathname: ENDERECO as string, params: { ver: 'aparencia' } } as Href)} />
          {/* No celular os dois botões não cabem numa linha: a ajuda vira ícone. */}
          {ajuda && estreita ? <IconeBotao {...ajuda} moldura /> : comoUsar}
        </>} />
      <AreaDasFontes />
    </>
  );
}

/**
 * Configurações › Assistente de IA (passo 4 de `docs/planos/assistente-operacional-ia.md` e A1 de `over-do-treinador-24-12.md`):
 * tela só de Configurações, no próprio endereço também no celular. O cartão só existe com a chave ligada e `AGENTE_USAR`
 * (`dominio/configuracoes`). O conteúdo é a área Fontes; o jeito de responder e as preferências ficam em `?ver=aparencia`, com o
 * voltar do navegador e do aparelho. As próximas áreas (Como eu trabalho, O que o Over percebeu) entram ao lado da
 * `AreaDasFontes`, em `ui/Abas`, quando existirem. Quem não vê as fontes fica direto no jeito de responder, como antes.
 */
export function TelaConfiguracaoAgente() {
  return (
    <Tela bordas={['top']}>
      <BlocoComPrevia testID="configuracao-do-agente"><Conteudo /></BlocoComPrevia>
    </Tela>
  );
}

const estilos = StyleSheet.create({
  pilha: { gap: espaco(2) },
  lado: { flexDirection: 'row', alignItems: 'stretch', gap: espaco(2) },
  coluna: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0, gap: espaco(2) },
});
