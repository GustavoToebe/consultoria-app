import { Redirect, router, useLocalSearchParams, usePathname, type Href } from 'expo-router';
import { Platform } from 'react-native';
import { SearchX } from 'lucide-react-native';
import { Fragment, useEffect, type ReactNode } from 'react';

import type { CartaoDeConfiguracao } from '../../dominio/configuracoes';
import { BASE_DAS_CONFIGURACOES, caminhoDoItem, ehItemEmbutido, itemDoCaminho, type ItemEmbutido } from '../../dominio/rotasDasConfiguracoes';
import { LARGURA_FORMULARIO } from '../../tema/tokens';
import { TelaConfiguracaoAgente } from '../agente/TelaConfiguracaoAgente';
import { TelaAuditoria } from '../auditoria/TelaAuditoria';
import { TelaDocumentos } from '../documentos/TelaDocumentos';
import { TelaEquipe } from '../equipe/TelaEquipe';
import { TelaDaParteDoFinanceiro } from '../financeiro/TelaDaParteDoFinanceiro';
import { TelaGamificacao } from '../gamificacao/TelaGamificacao';
import { TelaGoogleAgenda } from '../googleAgenda/TelaGoogleAgenda';
import { TelaReservaOnline } from '../reservaOnline/TelaReservaOnline';
import { PaginaDaImportacao } from '../importacao/PaginasDaImportacao';
import { TelaInteressados } from '../interessados/TelaInteressados';
import { TelaLayouts } from '../layouts/TelaLayouts';
import { TelaReengajamento } from '../reengajamento/TelaReengajamento';
import { TelaRegrasDeAtencao } from '../regras/TelaRegrasDeAtencao';
import { TelaDominioDeEmail } from '../marca/TelaDominioDeEmail';
import { TelaWhatsApp } from '../whatsapp/TelaWhatsApp';
import { Vazio } from '../../ui/Estados';
import { Tela } from '../../ui/Tela';
import { TelaDosTermos } from '../../ui/TelaDosTermos';
import { useCartoesDoPerfil, useDuasColunas } from './comum';
import { TelaAjustes } from './telas/TelaAjustes';
import { TelaContato } from './telas/TelaContato';
import { TelaEditorDeTreino } from './telas/TelaEditorDeTreino';
import { TelaMarca } from './telas/TelaMarca';
import { TelaMeusDados } from './telas/TelaMeusDados';
import { TelaMinhaConta } from './telas/TelaMinhaConta';
import { TelaPadroesDoAcompanhamento } from './telas/TelaPadroesDoAcompanhamento';
import { TelaSeguranca } from './telas/TelaSeguranca';
import { TelaTagsDosAlunos } from './telas/TelaTagsDosAlunos';

/**
 * A mesma tela da rota inteira de cada item (`dominio/rotasDasConfiguracoes`); item novo no mapa não compila sem a tela aqui.
 * Os itens de telas do menu principal com abas (Equipe, Financeiro) abrem só a parte deles, com o título e a descrição do
 * próprio cartão; Auditoria, Interessados e Importação abrem a tela como ela é. `null` = o item mudou de casa (10/12): o
 * endereço antigo só redireciona (o cartão com `lugar` leva ao `href`; a planilha completa e o dicionário, à aba da Importação).
 */
const TELA_DO_ITEM: Record<ItemEmbutido, ((c: CartaoDeConfiguracao) => ReactNode) | null> = {
  'meus-dados': () => <TelaMeusDados />,
  seguranca: () => <TelaSeguranca />,
  ajustes: () => <TelaAjustes />,
  'minha-conta': () => <TelaMinhaConta />,
  'google-agenda': () => <TelaGoogleAgenda />,
  'reserva-online': () => <TelaReservaOnline />,
  marca: () => <TelaMarca />,
  contato: () => <TelaContato />,
  'padroes-do-acompanhamento': () => <TelaPadroesDoAcompanhamento />,
  'editor-de-treino': () => <TelaEditorDeTreino />,
  reengajamento: () => <TelaReengajamento />,
  gamificacao: () => <TelaGamificacao />,
  'assistente-de-ia': () => <TelaConfiguracaoAgente />,
  'whatsapp-oficial': () => <TelaWhatsApp />,
  'dominio-de-email': () => <TelaDominioDeEmail />,
  'documentos-pdf': () => <TelaDocumentos />,
  'tags-dos-alunos': () => <TelaTagsDosAlunos embutida />,
  contratos: null,
  layouts: () => <TelaLayouts embutida />,
  'regras-de-atencao': () => <TelaRegrasDeAtencao embutida />,
  termos: () => <TelaDosTermos embutida />,
  'equipe-membros': () => <TelaEquipe so="membros" />,
  'equipe-perfis': () => <TelaEquipe so="perfis" />,
  auditoria: () => <TelaAuditoria />,
  questionarios: null,
  anamneses: null,
  'perguntas-inscricao': null,
  metodologias: null,
  interessados: () => <TelaInteressados />,
  'financeiro-planos': (c) => <TelaDaParteDoFinanceiro parte="planos" titulo={c.titulo} descricao={c.descricao} />,
  'financeiro-lembretes': (c) => <TelaDaParteDoFinanceiro parte="lembretes" titulo={c.titulo} descricao={c.descricao} />,
  'financeiro-recebimento': (c) => <TelaDaParteDoFinanceiro parte="recebimento" titulo={c.titulo} descricao={c.descricao} />,
  'financeiro-homologacao': (c) => <TelaDaParteDoFinanceiro parte="recebimento" titulo={c.titulo} descricao={c.descricao} />,
  importacao: () => <PaginaDaImportacao />,
  'planilha-completa': null,
  'dicionario-da-importacao': null,
  ajuda: null,
};

