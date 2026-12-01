import { useRef, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import type { CobrancaResponse } from '../../api/financeiroTipos';
import { lembretesDaCobranca } from '../../api/rotas';
import { passoDaFila, progressoDaFila } from '../../dominio/filaDoWhatsApp';
import { referenciaDaCobranca, seloDaCobrancaNaTabela } from '../../dominio/financeiro';
import { centavosParaTela } from '../../dominio/formatos';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Divisor } from '../../ui/Divisor';
import { Alerta } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { iconeWhatsApp } from '../../ui/IconeWhatsApp';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Selo, type TipoSelo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';

type Situacao =
  | { tipo: 'na-fila' }
  | { tipo: 'buscando' }
  | { tipo: 'pronto'; link: string }
  | { tipo: 'aberto' }
  | { tipo: 'pulado'; motivo: string }
  | { tipo: 'erro'; erro: unknown };

const quantas = (n: number) => (n === 1 ? '1 cobrança' : `${n} cobranças`);
const reais = (centavos: number) => centavosParaTela(centavos).replace('R$ ', 'R$ ');

function seloDaSituacao(s: Situacao): { texto: string; tipo: TipoSelo } {
  switch (s.tipo) {
    case 'aberto': return { texto: 'Aberto', tipo: 'sucesso' };
    case 'pulado': return { texto: 'Pulado', tipo: 'neutro' };
    case 'erro': return { texto: 'Não carregou', tipo: 'perigo' };
    case 'buscando': case 'pronto': return { texto: 'Agora', tipo: 'atencao' };
    default: return { texto: 'Na fila', tipo: 'neutro' };
  }
}

/**
 * "Enviar lembrete pelo WhatsApp" em lote (30/11): primeiro a confirmação em painel, depois uma folha de progresso que abre UM
 * WhatsApp por vez, na ordem da lista (quem chamou já entrega ordenado). A mensagem é sempre a de `GET /cobrancas/{id}/lembretes`
 * (o responsável financeiro tem prioridade no telefone, pela API); o app nunca escreve texto. Uma busca por vez, só da próxima
 * da fila, antes do toque: o `wa.me` abre dentro do clique (na web, abrir depois de uma espera cai no bloqueio de janelas). A sem
 * telefone ou sem mensagem é pulada com o motivo e a fila segue. Nada é registrado como enviado.
 */
