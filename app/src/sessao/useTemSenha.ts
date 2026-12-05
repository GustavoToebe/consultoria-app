import { useCallback, useEffect, useState } from 'react';

import { eu } from '../api/rotas';

/**
 * O usuário tem senha definida? `temSenha` é `null` enquanto carrega ou se o `/eu` falhar (a tela trata como "não sabe": mostra
 * o caminho com senha, e a API confere de verdade). Aluno que entrou só por código e nunca criou senha dá `false`.
 * `recarregar` relê (chame depois de `criarSenha`, que muda a resposta).
 */
export function useTemSenha(): { temSenha: boolean | null; recarregar: () => void } {
  const [temSenha, definir] = useState<boolean | null>(null);
  const [leitura, definirLeitura] = useState(0);
  useEffect(() => {
    let vivo = true;
    eu().then((r) => { if (vivo) definir(r.temSenha !== false); }, () => undefined);
    return () => { vivo = false; };
  }, [leitura]);
  const recarregar = useCallback(() => definirLeitura((n) => n + 1), []);
  return { temSenha, recarregar };
}
