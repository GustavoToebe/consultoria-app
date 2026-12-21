import { ChevronDown, ChevronUp, CupSoda, Droplet, Plus, Undo2, X, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View, type TextStyle } from 'react-native';

import type { MarcacaoDeAgua, PreferenciaDeAgua } from '../api/tipos';
import { horaEmBrasilia } from '../dominio/agendaPresencial';
import {
  diasDaAgua,
  motivoParaNaoSomar,
  removerAgua,
  resumoDosRegistros,
  somaDeAgua,
  somarAgua,
  textoDoVolume,
  validarOutroValor,
  volumeDeAgua,
  type DiaDeAguaDoAluno,
  type MudancaDaAgua,
} from '../dominio/aguaDoDia';
import { hojeDoCiclo } from '../dominio/cicloMenstrual';
import { dataCurta } from '../dominio/formatos';
import { COMO_FUNCIONA_A_AGUA, metaQueVale, PREFERENCIA_DE_FABRICA, recipienteDaAgua } from '../dominio/preferenciaDeAgua';
import { novoUid } from '../dominio/uid';
import { useAluno } from '../offline/AlunoProvider';
import { MOTIVO_NA_PREVIA, useEmPrevia } from '../ui/emPrevia';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../tema/tokens';
import { BarraProgresso } from '../ui/BarraProgresso';
import { Botao } from '../ui/Botao';
import { Campo } from '../ui/Campo';
import { Cartao } from '../ui/Cartao';
import { Escolha } from '../ui/Escolha';
import { LinkTexto } from '../ui/LinkTexto';
import { comIcones, ListaComIcones } from '../ui/ListaComIcones';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';
import { DatasDaMobilidade } from './DatasDaMobilidade';

/**
 * Água do dia (docs/planos/agua-do-aluno.md; recipientes, lista e meta em docs/planos/agua-recipientes-18-12.md): um botão
 * de largura inteira com o recipiente do aluno ("Copo 250 ml", um só, em Aparência e preferências) soma esse tanto;
 * "Outro valor" (só na aba Dieta, um link discreto abaixo do botão) soma o que ele digitar em ml ou L; "Registros de hoje"
 * vem recolhido ("5 registros · último às 15:54") e, aberto, tocar num registro o remove depois de uma confirmação curta na
 * própria linha. Grava no aparelho na hora e vai na mesma fila de envio das séries, inclusive sem internet. Aparece sempre: a meta
 * é a do treinador ("Água por dia" da dieta, com "Meta definida pelo seu treinador"), senão a do aluno; sem nenhuma, só o
 * que tomou, sem barra, e o convite para definir a meta. Hoje e os 6 dias anteriores, no "hoje" de Brasília (o do
 * servidor). A gota, a barra e o contorno e ícone do botão de somar usam a cor da água (`identificacao.AGUA`): categoria,
 * sem cor de alerta nem comemoração, o app não julga quanto o aluno tomou. `compacto` (o Início, onde o "Ver meu treino"
 * precisa caber na primeira tela do celular) mostra só hoje e o botão do recipiente; a aba Dieta tem o cartão inteiro.
 */
export function CartaoAguaDoDia(props: PropsDaAgua) {
  // "Ver como o aluno": o cartão de quem ainda não marcou nada, com os recipientes de fábrica e os botões desabilitados.
  return useEmPrevia()
    ? <CorpoDaAgua {...props} aguaPorDia={SEM_AGUA} marcarAgua={null} preferencia={PREFERENCIA_DE_FABRICA} />
    : <AguaDoAluno {...props} />;
}

interface PropsDaAgua {
  /** A "Água por dia" da dieta em uso (a meta do treinador); sem ela, vale a meta do aluno, se houver. */
  metaLitros?: number | null;
  compacto?: boolean;
  /** Sem efeito desde 19/12: o botão do recipiente é sempre de largura inteira. */
  botoesCheios?: boolean;
  /** Apoio da Dieta no PC (28/11): os dias anteriores numa linha rolável e "Hoje" fixo à direita, em vez de várias linhas. */
  diasNumaLinha?: boolean;
}

const SEM_AGUA: ReadonlyMap<string, DiaDeAguaDoAluno> = new Map();
const COMO_FUNCIONA = comIcones(COMO_FUNCIONA_A_AGUA, [CupSoda, Plus, Undo2]);
const PREFERENCIAS = '/aluno/conta?secao=aparencia' as const;
/** Algarismos de largura igual na fonte do app (sem a mono do `Texto numerico`): o total não "dança" ao somar. */
const TABULAR: TextStyle = { fontVariant: ['tabular-nums'] };

function AguaDoAluno(props: PropsDaAgua) {
  const { aguaPorDia, marcarAgua, preferenciaDeAgua } = useAluno();
  return <CorpoDaAgua {...props} aguaPorDia={aguaPorDia} marcarAgua={marcarAgua} preferencia={preferenciaDeAgua} />;
}

