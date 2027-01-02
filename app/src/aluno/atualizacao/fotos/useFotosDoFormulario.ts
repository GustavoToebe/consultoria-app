import { useEffect, useRef, useState } from 'react';

import { ErroApi } from '../../../api/cliente';
import { doMesmoDono } from '../../../api/dono';
import { baixarFotoDoAluno, removerFoto, type DestinoDaFoto } from '../../../api/rotas';
import type { RespostasAtualizacao } from '../../../api/tipos';
import type { Enquadramento, Tamanho } from '../../../dominio/enquadramento';
import {
  comFotoLocal, idsDeFotos, semFotoLocal, TEXTO_FOTOS_INDISPONIVEIS, TEXTO_FOTOS_SEM_CONEXAO, todasAsFotosLocais, trocarFotoLocal,
  trocarNaLista, vagasDeFoto,
} from '../../../dominio/fotosAtualizacao';
import { novoUid } from '../../../dominio/uid';
import { useAviso } from '../../../ui/Aviso';
import { textoDoErro } from '../../../ui/erros';
import { useCarregar } from '../../../ui/useCarregar';
import { aplicarAjuste, type Cobertura } from './aplicarAjuste';
import { buscarConfiguracaoDeFotos } from './configuracaoSalva';
import type { ControleDeFotos, ErroDaFoto, ItemDeFoto } from './ControleDeFotos';
import { enviarFotoDoAparelho } from './enviarFotoDoAparelho';
import {
  abrirParaAjustar, apagarFotoLocal, apagarTemporaria, fotoLocalExiste, fotosLocaisDisponiveis, guardarFotoLocal, uriDaFotoLocal,
} from './fotosLocais';
import { escolherFotos, FotoRecusada, type FotoPronta, type OrigemDaFoto } from './prepararFoto';

export type FotosLocais = Record<string, string[]>;

/** Aviso neutro, sem dado da foto: a antiga trocada pelo "Ajustar" ainda não saiu do servidor. */
export const TEXTO_FOTO_ANTIGA_PENDENTE = 'Uma foto trocada ainda não foi apagada do servidor. Vamos tentar de novo; se não der, ela sai sozinha em até 24 horas.';

/**
 * A foto no "Ajustar foto". `nova`: acabou de ser escolhida (já reduzida e sem EXIF) e ainda não entrou na pergunta; as
 * outras escolhidas de uma vez esperam em `depois`. `lista`: reaberta da lista (ou a `outra` escolhida no "Trocar"), entra
 * no lugar dela.
 */
type EmAjuste =
  | { tipo: 'nova'; chave: string; perguntaId: string; foto: FotoPronta; origem: OrigemDaFoto; teto: number; depois: FotoPronta[] }
  | { tipo: 'lista'; chave: string; perguntaId: string; foto: FotoPronta; item: ItemDeFoto; outra?: boolean; descartar: () => Promise<void> };
export interface EstadoDasFotos { respostas: RespostasAtualizacao; locais: FotosLocais }

interface Entrada {
  usuarioId: string;
  /** Para onde a foto sobe: a pasta da atualização ou a anamnese pendente. Nulo = não dá para subir. */
  destino: DestinoDaFoto | null;
  online: boolean;
  /** Formulário aberto, liberado e sem envio em andamento. */
  editavel: boolean;
  /** Fotos no aparelho que a tela mostra agora. */
  locais: FotosLocais;
  /** Estado mais recente das respostas e das fotos no aparelho (lido na hora, nos eventos, não na renderização). */
  ler: () => EstadoDasFotos;
  /** Troca o estado e grava o rascunho. */
  aplicar: (novo: EstadoDasFotos) => void;
}

/**
 * Fotos da atualização ou da anamnese no formulário do aluno. Celular: a foto é reduzida, fica na pasta privada do app e sobe no envio
 * (dá para tirar sem internet). Web: precisa de internet, sobe na hora e o rascunho guarda só os ids. Depois de escolher, cada
 * foto passa pelo "Ajustar foto": o recorte, o giro e as tarjas são aplicados no aparelho, antes de guardar ou subir.
 */
