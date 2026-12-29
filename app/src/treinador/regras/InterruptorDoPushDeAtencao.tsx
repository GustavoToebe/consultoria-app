import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { obterPreferenciasDePush, salvarPreferenciasDePush } from '../../api/rotas';
import type { PreferenciasDePush } from '../../api/tipos';
import { AJUDA_SEM_PERMISSAO_DO_PUSH, AVISO_PUSH_FALHOU, AVISO_PUSH_NEGADO, oferecerAvisoNoCelular } from '../../dominio/pushDoAluno';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { useSessao } from '../../sessao/SessaoProvider';
import { useAviso } from '../../ui/Aviso';
import { Interruptor } from '../../ui/Campos';
import { Cartao } from '../../ui/Cartao';
import { MensagemErro } from '../../ui/Estados';
import { erroDeConexao, textoDoErro } from '../../ui/erros';
import { useCarregar } from '../../ui/useCarregar';
import { ativarPushDoTreinador, pushPermitido } from '../push/pushDoTreinador';

export const ROTULO_DO_PUSH_DE_ATENCAO = 'Avisar quando a atualização de um aluno tiver pontos de atenção';
const AJUDA = 'Chega pelo app no celular, só com o primeiro nome do aluno. Vale para a sua conta, em todos os aparelhos.';
export const ROTULO_DO_PUSH_DE_INTERESSADO = 'Avisar quando chegar um interessado novo';
export const ROTULO_DO_PUSH_DE_PAGAMENTO = 'Avisar quando um interessado pagar antes do aceite';
export const ROTULO_DO_PUSH_DE_RETORNOS = 'Resumo dos retornos de interessados às 8h';
const AJUDA_DOS_RETORNOS = 'Só nos dias com retorno seu para hoje ou atrasado. Chega só a quantidade, no horário de Brasília.';
const AJUDA_DO_INTERESSADO = 'Chega pelo app no celular, sem nome nem telefone. Vale para a sua conta, em todos os aparelhos.';
const AJUDA_DO_PAGAMENTO = 'Chega como "Pagamento recebido, falta aprovar", sem nome nem valor.';
const ERRO_AO_SALVAR = 'Não foi possível mudar o aviso. Tente de novo.';
export const ROTULO_RECEBER_NESTE_CELULAR = 'Receber neste celular';
const AVISO_ATIVADO = 'Este celular vai receber o aviso.';

/**
 * "Avisos no celular" em Aparência e preferências (C7 de `docs/planos/regras-de-atencao.md`): as preferências da CONTA
 * (`GET|PUT /eu/preferencias-de-push`), por isso aparece também na web, dizendo que o aviso chega pelo app no celular. Cada
 * interruptor é de quem recebe o aviso: o de atenção com as regras ligadas na plataforma e `ATUALIZACAO_LER` +
 * `ALUNO_SENSIVEL_LER` (R8); os de interessado com `INSCRICAO_LER`. Sem nenhum, não aparece nem consulta a API. Grava ao
 * mudar; se a API recusar, volta e avisa.
 * No celular com o push ligado, a permissão do aparelho só é pedida por uma ação da pessoa: "Receber neste celular" (a
 * preferência nasce ligada, então sem o botão ninguém pediria) ou ligar o interruptor. Desligar só grava a preferência: o
 * servidor não manda a quem desligou, e o token fica para o próximo ligar.
 */
export function InterruptorDoPushDeAtencao() {
  if (!useVePushDeAtencao()) return null;
  return <CartaoDoPush />;
}

/** Quem vê o cartão (a montagem das Ajustes só cria a peça da coluna para quem o vê: peça vazia deixaria um vão). */
export function useVePushDeAtencao() {
  const { atencao, interessados } = useAvisosDoMembro();
  return atencao || interessados;
}

function useAvisosDoMembro() {
  const { pode, regrasAtencaoHabilitada } = useSessao();
  return {
    atencao: regrasAtencaoHabilitada && pode('ATUALIZACAO_LER') && pode('ALUNO_SENSIVEL_LER'),
    interessados: pode('INSCRICAO_LER'),
  };
}

