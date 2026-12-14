import { router, useLocalSearchParams, type Href } from 'expo-router';
import { FilePenLine, FileSpreadsheet, ShieldCheck } from 'lucide-react-native';

import { CAMINHO_PLANILHA_COMPLETA } from '../../dominio/planilhaCompleta';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco, LARGURA_LISTA } from '../../tema/tokens';
import { Abas } from '../../ui/Abas';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Cartao } from '../../ui/Cartao';
import { ListaComIcones, type ItemComIcone } from '../../ui/ListaComIcones';
import { Tela } from '../../ui/Tela';
import { DicionarioDaImportacao } from './DicionarioDaImportacao';
import { TelaImportacao } from './TelaImportacao';

type AbaDaImportacao = 'importar' | 'planilha-completa' | 'dicionario';

/**
 * Importação, uma página só (10/12, um lugar só): abas Importar alunos (o histórico e a "Nova importação" por planilha ou
 * assistida), Planilha completa e Dicionário, no `?aba=` (trocado sem passo no histórico, como os filtros). A planilha completa
 * e o dicionário pedem ALUNO_ALTERAR (a guarda das rotas deles); sem ela, só a primeira, sem a faixa de abas. A planilha
 * completa é um assistente em tela inteira, com a guarda de saída própria: a aba é a porta de entrada para ele. A mesma
 * página serve à rota inteira e ao item de Configurações (coluna da direita).
 */
export function PaginaDaImportacao() {
  const { pode } = useSessao();
  const { aba: pedida } = useLocalSearchParams<{ aba?: string }>();
  const abas: { valor: AbaDaImportacao; rotulo: string }[] = [
    { valor: 'importar', rotulo: 'Importar alunos' },
    ...(pode('ALUNO_ALTERAR') ? [{ valor: 'planilha-completa' as const, rotulo: 'Planilha completa' }, { valor: 'dicionario' as const, rotulo: 'Dicionário' }] : []),
  ];
  const aba = abas.find((a) => a.valor === pedida)?.valor ?? 'importar';
  const corpo = aba === 'dicionario' ? <DicionarioDaImportacao /> : aba === 'planilha-completa' ? <PlanilhaCompleta /> : <TelaImportacao />;
  return (
    <Tela bordas={['top']} largura={LARGURA_LISTA}>
      <Cabecalho
        titulo="Importação"
        descricao="Alunos, pesos, exercícios, alimentos e biblioteca. Planilhas completas ou leitura assistida de documentos."
      />
      {abas.length > 1 ? (
        <Abas abas={abas} ativa={aba} vao={espaco(3)}
          aoMudar={(valor) => { if (valor !== aba) router.setParams({ aba: valor === 'importar' ? undefined : valor }); }}>{corpo}</Abas>
      ) : corpo}
    </Tela>
  );
}

/** As regras da planilha completa, uma por item (14/12, lista com ícones). */
const REGRAS_DA_PLANILHA_COMPLETA: readonly ItemComIcone[] = [
  { icone: ShieldCheck, texto: 'Nada é gravado antes de Confirmar importação.' },
  { icone: FilePenLine, texto: 'Treinos e dietas entram em rascunho.' },
];

/** Aba Planilha completa: o que ela faz e a entrada para o assistente (tela inteira, `/treinador/importacao/planilha-completa`). */
function PlanilhaCompleta() {
  return (
    // A ação no cabeçalho do cartão, à direita: o cartão ocupa a largura toda (sem faixa vazia ao lado do texto).
    <Cartao titulo="Planilha completa" descricao="Migre alunos com pesos, treinos e dietas de outra plataforma de uma vez."
      acoes={<Botao rotulo="Importar planilha completa" Icone={FileSpreadsheet} aoTocar={() => router.push(CAMINHO_PLANILHA_COMPLETA as Href)} />}>
      <ListaComIcones itens={REGRAS_DA_PLANILHA_COMPLETA} />
    </Cartao>
  );
}
