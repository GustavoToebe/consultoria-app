import { useRef, useState } from 'react';

import type { ControleDeFotos, ErroDaFoto, ItemDeFoto } from '../../aluno/atualizacao/fotos/ControleDeFotos';
import { escolherFotos, FotoRecusada, type OrigemDaFoto } from '../../aluno/atualizacao/fotos/prepararFoto';
import type { RespostasAtualizacao } from '../../api/tipos';
import { idsDeFotos, TEXTO_FOTOS_INDISPONIVEIS, vagasDeFoto } from '../../dominio/fotosAtualizacao';
import { LIMITES_QUESTIONARIO } from '../../dominio/questionario';
import { useAviso } from '../../ui/Aviso';
import { textoDoErro } from '../../ui/erros';
import { enviarFotoDaAnamnesePublica, removerFotoDaAnamnesePublica } from './apiAnamnesePublica';
import { TEXTO_MUITAS_TENTATIVAS, TEXTO_SEM_INTERNET, tipoDoErroDaAnamnese } from './errosDaAnamnesePublica';

/**
 * O controle das fotos com a prévia vinda da memória: não há rota pública para baixar a foto enviada, então a miniatura usa o
 * próprio JPEG que acabou de subir. `carregarEnviada` só vale quando o `CampoFotos` passar a usá-lo (pedido ao dono de
 * `aluno/atualizacao/fotos`); até lá a miniatura cai na rota do aluno logado.
 */
export type ControleDeFotosPublico = ControleDeFotos & { carregarEnviada: (fotoId: string) => Promise<Blob> };

interface Entrada {
  codigo: string;
  habilitado: boolean;
  /** Formulário respondendo e sem envio em andamento. */
  editavel: boolean;
  /** Respostas mais recentes (lidas na hora, nos eventos). */
  ler: () => RespostasAtualizacao;
  aplicar: (novas: RespostasAtualizacao) => void;
  /** O 404 único: o link morreu no meio (renovado, dispensado ou respondido em outro lugar). */
  aoLinkInvalido: () => void;
}

/**
 * Fotos da anamnese pelo link (D17): sem login, sem nada no aparelho. A foto é reduzida (JPEG sem EXIF, até 1 MB), sobe na hora
 * com o código no multipart e o id entra na resposta da pergunta; o JPEG fica só na memória da página, para a miniatura. Ao
 * enviar a anamnese (ou sair da página) tudo some.
 */
export function useFotosDaAnamnesePublica({ codigo, habilitado, editavel, ler, aplicar, aoLinkInvalido }: Entrada) {
  const { avisar } = useAviso();
  const [ocupado, setOcupado] = useState(false);
  // Recusa da foto (formato, tamanho, leitura) junto das fotos da pergunta, como no formulário logado.
  const [erroDaFoto, setErroDaFoto] = useState<ErroDaFoto | null>(null);
  const blobs = useRef(new Map<string, Blob>());
  const maximo = LIMITES_QUESTIONARIO.fotosPorPergunta;

  const tratar = (erro: unknown) => {
    if (erro instanceof FotoRecusada) { avisar(erro.message, 'perigo'); return; }
    const tipo = tipoDoErroDaAnamnese(erro);
    if (tipo === 'invalido') { aoLinkInvalido(); return; }
    avisar(tipo === 'sem-internet' ? TEXTO_SEM_INTERNET : tipo === 'limite' ? TEXTO_MUITAS_TENTATIVAS : textoDoErro(erro), 'perigo');
  };

  const anexar = async (perguntaId: string, origem: OrigemDaFoto, limite: number) => {
    if (!editavel || ocupado) return;
    if (!habilitado) { avisar(TEXTO_FOTOS_INDISPONIVEIS); return; }
    const teto = Math.min(limite, maximo);
    const vagas = vagasDeFoto(idsDeFotos(ler()[perguntaId]).length, 0, teto);
    if (vagas === 0) {
      avisar(teto === 1 ? 'Esta pergunta aceita uma foto. Remova a atual para trocar.' : `Esta pergunta aceita até ${teto} fotos.`);
      return;
    }
    setOcupado(true);
    setErroDaFoto(null);
    try {
      const { fotos, recusa } = await escolherFotos(origem, origem === 'camera' ? 1 : vagas);
      for (const foto of fotos) {
        if (vagasDeFoto(idsDeFotos(ler()[perguntaId]).length, 0, teto) === 0) break;
        // Web: o JPEG já está em memória. Celular: os bytes do arquivo reduzido (no cache do app, fora da CSP da web).
        const previa = foto.arquivo ?? await (await fetch(foto.uri)).blob();
        const id = await enviarFotoDaAnamnesePublica(codigo, foto);
        blobs.current.set(id, previa);
        const agora = ler();
        aplicar({ ...agora, [perguntaId]: [...idsDeFotos(agora[perguntaId]), id] });
      }
      if (recusa) setErroDaFoto({ perguntaId, texto: recusa });
    } catch (erro) {
      if (erro instanceof FotoRecusada) setErroDaFoto({ perguntaId, texto: erro.message, motivo: erro.motivo });
      else tratar(erro);
    } finally {
      setOcupado(false);
    }
  };

  const remover = async (perguntaId: string, item: ItemDeFoto) => {
    if (!editavel || ocupado || item.tipo !== 'enviada') return;
    setOcupado(true);
    try {
      // 404: a foto já saiu (ou o link morreu, o que o envio vai mostrar); de todo jeito, só falta tirar da tela.
      await removerFotoDaAnamnesePublica(codigo, item.id).catch((erro: unknown) => {
        if (tipoDoErroDaAnamnese(erro) !== 'invalido') throw erro;
      });
      blobs.current.delete(item.id);
      const agora = ler();
      const restantes = idsDeFotos(agora[perguntaId]).filter((id) => id !== item.id);
      const novas = { ...agora };
      if (restantes.length) novas[perguntaId] = restantes;
      else delete novas[perguntaId];
      aplicar(novas);
    } catch (erro) {
      tratar(erro);
    } finally {
      setOcupado(false);
    }
  };

  const carregarEnviada = (fotoId: string): Promise<Blob> => {
    const blob = blobs.current.get(fotoId);
    return blob ? Promise.resolve(blob) : Promise.reject(new Error('Foto indisponível nesta página.'));
  };

  const controle: ControleDeFotosPublico = {
    // Nada fica no aparelho: o usuário só servia para a pasta das fotos locais.
    usuarioId: '',
    habilitado,
    maximoPorPergunta: maximo,
    online: true,
    guardaNoAparelho: false,
    editavel,
    ocupado,
    locais: {},
    anexar,
    remover,
    erroDaFoto,
    semRascunho: true,
    carregarEnviada,
  };
  return { controle, limpar: () => blobs.current.clear() };
}
