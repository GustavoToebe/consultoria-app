import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ErroApi } from '../../api/cliente';
import { arquivoDaFotoParaTreinador, linkDoVideoParaTreinador } from '../../api/rotas';
import type { MidiaDaSessao, MidiasDaSessaoResponse } from '../../api/tipos';
import { gradeDasMiniaturas } from '../../dominio/gradeDeFotos';
import { FOTO_INDISPONIVEL, VIDEO_INDISPONIVEL } from '../../dominio/midiaDoTreino';
import { rotuloDaFoto, separarMidias } from '../../dominio/treinoConcluidoNaFicha';
import { espaco, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { ImagemProtegida } from '../../ui/ImagemProtegida';
import { Texto } from '../../ui/Texto';
import { VideoDoTreino } from './VideoDoTreino';

const VAO = espaco(1);
/** Fotos do celular em pé: a miniatura é 3:4, como as fotos de evolução (`fotos/CartaoFotos`). */
const PROPORCAO = 3 / 4;

/**
 * Mídia desligada ou ainda sem a rota (D6: mesma chave das fotos; D13: o APK aponta para a produção antes do deploy): o
 * bloco some sem erro. Qualquer outro erro mostra "Tentar de novo".
 */
const indisponivel = (e: unknown) => e instanceof ErroApi && (e.status === 403 || e.status === 404 || e.status === 503);

export interface FotosAbertas { fotos: MidiaDaSessao[]; indice: number }

/**
 * Fotos e vídeo do treino concluído, vistos pelo treinador (`REGISTRO_LER`). A lista é buscada pela folha (só quando a
 * sessão diz que tem mídia), para abrir uma foto e voltar não buscar de novo. As fotos são servidas pela API com o token (`ImagemProtegida`), numa grade que fecha na largura
 * (`gradeDasMiniaturas`); tocar abre a foto grande na própria folha (`aoAbrirFoto`). O vídeo toca embaixo da grade.
 */
export function MidiasDoTreino({ alunoId, sessaoId, lista, aoAbrirFoto }: {
  alunoId: string; sessaoId: string; aoAbrirFoto: (f: FotosAbertas) => void;
  lista: { dados: MidiasDaSessaoResponse | undefined; erro: unknown; recarregar: () => void };
}) {
  const [largura, setLargura] = useState(0);
  const { dados, erro, recarregar } = lista;
  if (erro && indisponivel(erro)) return null;
  const { fotos, videos } = separarMidias(dados?.midias ?? []);
  if (dados && !fotos.length && !videos.length) return null;
  const grade = gradeDasMiniaturas(largura, VAO);
  return (
    <View style={estilos.bloco} onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
      <Texto variante="bloco" nivel={3}>Fotos e vídeo</Texto>
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : null}
      {!dados && !erro ? <Esqueleto texto="Carregando fotos e vídeo" cartoes={1} /> : null}
      {fotos.length && grade ? (
        <View style={estilos.grade}>
          {fotos.map((f, i) => (
            // Botão próprio: o `imagebutton` da `ImagemProtegida` não vira papel nenhum na web (como em `CartaoFotos`).
            <Pressable key={f.id} accessibilityRole="button" accessibilityLabel={`Abrir ${rotuloDaFoto(i, fotos.length).toLowerCase()}`}
              onPress={() => aoAbrirFoto({ fotos, indice: i })} style={estilos.miniatura}>
              <ImagemProtegida chave={`treino-foto:${f.id}`} carregar={() => arquivoDaFotoParaTreinador(alunoId, sessaoId, f.id)}
                descricao={rotuloDaFoto(i, fotos.length)} tamanho={grade.tamanho} altura={Math.round(grade.tamanho / PROPORCAO)} dentroDeBotao textoSemArquivo={FOTO_INDISPONIVEL} />
            </Pressable>
          ))}
        </View>
      ) : null}
      {videos.map((v) => <VideoDoTreino key={v.id} midia={v} textoSemArquivo={VIDEO_INDISPONIVEL} buscarLink={() => linkDoVideoParaTreinador(alunoId, sessaoId, v.id)} />)}
    </View>
  );
}

/**
 * Foto grande no lugar do corpo da folha: a foto inteira (`contain`), "Foto 2 de 4", anterior e próxima, e "Voltar ao
 * treino". Não usa o `fotos/VisualizadorDeFotos`: o painel dele é da foto de evolução (ângulo, peso, "Enviada por: Aluno, na
 * atualização"), que aqui seria falso.
 */
export function FotoDoTreinoAberta({ alunoId, sessaoId, abertas, aoMudar, aoVoltar }: {
  alunoId: string; sessaoId: string; abertas: FotosAbertas; aoMudar: (indice: number) => void; aoVoltar: () => void;
}) {
  const [largura, setLargura] = useState(0);
  const { fotos, indice } = abertas;
  const foto = fotos[indice];
  if (!foto) return null;
  const titulo = rotuloDaFoto(indice, fotos.length);
  return (
    <View style={estilos.aberta} onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
      <View style={estilos.linha}>
        <Botao rotulo="Voltar ao treino" tipo="secundario" Icone={ChevronLeft} aoTocar={aoVoltar} />
        <Texto variante="bloco" nivel={3} numerico>{titulo}</Texto>
      </View>
      {largura > 0 ? (
        <ImagemProtegida chave={`treino-foto-grande:${foto.id}`} carregar={() => arquivoDaFotoParaTreinador(alunoId, sessaoId, foto.id)}
          descricao={titulo} tamanho={largura} altura={Math.min(Math.round(largura / PROPORCAO), 640)} ajuste="contain" textoSemArquivo={FOTO_INDISPONIVEL} />
      ) : null}
      {fotos.length > 1 ? (
        <View style={estilos.linha}>
          <Botao rotulo="Foto anterior" tipo="secundario" Icone={ChevronLeft} desabilitado={indice === 0} motivo="Esta é a primeira foto."
            aoTocar={() => aoMudar(indice - 1)} />
          <Botao rotulo="Próxima foto" tipo="secundario" Icone={ChevronRight} desabilitado={indice === fotos.length - 1} motivo="Esta é a última foto."
            aoTocar={() => aoMudar(indice + 1)} />
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1.5) },
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: VAO },
  miniatura: { borderRadius: RAIO },
  aberta: { gap: espaco(2) },
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1.5) },
});
