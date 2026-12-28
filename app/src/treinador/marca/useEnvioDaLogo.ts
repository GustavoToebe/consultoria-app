import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';

import { enviarLogo, removerLogo } from '../../api/rotas';
import type { Marca } from '../../api/tipos';
import { erroForaDoTeste } from '../../dominio/recursoForaDoTeste';
import { useSessao } from '../../sessao/SessaoProvider';
import { textoDoErro } from '../../ui/erros';
import { comSeletor, FotoRecusada } from '../../aluno/atualizacao/fotos/prepararFoto';
import { anexarLogo, type LogoEscolhida } from './anexarLogo';

export const LOGO_MAXIMO = 512 * 1024;

/** Enviar, trocar e remover uma das logos da consultoria (`escura`: a segunda, para fundo escuro), com as mesmas conferências. */
export function useEnvioDaLogo({ escura = false, aoEnviar, aoRemover }: { escura?: boolean; aoEnviar: (marca: Marca) => void; aoRemover: (marca: Marca) => void }) {
  const { atualizarMarca, emTeste } = useSessao();
  const [enviando, setEnviando] = useState(false);
  // Erro da logo fica no próprio campo (guia de 11/11, pág. 16): a prévia segue com a logo que valia.
  const [erro, setErro] = useState<{ nome?: string | null; motivo: string } | null>(null);
  // Teste grátis: enviar ou trocar a logo fica para depois da assinatura (o `/eu` avisa antes; o 403 da API também). Remover segue.
  const [recusadaNoTeste, setRecusadaNoTeste] = useState(false);
  const foraDoTeste = emTeste || recusadaNoTeste;

  // Galeria e arquivo solto sobre a prévia (web) passam pelas mesmas conferências antes de enviar.
  const enviar = async (logo: LogoEscolhida, tipo: string, tamanho: number | null | undefined) => {
    setErro(null);
    if (tipo !== 'image/png' && tipo !== 'image/jpeg') {
      setErro({ nome: logo.fileName, motivo: 'A logo precisa ser PNG ou JPEG.' });
      return;
    }
    if (tamanho && tamanho > LOGO_MAXIMO) {
      setErro({ nome: logo.fileName, motivo: 'A logo pode ter no máximo 512 KB.' });
      return;
    }
    const dados = new FormData();
    setEnviando(true);
    try {
      await anexarLogo(dados, logo, tipo);
      const marca = await enviarLogo(dados, escura);
      atualizarMarca(marca);
      aoEnviar(marca);
    } catch (e) {
      if (erroForaDoTeste(e)) setRecusadaNoTeste(true);
      else setErro({ nome: logo.fileName, motivo: textoDoErro(e) });
    } finally {
      setEnviando(false);
    }
  };

  return {
    enviando,
    foraDoTeste,
    erros: erro ? [erro] : [],
    escolher: async () => {
      setErro(null);
      const r = await comSeletor(() => ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsMultipleSelection: false }))
        .catch((e: unknown) => { setErro({ motivo: e instanceof FotoRecusada ? e.message : textoDoErro(e) }); return null; });
      if (!r || r.canceled || !r.assets[0]) return;
      const a = r.assets[0];
      await enviar(a, a.mimeType ?? (a.uri.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg'), a.fileSize);
    },
    soltar: (arquivo: File) => {
      if (enviando || foraDoTeste) return;
      void enviar({ uri: '', fileName: arquivo.name, file: arquivo }, arquivo.type, arquivo.size);
    },
    remover: () => {
      setErro(null);
      removerLogo(escura).then(
        (marca) => { atualizarMarca(marca); aoRemover(marca); },
        (e: unknown) => setErro({ motivo: textoDoErro(e) }),
      );
    },
  };
}
