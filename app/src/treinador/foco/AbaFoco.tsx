import { Check, Coffee, Pause, Play, Square } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { numerosDoFoco, FOCO_MAXIMO_MIN, META_MAXIMA_MIN, minutosDigitados, type FocoDoRelogio, type VisaoDoRelogio } from '../../dominio/relogio';
import { textoDaDuracao } from '../../dominio/agendaPresencial';
import { plural } from '../../dominio/formatos';
import { gruposDeTarefas, legendaDaTarefa } from '../../dominio/tarefas';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { BarraProgresso } from '../../ui/BarraProgresso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { Escolha } from '../../ui/Escolha';
import { EscolhaEmFolha } from '../../ui/EscolhaEmFolha';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { PrincipalComApoio } from '../../ui/PrincipalComApoio';
import { Texto } from '../../ui/Texto';
import { useTarefas } from '../tarefas/useTarefas';
import { focarErro, FORMULARIO } from './focarErro';
import { RelogioEmAnel } from './RelogioEmAnel';
import { useAgirNoRelogio } from './useAgirNoRelogio';

export function AbaFoco({ visao }: { visao: VisaoDoRelogio }) {
  const { foco, avisos } = visao;
  const contando = foco?.fase === 'FOCO' || foco?.fase === 'PAUSA';
  return (
    <PrincipalComApoio rotuloDoApoio="Foco de hoje" apoio={<Hoje visao={visao} />} principal={(
      <>
        {!foco ? <NovaSessao hoje={visao.hoje} /> : contando ? <EmCurso foco={foco} avisos={avisos.length} /> : <Acabou foco={foco} />}
        {avisos.length && foco?.fase !== 'FOCO' ? <AvisosDoFoco avisos={avisos} /> : null}
      </>
    )} />
  );
}

const OUTRA = 0;
const DURACOES = [{ valor: 15, rotulo: '15 min' }, { valor: 25, rotulo: '25 min' }, { valor: 50, rotulo: '50 min' }, { valor: OUTRA, rotulo: 'Outra' }];
const PAUSAS = [{ valor: 0, rotulo: 'Sem pausa' }, { valor: 5, rotulo: '5 min' }, { valor: 10, rotulo: '10 min' }, { valor: 15, rotulo: '15 min' }];

function NovaSessao({ hoje }: { hoje: string }) {
  const agir = useAgirNoRelogio();
  const { dados, erro } = useTarefas();
  const [duracao, setDuracao] = useState(25);
  const [outra, setOutra] = useState('');
  const [tentou, setTentou] = useState(false);
  const [pausa, setPausa] = useState(5);
  const [tarefaId, setTarefaId] = useState<string | null>(null);
  const grupos = gruposDeTarefas(dados ?? [], hoje);
  const abertas = [...grupos.atrasadas, ...grupos.hoje, ...grupos.depois, ...grupos.semData];
  // Concluída em outra janela enquanto se escolhia: sai da sessão também.
  const tarefa = abertas.find((t) => t.id === tarefaId) ?? null;
  const digitados = minutosDigitados(outra, FOCO_MAXIMO_MIN);
  const comecar = () => {
    const minutos = duracao || digitados.valor;
    setTentou(true);
    if (!minutos) focarErro();
    else void agir({ tipo: 'FOCO_INICIAR', minutos, pausaMinutos: pausa || null, tarefa: tarefa && { id: tarefa.id, titulo: tarefa.titulo } });
  };
  return (
    <Cartao titulo="Nova sessão" style={estilos.cartao}>
      <View style={estilos.campos}>
        <Escolha rotulo="Duração" opcoes={DURACOES} valor={duracao} aoMudar={(d) => { setDuracao(d); setTentou(false); }} />
        {duracao === OUTRA ? (
          <View style={estilos.curto} {...FORMULARIO}>
            <Campo rotulo="Minutos de foco" valor={outra} aoMudar={setOutra} erro={tentou ? digitados.erro : null} autoFocus keyboardType="number-pad" inputMode="numeric" maxLength={3} sufixo="min" onSubmitEditing={comecar} />
          </View>
        ) : null}
        <Escolha rotulo="Pausa depois" opcoes={PAUSAS} valor={pausa} aoMudar={setPausa} />
        <View style={estilos.tarefa}>
          <EscolhaEmFolha<string | null> rotulo="Tarefa (opcional)" titulo="Tarefa da sessão" rotuloEmCima valor={tarefa?.id ?? null} aoMudar={setTarefaId}
            opcoes={[{ valor: null, rotulo: 'Nenhuma' }, ...abertas.map((t) => ({ valor: t.id, rotulo: t.titulo, detalhe: legendaDaTarefa(t, hoje) || undefined }))]}
            carregando={!dados && !erro}
            rodape={erro && !dados ? <Texto variante="suave">{`Não deu para carregar as tarefas. ${textoDoErro(erro)}`}</Texto>
              : dados && !abertas.length ? <Texto variante="suave">Nenhuma tarefa aberta. Crie em Tarefas, no menu.</Texto> : undefined} />
        </View>
        <Texto variante="pequeno">Durante o foco, os avisos do Overtraining ficam guardados e aparecem juntos no fim. Alarmes e temporizadores tocam normalmente, e os avisos dos outros programas não mudam.</Texto>
      </View>
      <LinhaDeAcoes><Botao rotulo="Começar o foco" Icone={Play} aoTocar={comecar} /></LinhaDeAcoes>
    </Cartao>
  );
}

