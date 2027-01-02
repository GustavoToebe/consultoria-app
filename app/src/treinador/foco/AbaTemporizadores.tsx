import { Check, Hourglass, Pause, Pencil, Play, Plus, RotateCcw, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useFecharComAviso } from '../../comunidade/useFecharComAviso';
import { usePassou } from '../../desktop/relogioDesktop';
import {
  contagemEmTexto, erroDoTemporizador, ITENS_MAXIMO, NOME_MAXIMO, restanteEm, segundosDigitados, temporizadorEmTexto, type TemporizadorDoRelogio, type VisaoDoRelogio,
} from '../../dominio/relogio';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { BarraProgresso } from '../../ui/BarraProgresso';
import { Botao } from '../../ui/Botao';
import { Campo, MensagemDeErro } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { Vazio } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { Grade } from '../../ui/Grade';
import { IconeBotao } from '../../ui/IconeBotao';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';
import { focarErro, FORMULARIO } from './focarErro';
import { useAgirNoRelogio } from './useAgirNoRelogio';

const nomeDo = (t: TemporizadorDoRelogio) => t.nome || temporizadorEmTexto(t.segundos);

export function AbaTemporizadores({ visao: { temporizadores } }: { visao: VisaoDoRelogio }) {
  const agir = useAgirNoRelogio();
  const [folha, setFolha] = useState<{ temporizador: TemporizadorDoRelogio | null } | null>(null);
  const [excluindo, setExcluindo] = useState<TemporizadorDoRelogio | null>(null);
  const novo = { rotulo: 'Novo temporizador', Icone: Plus, tipo: 'acao' as const, aoTocar: () => setFolha({ temporizador: null }) };
  return (
    <>
      {temporizadores.length ? (
        <>
          <LinhaDeAcoes><Botao {...novo} desabilitado={temporizadores.length >= ITENS_MAXIMO} motivo={`O limite é de ${ITENS_MAXIMO}. Exclua um para criar outro.`} /></LinhaDeAcoes>
          <Grade gap={espaco(2)}>
            {temporizadores.map((t) => <CartaoDoTemporizador key={t.id} temporizador={t} aoEditar={() => setFolha({ temporizador: t })} aoExcluir={() => setExcluindo(t)} />)}
          </Grade>
        </>
      ) : <Cartao><Vazio Icone={Hourglass} nivel={2} titulo="Nenhum temporizador" texto="Crie um com o tempo que você mais usa. Dá para deixar vários contando juntos." acao={novo} /></Cartao>}
      {folha ? <FolhaDoTemporizador temporizador={folha.temporizador} aoFechar={() => setFolha(null)} /> : null}
      <PainelConfirmacao visivel={!!excluindo} titulo="Excluir este temporizador?" mensagem={excluindo ? `${nomeDo(excluindo)}${excluindo.contagem ? ' está em andamento e para de contar' : ' sai da lista'}.` : undefined} rotuloConfirmar="Excluir" perigo
        aoCancelar={() => setExcluindo(null)} aoConfirmar={() => { if (excluindo) void agir({ tipo: 'TEMPORIZADOR_EXCLUIR', id: excluindo.id }); setExcluindo(null); }} />
    </>
  );
}

