import { useRef, useState } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import type { CobrancaResponse } from '../../api/financeiroTipos';
import { mudarVencimento } from '../../api/rotas';
import {
  avisoDoVencimentoMudado, LIMITE_DO_MOTIVO_DO_AJUSTE, limiteDoNovoVencimento, motivoParaEnvio, resumoDoVencimento, traduzirErroDoAjuste,
  validarNovoVencimento, type ErroDoAjuste,
} from '../../dominio/ajusteDeCobranca';
import { referenciaDaCobranca, resumoDaCobranca } from '../../dominio/financeiro';
import { dataParaTela } from '../../dominio/formatos';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CampoData } from '../../ui/Campos';
import { MensagemErro } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';

type Campos = { principal?: string; motivo?: string };

/**
 * Mudar o vencimento de uma cobrança em aberto (item 5, D4): a nova data (de hoje, em Brasília, até um ano à frente e
 * diferente da atual), o motivo opcional (só a equipe vê; não aparece em lugar nenhum além deste campo) e o resumo
 * "Vence em … → …" antes do painel de confirmação. Leva a `versao` que a tela viu: 409 `CONFLITO_EDICAO` (ou a cobrança
 * que deixou de estar aberta) recarrega a lista e fecha; 409 `AJUSTE_INDISPONIVEL` e 422 `AJUSTE_INVALIDO` mostram a
 * mensagem da API no campo.
 */
export function FolhaMudarVencimento({ cobranca, aoCancelar, aoFechar, aoMudar }: {
  cobranca: CobrancaResponse;
  /** Voltar ao detalhe da cobrança (Cancelar e o X). */
  aoCancelar: () => void;
  /** Fechar tudo (depois do sucesso ou de um conflito). */
  aoFechar: () => void;
  /** Quem chamou recarrega as listas. */
  aoMudar: () => void;
}) {
  const hoje = useHojeEmBrasilia();
  const { avisar } = useAviso();
  const [texto, setTexto] = useState('');
  const [motivo, setMotivo] = useState('');
  const [tentou, setTentou] = useState(false);
  const [doServidor, setDoServidor] = useState<Campos>({});
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  // O segundo toque chega antes de a tela redesenhar: sem a trava sairiam dois pedidos.
  const ocupado = useRef(false);
  const refData = useRef<TextInput>(null);
  const refMotivo = useRef<TextInput>(null);

  const validacao = validarNovoVencimento(texto, cobranca.vencimento, hoje);
  // Antes de tentar, só o erro da data completa (digitando "1" ainda não é erro).
  const erroLocal = tentou || texto.length === 10 ? validacao.erro : null;
  const erroDaData = doServidor.principal ?? erroLocal;

  const focar = (campo: keyof Campos) => setTimeout(() => (campo === 'motivo' ? refMotivo : refData).current?.focus(), 0);

  const tratar = (t: ErroDoAjuste) => {
    if (t.tipo === 'recarregar') {
      avisar(t.mensagem, 'neutro');
      aoMudar();
      aoFechar();
      return;
    }
    if (t.tipo === 'campo') {
      setDoServidor({ [t.campo]: t.mensagem });
      // O ajuste deixou de valer (Kiwify, pagamento em andamento): a lista confere de novo e a folha passa a mostrar o motivo.
      if (t.indisponivel) aoMudar();
      focar(t.campo);
      return;
    }
    setErroGeral(t.mensagem);
  };

  const revisar = () => {
    setTentou(true);
    if (!validacao.iso || doServidor.principal) {
      focar('principal');
      return;
    }
    setErroGeral(null);
    setConfirmando(true);
  };

  const enviar = () => {
    if (!validacao.iso || ocupado.current) return;
    ocupado.current = true;
    setEnviando(true);
    mudarVencimento(cobranca.id, { vencimento: validacao.iso, ...motivoParaEnvio(motivo), versao: cobranca.versao }).then(
      (atualizada) => {
        avisar(avisoDoVencimentoMudado(atualizada), 'sucesso');
        aoMudar();
        aoFechar();
      },
      (e: unknown) => {
        ocupado.current = false;
        setEnviando(false);
        setConfirmando(false);
        tratar(traduzirErroDoAjuste(e, 'confirmar'));
      },
    );
  };

  const rodape = (
    <>
      <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoCancelar} desabilitado={enviando} />
      <Botao rotulo="Mudar vencimento" aoTocar={revisar} />
    </>
  );

  return (
    <Folha visivel titulo="Mudar vencimento" aoFechar={aoCancelar} rodape={rodape}>
      <View style={estilos.coluna}>
        <View style={estilos.quem}>
          <Texto>{`${cobranca.alunoNome ?? '—'} · ${referenciaDaCobranca(cobranca)}`}</Texto>
          <Texto variante="pequeno" numerico>{resumoDaCobranca(cobranca, hoje)}</Texto>
        </View>
        <View style={estilos.campo}>
          <CampoData ref={refData} rotulo="Novo vencimento" valor={texto} erro={erroDaData}
            aoMudar={(t) => { setTexto(t); if (doServidor.principal) setDoServidor(({ principal: _p, ...resto }) => resto); }} />
          <Texto variante="pequeno" numerico>{`De hoje até ${dataParaTela(limiteDoNovoVencimento(hoje))}.`}</Texto>
        </View>
        {/* O resumo antes de confirmar: a data de hoje e a nova, lado a lado. */}
        <View aria-live="polite">
          {validacao.iso && !doServidor.principal ? <Texto variante="bloco" numerico>{resumoDoVencimento(cobranca.vencimento, validacao.iso)}</Texto> : null}
        </View>
        <Campo ref={refMotivo} rotulo="Motivo (opcional)" valor={motivo} linhas={3} maxLength={LIMITE_DO_MOTIVO_DO_AJUSTE} erro={doServidor.motivo ?? null}
          aoMudar={(t) => { setMotivo(t); if (doServidor.motivo) setDoServidor(({ motivo: _m, ...resto }) => resto); }}
          ajuda={`Só a equipe vê; o aluno não. ${motivo.length} de ${LIMITE_DO_MOTIVO_DO_AJUSTE} caracteres.`} />
        {erroGeral ? <View aria-live="assertive"><MensagemErro texto={erroGeral} /></View> : null}
      </View>
      <PainelConfirmacao visivel={confirmando} titulo="Mudar o vencimento?"
        mensagem={validacao.iso ? `${resumoDoVencimento(cobranca.vencimento, validacao.iso)}. Os lembretes por e-mail passam a seguir a data nova e o link de pagamento é gerado de novo.` : ''}
        rotuloConfirmar="Mudar vencimento" rotuloCancelar="Voltar" carregando={enviando}
        aoConfirmar={enviar} aoCancelar={() => setConfirmando(false)} />
    </Folha>
  );
}

const estilos = StyleSheet.create({
  coluna: { gap: espaco(2) },
  quem: { gap: 2 },
  campo: { gap: espaco(0.5) },
});