function CartaoDoPush() {
  const { avisar } = useAviso();
  const aparelho = useAparelho();
  const ve = useAvisosDoMembro();
  const carga = useCarregar('preferencias-de-push', () => obterPreferenciasDePush());
  const [salvando, setSalvando] = useState(false);

  // Sem os dados ainda (primeira carga), nada: o cartão entra quando souber o valor, para não mostrar um interruptor falso.
  if (carga.erro && !carga.dados) {
    return (
      <Cartao titulo="Avisos no celular">
        <MensagemErro texto={erroDeConexao(carga.erro) ? 'Não foi possível carregar o aviso. Confira a internet e tente de novo.' : textoDoErro(carga.erro)}
          erro={carga.erro} tentarDeNovo={carga.recarregar} />
      </Cartao>
    );
  }
  if (!carga.dados) return null;
  const atual = carga.dados;

  const mudar = (mudanca: Partial<PreferenciasDePush>) => {
    if (salvando) return;
    setSalvando(true);
    carga.definir({ ...atual, ...mudanca });
    salvarPreferenciasDePush({ ...atual, ...mudanca }).then(
      (novo) => {
        setSalvando(false);
        carga.definir(novo);
        if (Object.values(mudanca).includes(true) && aparelho.permitido === false) void aparelho.ativar();
      },
      () => { setSalvando(false); carga.definir(atual); avisar(ERRO_AO_SALVAR, 'perigo'); },
    );
  };
  const interruptores = [
    ...(ve.atencao ? [{ campo: 'atencao' as const, rotulo: ROTULO_DO_PUSH_DE_ATENCAO, ajuda: AJUDA }] : []),
    ...(ve.interessados ? [
      { campo: 'inscricao' as const, rotulo: ROTULO_DO_PUSH_DE_INTERESSADO, ajuda: AJUDA_DO_INTERESSADO },
      { campo: 'inscricaoPaga' as const, rotulo: ROTULO_DO_PUSH_DE_PAGAMENTO, ajuda: AJUDA_DO_PAGAMENTO },
      { campo: 'retornos' as const, rotulo: ROTULO_DO_PUSH_DE_RETORNOS, ajuda: AJUDA_DOS_RETORNOS },
    ] : []),
  ];

  return (
    <Cartao titulo="Avisos no celular">
      {/* O interruptor na borda direita do cartão, na mesma coluna dos de Aparência e preferências (09/12). */}
      {interruptores.map((i) => (
        <Interruptor key={i.campo} rotulo={i.rotulo} valor={atual[i.campo]} aoMudar={(valor) => mudar({ [i.campo]: valor })}
          ajuda={atual[i.campo] && aparelho.negada ? `${i.ajuda} ${AJUDA_SEM_PERMISSAO_DO_PUSH}` : i.ajuda} />
      ))}
      {interruptores.some((i) => atual[i.campo]) && aparelho.permitido === false ? (
        <View style={estilos.receber}>
          <Botao tipo="secundario" rotulo={ROTULO_RECEBER_NESTE_CELULAR} carregando={aparelho.ativando} aoTocar={() => void aparelho.ativar()} />
        </View>
      ) : null}
    </Cartao>
  );
}

/**
 * Este celular deixa notificar? `permitido`: undefined = conferindo ou sem push (web, chave desligada, Expo Go), false = falta a
 * permissão (mostra o botão), true = ok (o `SincronizarPushDoTreinador` já registra). `ativar` pede a permissão e registra.
 */
function useAparelho() {
  const { pushHabilitado } = useSessao();
  const { avisar } = useAviso();
  const oferecer = oferecerAvisoNoCelular(Platform.OS, pushHabilitado);
  const [permitido, setPermitido] = useState<boolean | undefined>(undefined);
  const [negada, setNegada] = useState(false);
  const [ativando, setAtivando] = useState(false);
  useEffect(() => {
    if (!oferecer) return;
    let vivo = true;
    pushPermitido().then((p) => vivo && setPermitido(p ?? undefined), () => undefined);
    return () => { vivo = false; };
  }, [oferecer]);
  const ativar = async () => {
    if (ativando) return;
    setAtivando(true);
    try {
      const estado = await ativarPushDoTreinador();
      if (estado === 'ok') { setPermitido(true); setNegada(false); avisar(AVISO_ATIVADO); }
      else if (estado === 'negada') { setNegada(true); avisar(AVISO_PUSH_NEGADO); }
      else avisar(AVISO_PUSH_FALHOU, 'perigo');
    } catch {
      avisar(AVISO_PUSH_FALHOU, 'perigo');
    } finally {
      setAtivando(false);
    }
  };
  return { permitido: oferecer ? permitido : undefined, negada, ativando, ativar };
}

const estilos = StyleSheet.create({ receber: { marginTop: espaco(1.5), alignItems: 'flex-start' } });
