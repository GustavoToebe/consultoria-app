import { requestPermissionsAsync, saveToLibraryAsync } from 'expo-media-library/legacy';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import type Svg from 'react-native-svg';

import { ErroDoCartao } from './erroDoCartao';
import { novoArquivoTemporario } from '../../offline/arquivosTemporarios';

/** `stories`: o compartilhar do sistema com o Instagram na lista; `compartilhar`: o "Mais"; `baixar`: a galeria. */
export type ModoDeSaida = 'stories' | 'compartilhar' | 'baixar';

export interface Dimensoes {
  largura: number;
  altura: number;
}

/** Outro cartão que sai pelo mesmo caminho (a patente nova): o `id` de quem o envolve (web) e o título do compartilhar. */
export interface OutroCartao { id: string; titulo: string }

/** Texto da galeria sem permissão: diz o que fazer, sem travar a tela. */
export const SEM_PERMISSAO_DA_GALERIA =
  'Sem permissão para salvar na galeria. Libere "Fotos" para o Overtraining nos ajustes do aparelho ou toque em "Mais" para salvar por lá.';

/**
 * Android abaixo do 13 (API 33): o `saveToLibraryAsync` exige `WRITE_EXTERNAL_STORAGE`, que o `app.json` bloqueia (só
 * escrita, nada de ler a galeria). Nesses aparelhos "Baixar" abre o compartilhar do sistema, onde há "Salvar na galeria".
 */
const SEM_GRAVAR_DIRETO = Platform.OS === 'android' && Number(Platform.Version) < 33;
export const SALVE_PELO_COMPARTILHAR = 'Neste aparelho o app não grava direto na galeria, por isso abrimos o compartilhar: use "Salvar na galeria" por lá.';

/** Celular: as três saídas (o Stories e o "Mais" abrem o compartilhar do sistema; "Baixar" grava na galeria). */
export function modosDeSaida(): ModoDeSaida[] {
  return ['stories', 'compartilhar', 'baixar'];
}

function pngEmBase64(svg: Svg, d: Dimensoes): Promise<string> {
  return new Promise((resolver, rejeitar) => {
    try {
      svg.toDataURL((base64) => (base64 ? resolver(base64) : rejeitar(new Error('vazio'))), { width: d.largura, height: d.altura });
    } catch (erro) {
      rejeitar(erro);
    }
  });
}

/** O mesmo PNG do "Baixar", como `data:` (o "Publicar na comunidade" o reduz a JPEG e envia como foto do mural). */
export async function pngDoCartao(svg: Svg | null, d: Dimensoes): Promise<string> {
  if (!svg) throw new ErroDoCartao('O cartão ainda não está pronto.');
  return `data:image/png;base64,${await pngEmBase64(svg, d)}`;
}

/**
 * Celular: o `Svg` da prévia vira PNG na proporção escolhida (`toDataURL`), gravado na pasta dos temporários (apagada no
 * próximo arquivo e no "Sair"). "Baixar" pede a permissão de galeria só agora, só de escrita (`writeOnly`, iOS "só
 * adicionar"; o app não declara leitura), e grava com `saveToLibraryAsync` do `legacy`: é a chamada que a documentação
 * garante com a permissão de só adicionar (o `Asset.create` da API nova devolve o item e pode pedir leitura no iOS).
 * Nada vai ao servidor.
 */
export async function exportarCartao(svg: Svg | null, nome: string, modo: ModoDeSaida, d: Dimensoes, outro?: OutroCartao): Promise<string | null> {
  if (!svg) throw new ErroDoCartao('O cartão ainda não está pronto.');
  const pelaGaleria = modo === 'baixar' && !SEM_GRAVAR_DIRETO;
  if (pelaGaleria) {
    const permissao = await requestPermissionsAsync(true, ['photo']);
    if (!permissao.granted) throw new ErroDoCartao(SEM_PERMISSAO_DA_GALERIA);
  } else if (!(await Sharing.isAvailableAsync())) {
    throw new ErroDoCartao('Este aparelho não consegue compartilhar arquivos.');
  }
  const base64 = await pngEmBase64(svg, d);
  const arquivo = novoArquivoTemporario(nome);
  arquivo.write(base64, { encoding: 'base64' });
  if (pelaGaleria) {
    await saveToLibraryAsync(arquivo.uri);
    return 'Imagem salva na galeria.';
  }
  // shortcut: sem App ID da Meta, usa o compartilhamento do sistema; trocar quando houver o App ID (esquema
  // instagram-stories://share com `source_application`).
  await Sharing.shareAsync(arquivo.uri, {
    mimeType: 'image/png',
    UTI: 'public.png',
    dialogTitle: modo === 'stories' ? 'Postar nos Stories' : modo === 'baixar' ? 'Salvar imagem' : outro?.titulo ?? 'Compartilhar treino',
  });
  return modo === 'baixar' ? SALVE_PELO_COMPARTILHAR : null;
}
