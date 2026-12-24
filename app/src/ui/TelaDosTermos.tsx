import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import * as rotas from '../api/rotas';
import type { DocumentoDeTermos, TermosVigentes } from '../api/tipos';
import { colunasDosTermos, VAO_DOS_TERMOS, type ColunasDosTermos } from '../dominio/colunasDosTermos';
import { linhaDaVersao, secoesDoDocumento, type SecaoDoDocumento } from '../dominio/termos';
import { useSessao } from '../sessao/SessaoProvider';
import { espaco } from '../tema/tokens';
import { Abas } from './Abas';
import { AlvoDeRolagem } from './AlvoDeRolagem';
import { Cabecalho } from './Cabecalho';
import { Carregando, MensagemErro } from './Estados';
import { textoDoErro } from './erros';
import { IndiceDosTermos, IrParaSecao, useFixoAoRolar } from './IndiceDosTermos';
import { BaixarPdf, NotasParaOAdvogado } from './LateralDosTermos';
import { useRolagem } from './RolagemComTopo';
import { Selo } from './Selo';
import { Tela } from './Tela';
import { DocumentoDosTermos } from './TextosDosTermos';
import { useAreaDaTela } from './useAreaDaTela';
import { useCarregar } from './useCarregar';

/** As abas e o valor delas no link (`?aba=aviso-de-privacidade`: dá para mandar o link direto de um documento). */
const ABAS: { valor: DocumentoDeTermos['id']; rotulo: string; link: string }[] = [
  { valor: 'TERMO_USO', rotulo: 'Termo de uso', link: 'termo-de-uso' },
  { valor: 'AVISO_PRIVACIDADE', rotulo: 'Aviso de privacidade', link: 'aviso-de-privacidade' },
];
/** Trocar de aba volta ao começo do documento novo: o topo da página ou, com as notas em cima, as abas. */
const TOPO_DOS_TERMOS = 'topo-dos-termos';
const ABAS_DOS_TERMOS = 'abas-dos-termos';

/**
 * Releitura do termo de uso e do aviso de privacidade (já aceitos), na equipe e no aluno (pedido de 11/12). Cabeçalho que
 * não gruda (título, versão com a data do aceite, selo de rascunho só da equipe e "Baixar PDF" à direita), as abas dos dois
 * documentos (a aba fica no link; um documento por vez) e, pela largura medida (`dominio/colunasDosTermos`), até três
 * áreas centralizadas e com no máximo 1400: o índice "Nesta página" à esquerda, parado na lateral ao rolar | o texto numa
 * coluna de leitura de até 720, nunca em várias colunas | as notas para o advogado, só da equipe e só quando existem. No
 * estreito, o índice vira o "Ir para seção" no topo do documento e as notas sobem para cima das abas. O aluno nunca vê selo
 * de rascunho nem nota interna. A seta de voltar vem do `Cabecalho` (origem: Perfil ou Conta). `embutida` (item aberto ao
 * lado do menu de Configurações, 11/12): o bloco encosta à esquerda, junto do menu, e a sobra fica só à direita.
 */
export function TelaDosTermos({ embutida = false }: { embutida?: boolean }) {
  const { usuario } = useSessao();
  return (
    <Tela bordas={['top']}>
      <CorpoDosTermos equipe={usuario?.papel !== 'ALUNO'} embutida={embutida} />
    </Tela>
  );
}

