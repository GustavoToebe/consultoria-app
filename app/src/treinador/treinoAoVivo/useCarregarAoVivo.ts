import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState } from 'react-native';

import { ErroApi } from '../../api/cliente';
import { INTERVALO_AO_VIVO_MS } from '../../dominio/treinandoAgora';
import { useCarregar } from '../../ui/useCarregar';

/**
 * `useCarregar` que busca de novo a cada 30 s só com a tela em foco e o app à vista (na web, a aba visível). Falha de rede
 * mantém o último dado (`semAtualizacao`); recusa do servidor (permissão retirada, sessão) apaga o que estava na tela.
 */
export function useCarregarAoVivo<T>(chave: string | null, buscar: () => Promise<T>) {
  const r = useCarregar<T>(chave, buscar);
  const { recarregar } = r;
  const [ultimo, setUltimo] = useState<{ chave: string; dados: T; falhou: boolean } | null>(null);
  // Ajuste durante o render: guarda a última resposta boa desta chave; a falha vale até a próxima boa (não pisca a cada busca).
  if (chave && r.dados !== undefined && !r.dadosDeOutraChave && r.dados !== ultimo?.dados) setUltimo({ chave, dados: r.dados, falhou: false });
  else if (r.erro && ultimo && ultimo.chave === chave && !ultimo.falhou) setUltimo({ ...ultimo, falhou: true });

  useFocusEffect(useCallback(() => {
    if (!chave) return undefined;
    let relogio: ReturnType<typeof setInterval> | undefined;
    const parar = () => clearInterval(relogio);
    const ligar = () => {
      parar();
      relogio = setInterval(recarregar, INTERVALO_AO_VIVO_MS);
    };
    if (AppState.currentState !== 'background') ligar();
    const app = AppState.addEventListener('change', (estado) => {
      if (estado !== 'active') return parar();
      recarregar();
      ligar();
    });
    return () => {
      parar();
      app.remove();
    };
  }, [chave, recarregar]));

  const recusado = r.erro instanceof ErroApi && r.erro.status >= 400 && r.erro.status < 500;
  if (recusado && ultimo) setUltimo(null);
  const bom = ultimo && ultimo.chave === chave && !recusado ? ultimo : null;
  return { dados: bom?.dados, erro: r.erro, semAtualizacao: !!bom?.falhou, recarregar };
}
