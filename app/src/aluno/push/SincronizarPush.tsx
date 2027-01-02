import { router } from 'expo-router';
import { useEffect, useEffectEvent } from 'react';
import { AppState, Platform } from 'react-native';

import { registrarPushToken } from '../../api/rotas';
import { criarRenovacaoDoPush, DESTINO_DO_TREINO, deveRegistrarAoAbrir } from '../../dominio/pushDoAluno';
import { useAluno } from '../../offline/AlunoProvider';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { obterPushDoAparelho, pushPermitido } from './pushNativo';
import { ouvirToqueNoAviso } from './toqueNoAviso';

/**
 * Com o aviso ligado, registra o token deste aparelho de novo (idempotente) ao abrir a área do aluno e, depois, quando o app
 * volta para a frente (`AppState` `active`), no máximo uma vez a cada 24 h: o token pode mudar, o "Sair" o apaga na API e o
 * servidor apaga o que não é renovado em 30 dias. Nunca pede permissão (sem ela, não registra); erro e falta de internet são
 * ignorados (fica para a próxima vez). Também leva o toque em qualquer aviso à tela do assunto (sem depender do aviso ligado: ele já chegou);
 * o do treino busca o plano antes. Não desenha nada.
 */
export function SincronizarPush({ usuarioId }: { usuarioId: string }) {
  const { pushHabilitado } = useSessao();
  const { preferencias } = useTema();
  const ligada = preferencias.avisoNoCelular;
  const { atualizarPlano } = useAluno();
  const abrir = useEffectEvent((destino: string) => {
    if (destino === DESTINO_DO_TREINO) void atualizarPlano();
    router.push(destino as never);
  });
  useEffect(() => {
    if (!ligada || !pushHabilitado) return;
    let vivo = true;
    const renovacao = criarRenovacaoDoPush(async () => {
      const permitido = await pushPermitido();
      if (!vivo || !deveRegistrarAoAbrir({ preferenciaLigada: ligada, pushHabilitado, os: Platform.OS, permitido })) return;
      const aparelho = await obterPushDoAparelho(false);
      if (vivo && aparelho.estado === 'ok') await registrarPushToken(aparelho.token, aparelho.plataforma);
    });
    renovacao.talvez().catch(() => undefined);
    const assinatura = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') renovacao.talvez().catch(() => undefined);
    });
    return () => {
      vivo = false;
      assinatura.remove();
    };
  }, [ligada, pushHabilitado, usuarioId]);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    let parar: (() => void) | null = null;
    let vivo = true;
    ouvirToqueNoAviso((destino) => abrir(destino)).then(
      (p) => { if (vivo) parar = p; else p(); },
      () => undefined,
    );
    return () => {
      vivo = false;
      parar?.();
    };
  }, []);
  return null;
}
