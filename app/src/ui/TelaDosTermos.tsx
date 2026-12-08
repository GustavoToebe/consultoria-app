import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import * as rotas from '../api/rotas';
import type { DocumentoDeTermos, TermosVigentes } from '../api/tipos';
import { colunasDosTermos, VAO_DOS_TERMOS } from '../dominio/colunasDosTermos';
import { blocosDoDocumento, linhaDaVersao, partesDoDocumento, secoesDoDocumento } from '../dominio/termos';
import { useSessao } from '../sessao/SessaoProvider';
import { espaco, LARGURA_TEXTO_CORRIDO } from '../tema/tokens';
import { Abas } from './Abas';
import { Cabecalho } from './Cabecalho';
import { Carregando, MensagemErro } from './Estados';
import { textoDoErro } from './erros';
import { IndiceDosTermos, IndicesDosTermos } from './IndiceDosTermos';
import { BaixarPdf, LateralDosTermos, NotasParaOAdvogado } from './LateralDosTermos';
import { Selo } from './Selo';
import { Tela } from './Tela';
import { DocumentoDosTermos } from './TextosDosTermos';
import { useAreaDaTela } from './useAreaDaTela';
import { useCarregar } from './useCarregar';

/** Coluna do aluno (a mesma das outras telas da Conta). A equipe usa o contêiner das outras telas de Configurações. */
const LARGURA_DO_ALUNO = 720;

const ABAS: { valor: DocumentoDeTermos['id']; rotulo: string }[] = [
  { valor: 'TERMO_USO', rotulo: 'Termo de uso' },
  { valor: 'AVISO_PRIVACIDADE', rotulo: 'Aviso de privacidade' },
];

/**
 * Releitura do termo de uso e do aviso de privacidade (já aceitos), nas duas áreas. Abas "Termo de uso · Aviso de
 * privacidade" e o texto direto na página. Pela largura medida (`dominio/colunasDosTermos`): na tela larga, "Nesta página"
 * à esquerda, o texto até 760 e a coluna "Versão e aceite" com o "Baixar PDF" e as notas do advogado à direita, os três
 * parados ao rolar, colados à esquerda com o título (a sobra, no PC muito largo, fica à direita: é a largura de leitura do texto corrido); mais estreito, só o índice ao
 * lado do texto (ou nem ele) e a versão, o PDF e as notas no topo; mais larga ainda (08/12, arranjo `lado`), os dois
 * documentos lado a lado em colunas de leitura, sem abas (`LadoALado`). O selo "Rascunho em revisão" e as notas são só da equipe:
 * o aluno nunca vê aviso de rascunho nem nota interna. A seta de voltar vem do `Cabecalho` (origem: Perfil ou Conta).
 */
export function TelaDosTermos() {
  const { usuario } = useSessao();
  const aluno = usuario?.papel === 'ALUNO';
  return (
    <Tela bordas={['top']} largura={aluno ? LARGURA_DO_ALUNO : undefined}>
      <CorpoDosTermos equipe={!aluno} />
    </Tela>
  );
}