export function FilaDoWhatsApp({ cobrancas, aoFechar }: { cobrancas: readonly CobrancaResponse[]; aoFechar: () => void }) {
  const { avisar } = useAviso();
  const [comecou, setComecou] = useState(false);
  const [situacoes, setSituacoes] = useState<Situacao[]>(() => cobrancas.map(() => ({ tipo: 'na-fila' })));
  // A folha fechada não busca mais nada (a resposta que chegar depois é descartada).
  const fechada = useRef(false);
  // O segundo toque chega antes de a tela redesenhar: sem a trava, o mesmo WhatsApp abriria duas vezes e a fila pularia um.
  const atendido = useRef(-1);
  const n = cobrancas.length;

  const marcar = (i: number, s: Situacao) => setSituacoes((antes) => antes.map((x, j) => (j === i ? s : x)));
  const buscar = (i: number) => {
    if (fechada.current || i >= n) return;
    marcar(i, { tipo: 'buscando' });
    lembretesDaCobranca(cobrancas[i].id).then(
      (dados) => {
        if (fechada.current) return;
        const passo = passoDaFila(dados);
        if ('link' in passo) { marcar(i, { tipo: 'pronto', link: passo.link }); return; }
        marcar(i, { tipo: 'pulado', motivo: passo.motivo });
        atendido.current = i;
        buscar(i + 1);
      },
      (erro: unknown) => { if (!fechada.current) marcar(i, { tipo: 'erro', erro }); },
    );
  };
  const atual = situacoes.findIndex((s) => s.tipo === 'buscando' || s.tipo === 'pronto' || s.tipo === 'erro');
  const daVez = atual >= 0 ? situacoes[atual] : null;
  const cobrancaDaVez = atual >= 0 ? cobrancas[atual] : null;
  const seguir = (i: number, s: Situacao) => {
    if (atendido.current >= i) return;
    atendido.current = i;
    marcar(i, s);
    buscar(i + 1);
  };
  const abrir = () => {
    // A trava vem antes de abrir: o segundo toque rápido não abre o mesmo WhatsApp de novo.
    if (daVez?.tipo !== 'pronto' || atendido.current >= atual) return;
    Linking.openURL(daVez.link).catch(() => avisar('Não foi possível abrir o WhatsApp.', 'perigo'));
    seguir(atual, { tipo: 'aberto' });
  };
  const fechar = () => {
    fechada.current = true;
    aoFechar();
  };
  const abertos = situacoes.filter((s) => s.tipo === 'aberto').length;
  const pulados = situacoes.filter((s) => s.tipo === 'pulado').length;
  const terminou = comecou && atual < 0;
  const nome = cobrancaDaVez?.alunoNome ?? 'aluno';

  const rodape = terminou || !daVez ? <Botao rotulo="Fechar" aoTocar={fechar} /> : (
    <>
      <Botao rotulo="Pular" tipo="secundario" aoTocar={() => seguir(atual, { tipo: 'pulado', motivo: 'Pulado por você.' })}
        desabilitado={daVez.tipo === 'buscando'} motivo="Preparando a mensagem." />
      {daVez.tipo === 'erro' ? <Botao rotulo="Tentar de novo" aoTocar={() => buscar(atual)} />
        : <Botao rotulo={`Abrir WhatsApp de ${nome}`} rotuloAcessivel={`Abrir WhatsApp de ${nome} com o lembrete pronto`} Icone={iconeWhatsApp(daVez.tipo === 'pronto')}
            carregando={daVez.tipo === 'buscando'} aoTocar={abrir} />}
    </>
  );

  return (
    <>
      <PainelConfirmacao visivel={!comecou} titulo={`Enviar lembrete pelo WhatsApp de ${quantas(n)}?`}
        mensagem="O WhatsApp abre um de cada vez, na ordem da lista, com o lembrete pronto do app (o mesmo do e-mail). Você envia e volta aqui para abrir o próximo. Nada fica registrado como enviado."
        rotuloConfirmar="Começar" rotuloCancelar="Voltar"
        aoConfirmar={() => { setComecou(true); buscar(0); }} aoCancelar={fechar} />
      <Folha visivel={comecou} titulo="Lembretes pelo WhatsApp" aoFechar={fechar} rodape={rodape}>
        <View style={estilos.coluna}>
          <View aria-live="polite" style={estilos.topo}>
            <Texto variante="rotulo">{progressoDaFila(abertos, pulados, n)}</Texto>
            {terminou ? <Alerta tom={abertos > 0 ? 'sucesso' : 'atencao'} texto={abertos > 0 ? 'Fila concluída. Confira no WhatsApp se cada mensagem saiu.' : 'Fila concluída sem nenhum WhatsApp aberto.'} />
              : daVez?.tipo === 'erro' ? <Alerta tom="perigo" texto={`Não foi possível preparar a mensagem de ${nome}: ${textoDoErro(daVez.erro)}`} />
                : <Texto variante="suave">Abre o WhatsApp com o lembrete pronto; quem envia é você.</Texto>}
          </View>
          <View role="list" accessibilityLabel="Fila dos lembretes">
            {cobrancas.map((c, i) => {
              const s = situacoes[i];
              const selo = seloDaSituacao(s);
              return (
                <View key={c.id} role="listitem">
                  {i > 0 ? <Divisor /> : null}
                  <View style={estilos.item}>
                    <View style={estilos.quem}>
                      <Texto variante="bloco" numberOfLines={2}>{c.alunoNome ?? '—'}</Texto>
                      <Texto variante="suave" numerico>{`${referenciaDaCobranca(c)} · ${reais(c.valorCentavos)} · ${seloDaCobrancaNaTabela(c).rotulo}`}</Texto>
                      {s.tipo === 'pulado' ? <Texto variante="pequeno">{s.motivo}</Texto> : null}
                    </View>
                    <Selo texto={selo.texto} tipo={selo.tipo} />
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      </Folha>
    </>
  );
}

const estilos = StyleSheet.create({
  coluna: { gap: espaco(2) },
  topo: { gap: espaco(1) },
  item: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), paddingVertical: espaco(1) },
  quem: { flex: 1, minWidth: 0, gap: 2 },
});
