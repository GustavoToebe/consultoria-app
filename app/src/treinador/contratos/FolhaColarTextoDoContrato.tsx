import { ClipboardPaste, Hash, Heading, List } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { LIMITES_DO_CONTRATO } from '../../api/contratos';
import { htmlDoTextoColado } from '../../dominio/textoColadoDoContrato';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { PreviaFolhaDocumento, sanitizarHtmlEditor } from '../../ui/editor/EditorDocumentoRico';
import { Folha } from '../../ui/Folha';
import { ListaComIcones } from '../../ui/ListaComIcones';
import { Texto } from '../../ui/Texto';

const EXEMPLO = 'CONTRATO DE CONSULTORIA\n\nContratante: #ALUNO.NOME#, CPF #ALUNO.CPF#.\n1. Do objeto\n- Treino mensal\n- Ajustes por mensagem';

/**
 * "Colar texto" do editor de modelo de contrato (11/12): o treinador cola o texto do Word, do Google Docs, de um PDF ou do
 * WhatsApp e vê na hora como fica (títulos, parágrafos, listas e as #TAGS# como estão). "Trazer para o editor" só troca o
 * texto do rascunho; quem chama confirma antes se já havia texto alterado (`confirmacao` fica dentro da folha, por causa
 * do portal). O texto colado fica só nesta tela.
 */
export function FolhaColarTextoDoContrato({ aoFechar, aoTrazer, confirmacao }: {
  aoFechar: () => void;
  aoTrazer: (html: string) => void;
  confirmacao?: ReactNode;
}) {
  const [texto, setTexto] = useState('');
  const html = sanitizarHtmlEditor(htmlDoTextoColado(texto), false);
  return (
    <Folha
      visivel
      titulo="Colar texto do contrato"
      aoFechar={aoFechar}
      rodape={
        <>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoFechar} />
          <Botao rotulo="Trazer para o editor" aoTocar={() => aoTrazer(html)} desabilitado={!html} motivo="Cole o texto do contrato primeiro." />
        </>
      }>
      <ListaComIcones itens={[
        { icone: ClipboardPaste, texto: 'Copie o contrato do Word, do Google Docs, de um PDF ou do WhatsApp e cole aqui.' },
        { icone: Heading, texto: 'Linhas curtas em MAIÚSCULAS e “1. Título” viram título.' },
        { icone: List, texto: 'Linhas com “- ”, “• ” ou “1) ” viram lista.' },
        { icone: Hash, texto: 'As #TAGS# ficam como estão.' },
      ]} />
      <Campo
        rotulo="Texto do contrato colado"
        valor={texto}
        aoMudar={setTexto}
        linhas={10}
        maxLength={LIMITES_DO_CONTRATO.textoDoModelo}
        placeholder={EXEMPLO}
        autoCorrect={false}
      />
      {html ? (
        <View style={estilos.previa} accessibilityLiveRegion="polite">
          <Texto variante="rotulo">Prévia</Texto>
          <PreviaFolhaDocumento conteudo={html} titulo="Prévia do texto colado" selecionavel permitirLinks={false} formato="HTML" />
        </View>
      ) : null}
      {confirmacao}
    </Folha>
  );
}

const estilos = StyleSheet.create({
  previa: { gap: espaco(1) },
});
