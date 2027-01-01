import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, View } from 'react-native';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import type { ResponsavelEquipe } from '../../api/equipeTipos';
import type { CanalDoContato, InscricaoDetalhe, ResultadoDoContato } from '../../api/inscricoesTipos';
import { alterarRetorno, concluirRetorno, etapaDaInscricao, marcarRetorno, registrarContato } from '../../api/rotas';
import { ofertasDaResposta, retornoDoContato } from '../../dominio/atendimentoDoDia';
import { dataParaTela } from '../../dominio/formatos';
import { ATALHOS_DO_PROXIMO, linkDoWhatsApp, OPCOES_DO_CANAL, primeiroNome, proximoRetorno } from '../../dominio/inscricoes';
import { novoUid } from '../../dominio/uid';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { Escolha } from '../../ui/Escolha';
import { iconeWhatsApp } from '../../ui/IconeWhatsApp';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Texto } from '../../ui/Texto';
import type { Executar } from './executar';
import { FormularioDoRetorno, type CorpoDoRetorno } from './FormularioDoRetorno';

/**
 * Por onde a pergunta começa: `como_foi` (o WhatsApp acabou de ser aberto), `registrar_contato` (ligação ou conversa, sem
 * abrir nada), `marcar_retorno` (a fila pediu) e `chamar` (acabou de reabrir quem combinou uma data).
 */
export type InicioDoContato = 'como_foi' | 'registrar_contato' | 'marcar_retorno' | 'chamar';
type Passo = InicioDoContato | 'respondeu';

/** O `pedidoId` nasce com a pergunta: tentar de novo depois de uma falha não conta outra tentativa na API. */
export interface PedidoDeContato { tipo: InicioDoContato; pedidoId: string }
export const pedidoDeContato = (tipo: InicioDoContato): PedidoDeContato => ({ tipo, pedidoId: novoUid() });

/** Texto do retorno quando a pessoa não tinha um combinado. */
const RETOMAR = 'Tentar contato de novo';

/**
 * O resultado do contato no alto da folha: "Como foi?" e, conforme a resposta, o que oferecer. Nada muda sozinho: passar para
 * Em contato, concluir o retorno e marcar outro são um toque cada. "Depois" não grava nada. Com um retorno vencido ou de
 * hoje, a nova data vai nele: marcar um segundo deixaria o primeiro atrasado para sempre.
 */
