import { AlarmClock, Check, Pencil, Plus, Trash2 } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Switch } from '../../components/ui/switch';
import { useHojeIso } from '../../aluno/useDiaDeHoje';
import { useFecharComAviso } from '../../comunidade/useFecharComAviso';
import { useRelogio } from '../../desktop/relogioDesktop';
import { horaValida, opcoesDoInicio } from '../../dominio/agendaPresencial';
import { type AlarmeDoRelogio, descricaoDoAlarme, emOrdemDeHora, ITENS_MAXIMO, NOME_MAXIMO, type VisaoDoRelogio } from '../../dominio/relogio';
import { invocarComandoDesktop } from '../../plataforma/ponteDesktop';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo, MensagemDeErro } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { Escolha } from '../../ui/Escolha';
import { Vazio } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { Grade } from '../../ui/Grade';
import { IconeBotao } from '../../ui/IconeBotao';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';
import { CampoDeHora } from '../agenda/CampoDeHora';
import { DiasDaSemana } from '../agenda/PecasDoFormulario';
import { focarErro, FORMULARIO } from './focarErro';
import { useAgirNoRelogio } from './useAgirNoRelogio';

export function AbaAlarmes({ visao: { alarmes } }: { visao: VisaoDoRelogio }) {
  const agir = useAgirNoRelogio();
  const { compartilhado } = useRelogio();
  const [folha, setFolha] = useState<{ alarme: AlarmeDoRelogio | null } | null>(null);
  const [excluindo, setExcluindo] = useState<AlarmeDoRelogio | null>(null);
  const novo = { rotulo: 'Novo alarme', Icone: Plus, tipo: 'acao' as const, aoTocar: () => setFolha({ alarme: null }) };
  return (
    <>
      <Aberto compartilhado={compartilhado} />
      {alarmes.length ? (
        <>
          <LinhaDeAcoes><Botao {...novo} desabilitado={alarmes.length >= ITENS_MAXIMO} motivo={`O limite é de ${ITENS_MAXIMO}. Exclua um para criar outro.`} /></LinhaDeAcoes>
          <Grade gap={espaco(2)}>
            {emOrdemDeHora(alarmes).map((a) => <CartaoDoAlarme key={a.id} alarme={a} aoEditar={() => setFolha({ alarme: a })} aoExcluir={() => setExcluindo(a)} />)}
          </Grade>
        </>
      ) : <Cartao><Vazio Icone={AlarmClock} nivel={2} titulo="Nenhum alarme" texto="Crie um para uma hora de hoje ou para os dias da semana que você escolher." acao={novo} /></Cartao>}
      {folha ? <FolhaDoAlarme alarme={folha.alarme} aoFechar={() => setFolha(null)} /> : null}
      <PainelConfirmacao visivel={!!excluindo} titulo="Excluir este alarme?" mensagem={excluindo ? `O alarme das ${excluindo.hora}${excluindo.nome ? ` (${excluindo.nome})` : ''} sai da lista.` : undefined} rotuloConfirmar="Excluir" perigo
        aoCancelar={() => setExcluindo(null)} aoConfirmar={() => { if (excluindo) void agir({ tipo: 'ALARME_EXCLUIR', id: excluindo.id }); setExcluindo(null); }} />
    </>
  );
}

/** O que o alarme precisa para tocar; o botão só aparece com o início automático desligado. */
function Aberto({ compartilhado }: { compartilhado: boolean }) {
  const { avisar } = useAviso();
  const [automatico, setAutomatico] = useState(true);
  useEffect(() => {
    let vivo = true;
    invocarComandoDesktop<boolean>('plugin:autostart|is_enabled').then((ligado) => { if (vivo) setAutomatico(!!ligado); }).catch(() => undefined);
    return () => { vivo = false; };
  }, []);
  const ligar = async () => {
    try {
      await invocarComandoDesktop('plugin:autostart|enable');
      setAutomatico(true);
      avisar('O Overtraining vai abrir junto com o computador.', 'sucesso');
    } catch {
      avisar('Não deu para ligar o início automático. Tente de novo.', 'perigo');
    }
  };
  return (
    <View style={estilos.aberto}>
      <Texto variante="suave" style={estilos.frase}>{`O alarme toca com o Overtraining aberto, mesmo minimizado, e o computador ligado.${compartilhado ? ' Neste computador compartilhado, os alarmes são apagados ao sair.' : ''}`}</Texto>
      {automatico ? null : <Botao rotulo="Iniciar com o sistema" tipo="secundario" tamanho="pequeno" aoTocar={() => void ligar()} />}
    </View>
  );
}