function EmCurso({ foco, avisos }: { foco: FocoDoRelogio; avisos: number }) {
  const agir = useAgirNoRelogio();
  const { contagem, tarefa } = foco;
  const pausa = foco.fase === 'PAUSA';
  return (
    <Cartao titulo={pausa ? 'Pausa' : 'Em foco'} style={estilos.cartao}>
      <View style={estilos.centro}>
        {tarefa && !pausa ? <Texto variante="subtitulo" style={estilos.textoCentro}>{tarefa.titulo}</Texto> : null}
        <RelogioEmAnel contagem={contagem} rotulo={pausa ? 'Tempo de pausa restante' : 'Tempo de foco restante'} />
        {avisos && !pausa ? <Texto variante="suave">{plural(avisos, 'aviso guardado', 'avisos guardados')} para o fim</Texto> : null}
        <View style={estilos.botoes}>
          <Botao rotulo={contagem.rodando ? 'Pausar' : 'Continuar'} Icone={contagem.rodando ? Pause : Play} aoTocar={() => void agir({ tipo: contagem.rodando ? 'FOCO_PAUSAR' : 'FOCO_RETOMAR' })} />
          <Botao rotulo={pausa ? 'Encerrar a pausa' : 'Encerrar o foco'} tipo="secundario" Icone={Square} aoTocar={() => void agir({ tipo: 'FOCO_ENCERRAR' })} />
        </View>
      </View>
    </Cartao>
  );
}

function Acabou({ foco }: { foco: FocoDoRelogio }) {
  const agir = useAgirNoRelogio();
  const { avisar } = useAviso();
  const { dados, concluir } = useTarefas();
  const [concluindo, setConcluindo] = useState(false);
  const { minutos, pausaMinutos, tarefa } = foco;
  const fimDaPausa = foco.fase === 'FIM_DA_PAUSA';
  const feita = !!dados?.find((t) => t.id === tarefa?.id)?.concluidaEm;
  const comPausa = !fimDaPausa && !!pausaMinutos;
  const concluirTarefa = async (id: string) => {
    setConcluindo(true);
    try {
      await concluir(id);
      avisar('Tarefa concluída.', 'sucesso');
    } catch (e) {
      avisar(`Não deu para concluir a tarefa. ${textoDoErro(e)}`, 'perigo');
    }
    setConcluindo(false);
  };
  return (
    <Cartao titulo={fimDaPausa ? 'A pausa acabou' : 'Sessão concluída'} style={estilos.cartao}>
      <View style={estilos.campos}>
        {fimDaPausa ? null : <Texto variante="destaque">{textoDaDuracao(minutos)}</Texto>}
        {tarefa ? (
          <View style={estilos.daTarefa}>
            <Texto style={estilos.titulo}>{tarefa.titulo}</Texto>
            {feita ? <Texto variante="suave">Tarefa concluída</Texto>
              : <Botao rotulo="Concluir a tarefa" tipo="secundario" Icone={Check} carregando={concluindo} aoTocar={() => void concluirTarefa(tarefa.id)} />}
          </View>
        ) : null}
      </View>
      <LinhaDeAcoes>
        {comPausa ? <Botao rotulo={`Fazer a pausa de ${pausaMinutos} min`} Icone={Coffee} aoTocar={() => void agir({ tipo: 'PAUSA_INICIAR' })} /> : null}
        <Botao rotulo="Mais uma sessão" tipo={comPausa ? 'secundario' : 'primario'} Icone={Play}
          aoTocar={() => void agir({ tipo: 'FOCO_INICIAR', minutos, pausaMinutos, tarefa: feita ? null : tarefa })} />
        <Botao rotulo="Encerrar" tipo="secundario" aoTocar={() => void agir({ tipo: 'FOCO_ENCERRAR' })} />
      </LinhaDeAcoes>
    </Cartao>
  );
}

