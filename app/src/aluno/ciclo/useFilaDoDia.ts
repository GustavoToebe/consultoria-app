import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { geracaoAtualDaSessao } from '../../api/cliente';
import { apagarDiaDeCiclo, gravarDiaDeCiclo } from '../../api/rotas';
import type { DiaDeCicloApi } from '../../api/tipos';
import { criarFilaDoDia, diaMarcado, type DiaMarcado, type SalvamentoDoDia } from '../../dominio/registroDoDiaDoCiclo';
import { novoUid } from '../../dominio/uid';
import { codigoApi } from '../../ui/erros';
import { useGuardaDeSaida } from '../../ui/GuardaDeSaida';

export type Marcados = Readonly<Record<string, SalvamentoDoDia>>;

/** A fila de envios e uma cópia do estado dela para a tela (a fila muda por dentro; o React só enxerga a cópia). */
function criar(copiar: (marcados: Marcados) => void) {
  const datas = new Set<string>();
  const sessao = geracaoAtualDaSessao();
  const fila = criarFilaDoDia({
    // Nulo não vai no corpo: com o texto de consentimento antigo a API recusa o dia que traz energia, sono ou humor.
    gravar: (data, id, dia) => gravarDiaDeCiclo(data, {
      id, ...dia, observacao: dia.observacao?.trim() || null, energia: dia.energia ?? undefined, sono: dia.sono ?? undefined, humor: dia.humor ?? undefined,
    }),
    apagar: apagarDiaDeCiclo,
    novoId: novoUid,
    mesmaSessao: () => geracaoAtualDaSessao() === sessao,
    aoMudar: () => copiar(Object.fromEntries([...datas].flatMap((d) => { const s = fila.estado(d); return s ? [[d, s]] : []; }))),
  });
  return { fila, datas };
}

/**
 * O registro do dia que se salva sozinho (`criarFilaDoDia`), uma fila por tela. `mudar` parte sempre do último estado do dia, não do que
 * estava desenhado. Nada fica no aparelho: o dia que não salvou segura a saída e pergunta antes.
 */
export function useFilaDoDia(gravados: readonly DiaDeCicloApi[], aoPedirRevisao: () => void) {
  const [marcados, setMarcados] = useState<Marcados>({});
  const [{ fila, datas }] = useState(() => criar(setMarcados));
  const situacoes = Object.values(marcados);
  const comErro = situacoes.some((s) => s.situacao === 'ERRO');
  const salvando = situacoes.some((s) => s.situacao === 'SALVANDO');
  const conferir = (data: string) => { if (codigoApi(fila.estado(data)?.erro) === 'CICLO_CONSENTIMENTO_DESATUALIZADO') aoPedirRevisao(); };

  useGuardaDeSaida(comErro, async () => {
    const falharam = [...datas].filter((d) => fila.estado(d)?.situacao === 'ERRO');
    await Promise.all(falharam.map((d) => fila.tentarDeNovo(d)));
    return falharam.every((d) => fila.estado(d)?.situacao === 'SALVO');
  }, { nome: 'Registro do dia' });

  // Trocar de tela não corta o envio em curso; fechar a aba do navegador corta.
  useEffect(() => {
    if (!salvando || Platform.OS !== 'web') return;
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', avisar);
    return () => window.removeEventListener('beforeunload', avisar);
  }, [salvando]);

  return {
    marcados,
    mudar: (data: string, mudanca: (dia: DiaMarcado) => DiaMarcado) => {
      const gravado = gravados.find((d) => d.data === data);
      datas.add(data);
      void fila.marcar(data, mudanca(fila.estado(data)?.dia ?? diaMarcado(gravado)), gravado).then(() => conferir(data));
    },
    desfazer: (data: string) => void fila.desfazer(data),
    tentarDeNovo: (data: string) => void fila.tentarDeNovo(data).then(() => conferir(data)),
  };
}
