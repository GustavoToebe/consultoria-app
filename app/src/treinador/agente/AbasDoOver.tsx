import { router, useLocalSearchParams } from 'expo-router';
import { CircleHelp } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, View } from 'react-native';

import { ABAS_DO_OVER, COMO_O_OVER_APRENDE } from '../../ajuda/conteudo';
import { comoEuTrabalho, sugestoesDoAgente } from '../../api/rotas';
import { podeAlterarPreferencias } from '../../dominio/agente';
import { quantasSugestoes, usoDosCombinados } from '../../dominio/comoEuTrabalho';
import { quantasFontes } from '../../dominio/fontesDoAgente';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco, LARGURA_FORMULARIO } from '../../tema/tokens';
import { Abas } from '../../ui/Abas';
import { useSaidaGuardada } from '../../ui/GuardaDeSaida';
import { depoisDeFecharAsFolhas } from '../../ui/historicoDasFolhas';
import { useAreaDaTela } from '../../ui/useAreaDaTela';
import { useCarregar } from '../../ui/useCarregar';
import { usePainelRecolhivel } from '../plano/PainelRecolhivel';
import { BotaoDeAbrir, BotaoDeTexto } from '../treino/BotaoDeAbrir';
import { useAgente } from './agente';
import { COMO_FUNCIONA, FolhaComoFunciona } from './explicacao/CartaoDaExplicacao';
import { BlocosDasAbas, ComoOOverAprende, type AbaDoOver, type SituacaoDasAbas } from './explicacao/ComoOOverAprende';
import { explicacaoDasFontes, explicacaoDasSugestoes, explicacaoDoTrabalho, type ExplicacaoDaArea } from './explicacao/explicacoes';
import { AreaDasFontes } from './fontes/AreaDasFontes';
import { useFontes } from './fontes/useFontes';
import { AreaDasSugestoes } from './sugestoes/AreaDasSugestoes';
import { AreaComoEuTrabalho } from './trabalho/AreaComoEuTrabalho';

const ABAS = ABAS_DO_OVER.map((a) => ({ valor: a.aba, rotulo: a.titulo }));
const ID_DO_CARTAO = 'como-o-over-aprende';
const ID_DO_LINK = 'como-funciona-o-over';

/** Web: o controle tocado saiu da tela, e o foco vai ao que ficou no lugar dele. */
function focarEm(seletor: string) {
  if (Platform.OS === 'web') setTimeout(() => document.querySelector<HTMLElement>(seletor)?.focus({ preventScroll: true }), 50);
}

/**
 * As três abas do Assistente de IA e o que as explica (`docs/planos/assistente-explicado-28-12.md`). As cargas moram aqui: o cartão
 * do topo diz a situação das três, e a tela sabe se a aberta está vazia (explicação na página) ou não (na folha "Como funciona").
 */