function AvisosDoFoco({ avisos }: { avisos: VisaoDoRelogio['avisos'] }) {
  const agir = useAgirNoRelogio();
  const { cores } = useTema();
  return (
    <Cartao titulo="Chegaram durante o foco" style={estilos.cartao}>
      <View role="list">
        {avisos.map((a, i) => (
          <View key={i} role="listitem" style={[estilos.aviso, i ? { borderTopWidth: 1, borderTopColor: cores.divisor } : null]}>
            <Texto numerico variante="suave">{a.hora}</Texto>
            <View style={estilos.textosDoAviso}>
              <Texto style={estilos.titulo}>{a.titulo}</Texto>
              {a.corpo ? <Texto variante="suave">{a.corpo}</Texto> : null}
            </View>
          </View>
        ))}
      </View>
      <LinhaDeAcoes><Botao rotulo="Entendi" tipo="secundario" aoTocar={() => void agir({ tipo: 'AVISOS_FECHAR' })} /></LinhaDeAcoes>
    </Cartao>
  );
}

function Hoje({ visao }: { visao: VisaoDoRelogio }) {
  const { cores } = useTema();
  const [mudando, setMudando] = useState(false);
  const { hoje, ontem, seguidos } = numerosDoFoco(visao);
  const meta = visao.metaMinutos;
  return (
    <Cartao titulo="Hoje" style={estilos.cartao} acoes={<Botao rotulo="Mudar meta" tipo="secundario" tamanho="pequeno" aoTocar={() => setMudando(true)} />}>
      <View style={estilos.hoje}>
        <View style={estilos.numeros}>
          <Texto variante="destaque" cor={hoje ? undefined : cores.textoSuave}>{textoDaDuracao(hoje)}</Texto>
          <Texto variante="suave">{`da meta de ${textoDaDuracao(meta)}`}</Texto>
        </View>
        <BarraProgresso feitas={Math.min(hoje, meta)} total={meta} cor={hoje >= meta ? cores.sucesso : cores.informacao} trilho={cores.superficie3} rotulo="Meta de foco do dia" valorEmTexto={`${hoje} de ${meta} minutos`} />
      </View>
      <View style={[estilos.par, { borderTopColor: cores.divisor }]}>
        <Dado rotulo="Ontem" valor={textoDaDuracao(ontem)} />
        <Dado rotulo="Dias seguidos" valor={String(seguidos)} />
      </View>
      {mudando ? <FolhaDaMeta atual={meta} aoFechar={() => setMudando(false)} /> : null}
    </Cartao>
  );
}

const Dado = ({ rotulo, valor }: { rotulo: string; valor: string }) => (
  <View style={estilos.dado} accessible accessibilityLabel={`${rotulo}: ${valor}`}>
    <Texto variante="rotulo">{rotulo}</Texto>
    <Texto variante="subtitulo" numerico>{valor}</Texto>
  </View>
);

function FolhaDaMeta({ atual, aoFechar }: { atual: number; aoFechar: () => void }) {
  const agir = useAgirNoRelogio();
  const [texto, setTexto] = useState(String(atual));
  const [tentou, setTentou] = useState(false);
  const { valor, erro } = minutosDigitados(texto, META_MAXIMA_MIN);
  const salvar = async () => {
    setTentou(true);
    if (!valor) focarErro();
    else if (await agir({ tipo: 'META_DEFINIR', minutos: valor })) aoFechar();
  };
  return (
    <Folha visivel titulo="Meta do dia" aoFechar={aoFechar} rodape={<>
      <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoFechar} />
      <Botao rotulo="Salvar meta" Icone={Check} aoTocar={() => void salvar()} />
    </>}>
      <View {...FORMULARIO}>
        <Campo rotulo="Minutos de foco por dia" valor={texto} aoMudar={setTexto} erro={tentou ? erro : null} autoFocus keyboardType="number-pad" inputMode="numeric" maxLength={4} sufixo="min" onSubmitEditing={() => void salvar()} />
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  // O vão entre grupos é o dobro do de dentro deles.
  cartao: { gap: espaco(3) },
  campos: { gap: espaco(2.5) },
  curto: { maxWidth: 200 },
  tarefa: { maxWidth: 480, width: '100%' },
  centro: { alignItems: 'center', gap: espaco(2), paddingVertical: espaco(1) },
  textoCentro: { textAlign: 'center' },
  botoes: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: espaco(1) },
  daTarefa: { gap: espaco(1), alignItems: 'flex-start' },
  titulo: { flexShrink: 1 },
  aviso: { flexDirection: 'row', gap: espaco(1.5), paddingVertical: espaco(1) },
  textosDoAviso: { flex: 1, minWidth: 0 },
  hoje: { gap: espaco(1) },
  numeros: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: espaco(1) },
  par: { flexDirection: 'row', gap: espaco(3), borderTopWidth: 1, paddingTop: espaco(2) },
  dado: { flex: 1, gap: 2 },
});