/** Itens que viraram abas da Importação (10/12): o endereço antigo abre a aba. */
const ABA_DA_IMPORTACAO: Readonly<Record<string, string>> = { 'planilha-completa': 'planilha-completa', 'dicionario-da-importacao': 'dicionario' };

/**
 * `/treinador/configuracoes/<item>`: a tela do item na coluna da direita (a guarda já conferiu a rota inteira dele). Abaixo
 * de 1024 px de janela não há coluna: vai para a rota inteira, com a seta e o voltar de sempre; a tela que só existe em
 * Configurações (o `href` do cartão é este endereço: Contato, Padrões do acompanhamento, Editor de treino, Aviso para quem sumiu, Gamificação, Assistente de IA) abre aqui mesmo. Item que o perfil não vê
 * (sem a permissão extra, fora do plano ou com a chave desligada) mostra o vazio, sem a tela.
 */
export function TelaDoItem() {
  const { item, aba } = useLocalSearchParams<{ item: string; aba?: string }>();
  const duas = useDuasColunas();
  const visiveis = useCartoesDoPerfil();
  const cartao = visiveis.find((c) => c.id === item);
  const caminho = usePathname();
  useEnderecoDoItem(caminho);
  const abaDaImportacao = ABA_DA_IMPORTACAO[item];
  if (abaDaImportacao && visiveis.some((c) => c.id === 'importacao')) return <Redirect href={`${caminhoDoItem('importacao')}?aba=${abaDaImportacao}` as Href} />;
  const tela = cartao && ehItemEmbutido(cartao.id) ? TELA_DO_ITEM[cartao.id] : undefined;
  // Mudou de casa: vai direto para o lugar novo (o cartão continua só para a busca e para este redirecionamento).
  if (cartao && (cartao.lugar || tela === null)) return <Redirect href={cartao.href as Href} />;
  if (!cartao || !tela) {
    return (
      <Tela largura={LARGURA_FORMULARIO} bordas={['top']}>
        <Vazio Icone={SearchX} nivel={1} titulo="Configuração indisponível" texto="Ela não existe ou não está disponível para o seu perfil."
          acao={{ rotulo: 'Ver configurações', aoTocar: () => router.replace('/treinador/configuracoes') }} />
      </Tela>
    );
  }
  // Abaixo de 1024 px, a rota inteira; a aba pedida vai junto (`?aba=` da Importação) quando o cartão não fixa a dele.
  if (!duas && cartao.href !== caminhoDoItem(cartao.id as ItemEmbutido)) return <Redirect href={(aba && !cartao.href.includes('?') ? `${cartao.href}?aba=${aba}` : cartao.href) as Href} />;
  // A chave remonta a tela a cada item: a coluna da direita volta ao topo e nada de um item vaza para o outro.
  return <Fragment key={cartao.id}>{tela(cartao)}</Fragment>;
}

/**
 * Link direto ou recarregar (web): o estado do roteador já está no item (`usePathname` certo), mas o expo-router grava o
 * endereço antes de o layout aninhado montar (a sessão carrega antes) e sai `/treinador/configuracoes?item=<id>`; pior, ele
 * guarda esse estado sem a rota filha como o "anterior" e a próxima escolha substitui a entrada do histórico em vez de
 * empilhar (o voltar sairia da tela). Devolver o parâmetro à rota filha gera um estado novo, completo: o roteador regrava o
 * endereço certo e passa a comparar com ele.
 * shortcut: só existe por causa do layout aninhado montado tarde; troque por nada quando o expo-router guardar a rota filha nesse caso.
 */
function useEnderecoDoItem(caminho: string) {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const item = itemDoCaminho(caminho);
    const quebrado = window.location.pathname === BASE_DAS_CONFIGURACOES && new URLSearchParams(window.location.search).get('item') === item;
    if (item && quebrado) router.setParams({ item });
  }, [caminho]);
}