export function AbasDoOver() {
  const { pode } = useSessao();
  const { aba } = useLocalSearchParams<{ aba?: string }>();
  const { confirmar } = useSaidaGuardada();
  const estreita = useAreaDaTela().largura < LARGURA_FORMULARIO;
  const ativa: AbaDoOver = ABAS.find((a) => a.valor === aba)?.valor ?? 'fontes';
  const altera = podeAlterarPreferencias(pode);

  const fontes = useFontes();
  // Combinado guardado pela conversa, com a tela aberta por trás: relê, sem piscar.
  const chaveDoTrabalho = `como-eu-trabalho/${useAgente()?.combinadosGuardados ?? 0}`;
  const trabalho = useCarregar(chaveDoTrabalho, () => comoEuTrabalho());
  const sugestoes = useCarregar('sugestoes-do-agente', () => sugestoesDoAgente());
  // Cada entrada numa aba a relê: a leitura de uma fonte traz sugestões, e a equipe mexe em paralelo.
  const [aberta, setAberta] = useState(ativa);
  if (aberta !== ativa) {
    setAberta(ativa);
    ({ fontes: fontes.carga, trabalho, percebeu: sugestoes })[ativa].recarregar();
  }

  const painel = usePainelRecolhivel('over:como-aprende', true);
  const [folha, setFolha] = useState(false);
  const recolher = () => { painel.alternar(); focarEm(`#${ID_DO_LINK} button`); };
  const mostrar = () => { painel.alternar(); focarEm(`#${ID_DO_CARTAO} button`); };
  // `confirmar`: trocar com texto não salvo pergunta antes. O `fonte` (a citação do chat) sai junto, para não reabrir ao voltar.
  const irPara = (a: AbaDoOver) => confirmar(() => router.setParams({ aba: a === 'fontes' ? undefined : a, fonte: undefined }));
  const abrirDoBloco = (a: AbaDoOver) => {
    irPara(a);
    // No celular os blocos ficam no meio da página: a aba nova começa a ser lida do alto.
    if (estreita && Platform.OS === 'web') setTimeout(() => { if (document.activeElement === document.body) document.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus(); }, 50);
  };

  const { dados: metodo } = trabalho;
  const { dados: percebidas } = sugestoes;
  const situacao: SituacaoDasAbas = {
    fontes: fontes.carga.dados && quantasFontes(fontes.carga.dados.length),
    trabalho: metodo && usoDosCombinados(metodo),
    percebeu: percebidas && quantasSugestoes(percebidas),
  };
  const comConteudo = { fontes: !!fontes.carga.dados?.length, trabalho: !!metodo?.total, percebeu: !!percebidas?.ativas && !!percebidas.itens.length }[ativa];
  const blocos = ativa === 'fontes' ? explicacaoDasFontes() : ativa === 'trabalho' ? explicacaoDoTrabalho(metodo?.comecoRapido ?? []) : explicacaoDasSugestoes({ comLista: comConteudo, altera });

  // Um "Como funciona" só por tela: com conteúdo ele abre a folha; na aba vazia, com a explicação à vista, traz o cartão de volta.
  const daFolha = comConteudo ? <BotaoDeTexto texto={COMO_FUNCIONA} Icone={CircleHelp} aoTocar={() => setFolha(true)} /> : null;
  const link = daFolha ?? <BotaoDeAbrir texto={COMO_FUNCIONA} rotuloAcessivel={`${COMO_FUNCIONA}: ${COMO_O_OVER_APRENDE}`} aberto={false} aoAlternar={mostrar} />;
  const { recolhido } = painel;
  const cartao = recolhido ? null : (
    <View nativeID={ID_DO_CARTAO}><ComoOOverAprende ativa={ativa} situacao={situacao} aoAbrir={abrirDoBloco} aoRecolher={recolher} acao={estreita ? null : daFolha} /></View>
  );
  const noLugarDoCartao = <View nativeID={ID_DO_LINK}>{link}</View>;
  // No celular vazio o cartão (ou o link) entra na área, depois do botão principal e dos passos dela; com conteúdo, depois dela.
  const noMeio = estreita && !comConteudo ? cartao ?? noLugarDoCartao : null;
  // A contagem aparece uma vez: no bloco do topo ou, com ele recolhido, na lista.
  const daArea: ExplicacaoDaArea = { blocos, noMeio, contar: recolhido };

  return (
    <Abas abas={ABAS} ativa={ativa} ativacao="manual" vao={espaco(2)} aoMudar={irPara}>
      {estreita ? (comConteudo ? noLugarDoCartao : null) : cartao ?? noLugarDoCartao}
      {ativa === 'fontes' ? <AreaDasFontes key="fontes" fontes={fontes} {...daArea} />
        : ativa === 'trabalho' ? <AreaComoEuTrabalho key="trabalho" carga={trabalho} chave={chaveDoTrabalho} {...daArea} />
          : <AreaDasSugestoes key="percebeu" carga={sugestoes} aoGuardar={trabalho.recarregar} {...daArea} />}
      {estreita && comConteudo ? cartao : null}
      {folha && comConteudo ? (
        <FolhaComoFunciona aba={ABAS.find((a) => a.valor === ativa)!.rotulo} blocos={blocos} aoFechar={() => setFolha(false)}
          aoMostrarNaPagina={recolhido ? () => { setFolha(false); depoisDeFecharAsFolhas(mostrar); } : undefined}>
          {recolhido ? <BlocosDasAbas ativa={ativa} situacao={situacao} aoAbrir={(a) => { setFolha(false); depoisDeFecharAsFolhas(() => irPara(a)); }} /> : null}
        </FolhaComoFunciona>
      ) : null}
    </Abas>
  );
}