function CorpoDaAgua({ metaLitros, compacto = false, diasNumaLinha = false, aguaPorDia, marcarAgua, preferencia }: PropsDaAgua & {
  aguaPorDia: ReadonlyMap<string, DiaDeAguaDoAluno>;
  /** Nulo na prévia: os botões ficam desabilitados com o motivo. */
  marcarAgua: ((r: { data: string } & MudancaDaAgua) => Promise<unknown>) | null;
  preferencia: PreferenciaDeAgua;
}) {
  const { identificacao } = useTema();
  const agua = identificacao.AGUA.cor;
  const [diaEscolhido, setDiaEscolhido] = useState<string | null>(null);
  const [gravando, setGravando] = useState(false);
  const hoje = hojeDoCiclo();
  const dias = diasDaAgua(hoje);
  const dia = !compacto && diaEscolhido && dias.includes(diaEscolhido) ? diaEscolhido : hoje;
  const doDia = aguaPorDia.get(dia);
  const ml = doDia?.aguaMl ?? 0;
  const meta = metaQueVale(metaLitros, preferencia.metaDoTreinadorMl, preferencia.metaMl);
  const ehHoje = dia === hoje;
  const naPrevia = !marcarAgua;

  const gravar = (mudanca: MudancaDaAgua) => {
    if (!marcarAgua) return;
    setGravando(true);
    void marcarAgua({ data: dia, ...mudanca }).finally(() => setGravando(false));
  };
  const somar = (quanto: number) => gravar(somarAgua(doDia, dia, { id: novoUid(), hora: new Date().toISOString(), ml: quanto }));
  // Enquanto grava, nada de outro toque: cada um parte da lista do dia, que só muda quando a gravação termina.
  const motivoDe = (quanto: number) => (naPrevia ? MOTIVO_NA_PREVIA : motivoParaNaoSomar(doDia, quanto));

  const recipiente = recipienteDaAgua(preferencia);
  const motivo = motivoDe(recipiente.ml);
  const ativo = !motivo && !gravando;
  // O motivo de algum botão apagado: uma linha só, depois dele (o nome do botão é só o rótulo).
  const motivoGeral = motivo ?? motivoDe(1);

  return (
    <Cartao titulo={ehHoje ? 'Água de hoje' : `Água em ${dataCurta(dia)}`}>
      <View style={estilos.topo}>
        <Droplet size={22} color={agua} aria-hidden />
        <View style={estilos.numeros} accessibilityLiveRegion="polite">
          <Texto style={[estilos.litros, TABULAR]}>{textoDoVolume(ml, meta?.ml ?? null)}</Texto>
          <Texto variante="suave">
            {meta?.origem === 'TREINADOR' ? 'Meta definida pelo seu treinador' : meta ? 'Sua meta' : 'Sem meta de água'}
          </Texto>
        </View>
      </View>
      {meta ? <BarraProgresso feitas={ml} total={meta.ml} cor={agua} /> : null}
      <View style={estilos.bloco}>
        <Botao rotulo={`${recipiente.nome} ${volumeDeAgua(recipiente.ml)}`} rotuloAcessivel={`Somar ${recipiente.nome}, ${volumeDeAgua(recipiente.ml)}`}
          tipo="secundario" cheio Icone={ativo ? MaisNaCorDaAgua : Plus} desabilitado={!ativo} aoTocar={() => somar(recipiente.ml)}
          style={ativo && { borderColor: agua }} />
        {/* Numa linha própria, abaixo do botão: aberto, o campo usa a largura do cartão. */}
        {compacto ? null : <OutroValor desabilitado={naPrevia || gravando} motivoDe={motivoDe} aoSomar={somar} />}
        {motivoGeral ? <Texto variante="pequeno">{motivoGeral}</Texto> : null}
        {/* A meta que falta leva às preferências da Conta (a folha abre pelo endereço). */}
        {naPrevia || compacto || meta ? null : <LinkTexto href={PREFERENCIAS} texto="Definir minha meta" />}
      </View>
      {compacto ? null : (
        <>
          <RegistrosDoDia dia={doDia} ehHoje={ehHoje} desabilitado={naPrevia || gravando} aoRemover={(id) => gravar(removerAgua(doDia, dia, id))} />
          <ListaComIcones itens={COMO_FUNCIONA} compacta />
          <DatasDaMobilidade
            datas={dias}
            hoje={hoje}
            atual={dia}
            comAlgoFeito={(d) => aguaPorDia.has(d)}
            aoAbrir={setDiaEscolhido}
            assunto="Água"
            textoDoMarcado="com registro"
            arranjo={diasNumaLinha ? 'linha' : 'quebrar'}
          />
        </>
      )}
    </Cartao>
  );
}