function CartaoDoAlarme({ alarme: a, aoEditar, aoExcluir }: { alarme: AlarmeDoRelogio; aoEditar: () => void; aoExcluir: () => void }) {
  const agir = useAgirNoRelogio();
  const { cores } = useTema();
  const hoje = useHojeIso();
  const nome = `alarme das ${a.hora}${a.nome ? `, ${a.nome}` : ''}`;
  return (
    <Cartao style={estilos.cheio}>
      <View style={estilos.topo}>
        <Texto variante="destaque" nivel={2} cor={a.ligado ? undefined : cores.textoSuave}>{a.hora}</Texto>
        <Switch checked={a.ligado} onCheckedChange={(ligado) => void agir({ tipo: 'ALARME_LIGAR', id: a.id, ligado })} accessibilityLabel={`Ligar o ${nome}`} />
      </View>
      <View style={estilos.base}>
        <View style={estilos.textos}>
          {a.nome ? <Texto>{a.nome}</Texto> : null}
          <Texto variante="suave">{`${descricaoDoAlarme(a, hoje)}${a.ligado || a.adiadoAte ? '' : ' · desligado'}`}</Texto>
        </View>
        <View style={estilos.icones}>
          <IconeBotao Icone={Pencil} rotulo={`Editar o ${nome}`} aoTocar={aoEditar} />
          <IconeBotao Icone={Trash2} rotulo={`Excluir o ${nome}`} cor={cores.textoSuave} aoTocar={aoExcluir} />
        </View>
      </View>
    </Cartao>
  );
}

const REPETICOES = [{ valor: 'UMA' as const, rotulo: 'Só uma vez' }, { valor: 'DIAS' as const, rotulo: 'Nos dias da semana' }];
const HORA_INVALIDA = 'Use HH:MM, de 00:00 a 23:59.';

function FolhaDoAlarme({ alarme, aoFechar }: { alarme: AlarmeDoRelogio | null; aoFechar: () => void }) {
  const agir = useAgirNoRelogio();
  const [inicial] = useState(() => ({ hora: alarme?.hora ?? '', nome: alarme?.nome ?? '', repete: alarme?.dias.length ? 'DIAS' as const : 'UMA' as 'UMA' | 'DIAS', dias: alarme?.dias ?? [] }));
  const [form, setForm] = useState(inicial);
  const [tentou, setTentou] = useState(false);
  const [saiuDaHora, setSaiuDaHora] = useState(false);
  const { fechar, aviso } = useFecharComAviso(true, JSON.stringify(form) !== JSON.stringify(inicial), aoFechar);
  const semHora = !horaValida(form.hora);
  const semDia = form.repete === 'DIAS' && !form.dias.length;
  const erroDaHora = semHora && (tentou || (saiuDaHora && form.hora)) ? HORA_INVALIDA : null;
  const salvar = async () => {
    setTentou(true);
    if (semHora || semDia) {
      focarErro(semHora ? undefined : '[role="checkbox"]');
      return;
    }
    if (await agir({ tipo: 'ALARME_SALVAR', id: alarme?.id ?? null, nome: form.nome.trim(), hora: form.hora, dias: form.repete === 'DIAS' ? form.dias : [] })) aoFechar();
  };
  const mudarHora = (hora: string) => { setSaiuDaHora(false); setForm({ ...form, hora }); };
  return (
    <Folha visivel titulo={alarme ? 'Editar alarme' : 'Novo alarme'} aoFechar={fechar} rodape={<>
      <Botao rotulo="Cancelar" tipo="secundario" aoTocar={fechar} />
      <Botao rotulo="Salvar" Icone={Check} aoTocar={() => void salvar()} />
    </>}>
      <View style={estilos.corpo} {...FORMULARIO}>
        <View style={estilos.campo}>
          <Texto variante="rotulo" aria-hidden>Hora</Texto>
          <CampoDeHora rotulo="Hora" titulo="Hora do alarme" texto={form.hora} aoDigitar={mudarHora} aoSair={() => setSaiuDaHora(true)}
            opcoes={opcoesDoInicio(semHora ? undefined : form.hora).map((o) => ({ valor: o.valor, hora: o.valor }))} atual={form.hora} aoEscolher={mudarHora} erro={erroDaHora} aoEnviar={() => void salvar()} />
          {erroDaHora ? <MensagemDeErro erro={erroDaHora} /> : null}
        </View>
        <Campo rotulo="Nome (opcional)" valor={form.nome} aoMudar={(nome) => setForm({ ...form, nome })} maxLength={NOME_MAXIMO} autoComplete="off" onSubmitEditing={() => void salvar()} />
        <Escolha rotulo="Quando toca" opcoes={REPETICOES} valor={form.repete} aoMudar={(repete) => setForm({ ...form, repete })} />
        {form.repete === 'DIAS' ? <DiasDaSemana dias={form.dias} aoMudar={(dias) => setForm({ ...form, dias })} /> : null}
        {tentou && semDia ? <MensagemDeErro erro="Escolha pelo menos um dia." /> : null}
        {alarme && !alarme.ligado ? <Texto variante="pequeno">Salvar liga o alarme de novo.</Texto> : null}
      </View>
      {aviso}
    </Folha>
  );
}

const estilos = StyleSheet.create({
  aberto: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(2), rowGap: espaco(0.5) },
  frase: { flexShrink: 1 },
  cheio: { flexGrow: 1 },
  topo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  base: { flexDirection: 'row', alignItems: 'flex-end', gap: espaco(1) },
  textos: { flex: 1, minWidth: 0 },
  icones: { flexDirection: 'row', marginRight: -espaco(1) },
  corpo: { gap: espaco(2.5) },
  campo: { gap: espaco(0.5) },
});
