import { ClipboardPaste, Layers, ListChecks, Video } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { lerMobilidadeDeTexto, modoDeTrazer, SECOES_MAXIMAS, secoesQueCabem, textoDoResumo } from '../../dominio/importarMobilidadeDeTexto';
import type { ConteudoMobilidade, SecaoMobilidade } from '../../dominio/mobilidade';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Alerta } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { type ItemComIcone, ListaComIcones } from '../../ui/ListaComIcones';
import { Texto } from '../../ui/Texto';
import { LIMITE_DO_TEXTO_COLADO } from '../treino/FolhaImportarDeTexto';

const EXEMPLO = 'Aquecimento\n1. Gato-camelo – 2x10\n2. Rotação torácica: 10 repetições cada lado\n\nMobilidade de quadril\n- 90/90 de quadril 2x8\nhttps://youtu.be/…';

const COMO_COLAR: ItemComIcone[] = [
  { icone: ClipboardPaste, texto: 'Copie a mobilidade do PDF, do Google Docs ou do Word e cole aqui.' },
  { icone: Layers, texto: 'Reconhecemos seções (Aquecimento, Dia A…).' },
  { icone: ListChecks, texto: 'Reconhecemos itens com a prescrição, como “Gato-camelo – 2x10”.' },
  { icone: Video, texto: 'Reconhecemos o link do YouTube na linha do item ou na de baixo.' },
];

/**
 * Colar mobilidade (11/12, o "Colar treino" da mobilidade; a Folha do treino não foi generalizada): o treinador cola o texto
 * do PDF ou do Google Docs e vê, na hora, as seções e os itens entendidos. "Trazer para o editor" só mexe no rascunho (com
 * Desfazer; nada é gravado aqui). O texto fica só nesta tela: nem em log nem no aparelho.
 */
export function FolhaColarMobilidade({ conteudo, aoFechar, aoTrazer }: {
  conteudo: ConteudoMobilidade;
  aoFechar: () => void;
  aoTrazer: (secoes: SecaoMobilidade[]) => void;
}) {
  const [texto, setTexto] = useState('');
  const leitura = lerMobilidadeDeTexto(texto);
  const temTexto = texto.trim().length > 0;
  const cabem = secoesQueCabem(conteudo, leitura.secoes.length);
  const secoes = leitura.secoes.slice(0, cabem);
  const sobraram = leitura.secoes.length - secoes.length;
  const substitui = modoDeTrazer(conteudo) === 'SUBSTITUIR';
  const motivo = !temTexto ? 'Cole o texto da mobilidade primeiro.' : leitura.resumo.itens === 0 ? 'Nenhum item foi reconhecido neste texto.' : `O plano já tem ${SECOES_MAXIMAS} seções, o máximo.`;

  return (
    <Folha
      visivel
      titulo="Colar mobilidade (Docs / PDF)"
      aoFechar={aoFechar}
      rodape={
        <>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoFechar} />
          <Botao rotulo={substitui ? 'Trazer para o editor' : 'Adicionar ao plano'} aoTocar={() => aoTrazer(secoes)} desabilitado={secoes.length === 0} motivo={motivo} />
        </>
      }>
      <ListaComIcones itens={COMO_COLAR} />
      <Campo
        rotulo="Texto da mobilidade"
        valor={texto}
        aoMudar={setTexto}
        linhas={10}
        maxLength={LIMITE_DO_TEXTO_COLADO}
        placeholder={EXEMPLO}
        autoCapitalize="none"
        autoCorrect={false}
      />
      {temTexto ? (
        <View style={estilos.bloco} testID="resumo-da-mobilidade-colada" accessibilityLiveRegion="polite">
          <Texto variante="bloco" nivel={2}>{leitura.resumo.itens > 0 ? textoDoResumo(leitura.resumo) : 'Nada reconhecido ainda'}</Texto>
          {leitura.resumo.itens > 0 ? (
            <Texto variante="suave">
              {leitura.resumo.comVideo > 0 ? `${leitura.resumo.comVideo} com vídeo.` : 'Nenhum vídeo do YouTube.'}
              {leitura.resumo.semPrescricao > 0 ? ` ${leitura.resumo.semPrescricao} sem prescrição: complete no editor.` : ''}
              {substitui ? '' : ' As seções entram no fim do plano.'}
            </Texto>
          ) : <Texto variante="suave">Ponha o nome da seção numa linha e os itens nas seguintes (ex.: “Alongamento de posterior 3x30s”).</Texto>}
        </View>
      ) : null}
      {leitura.avisos.map((a) => <Alerta key={a} tom="atencao" texto={a} />)}
      {sobraram > 0 ? (
        <Alerta tom="atencao" texto={`O plano aceita até ${SECOES_MAXIMAS} seções: ${sobraram === 1 ? 'a última seção lida ficou' : `as últimas ${sobraram} seções lidas ficaram`} de fora.`} />
      ) : null}
      {secoes.map((s, si) => (
        <View key={s.uid} style={estilos.secao} testID="secao-lida">
          <Texto variante="bloco" nivel={3}>{s.titulo || `Seção sem título (${si + 1})`}</Texto>
          {s.itens.map((i) => (
            <View key={i.uid} style={estilos.item} testID="item-lido">
              <Texto style={estilos.nome}>{i.nome}</Texto>
              <Texto variante="suave">{[i.prescricao || 'sem prescrição', i.videoUrl ? 'vídeo' : null, i.observacao ? 'com observação' : null].filter(Boolean).join(' · ')}</Texto>
            </View>
          ))}
        </View>
      ))}
      {leitura.ignoradas.length ? (
        <View style={estilos.bloco}>
          <Texto variante="suave">Linhas que não viraram nada: {leitura.ignoradas.map((l) => `“${l}”`).join(', ')}.</Texto>
        </View>
      ) : null}
    </Folha>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: 4 },
  secao: { gap: espaco(1) },
  item: { gap: 2, paddingLeft: espaco(1) },
  nome: { flexShrink: 1 },
});