/** "Outro valor": abre um campo (ml ou L) embaixo dos botões; Enter ou "Somar" confere e soma. */
function OutroValor({ desabilitado, motivoDe, aoSomar }: { desabilitado: boolean; motivoDe: (ml: number) => string | null; aoSomar: (ml: number) => void }) {
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState('');
  const [unidade, setUnidade] = useState<'ml' | 'L'>('ml');
  const [erro, setErro] = useState<string | null>(null);
  const conferir = () => {
    const r = validarOutroValor(texto, unidade);
    const motivo = 'ml' in r ? motivoDe(r.ml) : r.erro;
    setErro(motivo);
    return motivo ? null : 'ml' in r ? r.ml : null;
  };
  const enviar = () => {
    const quanto = conferir();
    if (quanto === null) return;
    aoSomar(quanto);
    setTexto('');
    setErro(null);
    setAberto(false);
  };
  if (!aberto) {
    // Link discreto (não um segundo botão): texto suave sublinhado, centralizado, com alvo de 44 px.
    return (
      <Pressable accessibilityRole="button" accessibilityLabel="Outro valor" disabled={desabilitado} onPress={() => setAberto(true)} style={estilos.outroValor}>
        <Texto variante="suave" style={estilos.sublinhado}>Outro valor</Texto>
      </Pressable>
    );
  }
  return (
    <View style={estilos.outro}>
      <View style={estilos.campoOutro}>
        <Campo rotulo="Quanto você tomou" valor={texto} aoMudar={(t) => { setTexto(t); if (erro) setErro(null); }} erro={erro} numerico
          keyboardType="decimal-pad" autoFocus returnKeyType="done" onSubmitEditing={enviar} onBlur={() => { if (texto.trim()) conferir(); }} />
      </View>
      <View style={estilos.unidade}>
        <Escolha descricao="Unidade" opcoes={[{ valor: 'ml', rotulo: 'ml' }, { valor: 'L', rotulo: 'L' }]} valor={unidade}
          aoMudar={(u) => { setUnidade(u); setErro(null); }} />
      </View>
      <View style={estilos.acoesOutro}>
        <Botao rotulo="Somar" tipo="primario" desabilitado={desabilitado} aoTocar={enviar} />
        <Botao rotulo="Cancelar" tipo="fantasma" aoTocar={() => { setAberto(false); setTexto(''); setErro(null); }} />
      </View>
    </View>
  );
}

/**
 * A lista do dia (hora de Brasília e quantidade), a mais recente primeiro. Tocar numa linha troca a linha pela pergunta
 * curta "Remover 250 ml das 14:03?", sem janela nem "desfazer" (pedido de 18/12). O que um aparelho antigo marcou sem
 * detalhar fica numa linha à parte, sem hora e sem toque.
 */
function RegistrosDoDia({ dia, ehHoje, desabilitado, aoRemover }: {
  dia: DiaDeAguaDoAluno | undefined;
  ehHoje: boolean;
  desabilitado: boolean;
  aoRemover: (id: string) => void;
}) {
  const { cores } = useTema();
  const [confirmando, setConfirmando] = useState<string | null>(null);
  const [aberto, setAberto] = useState(false);
  const lista = [...(dia?.registros ?? [])].sort((a, b) => b.hora.localeCompare(a.hora));
  const semDetalhe = dia ? dia.aguaMl - somaDeAgua(dia.registros) : 0;
  const titulo = ehHoje ? 'Registros de hoje' : 'Registros do dia';
  const resumo = resumoDosRegistros(lista, semDetalhe > 0);
  return (
    <View style={estilos.registros}>
      <Texto variante="secao" nivel={3}>{titulo}</Texto>
      {lista.length === 0 && semDetalhe <= 0 ? <Texto variante="suave">Nenhum registro neste dia.</Texto> : (
        <Pressable accessibilityRole="button" accessibilityLabel={`${titulo}: ${resumo}`} aria-expanded={aberto} accessibilityState={{ expanded: aberto }}
          onPress={() => { setAberto((a) => !a); setConfirmando(null); }}
          style={(e) => [estilos.resumo, { borderColor: cores.borda }, sobre(e) && { backgroundColor: cores.superficie3 }]}>
          <Texto variante="suave" style={[estilos.quanto, TABULAR]}>{resumo}</Texto>
          {aberto ? <ChevronUp size={18} color={cores.textoSuave} aria-hidden /> : <ChevronDown size={18} color={cores.textoSuave} aria-hidden />}
        </Pressable>
      )}
      {aberto ? <View role="list">
        {lista.map((r) =>
          confirmando === r.id ? (
            <ConfirmarRemocao key={r.id} marcacao={r} aoRemover={() => { setConfirmando(null); aoRemover(r.id); }} aoCancelar={() => setConfirmando(null)} />
          ) : (
            <LinhaDoRegistro key={r.id} marcacao={r} desabilitado={desabilitado} aoTocar={() => setConfirmando(r.id)} />
          ),
        )}
        {semDetalhe > 0 ? (
          <View role="listitem" style={estilos.linha}>
            <Texto variante="suave" style={TABULAR}>Sem horário</Texto>
            <Texto style={[estilos.quanto, TABULAR]}>{volumeDeAgua(semDetalhe)}</Texto>
          </View>
        ) : null}
      </View> : null}
    </View>
  );
}

