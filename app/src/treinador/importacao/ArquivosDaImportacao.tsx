import { Eye, FileImage, FileSpreadsheet, FileText, FileType, MessageSquareText, RefreshCw, RotateCw, Sheet, Trash2, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { chipsDoArquivo, motivoDoErroDoArquivo, textoDosChips, type ChipDoArquivo } from '../../dominio/importacaoAssistida';
import type { ArquivoResumo } from '../../servicos/importacaoAssistida';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, RAIO, type ChaveDeIdentificacao } from '../../tema/tokens';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { IconeBotao } from '../../ui/IconeBotao';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';

/** Largura mínima de um cartão e o máximo por linha no largo (3 ou 4, conforme cabe). */
const MINIMO_DO_CARTAO = 260;
const MAXIMO_POR_LINHA = 4;
const VAO = espaco(1);
const ESPERA = 'Aguarde a ação em andamento terminar.';

/** Ícone e cor de identificação do tipo do arquivo (no lugar do "PDF" solto); o texto colado fica neutro. */
const TIPOS: Record<string, { Icone: LucideIcon; cor?: ChaveDeIdentificacao; nome: string }> = {
  PDF: { Icone: FileText, cor: 'MAGENTA', nome: 'PDF' },
  DOCX: { Icone: FileType, cor: 'AZUL', nome: 'Documento do Word' },
  XLSX: { Icone: FileSpreadsheet, cor: 'CIANO', nome: 'Planilha do Excel' },
  CSV: { Icone: Sheet, cor: 'INDIGO', nome: 'Planilha CSV' },
  JPG: { Icone: FileImage, cor: 'VIOLETA', nome: 'Imagem' },
  PNG: { Icone: FileImage, cor: 'VIOLETA', nome: 'Imagem' },
};
const TEXTO_COLADO = { Icone: MessageSquareText, cor: undefined, nome: 'Texto colado' };
export const tipoDoArquivo = (formato: string) => TIPOS[formato?.toUpperCase()] ?? TEXTO_COLADO;

/** Cabendo, 4 por linha (3 se só cabem 3); a última linha estica, então nunca sobra buraco. */
export function colunasDosArquivos(quantos: number, largura: number): number {
  const cabem = Math.floor((largura + VAO) / (MINIMO_DO_CARTAO + VAO));
  return Math.max(1, Math.min(quantos, MAXIMO_POR_LINHA, cabem));
}

/** Os chips de um arquivo ou do resumo da etapa: o `Selo` e, quando ele resume demais, o porquê numa dica ⓘ. */
export function ChipsDosArquivos({ chips, rotulo }: { chips: readonly ChipDoArquivo[]; rotulo: string }) {
  return (
    <View accessibilityLabel={`${rotulo}: ${textoDosChips(chips)}`} style={estilos.chips}>
      {chips.map((c) => (
        <View key={c.texto} style={estilos.chip}>
          <Selo texto={c.texto} tipo={c.tipo} pilula />
          {c.dica ? <DicaDeTexto rotulo={`Por que "${c.texto}"`} texto={c.dica} /> : null}
        </View>
      ))}
    </View>
  );
}

/**
 * Os arquivos e textos da sessão em cartões compactos (15/12), numa grade de 1 a 4 colunas: o ícone colorido do tipo,
 * o nome numa linha (reticências; o nome inteiro na dica do navegador e no leitor de tela) e os chips das páginas e de
 * como foi lido (`chipsDoArquivo`). O arquivo não lido tem a borda vermelha e a mensagem de sempre. Com `acoes` (3A),
 * cada página se resolve sozinha: ver, girar (imagem), trocar e excluir, sem refazer as outras.
 */
