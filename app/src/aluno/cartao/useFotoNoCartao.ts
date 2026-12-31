import { useState } from 'react';

import type { Enquadramento, Tamanho } from '../../dominio/enquadramento';
import { novoUid } from '../../dominio/uid';
import { useAviso } from '../../ui/Aviso';
import { aplicarAjuste, type Cobertura } from '../atualizacao/fotos/aplicarAjuste';
import type { FotoEmAjuste } from '../atualizacao/fotos/ControleDeFotos';
import { escolherFoto, FotoRecusada, type LimitesDaReducao, type OrigemDaFoto } from '../atualizacao/fotos/prepararFoto';
import { fotoProntaComoDataUri } from './fotoDoCartao';

/** A foto só vive na memória da tela: pode ser maior que a do envio, para encher os 1920 px do Stories sem borrar. */
const LIMITES: LimitesDaReducao = { lados: [1920, 1600, 1200], bytesMaximo: 3_000_000 };
const FALHOU = 'Não foi possível usar essa foto. Tente de novo ou escolha outra.';

interface FotoNoCartao {
  /** O que o "Ajustar" abre: a foto inteira, ou a já coberta (o que a tarja cobriu não volta a aparecer). */
  base: string;
  /** O que o cartão mostra. */
  atual: string;
  /** É um ajuste da foto do treino: sai junto quando ela é apagada. */
  doTreino: boolean;
}

/**
 * A foto que o aluno põe no cartão pela própria tela "Mandou bem!" (21/12): galeria ou câmera, trocar, ajustar e tirar.
 * Tudo no aparelho e só na memória: não vai ao servidor nem ao treinador, não entra nas mídias do treino e some ao sair
 * da tela. `doTreino` é a foto anexada no Salvar treino: vale enquanto não há outra escolhida e nunca é alterada. Apagada
 * no servidor, `esquecerDoTreino` tira também o ajuste feito sobre ela (a da galeria ou da câmera fica).
 */
export function useFotoNoCartao(doTreino: string | null) {
  const { avisar } = useAviso();
  const [escolhida, setEscolhida] = useState<FotoNoCartao | null>(null);
  const [emAjuste, setEmAjuste] = useState<FotoEmAjuste | null>(null);
  const [ocupado, setOcupado] = useState<OrigemDaFoto | 'ajuste' | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  /** A câmera foi negada: a tela mostra o aviso com "Abrir configurações" no lugar dos botões, até a próxima escolha. */
  const [semCamera, setSemCamera] = useState(false);

  const abrir = (uri: string) => {
    setErro(null);
    setEmAjuste({ chave: novoUid(), perguntaId: '', uri, podeTrocar: false });
  };
  /** `true` = entrou uma foto nova; `false` = desistiu ou a foto não serviu (o aviso já disse por quê). */
  const escolher = async (origem: OrigemDaFoto): Promise<boolean> => {
    setOcupado(origem);
    setSemCamera(false);
    try {
      const pronta = await escolherFoto(origem, LIMITES);
      if (!pronta) return false;
      const uri = await fotoProntaComoDataUri(pronta);
      setEscolhida({ base: uri, atual: uri, doTreino: false });
      return true;
    } catch (e) {
      if (e instanceof FotoRecusada && e.motivo === 'permissao') setSemCamera(true);
      else avisar(e instanceof FotoRecusada ? e.message : FALHOU, 'perigo');
      return false;
    } finally {
      setOcupado(null);
    }
  };
  /** `true` = o cartão mudou. */
  const usar = async (tamanho: Tamanho | null, enquadramento: Enquadramento, cobertura: Cobertura | null, quadro: Tamanho): Promise<boolean> => {
    if (!emAjuste) return false;
    if (!tamanho) {
      setEmAjuste(null);
      return false;
    }
    setOcupado('ajuste');
    setErro(null);
    try {
      const pronta = await aplicarAjuste(emAjuste.uri, tamanho, enquadramento, cobertura ?? undefined, { quadro, limites: LIMITES });
      const atual = pronta ? await fotoProntaComoDataUri(pronta) : emAjuste.uri;
      setEscolhida({ base: cobertura ? atual : emAjuste.uri, atual, doTreino: escolhida?.doTreino ?? true });
      setEmAjuste(null);
      return true;
    } catch (e) {
      setErro(e instanceof FotoRecusada ? e.message : FALHOU);
      return false;
    } finally {
      setOcupado(null);
    }
  };

  const atual = escolhida?.atual ?? doTreino;
  return {
    atual,
    /** Há foto escolhida aqui (a do treino não se tira por esta tela). */
    escolhidaAqui: !!escolhida,
    emAjuste,
    ocupado,
    erro,
    semCamera,
    escolher,
    ajustar: () => {
      const base = escolhida?.base ?? doTreino;
      if (base) abrir(base);
    },
    usar,
    fecharAjuste: () => setEmAjuste(null),
    remover: () => {
      setEscolhida(null);
      setSemCamera(false);
    },
    esquecerDoTreino: () => setEscolhida((e) => (e?.doTreino ? null : e)),
  };
}