function LinhaDoRegistro({ marcacao, desabilitado, aoTocar }: { marcacao: MarcacaoDeAgua; desabilitado: boolean; aoTocar: () => void }) {
  const { cores } = useTema();
  const hora = horaEmBrasilia(marcacao.hora);
  const quanto = volumeDeAgua(marcacao.ml);
  return (
    <View role="listitem">
      <Pressable accessibilityRole="button" accessibilityLabel={`${hora}, ${quanto}. Remover`} accessibilityHint="Pede confirmação antes de remover."
        disabled={desabilitado} onPress={aoTocar} style={(e) => [estilos.linha, { borderColor: cores.borda }, sobre(e) && { backgroundColor: cores.superficie3 }]}>
        <Texto variante="suave" style={TABULAR}>{hora}</Texto>
        <Texto style={[estilos.quanto, TABULAR]}>{quanto}</Texto>
        <X size={16} color={cores.textoSuave} aria-hidden />
      </Pressable>
    </View>
  );
}

function ConfirmarRemocao({ marcacao, aoRemover, aoCancelar }: { marcacao: MarcacaoDeAgua; aoRemover: () => void; aoCancelar: () => void }) {
  const { cores } = useTema();
  return (
    <View role="listitem" style={[estilos.linha, estilos.confirmando, { borderColor: cores.bordaCampo }]}>
      <Texto style={[estilos.pergunta, TABULAR]}>Remover {volumeDeAgua(marcacao.ml)} das {horaEmBrasilia(marcacao.hora)}?</Texto>
      <View style={estilos.acoesDaLinha}>
        <Botao rotulo="Cancelar" tipo="fantasma" tamanho="pequeno" autoFocus aoTocar={aoCancelar} />
        <Botao rotulo="Remover" tipo="perigo" tamanho="pequeno" aoTocar={aoRemover} />
      </View>
    </View>
  );
}

interface PropsDoIcone { size?: number; strokeWidth?: number }

/**
 * Ícone do "+" na cor da água (27/11): o `Botao` pinta o ícone com a cor do rótulo, então a cor vem por aqui. Desabilitado
 * fica o ícone comum (o cinza do botão). Sobre o poço do secundário (`superficie2`, também ao passar o mouse) a água passa
 * 4,5:1 em todas as paletas (`tokens.test.ts`, "cor da água").
 */
function IconeNaCorDaAgua({ Icone, size, strokeWidth }: PropsDoIcone & { Icone: LucideIcon }) {
  const { identificacao } = useTema();
  return <Icone size={size} strokeWidth={strokeWidth} color={identificacao.AGUA.cor} />;
}
const MaisNaCorDaAgua = ((p: PropsDoIcone) => <IconeNaCorDaAgua Icone={Plus} {...p} />) as unknown as LucideIcon;

const estilos = StyleSheet.create({
  topo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5) },
  numeros: { flex: 1, gap: espaco(0.25) },
  litros: { fontFamily: fontes.semi, fontSize: 20 },
  bloco: { gap: espaco(0.5) },
  outroValor: { alignSelf: 'center', minHeight: ALVO_TOQUE, justifyContent: 'center', paddingHorizontal: espaco(1) },
  sublinhado: { textDecorationLine: 'underline' },
  resumo: {
    flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), minHeight: ALVO_TOQUE, paddingHorizontal: espaco(1),
    borderBottomWidth: StyleSheet.hairlineWidth, borderRadius: RAIO_CONTROLE,
  },
  outro: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: espaco(1) },
  campoOutro: { flexGrow: 1, flexBasis: 140, minWidth: 0 },
  unidade: { minWidth: 104 },
  acoesOutro: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  registros: { gap: espaco(1) },
  linha: {
    flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), minHeight: ALVO_TOQUE, paddingHorizontal: espaco(1),
    borderBottomWidth: StyleSheet.hairlineWidth, borderRadius: RAIO_CONTROLE,
  },
  quanto: { flex: 1, fontFamily: fontes.semi },
  confirmando: { flexWrap: 'wrap', borderWidth: 1, paddingVertical: espaco(0.5) },
  pergunta: { flexGrow: 1, flexShrink: 1 },
  acoesDaLinha: { flexDirection: 'row', gap: espaco(1), marginLeft: 'auto' },
});
