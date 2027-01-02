import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import { listarVideos, pedirVideo, type ModeloDeLogo, type VideoDaMarca } from '../../api/posts';
import { comVersao, intervaloDeConsulta } from '../../dominio/videosDaMarca';
import { useCarregar } from '../../ui/useCarregar';

/**
 * Os vídeos e papéis animados com a marca. Consulta de novo enquanto algo estiver em preparo, só com a aba `aberta` e a tela na frente;
 * o preparo segue no servidor. Leitura que falha não vira erro na tela: vale a última lista (`semContato`), vazia na primeira vez.
 */
export function useVideosDaMarca(aberta: boolean) {
  const lidos = useRef<VideoDaMarca[]>([]);
  /** O último estilo pedido de cada vídeo: é o que a folha abre na volta. */
  const [pedidos, setPedidos] = useState<Record<string, ModeloDeLogo | null>>({});
  const { dados, carregando, recarregar, definir } = useCarregar(aberta ? 'videos' : null, () => listarVideos().then(
    (lista) => { lidos.current = lista; return { lista, semContato: false }; },
    () => ({ lista: lidos.current, semContato: true }),
  ));
  const intervalo = aberta && !carregando ? intervaloDeConsulta(dados?.lista) : false;

  // Cada resposta arma a próxima consulta.
  useFocusEffect(useCallback(() => {
    if (intervalo === false) return;
    const relogio = setTimeout(recarregar, intervalo);
    return () => clearTimeout(relogio);
  }, [intervalo, recarregar]));
  // Ao voltar de outra tela, a marca pode ter mudado: o pronto com a marca antiga não vale mais.
  const chegou = useRef(false);
  useFocusEffect(useCallback(() => { if (chegou.current) recarregar(); chegou.current = true; }, [recarregar]));

  const pedir = async (id: string, modelo: ModeloDeLogo | null) => {
    try {
      const versao = await pedirVideo(id, modelo);
      lidos.current = comVersao(lidos.current, id, versao);
      definir({ lista: lidos.current, semContato: false });
      setPedidos((atual) => ({ ...atual, [id]: modelo }));
    } finally {
      // Descarta a leitura que saiu antes do pedido; no erro, mostra como o servidor ficou.
      recarregar();
    }
  };

  return { lista: dados?.lista ?? [], semContato: dados?.semContato ?? false, lendo: !dados && carregando, pedidos, pedir, recarregar };
}