export function ComoFoi({ pedido, dados, responsaveis, executar, ocupado, aoAbrirWhatsApp, aoFechar }: {
  pedido: PedidoDeContato;
  dados: InscricaoDetalhe;
  responsaveis: readonly ResponsavelEquipe[];
  executar: Executar;
  ocupado: string | null;
  aoAbrirWhatsApp: () => void;
  aoFechar: () => void;
}) {
  const hoje = useHojeEmBrasilia();
  const [passo, setPasso] = useState<Passo>(pedido.tipo);
  const [canal, setCanal] = useState<CanalDoContato>(pedido.tipo === 'registrar_contato' ? 'LIGACAO' : 'WHATSAPP');
  const [enviado, setEnviado] = useState<string | null>(null);
  const [outraData, setOutraData] = useState(false);
  const nome = primeiroNome(dados.nome);
  const vencido = retornoDoContato(dados.retornos, hoje);
  const ofertas = ofertasDaResposta(dados, hoje);
  const ocupada = !!ocupado;
  const emCurso = (qual: string) => ocupada && enviado === qual;

  const titulo = passo === 'registrar_contato' ? 'Registrar contato'
    : passo === 'como_foi' ? 'Como foi?'
      : passo === 'respondeu' ? 'Contato registrado. E agora?'
        : passo === 'chamar' ? 'Atendimento reaberto'
          : vencido ? `Nova data para o retorno de ${dataParaTela(vencido.data)}` : 'Marcar retorno';

  // O botão tocado sumiu com o passo: na web o foco vem para cá (e a folha rola até a pergunta), senão ele se perderia.
  const caixa = useRef<View>(null);
  useEffect(() => {
    if (Platform.OS === 'web') caixa.current?.focus();
    else AccessibilityInfo.announceForAccessibility(titulo);
  }, [titulo]);

  const responder = (resultado: ResultadoDoContato) => {
    setEnviado(resultado);
    executar('contato', () => registrarContato(dados.id, { pedidoId: pedido.pedidoId, canal, resultado }), null, () => {
      if (resultado === 'NAO_RESPONDEU') setPasso('marcar_retorno');
      else if (ofertas.emContato || ofertas.retorno) setPasso('respondeu');
      else aoFechar();
    });
  };
  const marcar = (corpo: CorpoDoRetorno) => executar('contato', () => (vencido
    ? alterarRetorno(vencido.id, { ...corpo, versao: vencido.versao })
    : marcarRetorno(dados.id, corpo)), `Retorno marcado para ${dataParaTela(corpo.data)}.`, aoFechar);
  // O novo vai sem responsável (a API põe quem marcou); o antigo sem um continua com quem responde pelo interessado.
  const anterior = vencido ? { ...vencido, responsavelId: vencido.responsavelId ?? dados.responsavelId }
    : { descricao: RETOMAR, responsavelId: null };
  const proximo = (dias: number) => proximoRetorno(anterior, hoje, dias, responsaveis);

  return (
    <View ref={caixa} tabIndex={-1} role="group" aria-label={titulo}>
      <Cartao titulo={titulo} nivel={3}>
        {passo === 'registrar_contato' ? <Escolha rotulo="Como falou" opcoes={OPCOES_DO_CANAL} valor={canal} aoMudar={setCanal} /> : null}
        {passo === 'como_foi' || passo === 'registrar_contato' ? (
          <>
            <Texto variante="suave">{passo === 'como_foi' ? `${nome} respondeu no WhatsApp?` : `${nome} respondeu?`}</Texto>
            <LinhaDeAcoes>
              <Botao rotulo="Respondeu" tipo="secundario" desabilitado={ocupada} carregando={emCurso('RESPONDEU')} aoTocar={() => responder('RESPONDEU')} />
              <Botao rotulo="Não respondeu" tipo="secundario" desabilitado={ocupada} carregando={emCurso('NAO_RESPONDEU')} aoTocar={() => responder('NAO_RESPONDEU')} />
              <Botao rotulo={passo === 'como_foi' ? 'Depois' : 'Cancelar'} tipo="fantasma" desabilitado={ocupada} aoTocar={aoFechar} />
            </LinhaDeAcoes>
          </>
        ) : null}
        {passo === 'respondeu' ? (
          <LinhaDeAcoes>
            {ofertas.emContato ? (
              <Botao rotulo="Passar para Em contato" tipo="secundario" desabilitado={ocupada} carregando={emCurso('etapa')} aoTocar={() => {
                setEnviado('etapa');
                executar('contato', () => etapaDaInscricao(dados.id, 'EM_CONTATO', dados.versao), 'Movido para Em contato.', ofertas.retorno ? undefined : aoFechar);
              }} />
            ) : null}
            {ofertas.retorno ? (
              <Botao rotulo={`Concluir o retorno de ${dataParaTela(ofertas.retorno.data)}`} tipo="secundario" desabilitado={ocupada} carregando={emCurso('concluir')} aoTocar={() => {
                const r = ofertas.retorno!;
                setEnviado('concluir');
                executar('contato', () => concluirRetorno(r.id, r.versao), 'Retorno concluído.', ofertas.emContato ? undefined : aoFechar);
              }} />
            ) : null}
            <Botao rotulo="Agora não" tipo="fantasma" desabilitado={ocupada} aoTocar={aoFechar} />
          </LinhaDeAcoes>
        ) : null}
        {passo === 'marcar_retorno' ? (outraData ? (
          <FormularioDoRetorno inicial={{ ...proximo(0), data: null }} rotuloSalvar="Marcar" responsaveis={responsaveis} ocupado={ocupada}
            aoCancelar={() => setOutraData(false)} aoSalvar={marcar} />
        ) : (
          <>
            <Texto variante="suave">{anterior.descricao}</Texto>
            <LinhaDeAcoes>
              {ATALHOS_DO_PROXIMO.map((a) => (
                <Botao key={a.dias} rotulo={a.rotulo} tipo="secundario" desabilitado={ocupada} carregando={emCurso(a.rotulo)}
                  aoTocar={() => { setEnviado(a.rotulo); marcar(proximo(a.dias)); }} />
              ))}
              <Botao rotulo="Outra data" tipo="secundario" desabilitado={ocupada} aoTocar={() => setOutraData(true)} />
              <Botao rotulo="Agora não" tipo="fantasma" desabilitado={ocupada} aoTocar={aoFechar} />
            </LinhaDeAcoes>
          </>
        )) : null}
        {passo === 'chamar' ? (
          <>
            <Texto variante="suave">Chame {nome} para retomar a conversa.</Texto>
            <LinhaDeAcoes>
              <Botao rotulo="Abrir WhatsApp" rotuloAcessivel={`Abrir WhatsApp e chamar ${nome}`} tipo="acao" Icone={iconeWhatsApp(!!linkDoWhatsApp(dados.whatsapp))}
                desabilitado={!linkDoWhatsApp(dados.whatsapp)} motivo="O número não tem DDD válido." aoTocar={aoAbrirWhatsApp} />
              <Botao rotulo="Agora não" tipo="fantasma" aoTocar={aoFechar} />
            </LinhaDeAcoes>
          </>
        ) : null}
      </Cartao>
    </View>
  );
}
