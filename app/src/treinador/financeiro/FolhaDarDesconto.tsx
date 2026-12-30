import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import type { CobrancaResponse, DescontoRequest, PreviaDoDesconto } from '../../api/financeiroTipos';
import { darDesconto, previaDoDesconto } from '../../api/rotas';
import {
  ATRASO_DA_PREVIA_MS, avisoDoDescontoDado, chaveDoDesconto, descontoDigitado, LIMITE_DO_MOTIVO_DO_AJUSTE, linhasDaPrevia, motivoParaEnvio,
  OPCOES_DO_MODO, textoDaPrevia, traduzirErroDoAjuste, type ErroDoAjuste, type ModoDoDesconto,
} from '../../dominio/ajusteDeCobranca';
import { referenciaDaCobranca, resumoDaCobranca } from '../../dominio/financeiro';
import { mascaraDeNumero } from '../../dominio/formatos';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Divisor } from '../../ui/Divisor';
import { Escolha } from '../../ui/Escolha';
import { MensagemErro } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';
import { CampoMoeda } from './comum';

type Campos = { principal?: string; motivo?: string };
/** A resposta da prévia e a entrada que a gerou: só vale enquanto a entrada for a mesma. */
type Resultado = { chave: string; corpo: DescontoRequest; previa: PreviaDoDesconto } | { chave: string; erro: { mensagem: string; noCampo: boolean } };

/**
 * Dar desconto numa cobrança em aberto (item 5, D4): em reais (máscara de centavos) ou em percentual (0,01 a 100, 2 casas),
 * um campo por vez. O app NUNCA calcula o valor final: a cada mudança, com um pequeno atraso, pede a prévia ao servidor
 * (`POST /cobrancas/{id}/desconto/previa`) e mostra "Valor atual · Desconto · Valor final"; resposta que chega depois de a
 * pessoa mudar a entrada é descartada. "Dar desconto" só habilita com a prévia válida da entrada atual e confirma num painel;
 * o pedido leva exatamente o corpo da prévia mostrada, o motivo opcional (só a equipe vê) e a `versao`. Erros como no
 * "Mudar vencimento".
 */
