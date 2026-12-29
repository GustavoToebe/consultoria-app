import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { obterPreferenciaDoLembrete, registrarPushToken, salvarPreferenciaDoLembrete } from '../../api/rotas';
import {
  AJUDA_DO_AVISO_NO_CELULAR, AJUDA_DO_LEMBRETE_DIARIO, AJUDA_SEM_PERMISSAO_DO_PUSH, AVISO_LEMBRETE_NAO_SALVOU, AVISO_PUSH_FALHOU,
  AVISO_PUSH_NAO_DESLIGOU, AVISO_PUSH_NEGADO, oferecerAvisoNoCelular, ROTULO_DO_AVISO_NO_CELULAR, ROTULO_DO_LEMBRETE_DIARIO,
} from '../../dominio/pushDoAluno';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { useAviso } from '../../ui/Aviso';
import { Interruptor } from '../../ui/Campos';
import { Cartao } from '../../ui/Cartao';
import { useCarregar } from '../../ui/useCarregar';
import { desligarPushDoAparelho, obterPushDoAparelho, pushPermitido } from './pushNativo';

/**
 * "Avisar no celular quando um compromisso mudar" em Aparência e preferências: push do Expo, desligado por padrão. Só no
 * celular e só com a chave da plataforma ligada (`pushHabilitado` do `/eu`). A permissão do aparelho é pedida aqui, no
 * momento em que a pessoa liga (nunca ao abrir o app). Ligar registra o token deste aparelho na API; desligar o apaga, mesmo
 * sem a permissão do aparelho (e, sem token, apaga todos os do usuário). Falha da API deixa o interruptor como estava e avisa.
 * Com o aviso ligado, o mesmo cartão oferece o lembrete diário ({@link InterruptorDoLembrete}).
 */
export function InterruptorDeAvisoNoCelular() {
  const { pushHabilitado } = useSessao();
  const { preferencias, escolherPreferencia } = useTema();
  const { avisar } = useAviso();
  // undefined = ainda conferindo; null = sem suporte (esconde); false = o aparelho não deixa notificar.
  const [permitido, setPermitido] = useState<boolean | null | undefined>(undefined);
  const ocupado = useRef(false);
  const oferecer = oferecerAvisoNoCelular(Platform.OS, pushHabilitado);
  useEffect(() => {
    if (!oferecer) return;
    let vivo = true;
    pushPermitido().then((p) => vivo && setPermitido(p), () => vivo && setPermitido(null));
    return () => { vivo = false; };
  }, [oferecer]);
  if (!oferecer || permitido === null) return null;

  const mudar = async (ligar: boolean) => {
    if (ocupado.current) return;
    ocupado.current = true;
    try {
      if (!ligar) {
        // Desligar não depende da permissão do aparelho (ela pode ter sido tirada depois): apaga este token ou, sem token, os do
        // próprio usuário. Falha da API cai no catch e deixa o interruptor ligado.
        await desligarPushDoAparelho();
        escolherPreferencia({ avisoNoCelular: false });
        return;
      }
      const aparelho = await obterPushDoAparelho(true);
      if (aparelho.estado === 'negada') {
        setPermitido(false);
        avisar(AVISO_PUSH_NEGADO);
        return;
      }
      if (aparelho.estado !== 'ok') {
        avisar(AVISO_PUSH_FALHOU, 'perigo');
        return;
      }
      setPermitido(true);
      await registrarPushToken(aparelho.token, aparelho.plataforma);
      escolherPreferencia({ avisoNoCelular: true });
    } catch {
      avisar(ligar ? AVISO_PUSH_FALHOU : AVISO_PUSH_NAO_DESLIGOU, 'perigo');
    } finally {
      ocupado.current = false;
    }
  };
  const semPermissao = preferencias.avisoNoCelular && permitido === false;
  return (
    <Cartao titulo="Avisos no celular">
      <Interruptor
        rotulo={ROTULO_DO_AVISO_NO_CELULAR}
        ajuda={semPermissao ? `${AJUDA_DO_AVISO_NO_CELULAR} ${AJUDA_SEM_PERMISSAO_DO_PUSH}` : AJUDA_DO_AVISO_NO_CELULAR}
        valor={preferencias.avisoNoCelular}
        aoMudar={(ligar) => void mudar(ligar)}
      />
      {preferencias.avisoNoCelular ? <InterruptorDoLembrete /> : null}
    </Cartao>
  );
}

/**
 * Lembrete diário da aluna (V214; desligado até ela ligar). A preferência é da conta e o servidor diz se o lembrete existe para
 * ela (`lembreteDisponivel`): sem resposta ou sem o acompanhamento, nada aparece. Só em memória, nada no aparelho. Também nas
 * Configurações do ciclo, com a `nota` de onde ele chega.
 */
export function InterruptorDoLembrete({ nota }: { nota?: string | null } = {}) {
  const { avisar } = useAviso();
  const carga = useCarregar('lembrete-diario', () => obterPreferenciaDoLembrete());
  const ocupado = useRef(false);
  const atual = carga.dados;
  if (!atual?.lembreteDisponivel) return null;

  const mudar = (lembreteDiario: boolean) => {
    if (ocupado.current) return;
    ocupado.current = true;
    carga.definir({ ...atual, lembreteDiario });
    salvarPreferenciaDoLembrete(lembreteDiario).then(
      (novo) => { ocupado.current = false; carga.definir(novo); },
      () => { ocupado.current = false; carga.definir(atual); avisar(AVISO_LEMBRETE_NAO_SALVOU, 'perigo'); },
    );
  };

  return <Interruptor rotulo={ROTULO_DO_LEMBRETE_DIARIO} ajuda={nota ? `${AJUDA_DO_LEMBRETE_DIARIO} ${nota}` : AJUDA_DO_LEMBRETE_DIARIO} valor={atual.lembreteDiario} aoMudar={mudar} />;
}