/** Dentro da `Tela`: só aqui o `useRolagem` (o toque no índice) e o `useAreaDaTela` (as colunas) enxergam a tela. */
function CorpoDosTermos({ equipe, embutida }: { equipe: boolean; embutida: boolean }) {
  const termos = useCarregar('termos', () => rotas.termos());
  const { aba: pedida } = useLocalSearchParams<{ aba?: string | string[] }>();
  const aba = ABAS.find((a) => a.link === (Array.isArray(pedida) ? pedida[0] : pedida)) ?? ABAS[0];
  const { rolarAte } = useRolagem();
  const { largura } = useAreaDaTela();
  // Antes da primeira medida não desenha nada: sem isso o título nasceria num lugar e pularia para o centro.
  if (!largura) return null;
  const dados = termos.dados;
  const documento = dados?.documentos.find((d) => d.id === aba.valor);
  const secoes = documento ? secoesDoDocumento(documento.id, documento.texto) : [];
  const notas = equipe && dados?.notasInternas?.length ? dados : null;
  // Carregando, o arranjo conta com o índice e (na equipe) com as notas: o cabeçalho não muda de largura quando o texto chega.
  const colunas = colunasDosTermos(largura, { indice: !dados || secoes.length > 0, notas: dados ? !!notas : equipe });
  // As notas em cima das abas podem passar de uma janela inteira no celular: voltar ao topo esconderia o documento.
  const notasNoTopo = colunas.arranjo !== 'notas' ? notas : null;
  const trocarDeAba = (valor: DocumentoDeTermos['id']) => {
    if (valor === aba.valor) return;
    router.setParams({ aba: ABAS.find((a) => a.valor === valor)?.link });
    rolarAte([notasNoTopo ? ABAS_DOS_TERMOS : TOPO_DOS_TERMOS]);
  };
  return (
    <View testID="bloco-dos-termos" style={[estilos.bloco, embutida && estilos.aoLadoDoMenu, { maxWidth: colunas.conjunto }]}>
      <AlvoDeRolagem chave={TOPO_DOS_TERMOS}>
        <Cabecalho titulo="Termos e privacidade" descricao="O termo de uso e o aviso de privacidade que você aceitou para usar o app, para reler quando quiser."
          subtitulo={dados ? linhaDaVersao(dados.versao, dados.aceitoEm) : undefined}
          depoisDaAjuda={equipe && dados?.rascunho ? <Selo texto="Rascunho em revisão" tipo="atencao" /> : undefined}
          acoes={dados ? <BaixarPdf termos={dados} /> : undefined} />
      </AlvoDeRolagem>
      {termos.erro ? (
        <MensagemErro texto={textoDoErro(termos.erro)} erro={termos.erro} tentarDeNovo={termos.recarregar} />
      ) : !dados ? (
        <Carregando />
      ) : (
        <>
          {notasNoTopo ? <View testID="notas-no-topo" style={estilos.notasNoTopo}><NotasParaOAdvogado termos={notasNoTopo} /></View> : null}
          <AlvoDeRolagem chave={ABAS_DOS_TERMOS}>
            <Abas abas={ABAS} ativa={aba.valor} aoMudar={trocarDeAba} vao={espaco(3)}>
              {!documento ? (
                <MensagemErro texto="Não foi possível carregar o texto." tentarDeNovo={termos.recarregar} />
              ) : (
                <Leitura key={documento.id} documento={documento} secoes={secoes} colunas={colunas} notas={colunas.arranjo === 'notas' ? notas : null} />
              )}
            </Abas>
          </AlvoDeRolagem>
        </>
      )}
    </View>
  );
}

/** O documento aberto: índice (ou "Ir para seção") | coluna de leitura | notas. */
function Leitura({ documento, secoes, colunas, notas }: {
  documento: DocumentoDeTermos;
  secoes: readonly SecaoDoDocumento[];
  colunas: ColunasDosTermos;
  notas: TermosVigentes | null;
}) {
  const fixo = useFixoAoRolar();
  const texto = (
    <View testID="leitura-dos-termos" style={[estilos.texto, { width: colunas.texto }]}>
      <DocumentoDosTermos documento={documento} />
    </View>
  );
  if (colunas.arranjo === 'texto') {
    return (
      <>
        <IrParaSecao titulo={documento.titulo} secoes={secoes} />
        {texto}
      </>
    );
  }
  return (
    <View style={estilos.colunas}>
      <IndiceDosTermos secoes={secoes} />
      {texto}
      {notas && colunas.arranjo === 'notas' ? (
        <View testID="notas-dos-termos" role="complementary" aria-label="Notas para a revisão do advogado" style={[estilos.notas, { width: colunas.notas }, fixo]}>
          <NotasParaOAdvogado termos={notas} />
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  // O bloco inteiro (título incluído) para na soma das áreas e fica no centro (exceção "texto corrido de leitura" do
  // "sem faixa vazia": a sobra da tela larga fica dos dois lados); em Configurações, encostado no menu, só à direita.
  bloco: { width: '100%', alignSelf: 'center', gap: espaco(3) },
  aoLadoDoMenu: { alignSelf: 'flex-start' },
  notasNoTopo: { width: '100%' },
  // `flex-start`: sem isso o índice e as notas esticam até a altura do texto e o `sticky` não fica parado.
  colunas: { flexDirection: 'row', alignItems: 'flex-start', gap: VAO_DOS_TERMOS },
  texto: { maxWidth: '100%', flexShrink: 1, minWidth: 0 },
  notas: { flexShrink: 0, alignSelf: 'flex-start' },
});
