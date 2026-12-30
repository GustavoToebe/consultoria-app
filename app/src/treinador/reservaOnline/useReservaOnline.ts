import { useState } from 'react';

import { configuracaoDaReserva, salvarDisponibilidade, type Disponibilidade, type ExcecaoDeAtendimento } from '../../api/reserva';
import {
  conferirHorarios, excecoesQueValem, hojeNoFuso, horariosMudaram, horariosSalvos, type HorariosEmEdicao,
} from '../../dominio/reservaOnline';
import { useAviso } from '../../ui/Aviso';
import { codigoApi, textoDoErro } from '../../ui/erros';
import { useCarregar } from '../../ui/useCarregar';

/**
 * Os dados da Reserva online: o que está salvo, o rascunho dos horários (só vai ao servidor no "Salvar horários") e os dias
 * sem atendimento (gravam na hora, sempre com os horários já salvos). Os dois vão no mesmo registro, com a mesma versão: um
 * envio por vez, e quem perde a corrida busca o registro de novo sem jogar fora o que estava digitado.
 */
export function useReservaOnline() {
  const { avisar } = useAviso();
  const { dados: config, erro: erroDaCarga, recarregar, definir } = useCarregar('reserva-online', configuracaoDaReserva);
  /** `null` = a tela segue o que está salvo. */
  const [rascunho, setRascunho] = useState<HorariosEmEdicao | null>(null);
  const [conflito, setConflito] = useState(false);
  const [erroAoSalvar, setErroAoSalvar] = useState<string | null>(null);
  /** Trechos (`id`) de que a pessoa já saiu; no "Salvar horários" todos os erros aparecem. */
  const [conferidos, setConferidos] = useState<ReadonlySet<string> | 'todos'>(() => new Set());
  const [gravando, setGravando] = useState<'horarios' | 'dias' | null>(null);

  const salva = config?.disponibilidade;
  const horarios = rascunho ?? (salva ? horariosSalvos(salva) : null);
  const mudou = !!rascunho && !!salva && horariosMudaram(rascunho, salva);

  const erros = rascunho ? conferirHorarios(rascunho).erros : {};
  const errosNaTela = conferidos === 'todos' ? erros : Object.fromEntries(Object.entries(erros).filter(([id]) => conferidos.has(id)));

  /** `null` = gravou; `conflito` = o registro mudou em outro lugar e a tela já tem o novo; senão, o erro para mostrar. */
  const gravar = async (qual: 'horarios' | 'dias', corpo: Disponibilidade): Promise<null | 'conflito' | { erro: string }> => {
    if (!config || gravando) return { erro: 'Aguarde: ainda estamos salvando a alteração anterior.' };
    setGravando(qual);
    try {
      definir({ ...config, disponibilidade: await salvarDisponibilidade(corpo) });
      return null;
    } catch (e) {
      if (codigoApi(e) !== 'CONFLITO_EDICAO') return { erro: textoDoErro(e) };
      try {
        const nova = await configuracaoDaReserva();
        definir(nova);
        if (qual === 'horarios' || horariosMudaram(horariosSalvos(nova.disponibilidade), config.disponibilidade)) setConflito(true);
        return 'conflito';
      } catch (outro) {
        return { erro: textoDoErro(outro) };
      }
    } finally {
      setGravando(null);
    }
  };

  /** `true` = salvou. Com erro nos horários, mostra todos e não envia. */
  const salvar = async (): Promise<boolean> => {
    if (!salva || !rascunho) return true;
    const enviado = rascunho;
    setErroAoSalvar(null);
    if (Object.keys(erros).length) {
      setConferidos('todos');
      return false;
    }
    const falha = await gravar('horarios', { ...salva, fuso: enviado.fuso, janelas: conferirHorarios(enviado).janelas });
    if (falha) {
      if (falha !== 'conflito') setErroAoSalvar(falha.erro);
      return false;
    }
    // O que foi mexido durante o envio continua como rascunho.
    setRascunho((atual) => (atual === enviado ? null : atual));
    setConflito(false);
    setConferidos(new Set());
    avisar('Horários salvos.', 'sucesso');
    return true;
  };

  const descartar = () => {
    setRascunho(null);
    setConflito(false);
    setErroAoSalvar(null);
    setConferidos(new Set());
  };

  /** As datas que já passaram saem junto: a tela não as mostra e elas contam no limite do servidor. */
  const gravarDias = async (mudar: (atuais: ExcecaoDeAtendimento[]) => ExcecaoDeAtendimento[]): Promise<string | null> => {
    if (!salva) return null;
    const falha = await gravar('dias', { ...salva, excecoes: mudar(excecoesQueValem(salva.excecoes, hojeNoFuso(salva.fuso))) });
    if (falha === 'conflito') return 'Os dias mudaram em outro lugar e já estão atualizados. Confira e tente de novo.';
    return falha?.erro ?? null;
  };

  return {
    /** `erros`: todos, por trecho; `errosNaTela`: os que a pessoa já deve ver. */
    erros, errosNaTela,
    conferir: (ids: readonly string[]) => setConferidos((atuais) => (atuais === 'todos' ? atuais : new Set([...atuais, ...ids]))),
    config, erroDaCarga, recarregar, horarios, mudou, gravando, erroAoSalvar, conflito: conflito && mudou,
    editar: setRascunho, salvar, descartar, gravarDias,
  };
}

export type ReservaOnline = ReturnType<typeof useReservaOnline>;