export function ArquivosDaImportacao({ arquivos, acoes }: {
  arquivos: readonly ArquivoResumo[];
  acoes?: {
    ocupado: boolean;
    aoVer: (a: ArquivoResumo) => void;
    aoGirar: (a: ArquivoResumo) => void;
    aoTrocar: (a: ArquivoResumo) => void;
    aoExcluir: (a: ArquivoResumo) => void;
  };
}) {
  const { cores, identificacao } = useTema();
  const [largura, setLargura] = useState(0);
  const colunas = colunasDosArquivos(arquivos.length, largura);
  const linhas: ArquivoResumo[][] = [];
  for (let i = 0; i < arquivos.length; i += colunas) linhas.push(arquivos.slice(i, i + colunas));

  return (
    <View role="list" aria-label="Arquivos da importação" style={estilos.grade} onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
      {linhas.map((linha, l) => (
        <View key={l} style={estilos.linha}>
          {linha.map((arq) => {
            const tipo = tipoDoArquivo(arq.formato);
            const cor = tipo.cor ? identificacao[tipo.cor].cor : cores.textoSuave;
            const erro = !!arq.erroCodigo;
            return (
              <View key={arq.id} role="listitem" testID={`arquivo-${arq.id}`}
                style={[estilos.cartao, erro
                  ? { borderColor: cores.perigo, backgroundColor: cores.perigoSuave }
                  : { borderColor: cores.divisor, backgroundColor: cores.superficie }]}>
                <View style={[estilos.icone, { backgroundColor: tipo.cor ? identificacao[tipo.cor].fundo : cores.superficie2 }]}
                  accessibilityLabel={tipo.cor ? `${tipo.nome} (${arq.formato.toUpperCase()})` : tipo.nome} role="img">
                  <tipo.Icone size={20} color={cor} aria-hidden />
                </View>
                <View style={estilos.textos}>
                  <View
                    // O nome inteiro na dica do navegador (o `title` do elemento); o RN-web não repassa a prop.
                    ref={(no: View | null) => { if (no && Platform.OS === 'web') (no as unknown as HTMLElement).setAttribute?.('title', arq.nomeOriginal); }}>
                    <Texto numberOfLines={1} style={estilos.nome}>{arq.nomeOriginal}</Texto>
                  </View>
                  <ChipsDosArquivos chips={chipsDoArquivo(arq)} rotulo={`Leitura de ${arq.nomeOriginal}`} />
                  {erro ? <Texto variante="pequeno" cor={cores.perigo}>{motivoDoErroDoArquivo(arq.erroCodigo!)}</Texto> : null}
                  {acoes ? (
                    <View style={estilos.acoes}>
                      <IconeBotao Icone={Eye} rotulo={`Ver ${arq.nomeOriginal}`} desabilitado={acoes.ocupado} motivo={ESPERA} aoTocar={() => acoes.aoVer(arq)} />
                      {arq.formato === 'JPG' || arq.formato === 'PNG' ? (
                        <IconeBotao Icone={RotateCw} rotulo={`Girar ${arq.nomeOriginal}`} desabilitado={acoes.ocupado} motivo={ESPERA} aoTocar={() => acoes.aoGirar(arq)} />
                      ) : null}
                      <IconeBotao Icone={RefreshCw} rotulo={`Trocar ${arq.nomeOriginal}`} desabilitado={acoes.ocupado} motivo={ESPERA} aoTocar={() => acoes.aoTrocar(arq)} />
                      <IconeBotao Icone={Trash2} rotulo={`Excluir ${arq.nomeOriginal}`} desabilitado={acoes.ocupado} motivo={ESPERA} aoTocar={() => acoes.aoExcluir(arq)} />
                    </View>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  grade: { gap: VAO },
  linha: { flexDirection: 'row', gap: VAO, alignItems: 'stretch' },
  cartao: { flex: 1, minWidth: 0, flexDirection: 'row', gap: espaco(1.5), padding: espaco(1.5), borderWidth: 1, borderRadius: RAIO },
  icone: { width: 36, height: 36, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  textos: { flex: 1, minWidth: 0, gap: espaco(0.75) },
  nome: { fontFamily: fontes.semi },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(0.75) },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(0.5) },
});
