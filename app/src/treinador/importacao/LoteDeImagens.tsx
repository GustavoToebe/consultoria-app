import { ArrowDown, ArrowUp, FileText, RotateCw, Upload, X } from 'lucide-react-native';
import { useEffect, useMemo } from 'react';
import { Image, Platform, StyleSheet, View } from 'react-native';

import { ehImagem, moverNoLote } from '../../dominio/importacaoAssistida';
import { plural } from '../../dominio/formatos';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { IconeBotao } from '../../ui/IconeBotao';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Texto } from '../../ui/Texto';
import type { ArquivoEscolhido } from './formularioDaImportacao';

export type ArquivoDoLote = ArquivoEscolhido & { chave: string };

/** O print em miniatura (a ordem se escolhe pelo que se vê, não pelo nome); os outros arquivos levam o ícone. */
function Miniatura({ arquivo }: { arquivo: ArquivoDoLote }) {
  const { cores } = useTema();
  const { nome, parte } = arquivo;
  const uri = useMemo(() => {
    if (!ehImagem(nome)) return null;
    return Platform.OS === 'web' ? URL.createObjectURL(parte as Blob) : (parte as { uri: string }).uri;
  }, [nome, parte]);
  useEffect(() => () => { if (uri && Platform.OS === 'web') URL.revokeObjectURL(uri); }, [uri]);
  return uri
    ? <Image source={{ uri }} style={[estilos.miniatura, { backgroundColor: cores.superficie3 }]} resizeMode="cover" aria-hidden />
    : <View style={[estilos.miniatura, { backgroundColor: cores.superficie3 }]}><FileText size={20} color={cores.textoSuave} aria-hidden /></View>;
}

/** O lote à espera do envio: a ordem da lista é a ordem em que os arquivos sobem e são lidos. */
export function LoteDeImagens({ arquivos, ocupado, enviando, aoOrdenar, aoGirar, aoTirar, aoEnviar, aoDescartar }: {
  arquivos: readonly ArquivoDoLote[];
  ocupado: boolean;
  enviando: boolean;
  aoOrdenar: (arquivos: ArquivoDoLote[]) => void;
  /** Gira a imagem 90° no aparelho, antes de subir. */
  aoGirar: (chave: string) => void;
  aoTirar: (chave: string) => void;
  aoEnviar: () => void;
  aoDescartar: () => void;
}) {
  const { cores } = useTema();
  const espera = 'Aguarde a ação em andamento terminar.';
  return (
    <View style={[estilos.caixa, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
      <Texto variante="bloco">Confira a ordem antes de enviar</Texto>
      <View role="list" aria-label="Lote para enviar">
        {arquivos.map((a, i) => (
          <View key={a.chave} role="listitem" style={[estilos.item, i > 0 && { borderTopWidth: 1, borderTopColor: cores.divisor }]}>
            <Texto numerico variante="suave">{i + 1}</Texto>
            <Miniatura arquivo={a} />
            <Texto style={estilos.nome} numberOfLines={2}>{a.nome}</Texto>
            <IconeBotao Icone={ArrowUp} rotulo={`Mover ${a.nome} para cima`} desabilitado={ocupado || i === 0}
              motivo={ocupado ? espera : 'Já é o primeiro.'} aoTocar={() => aoOrdenar(moverNoLote(arquivos, i, -1))} />
            <IconeBotao Icone={ArrowDown} rotulo={`Mover ${a.nome} para baixo`} desabilitado={ocupado || i === arquivos.length - 1}
              motivo={ocupado ? espera : 'Já é o último.'} aoTocar={() => aoOrdenar(moverNoLote(arquivos, i, 1))} />
            {ehImagem(a.nome) ? <IconeBotao Icone={RotateCw} rotulo={`Girar ${a.nome}`} desabilitado={ocupado} motivo={espera} aoTocar={() => aoGirar(a.chave)} /> : null}
            <IconeBotao Icone={X} rotulo={`Tirar ${a.nome} do lote`} desabilitado={ocupado} motivo={espera} aoTocar={() => aoTirar(a.chave)} />
          </View>
        ))}
      </View>
      <LinhaDeAcoes>
        <Botao rotulo={`Enviar ${plural(arquivos.length, 'arquivo', 'arquivos')}`} tipo="acao" Icone={Upload} carregando={enviando}
          desabilitado={ocupado && !enviando} motivo={espera} aoTocar={aoEnviar} />
        <Botao rotulo="Descartar o lote" tipo="secundario" desabilitado={ocupado} motivo={espera} aoTocar={aoDescartar} />
      </LinhaDeAcoes>
    </View>
  );
}

const estilos = StyleSheet.create({
  caixa: { borderWidth: 1, borderRadius: RAIO, padding: espaco(2), gap: espaco(1.5) },
  // Quatro botões por linha: no celular o nome desce para não espremer.
  item: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1), paddingVertical: espaco(1) },
  miniatura: { width: 40, height: 56, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  nome: { flex: 1, minWidth: 120 },
});
