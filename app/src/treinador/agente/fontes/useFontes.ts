import { useEffect, useRef } from 'react';

import { alterarFonte, fontesDoAgente } from '../../../api/rotas';
import type { FonteDoAgente } from '../../../api/tipos';
import { emAndamento } from '../../../dominio/fontesDoAgente';
import { useAviso } from '../../../ui/Aviso';
import { textoDoErro } from '../../../ui/erros';
import { useCarregar } from '../../../ui/useCarregar';
import { ehConflito, useDesligou } from '../agente';

export const MUDOU_EM_OUTRO_LUGAR = 'Esta fonte mudou em outro lugar. Recarregamos para você conferir.';
/** O servidor olha a fila a cada 10 s. */
const RELER_A_CADA = 5_000;

/** As fontes da consultoria: a lista em dia enquanto o servidor lê, e o que se muda num toque (ligar, "Usar em"). */
export function useFontes() {
  const { avisar } = useAviso();
  const desligou = useDesligou();
  // A lista de agora para as respostas que chegam depois; `mudancas` sobe a cada escrita, e a releitura começada antes dela é descartada.
  const atuais = useRef<readonly FonteDoAgente[]>([]);
  const mudancas = useRef(0);
  const salvando = useRef(0);
  const fila = useRef<Promise<void>>(Promise.resolve());
  // A lista continua tocável enquanto é relida (cada entrada na aba): lê depois do que está sendo salvo e, se algo mudou no caminho, lê de novo.
  const carga = useCarregar('fontes-do-over', async () => {
    try {
      for (;;) {
        await fila.current;
        const antes = mudancas.current;
        const lista = await fontesDoAgente();
        if (antes === mudancas.current) return lista;
      }
    } catch (e) {
      desligou(e);
      throw e;
    }
  });
  const { definir, recarregar } = carga;
  useEffect(() => { atuais.current = carga.dados ?? []; }, [carga.dados]);

  const gravar = (lista: FonteDoAgente[]) => {
    mudancas.current += 1;
    atuais.current = lista;
    definir(lista);
  };
  const por = (id: string, mudanca: Partial<FonteDoAgente>) => gravar(atuais.current.map((f) => (f.id === id ? { ...f, ...mudanca } : f)));

  const relendo = (carga.dados ?? []).some(emAndamento);
  useEffect(() => {
    if (!relendo) return;
    let vivo = true;
    const relogio = setInterval(() => {
      const antes = mudancas.current;
      if (salvando.current) return;
      fontesDoAgente().then(
        (lista) => { if (vivo && antes === mudancas.current) definir(lista); },
        // Uma releitura perdida não apaga a lista da tela: a próxima tenta de novo.
        () => undefined,
      );
    }, RELER_A_CADA);
    return () => { vivo = false; clearInterval(relogio); };
  }, [relendo, definir]);

  /** Muda na hora e salva em fila, cada envio com a versão que o anterior devolveu; se falhar, volta ao que está no servidor. */
  const mudar = (id: string, mudanca: Partial<Pick<FonteDoAgente, 'ligada' | 'usarEmTreinos' | 'usarEmDietas' | 'usarEmPosts'>>) => {
    por(id, mudanca);
    salvando.current += 1;
    fila.current = fila.current.then(async () => {
      const f = atuais.current.find((x) => x.id === id);
      try {
        if (f) por(id, { versao: (await alterarFonte(id, corpoDaFonte(f))).versao });
      } catch (e) {
        if (desligou(e)) return;
        avisar(ehConflito(e) ? MUDOU_EM_OUTRO_LUGAR : `Não deu para salvar. ${textoDoErro(e)}`, ehConflito(e) ? 'neutro' : 'perigo');
        recarregar();
      } finally {
        salvando.current -= 1;
      }
    });
  };

  return {
    carga,
    desligou,
    mudar,
    por,
    acrescentar: (f: FonteDoAgente) => gravar([f, ...atuais.current.filter((x) => x.id !== f.id)]),
    tirar: (id: string) => gravar(atuais.current.filter((f) => f.id !== id)),
  };
}
export type Fontes = ReturnType<typeof useFontes>;

export const corpoDaFonte = ({ versao, nome, ligada, usarEmTreinos, usarEmDietas, usarEmPosts }: FonteDoAgente) =>
  ({ versao, nome, ligada, usarEmTreinos, usarEmDietas, usarEmPosts });
