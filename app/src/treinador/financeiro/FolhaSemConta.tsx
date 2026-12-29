import { useRef, useState } from 'react';

import type { ContaFinanceira, OrigemDoRecebimento } from '../../api/financeiroTipos';
import { definirContaDoQueEstaSemConta } from '../../api/rotas';
import { dataDaTela, dataParaTela } from '../../dominio/formatos';
import { contagemParaTela, ROTULO_DA_ORIGEM } from '../../dominio/movimentacoes';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { ParDeDatas } from '../../ui/CamposEmLinha';
import { CampoData } from '../../ui/Campos';
import { Alerta, MensagemErro } from '../../ui/Estados';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';
import { CampoDaConta, ComRotulo } from './CampoDaConta';

/** Põe numa conta, de uma vez, o que foi registrado antes de haver contas. Recorte por período e forma; nada é adivinhado. */
export function FolhaSemConta({ contas, semConta, origens, aoMudar, aoFechar }: {
  contas: readonly ContaFinanceira[];
  semConta: { pagamentos: number; lancamentos: number };
  origens: readonly OrigemDoRecebimento[];
  aoMudar: () => void;
  aoFechar: () => void;
}) {
  const { avisar } = useAviso();
  const [contaId, setConta] = useState<string | null>(null);
  const [de, setDe] = useState('');
  const [ate, setAte] = useState('');
  const [origem, setOrigem] = useState<OrigemDoRecebimento | null>(null);
  const [tentou, setTentou] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const [nada, setNada] = useState(false);
  const refConta = useRef<{ focus: () => void }>(null);

  const conta = contas.find((c) => c.id === contaId);
  const inicio = dataDaTela(de) ?? null;
  const fim = dataDaTela(ate) ?? null;
  const invertido = inicio && fim && inicio > fim ? 'O fim vem antes do início.' : null;
  const dataRuim = (!!de && !inicio) || (!!ate && !fim) || !!invertido;
  const recorte = [origem ? `só recebimentos por ${ROTULO_DA_ORIGEM[origem]}` : 'pagamentos e lançamentos', inicio ? `de ${de}` : null, fim ? `até ${ate}` : null].filter(Boolean).join(' ');

  const revisar = () => {
    setTentou(true);
    if (!conta) return void setTimeout(() => refConta.current?.focus(), 0);
    if (dataRuim) return;
    setErro(null);
    setConfirmando(true);
  };
  const enviar = () => {
    if (!conta || enviando) return;
    setEnviando(true);
    setErro(null);
    definirContaDoQueEstaSemConta(conta.id, { de: inicio, ate: fim, origem }).then(
      (feito) => {
        setEnviando(false);
        setConfirmando(false);
        const quantos = contagemParaTela(feito);
        if (!quantos) return setNada(true);
        avisar(`${quantos} em ${conta.nome}.`, 'sucesso');
        aoMudar();
        aoFechar();
      },
      (e: unknown) => { setEnviando(false); setErro(e); },
    );
  };
  const ao = <T,>(definir: (v: T) => void) => (v: T) => { definir(v); setNada(false); setErro(null); };

  return (
    <Folha visivel titulo="Definir conta" subtitulo={`${contagemParaTela(semConta)} sem conta`} aoFechar={aoFechar}
      rodape={(
        <>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoFechar} desabilitado={enviando} />
          <Botao rotulo="Definir conta" aoTocar={revisar} />
        </>
      )}>
      <CampoDaConta ref={refConta} rotulo="Conta" contas={contas} valor={contaId} aoMudar={ao(setConta)} semConta={null} erro={tentou && !conta ? 'Escolha a conta.' : null} />
      <ComRotulo rotulo="O que entra">
        <EscolhaSuspensa<OrigemDoRecebimento | null> rotulo="O que entra" rotuloFora semBusca valor={origem} aoMudar={ao(setOrigem)}
          opcoes={[{ valor: null, rotulo: 'Pagamentos e lançamentos' }, ...origens.map((o) => ({ valor: o, rotulo: ROTULO_DA_ORIGEM[o], detalhe: 'Só os pagamentos desta forma' }))]} />
      </ComRotulo>
      <ParDeDatas>
        <CampoData rotulo="De (opcional)" valor={de} aoMudar={ao(setDe)} />
        <CampoData rotulo="Até (opcional)" valor={ate} aoMudar={ao(setAte)} erro={invertido} />
      </ParDeDatas>
      {conta ? <Texto variante="pequeno">{`No saldo de ${conta.nome} só conta o que tem data a partir de ${dataParaTela(conta.dataInicial)}.`}</Texto> : null}
      {nada ? <Alerta tom="atencao" texto="Nada sem conta nesse recorte. Mude o período ou a forma." /> : null}
      <PainelConfirmacao visivel={confirmando} titulo={`Pôr em ${conta?.nome ?? 'conta'}?`}
        mensagem={`Vale para tudo que está sem conta: ${recorte}. Para mudar depois, é um lançamento por vez.`}
        rotuloConfirmar="Definir conta" rotuloCancelar="Voltar" carregando={enviando} aoConfirmar={enviar} aoCancelar={() => { setConfirmando(false); setErro(null); }}>
        {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : null}
      </PainelConfirmacao>
    </Folha>
  );
}
