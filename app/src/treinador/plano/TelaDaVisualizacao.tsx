import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Eye, FileDown, Loader, Pencil } from 'lucide-react-native';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { PlanoResumo, VersaoResumo } from '../../api/tipos';
import { visibilidadeDoPlano } from '../../dominio/barraDoEditor';
import { rotuloAgendado } from '../../dominio/liberacaoDePlano';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { textoDoErro } from '../../ui/erros';
import { depoisDeFecharAsFolhas } from '../../ui/historicoDasFolhas';
import { IconeBotao } from '../../ui/IconeBotao';
import { NoPlano } from '../../ui/NoPlano';
import { Selo } from '../../ui/Selo';
import { FolhaVerComoAluno, type PreviaDoPlano } from './FolhaVerComoAluno';
import { SeloDeVisibilidade } from './SeloDeVisibilidade';
import { TelaDoEditor, useCabecalhoUnico } from './TelaDoEditor';

/** O que o aluno vê do plano (o mesmo selo do editor): versão, data da última publicação e agendamento. */
export function visibilidadeDoEstado(e: { plano: PlanoResumo; versoes: VersaoResumo[] }) {
  return visibilidadeDoPlano({
    versao: e.plano.versaoPublicada,
    alterado: e.plano.rascunhoAlteradoDepoisDePublicar,
    publicadoEm: e.versoes.at(-1)?.publicadoEm ?? e.plano.publicadoEm,
    agendado: e.plano.liberarEm ? rotuloAgendado(e.plano.liberarEm) : null,
  });
}

interface Props {
  /** Trilha, título, subtítulo, ⓘ e voltar: os mesmos do editor do item. */
  cabecalho: ComponentProps<typeof Cabecalho>;
  /** O selo do que o aluno vê (plano do aluno); modelo não tem. */
  visibilidade?: { texto: string; tipo: 'sucesso' | 'neutro' };
  /** "Ver como o aluno": a cópia do que está na tela na hora do toque. */
  previa?: () => PreviaDoPlano;
  /** PDF do plano do aluno (só com a funcionalidade `PDF`): `versao` 0 = do rascunho. `gerar` nunca salva (R1). */
  pdf?: { versao: number; gerar: () => Promise<void> };
  /** O editor do item, só para quem tem o `*_ALTERAR`; nulo = quem só vê (sem "Editar"). */
  editar: Href | null;
  /** Colunas da `TelaDoEditor` (o corpo usa `useDuasColunas`/`useTresColunas`). */
  colunas?: boolean;
  children: ReactNode;
}

/**
 * A casca da visualização de um item com editor (Frente 4, `docs/planos/modo-somente-leitura.md`): a `TelaDoEditor` com o
 * cabeçalho do editor, o selo "Somente leitura" (neutro, para quem vê e para quem edita) e o do que o aluno vê, e só
 * ações de leitura: "Ver como o aluno", "PDF" e "Editar" (cor de ação, o lugar do "Publicar" no editor) para quem pode.
 * Na web a partir de 768 px tudo vai na linha do título, que rola com a página; no celular, o título rola e os selos e as
 * ações ficam na barra fixa, como no editor. Nenhum controle de escrita, nenhuma guarda de saída: nada se altera aqui.
 */
export function TelaDaVisualizacao({ cabecalho, visibilidade, previa, pdf, editar, colunas, children }: Props) {
  const unico = useCabecalhoUnico();
  const { avisar } = useAviso();
  // `?ver=aluno` (Primeiros passos do Início): já abre em "Ver como o aluno"; fechar tira do endereço.
  const { ver } = useLocalSearchParams<{ ver?: string }>();
  const [aberta, setAberta] = useState<PreviaDoPlano | null>(() => (ver === 'aluno' && previa ? previa() : null));
  const fechar = () => {
    setAberta(null);
    // A folha da prévia ocupa uma entrada do histórico com o mesmo endereço: tirar o `?ver` antes de ela voltar seria desfeito.
    if (ver) depoisDeFecharAsFolhas(() => router.setParams({ ver: undefined }));
  };
  const [gerando, setGerando] = useState(false);
  const gerarPdf = () => {
    if (!pdf || gerando) return;
    setGerando(true);
    pdf.gerar().catch((erro: unknown) => avisar(textoDoErro(erro), 'perigo')).finally(() => setGerando(false));
  };
  const rotuloDoPdf = pdf?.versao ? `PDF da versão ${pdf.versao}` : 'PDF do rascunho';
  const selos = (
    <View style={estilos.selos}>
      <Selo corpo pilula texto="Somente leitura" />
      {visibilidade ? <SeloDeVisibilidade visibilidade={visibilidade} /> : null}
    </View>
  );
  const acoes = (
    <View style={estilos.acoes} accessibilityRole="toolbar" accessibilityLabel="Ações da visualização">
      {previa ? (unico
        ? <Botao rotulo="Ver como o aluno" tipo="fantasma" Icone={Eye} aoTocar={() => setAberta(previa())} />
        : <IconeBotao Icone={Eye} rotulo="Ver como o aluno" aoTocar={() => setAberta(previa())} />) : null}
      {pdf ? (
        <NoPlano funcionalidade="PDF">
          {unico
            ? <Botao rotulo={pdf.versao ? `PDF v${pdf.versao}` : 'PDF (rascunho)'} tipo="fantasma" Icone={FileDown} carregando={gerando} aoTocar={gerarPdf} />
            : <IconeBotao Icone={gerando ? Loader : FileDown} rotulo={rotuloDoPdf} desabilitado={gerando} aoTocar={gerarPdf} />}
        </NoPlano>
      ) : null}
      {editar ? <Botao rotulo="Editar" tipo="acao" Icone={Pencil} aoTocar={() => router.push(editar)} /> : null}
    </View>
  );
  return (
    <TelaDoEditor
      colunas={colunas}
      tresDesde="larga"
      cabecalhoRola
      cabecalho={unico ? <Cabecalho {...cabecalho} setaNaTrilha acoesNaLinha acoes={acoes} depoisDaAjuda={selos} /> : <Cabecalho {...cabecalho} />}
      barra={unico ? null : <View style={estilos.barra}>{selos}{acoes}</View>}>
      {children}
      {aberta ? <FolhaVerComoAluno previa={aberta} aoFechar={fechar} /> : null}
    </TelaDoEditor>
  );
}

const estilos = StyleSheet.create({
  selos: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  barra: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: espaco(1), marginLeft: 'auto', maxWidth: '100%' },
});