export function useFotosDoFormulario({ usuarioId, destino, online, editavel, locais: locaisNaTela, ler, aplicar }: Entrada) {
  const { avisar } = useAviso();
  const [ocupado, setOcupado] = useState(false);
  const [emAjuste, setEmAjuste] = useState<EmAjuste | null>(null);
  // Recusa da foto (formato, tamanho, leitura, falha ao cobrir ou subir): fica perto da foto, não num aviso solto.
  const [erroDaFoto, setErroDaFoto] = useState<ErroDaFoto | null>(null);
  const mostrarErro = (perguntaId: string, erro: unknown, trocando?: ItemDeFoto) =>
    setErroDaFoto(erro instanceof FotoRecusada ? { perguntaId, texto: erro.message, motivo: erro.motivo, trocando } : { perguntaId, texto: textoDoErro(erro) });
  const configuracao = useCarregar(`${usuarioId}:${online}`, () => buscarConfiguracaoDeFotos(usuarioId, online));
  const habilitado = configuracao.carregando ? null : configuracao.dados ? configuracao.dados.habilitado : null;
  const maximo = configuracao.dados?.maximoPorPergunta ?? 6;
  // Fotos antigas que o "Ajustar" trocou e o servidor ainda não apagou: novas tentativas antes do envio e ao sair.
  const remocoesPendentes = useRef(new Set<string>());

  /** Tenta apagar as antigas que ficaram; 404 = já saiu. Devolve quantas continuam no servidor. */
  const tentarRemocoesPendentes = async () => {
    for (const id of [...remocoesPendentes.current]) {
      try {
        await removerFoto(id);
        remocoesPendentes.current.delete(id);
      } catch (erro) {
        if (erro instanceof ErroApi && erro.status === 404) remocoesPendentes.current.delete(id);
      }
    }
    return remocoesPendentes.current.size;
  };
  // Ao fechar o formulário, uma última tentativa (sem aviso: a tela já saiu).
  useEffect(() => {
    const pendentes = remocoesPendentes.current;
    return () => {
      for (const id of pendentes) void removerFoto(id).catch(() => undefined);
    };
  }, []);

  const anexar = async (perguntaId: string, origem: OrigemDaFoto, limite: number) => {
    if (!editavel || ocupado || emAjuste || !destino) return;
    if (habilitado !== true) {
      avisar(TEXTO_FOTOS_INDISPONIVEIS);
      return;
    }
    const { respostas, locais } = ler();
    const enviadas = idsDeFotos(respostas[perguntaId]);
    const teto = Math.min(limite, maximo);
    const vagas = vagasDeFoto(enviadas.length, (locais[perguntaId] ?? []).length, teto);
    if (vagas === 0) {
      avisar(teto === 1 ? 'Esta pergunta aceita uma foto. Use "Trocar" na foto atual.' : `Esta pergunta aceita até ${teto} fotos.`);
      return;
    }
    if (!fotosLocaisDisponiveis && !online) {
      avisar(TEXTO_FOTOS_SEM_CONEXAO);
      return;
    }
    setOcupado(true);
    setErroDaFoto(null);
    try {
      const { fotos, recusa } = await escolherFotos(origem, origem === 'camera' ? 1 : vagas);
      // Nada entra ainda: a primeira abre o "Ajustar foto" e as outras esperam a vez.
      if (fotos.length) setEmAjuste({ tipo: 'nova', chave: novoUid(), perguntaId, foto: fotos[0], origem, teto, depois: fotos.slice(1) });
      if (recusa) setErroDaFoto({ perguntaId, texto: recusa });
    } catch (erro) {
      mostrarErro(perguntaId, erro);
    } finally {
      setOcupado(false);
    }
  };

  const remover = async (perguntaId: string, item: ItemDeFoto) => {
    if (!editavel || ocupado || emAjuste) return;
    if (item.tipo === 'local') {
      await apagarFotoLocal(usuarioId, item.nome).catch(() => undefined);
      const agora = ler();
      aplicar({ respostas: agora.respostas, locais: semFotoLocal(agora.locais, perguntaId, item.nome) });
      return;
    }
    if (!online) {
      avisar('Conecte-se à internet para remover uma foto já enviada.');
      return;
    }
    setOcupado(true);
    try {
      // 404: já saiu do servidor (por exemplo, a limpeza das fotos sem envio); só falta tirar da tela.
      await removerFoto(item.id).catch((erro: unknown) => {
        if (!(erro instanceof ErroApi && erro.status === 404)) throw erro;
      });
      const agora = ler();
      const restantes = idsDeFotos(agora.respostas[perguntaId]).filter((id) => id !== item.id);
      const respostas = { ...agora.respostas };
      if (restantes.length) respostas[perguntaId] = restantes;
      else delete respostas[perguntaId];
      aplicar({ respostas, locais: agora.locais });
    } catch (erro) {
      avisar(textoDoErro(erro), 'perigo');
    } finally {
      setOcupado(false);
    }
  };

  /** Guarda (celular) ou sobe (web) uma foto nova na pergunta, se ainda houver vaga; sem vaga, a foto é descartada. */
  const guardarNova = async (perguntaId: string, teto: number, foto: FotoPronta) => {
    const agora = ler();
    if (!destino || vagasDeFoto(idsDeFotos(agora.respostas[perguntaId]).length, (agora.locais[perguntaId] ?? []).length, teto) === 0) {
      await apagarTemporaria(foto.uri);
      return;
    }
    if (fotosLocaisDisponiveis) {
      const nome = await guardarFotoLocal(usuarioId, foto.uri);
      const depois = ler();
      aplicar({ respostas: depois.respostas, locais: comFotoLocal(depois.locais, perguntaId, nome) });
    } else {
      const id = await enviarFotoDoAparelho(destino, foto);
      const depois = ler();
      aplicar({ respostas: { ...depois.respostas, [perguntaId]: [...idsDeFotos(depois.respostas[perguntaId]), id] }, locais: depois.locais });
    }
  };

  /**
   * Põe a foto ajustada no lugar da antiga (mesma posição: frente continua frente). No aparelho, troca o arquivo; já
   * enviada, sobe a nova, troca o id e só então remove a antiga (se a subida falhar, a antiga fica).
   */
  const substituir = async (perguntaId: string, item: ItemDeFoto, foto: FotoPronta) => {
    if (item.tipo === 'local') {
      const nome = await guardarFotoLocal(usuarioId, foto.uri);
      const agora = ler();
      aplicar({ respostas: agora.respostas, locais: trocarFotoLocal(agora.locais, perguntaId, item.nome, nome) });
      await apagarFotoLocal(usuarioId, item.nome).catch(() => undefined);
      return;
    }
    if (!destino) throw new Error(TEXTO_FOTOS_INDISPONIVEIS);
    const id = await enviarFotoDoAparelho(destino, foto);
    await apagarTemporaria(foto.uri);
    const agora = ler();
    aplicar({ respostas: { ...agora.respostas, [perguntaId]: trocarNaLista(idsDeFotos(agora.respostas[perguntaId]), item.id, id) }, locais: agora.locais });
    // A antiga é pendente: se a remoção falhar, tenta de novo antes do envio e ao sair (e a limpeza do servidor apaga a
    // pendente sem vínculo em 24 h).
    remocoesPendentes.current.add(item.id);
    await tentarRemocoesPendentes();
  };

  /** Fecha a foto atual do ajuste e abre a próxima que estava esperando (fotos escolhidas de uma vez). */
  const proxima = (atual: EmAjuste) => {
    if (atual.tipo === 'nova' && atual.depois.length) {
      setEmAjuste({ ...atual, chave: novoUid(), foto: atual.depois[0], depois: atual.depois.slice(1) });
    } else {
      setEmAjuste(null);
    }
  };

  const usarAjuste = async (tamanho: Tamanho | null, enquadramento: Enquadramento, cobertura?: Cobertura | null) => {
    const atual = emAjuste;
    if (!atual || ocupado) return;
    // Com tarja, a foto só sai pintada: sem o tamanho lido não dá para pintar, então nada sobe.
    if (cobertura?.tarjas.length && !tamanho) {
      setErroDaFoto({ perguntaId: atual.perguntaId, texto: 'A foto precisa carregar para a tarja ser aplicada.' });
      return;
    }
    setOcupado(true);
    setErroDaFoto(null);
    let ajustada: FotoPronta | null = null;
    try {
      ajustada = tamanho ? await aplicarAjuste(atual.foto.uri, tamanho, enquadramento, cobertura ?? undefined) : null;
      // Invariante: com tarja, nunca sobe a foto sem pintar (não depende do botão desabilitado da folha).
      if (cobertura?.tarjas.length && !ajustada) throw new FotoRecusada('Não foi possível cobrir a foto. Tente de novo.');
      if (atual.tipo === 'nova') {
        await guardarNova(atual.perguntaId, atual.teto, ajustada ?? atual.foto);
        // A original reduzida só sai depois de a ajustada estar guardada (uma falha deixa tentar de novo).
        if (ajustada) await apagarTemporaria(atual.foto.uri);
      } else {
        // Sem mexer: a reaberta fica como está; a outra escolhida entra como veio.
        if (ajustada || atual.outra) await substituir(atual.perguntaId, atual.item, ajustada ?? atual.foto);
        await atual.descartar();
      }
      ajustada = null;
      proxima(atual);
    } catch (erro) {
      if (ajustada) await apagarTemporaria(ajustada.uri);
      mostrarErro(atual.perguntaId, erro);
    } finally {
      setOcupado(false);
    }
  };

  /** "Trocar foto": abre o seletor de novo (mesma origem); a escolhida só sai se vier outra. */
  const trocarFotoDoAjuste = async () => {
    const atual = emAjuste;
    if (!atual || atual.tipo !== 'nova' || ocupado) return;
    setOcupado(true);
    setErroDaFoto(null);
    try {
      const { fotos, recusa } = await escolherFotos(atual.origem, 1);
      if (fotos[0]) {
        await apagarTemporaria(atual.foto.uri);
        setEmAjuste({ ...atual, chave: novoUid(), foto: fotos[0] });
      }
      if (recusa) setErroDaFoto({ perguntaId: atual.perguntaId, texto: recusa });
    } catch (erro) {
      mostrarErro(atual.perguntaId, erro);
    } finally {
      setOcupado(false);
    }
  };

  const fecharAjuste = () => {
    const atual = emAjuste;
    if (!atual || ocupado) return;
    setErroDaFoto(null);
    void (atual.tipo === 'nova' ? apagarTemporaria(atual.foto.uri) : atual.descartar());
    proxima(atual);
  };

  /** "Ajustar" na lista: a foto do aparelho abre direto; a enviada é baixada (com o token) e aberta só para o ajuste. */
  const abrirAjuste = async (perguntaId: string, item: ItemDeFoto) => {
    if (!editavel || ocupado || emAjuste) return;
    if (item.tipo === 'local') {
      const foto: FotoPronta = { uri: uriDaFotoLocal(usuarioId, item.nome), bytes: 0, arquivo: null };
      setEmAjuste({ tipo: 'lista', chave: novoUid(), perguntaId, foto, item, descartar: async () => undefined });
      return;
    }
    if (!online) {
      avisar('Conecte-se à internet para ajustar uma foto já enviada.');
      return;
    }
    setOcupado(true);
    setErroDaFoto(null);
    try {
      const blob = await baixarFotoDoAluno(item.id);
      const { uri, descartar } = await abrirParaAjustar(usuarioId, blob);
      setEmAjuste({ tipo: 'lista', chave: novoUid(), perguntaId, foto: { uri, bytes: blob.size, arquivo: blob }, item, descartar });
    } catch (erro) {
      mostrarErro(perguntaId, erro);
    } finally {
      setOcupado(false);
    }
  };

  /** "Trocar" na lista: a foto escolhida abre o ajuste e, no "Usar foto", entra no lugar da antiga (`substituir`). */
  const trocarItem = async (perguntaId: string, item: ItemDeFoto, origem: OrigemDaFoto) => {
    if (!editavel || ocupado || emAjuste || !destino) return;
    if (!online && (item.tipo === 'enviada' || !fotosLocaisDisponiveis)) {
      avisar('Conecte-se à internet para trocar uma foto já enviada.');
      return;
    }
    setOcupado(true);
    setErroDaFoto(null);
    try {
      const { fotos: [foto], recusa } = await escolherFotos(origem, 1);
      if (foto) setEmAjuste({ tipo: 'lista', chave: novoUid(), perguntaId, foto, item, outra: true, descartar: () => apagarTemporaria(foto.uri) });
      if (recusa) setErroDaFoto({ perguntaId, texto: recusa });
    } catch (erro) {
      mostrarErro(perguntaId, erro, item);
    } finally {
      setOcupado(false);
    }
  };

  /**
   * No envio: sobe as fotos que estão no aparelho, uma a uma, e as troca por ids nas respostas (o rascunho é regravado a
   * cada foto, então uma falha no meio não perde as que já subiram). Devolve as respostas completas; lança o erro da
   * primeira foto que falhar.
   */
  const subirLocais = async (meu = doMesmoDono()): Promise<RespostasAtualizacao> => {
    if (remocoesPendentes.current.size && (await tentarRemocoesPendentes())) avisar(TEXTO_FOTO_ANTIGA_PENDENTE);
    if (!destino) return ler().respostas;
    for (const [perguntaId, nomes] of Object.entries(ler().locais)) {
      for (const nome of nomes) {
        const agora = ler();
        if (!fotoLocalExiste(usuarioId, nome)) {
          // Sumiu do aparelho (limpeza do sistema): segue sem ela.
          aplicar({ respostas: agora.respostas, locais: semFotoLocal(agora.locais, perguntaId, nome) });
          continue;
        }
        const id = await enviarFotoDoAparelho(destino, { uri: uriDaFotoLocal(usuarioId, nome) }, meu);
        await apagarFotoLocal(usuarioId, nome).catch(() => undefined);
        const depois = ler();
        aplicar({
          respostas: { ...depois.respostas, [perguntaId]: [...idsDeFotos(depois.respostas[perguntaId]), id] },
          locais: semFotoLocal(depois.locais, perguntaId, nome),
        });
      }
    }
    return ler().respostas;
  };

  /** Apaga do aparelho qualquer foto que tenha sobrado (envio concluído ou atualização que já estava enviada). */
  const apagarLocais = async () => {
    const { locais } = ler();
    await Promise.all(todasAsFotosLocais(locais).map((nome) => apagarFotoLocal(usuarioId, nome).catch(() => undefined)));
  };

  const controle: ControleDeFotos = {
    usuarioId,
    habilitado,
    maximoPorPergunta: maximo,
    online,
    guardaNoAparelho: fotosLocaisDisponiveis,
    editavel,
    ocupado,
    locais: locaisNaTela,
    anexar,
    remover,
    erroDaFoto,
    ajuste: {
      emAndamento: emAjuste ? { chave: emAjuste.chave, perguntaId: emAjuste.perguntaId, uri: emAjuste.foto.uri, podeTrocar: emAjuste.tipo === 'nova' } : null,
      abrir: abrirAjuste,
      usar: usarAjuste,
      trocar: trocarFotoDoAjuste,
      trocarItem,
      fechar: fecharAjuste,
    },
  };
  return { controle, subirLocais, apagarLocais, habilitado };
}