export function FolhaDarDesconto({ cobranca, aoCancelar, aoFechar, aoMudar }: {
  cobranca: CobrancaResponse;
  aoCancelar: () => void;
  aoFechar: () => void;
  aoMudar: () => void;
}) {
  const hoje = useHojeEmBrasilia();
  const { avisar } = useAviso();
  const [modo, setModo] = useState<ModoDoDesconto>('VALOR');
  const [texto, setTexto] = useState('');
  const [motivo, setMotivo] = useState('');
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [doServidor, setDoServidor] = useState<Campos>({});
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const ocupado = useRef(false);
  // Só a resposta da última prévia pedida vale; o relógio do atraso é refeito a cada tecla.
  const vezDaPrevia = useRef(0);
  const relogio = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refValor = useRef<TextInput>(null);
  const refMotivo = useRef<TextInput>(null);
  useEffect(() => () => { if (relogio.current) clearTimeout(relogio.current); }, []);

  const digitado = descontoDigitado(modo, texto);
  const chave = digitado.corpo ? chaveDoDesconto(digitado.corpo) : null;
  const atual = resultado && resultado.chave === chave ? resultado : null;
  const mostrada = atual && 'previa' in atual ? atual : null;
  const erroDaPrevia = atual && 'erro' in atual ? atual.erro : null;
  const calculando = chave !== null && !atual;
  const erroDoCampo = doServidor.principal ?? digitado.erro ?? (erroDaPrevia?.noCampo ? erroDaPrevia.mensagem : null);

  const focar = (campo: keyof Campos) => setTimeout(() => (campo === 'motivo' ? refMotivo : refValor).current?.focus(), 0);

  /** `recarregar` fecha; `campo` com `indisponivel` recarrega a lista e fica (a folha passa a mostrar o motivo ao voltar). */
  const efeitoDoErro = (t: ErroDoAjuste): boolean => {
    if (t.tipo === 'recarregar') {
      avisar(t.mensagem, 'neutro');
      aoMudar();
      aoFechar();
      return true;
    }
    if (t.tipo === 'campo' && t.indisponivel) aoMudar();
    return false;
  };

  const pedirPrevia = (corpo: DescontoRequest | null, atraso: number) => {
    if (relogio.current) clearTimeout(relogio.current);
    vezDaPrevia.current += 1;
    const vez = vezDaPrevia.current;
    if (!corpo) return;
    const chaveDoPedido = chaveDoDesconto(corpo);
    relogio.current = setTimeout(() => {
      previaDoDesconto(cobranca.id, corpo).then(
        (previa) => { if (vez === vezDaPrevia.current) setResultado({ chave: chaveDoPedido, corpo, previa }); },
        (e: unknown) => {
          if (vez !== vezDaPrevia.current) return;
          const t = traduzirErroDoAjuste(e, 'previa');
          if (efeitoDoErro(t)) return;
          setResultado({ chave: chaveDoPedido, erro: { mensagem: t.mensagem, noCampo: t.tipo === 'campo' } });
        },
      );
    }, atraso);
  };

  const mudarTexto = (novo: string) => {
    const t = modo === 'PERCENTUAL' ? mascaraDeNumero(novo, 2) : novo;
    setTexto(t);
    setDoServidor(({ principal: _p, ...resto }) => resto);
    pedirPrevia(descontoDigitado(modo, t).corpo, ATRASO_DA_PREVIA_MS);
  };

  const mudarModo = (m: ModoDoDesconto) => {
    setModo(m);
    setTexto('');
    setResultado(null);
    setDoServidor(({ principal: _p, ...resto }) => resto);
    pedirPrevia(null, 0);
  };

  const tentarDeNovo = () => {
    setResultado(null);
    pedirPrevia(digitado.corpo, 0);
  };

  const revisar = () => {
    if (!mostrada || doServidor.principal) return;
    setErroGeral(null);
    setConfirmando(true);
  };

  const enviar = () => {
    if (!mostrada || ocupado.current) return;
    ocupado.current = true;
    setEnviando(true);
    darDesconto(cobranca.id, { ...mostrada.corpo, ...motivoParaEnvio(motivo), versao: cobranca.versao }).then(
      (atualizada) => {
        avisar(avisoDoDescontoDado(atualizada), 'sucesso');
        aoMudar();
        aoFechar();
      },
      (e: unknown) => {
        ocupado.current = false;
        setEnviando(false);
        setConfirmando(false);
        const t = traduzirErroDoAjuste(e, 'confirmar');
        if (efeitoDoErro(t)) return;
        if (t.tipo === 'campo') {
          setDoServidor({ [t.campo]: t.mensagem });
          focar(t.campo);
          return;
        }
        setErroGeral(t.mensagem);
      },
    );
  };

  // Por que "Dar desconto" ainda não vale, na ordem em que a pessoa resolve.
  const motivoDoBotao = !chave && !digitado.erro ? 'Informe o desconto para ver o valor final.'
    : digitado.erro || doServidor.principal || erroDaPrevia?.noCampo ? 'Corrija o desconto para ver o valor final.'
    : calculando ? 'Calculando o valor final…'
    : 'Sem o valor final do servidor não dá para confirmar.';
  const podeConfirmar = !!mostrada && !doServidor.principal;

  const rodape = (
    <>
      <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoCancelar} desabilitado={enviando} />
      <Botao rotulo="Dar desconto" aoTocar={revisar} desabilitado={!podeConfirmar} motivo={motivoDoBotao} />
    </>
  );

  return (
    <Folha visivel titulo="Dar desconto" aoFechar={aoCancelar} rodape={rodape}>
      <View style={estilos.coluna}>
        <View style={estilos.quem}>
          <Texto>{`${cobranca.alunoNome ?? '—'} · ${referenciaDaCobranca(cobranca)}`}</Texto>
          <Texto variante="pequeno" numerico>{resumoDaCobranca(cobranca, hoje)}</Texto>
        </View>
        <Escolha rotulo="Desconto em" opcoes={[...OPCOES_DO_MODO]} valor={modo} aoMudar={mudarModo} distribuida />
        {modo === 'VALOR' ? (
          <CampoMoeda ref={refValor} rotulo="Valor do desconto" texto={texto} mascara erro={erroDoCampo} aoMudar={mudarTexto} />
        ) : (
          <Campo ref={refValor} numerico rotulo="Percentual do desconto" valor={texto} aoMudar={mudarTexto} sufixo="%" placeholder="0,00"
            keyboardType="decimal-pad" inputMode="decimal" maxLength={6} erro={erroDoCampo} ajuda="De 0,01 a 100, com até 2 casas." />
        )}
        <View aria-live="polite">
          {mostrada && !doServidor.principal ? <ResumoDaPrevia previa={mostrada.previa} />
            : calculando ? <Texto variante="suave">Calculando o valor final no servidor…</Texto>
            : erroDaPrevia && !erroDaPrevia.noCampo ? <MensagemErro texto={erroDaPrevia.mensagem} tentarDeNovo={tentarDeNovo} />
            : null}
        </View>
        <Campo ref={refMotivo} rotulo="Motivo (opcional)" valor={motivo} linhas={3} maxLength={LIMITE_DO_MOTIVO_DO_AJUSTE} erro={doServidor.motivo ?? null}
          aoMudar={(t) => { setMotivo(t); if (doServidor.motivo) setDoServidor(({ motivo: _m, ...resto }) => resto); }}
          ajuda={`Só a equipe vê; o aluno não. ${motivo.length} de ${LIMITE_DO_MOTIVO_DO_AJUSTE} caracteres.`} />
        {erroGeral ? <View aria-live="assertive"><MensagemErro texto={erroGeral} /></View> : null}
      </View>
      <PainelConfirmacao visivel={confirmando} titulo="Dar o desconto?"
        mensagem={mostrada ? `${textoDaPrevia(mostrada.previa)}. O link de pagamento é gerado de novo com o valor final.` : ''}
        rotuloConfirmar="Dar desconto" rotuloCancelar="Voltar" carregando={enviando}
        aoConfirmar={enviar} aoCancelar={() => setConfirmando(false)} />
    </Folha>
  );
}

/** Valor atual, desconto e valor final, como o servidor mandou; o final em destaque, separado por um fio. */
function ResumoDaPrevia({ previa }: { previa: PreviaDoDesconto }) {
  return (
    <View style={estilos.resumo}>
      {linhasDaPrevia(previa).map((l) => (
        <View key={l.rotulo}>
          {l.final ? <Divisor /> : null}
          <View style={[estilos.linha, l.final && estilos.linhaFinal]} accessible accessibilityLabel={`${l.rotulo}: ${l.valor}`}>
            <Texto variante={l.final ? 'bloco' : 'suave'}>{l.rotulo}</Texto>
            <Texto variante={l.final ? 'bloco' : undefined} numerico>{l.valor}</Texto>
          </View>
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  coluna: { gap: espaco(2) },
  quem: { gap: 2 },
  resumo: { gap: espaco(0.5) },
  linha: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1.5), minHeight: 32 },
  linhaFinal: { marginTop: espaco(0.5) },
});