function CartaoDoTemporizador({ temporizador: t, aoEditar, aoExcluir }: { temporizador: TemporizadorDoRelogio; aoEditar: () => void; aoExcluir: () => void }) {
  const agir = useAgirNoRelogio();
  const { cores } = useTema();
  const { contagem } = t;
  const rodando = !!contagem?.rodando;
  const nome = nomeDo(t);
  const total = t.segundos * 1000;
  const restante = restanteEm(contagem ?? { totalMs: total, restanteMs: total, rodando: false }, usePassou(rodando));
  return (
    <Cartao titulo={nome} style={estilos.cheio} acoes={(
      <View style={estilos.icones}>
        <IconeBotao Icone={Pencil} rotulo={`Editar ${nome}`} aoTocar={aoEditar} />
        <IconeBotao Icone={Trash2} rotulo={`Excluir ${nome}`} cor={cores.textoSuave} aoTocar={aoExcluir} />
      </View>
    )}>
      <View style={estilos.tempo}>
        <Texto variante="destaque" accessibilityRole="timer">{contagemEmTexto(restante)}</Texto>
        <Texto variante="suave">{!contagem ? 'Parado' : rodando ? `de ${temporizadorEmTexto(t.segundos)}` : 'Pausado'}</Texto>
      </View>
      <BarraProgresso feitas={restante} total={total} cor={contagem ? cores.informacao : cores.superficie3} trilho={cores.superficie3} rotulo={`Tempo restante de ${nome}`} valorEmTexto={contagemEmTexto(restante)} />
      <LinhaDeAcoes>
        <Botao rotulo={rodando ? 'Pausar' : contagem ? 'Continuar' : 'Iniciar'} rotuloAcessivel={`${rodando ? 'Pausar' : contagem ? 'Continuar' : 'Iniciar'} ${nome}`} tipo="secundario" Icone={rodando ? Pause : Play}
          aoTocar={() => void agir({ tipo: rodando ? 'TEMPORIZADOR_PAUSAR' : 'TEMPORIZADOR_INICIAR', id: t.id })} />
        {contagem ? <Botao rotulo="Zerar" rotuloAcessivel={`Zerar ${nome}`} tipo="secundario" Icone={RotateCcw} aoTocar={() => void agir({ tipo: 'TEMPORIZADOR_ZERAR', id: t.id })} /> : null}
      </LinhaDeAcoes>
    </Cartao>
  );
}

function FolhaDoTemporizador({ temporizador, aoFechar }: { temporizador: TemporizadorDoRelogio | null; aoFechar: () => void }) {
  const agir = useAgirNoRelogio();
  const [inicial] = useState(() => ({
    nome: temporizador?.nome ?? '', minutos: temporizador ? String(Math.floor(temporizador.segundos / 60)) : '', segundos: temporizador ? String(temporizador.segundos % 60) : '',
  }));
  const [form, setForm] = useState(inicial);
  const [tentou, setTentou] = useState(false);
  const { fechar, aviso } = useFecharComAviso(true, JSON.stringify(form) !== JSON.stringify(inicial), aoFechar);
  const erro = erroDoTemporizador(form.minutos, form.segundos);
  const salvar = async () => {
    setTentou(true);
    if (erro) { focarErro(); return; }
    if (await agir({ tipo: 'TEMPORIZADOR_SALVAR', id: temporizador?.id ?? null, nome: form.nome.trim(), segundos: segundosDigitados(form.minutos, form.segundos) })) aoFechar();
  };
  const numero = { keyboardType: 'number-pad', inputMode: 'numeric', erro: tentou ? erro : null, erroSemTexto: true, onSubmitEditing: () => void salvar() } as const;
  return (
    <Folha visivel titulo={temporizador ? 'Editar temporizador' : 'Novo temporizador'} aoFechar={fechar} rodape={<>
      <Botao rotulo="Cancelar" tipo="secundario" aoTocar={fechar} />
      <Botao rotulo="Salvar" Icone={Check} aoTocar={() => void salvar()} />
    </>}>
      <View style={estilos.corpo} {...FORMULARIO}>
        <View style={estilos.par}>
          <View style={estilos.numero}><Campo rotulo="Minutos" valor={form.minutos} aoMudar={(minutos) => setForm({ ...form, minutos })} maxLength={4} autoFocus {...numero} /></View>
          <View style={estilos.numero}><Campo rotulo="Segundos" valor={form.segundos} aoMudar={(segundos) => setForm({ ...form, segundos })} maxLength={2} {...numero} /></View>
        </View>
        {tentou && erro ? <MensagemDeErro erro={erro} /> : null}
        <Campo rotulo="Nome (opcional)" valor={form.nome} aoMudar={(nome) => setForm({ ...form, nome })} maxLength={NOME_MAXIMO} autoComplete="off" onSubmitEditing={() => void salvar()} />
        {temporizador?.contagem ? <Texto variante="pequeno">Mudar o tempo zera a contagem em andamento.</Texto> : null}
      </View>
      {aviso}
    </Folha>
  );
}

const estilos = StyleSheet.create({
  cheio: { flexGrow: 1 },
  icones: { flexDirection: 'row' },
  tempo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: espaco(1) },
  corpo: { gap: espaco(2) },
  par: { flexDirection: 'row', gap: espaco(1.5) },
  numero: { flex: 1, maxWidth: 160, minWidth: 0 },
});