/** Dentro da `Tela`: só aqui o `useRolagem` (o toque no índice) e o `useAreaDaTela` (as colunas) enxergam a tela. */
function CorpoDosTermos({ equipe }: { equipe: boolean }) {
  const termos = useCarregar('termos', () => rotas.termos());
  const [aba, setAba] = useState<DocumentoDeTermos['id']>('TERMO_USO');
  const { largura } = useAreaDaTela();
  // Antes da primeira medida não desenha nada: sem isso o título nasceria à esquerda e pularia para o centro.
  if (!largura) return null;
  const colunas = colunasDosTermos(largura);
  // Só com a coluna "Versão e aceite" à direita (`tres`) a versão, o PDF e as notas saem do topo.
  const tres = colunas.arranjo === 'tres' ? colunas : null;
  const lado = colunas.arranjo === 'lado' ? colunas : null;
  const documento = termos.dados?.documentos.find((d) => d.id === aba);
  return (
    <View testID="bloco-dos-termos" style={[estilos.bloco, (tres ?? lado) && { maxWidth: (tres ?? lado)?.conjunto }]}>
      <Cabecalho titulo="Termos e privacidade" descricao="O termo de uso e o aviso de privacidade que você aceitou para usar o app, para reler quando quiser."
        subtitulo={termos.dados && !tres ? linhaDaVersao(termos.dados.versao, termos.dados.aceitoEm) : undefined} />
      {termos.erro ? (
        <MensagemErro texto={textoDoErro(termos.erro)} erro={termos.erro} tentarDeNovo={termos.recarregar} />
      ) : !termos.dados ? (
        <Carregando />
      ) : (
        <>
          {!tres ? (
            <>
              <View style={estilos.topo}>
                <BaixarPdf termos={termos.dados} />
                {equipe && termos.dados.rascunho ? <Selo texto="Rascunho em revisão" tipo="atencao" /> : null}
              </View>
              {equipe && termos.dados.notasInternas?.length ? <View style={estilos.notas}><NotasParaOAdvogado termos={termos.dados} /></View> : null}
            </>
          ) : null}
          {lado ? (
            <LadoALado termos={termos.dados} colunasDeTexto={lado.colunasDeTexto} texto={lado.texto} indice={lado.indice} />
          ) : (
          <View style={estilos.colunas}>
            <View style={estilos.principal}>
              <Abas abas={ABAS} ativa={aba} aoMudar={setAba} vao={espaco(3)}>
                {!documento ? (
                  <MensagemErro texto="Não foi possível carregar o texto." tentarDeNovo={termos.recarregar} />
                ) : (
                  <View style={estilos.colunas}>
                    {colunas.arranjo !== 'texto' ? <IndiceDosTermos key={documento.id} secoes={secoesDoDocumento(documento.id, documento.texto)} /> : null}
                    <View testID="leitura-dos-termos" style={estilos.principal}>
                      <DocumentoDosTermos key={documento.id} documento={documento} largura={tres ? tres.texto : undefined} />
                    </View>
                  </View>
                )}
              </Abas>
            </View>
            {tres ? <LateralDosTermos termos={termos.dados} equipe={equipe} largura={tres.lateral} /> : null}
          </View>
          )}
        </>
      )}
    </View>
  );
}

/**
 * Tela larga (08/12, `colunasDosTermos`, arranjo `lado`): os dois documentos à vista, sem abas. Os índices (um cartão por
 * documento) à esquerda, o termo numa coluna de leitura e o aviso (o longo) nas outras; a versão, o PDF e as notas ficam no
 * topo. Cada coluna de texto tem a largura de leitura (540 a 760, ~80 caracteres por linha); o aviso só se parte no começo de
 * uma seção. O primeiro documento da API fica sozinho na primeira coluna; os demais dividem as que sobram.
 */
function LadoALado({ termos, colunasDeTexto, texto, indice }: { termos: TermosVigentes; colunasDeTexto: number; texto: number; indice: number }) {
  const [primeiro, ...outros] = termos.documentos;
  if (!primeiro) return <MensagemErro texto="Não foi possível carregar o texto." />;
  // O que sobra depois da coluna do primeiro documento vai para os outros: o último (o aviso, o mais longo) fica com o resto.
  const colunasDe = (i: number) => (i === outros.length - 1 ? Math.max(1, colunasDeTexto - 1 - (outros.length - 1)) : 1);
  return (
    <View style={estilos.colunas} testID="termos-lado-a-lado">
      <IndicesDosTermos largura={indice} documentos={termos.documentos.map((d) => ({ id: d.id, titulo: d.titulo, secoes: secoesDoDocumento(d.id, d.texto) }))} />
      <View testID="leitura-dos-termos" style={{ width: texto }}>
        <DocumentoDosTermos documento={primeiro} largura={texto} />
      </View>
      {outros.flatMap((d, i) => partesDoDocumento(blocosDoDocumento(d.id, d.texto), colunasDe(i)).map((blocos, parte) => (
        <View key={`${d.id}-${parte}`} testID={`leitura-de-${d.id.toLowerCase()}-${parte + 1}`} style={{ width: texto }}>
          <DocumentoDosTermos documento={d} largura={texto} blocos={blocos} continuacao={parte > 0} />
        </View>
      )))}
    </View>
  );
}

const estilos = StyleSheet.create({
  // O bloco da página (título incluído): na tela larga para na soma das três colunas e fica colado à esquerda da área (exceção "texto
  // corrido de leitura" do teste-guarda "sem faixa vazia", 07/12: ~80 caracteres por linha; a sobra fica à direita, nunca no centro).
  bloco: { width: '100%', alignSelf: 'flex-start', gap: espaco(3) },
  topo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1.5) },
  notas: { maxWidth: LARGURA_TEXTO_CORRIDO, width: '100%' },
  // `flex-start`: sem isso as colunas do índice e da lateral esticam até a altura do texto e o `sticky` não fica parado.
  colunas: { flexDirection: 'row', alignItems: 'flex-start', gap: VAO_DOS_TERMOS },
  principal: { flex: 1, minWidth: 0 },
});
