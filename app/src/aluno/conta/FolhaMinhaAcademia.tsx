import { ArrowLeft, Dumbbell, Info, Plus, Rows3, Ruler, Smartphone, Weight } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import { useFecharComAviso } from '../../comunidade/useFecharComAviso';
import { ANILHAS_COMUNS, ANILHAS_MAXIMO, AUXILIARES_COMUNS, AUXILIARES_MAXIMO, COMO_FUNCIONA_A_ACADEMIA, pesoDoInventarioValido, tipoDoExercicio } from '../../dominio/cargasPossiveis';
import { academiaDoFormulario, ERRO_DO_PESO_DO_INVENTARIO, errosDaAcademia, formularioDaAcademia, textoDosHalteres, textoDosPesos, type FormularioDaAcademia } from '../../dominio/minhaAcademia';
import { APELIDO_MAXIMO, comPesos, maquinaDoExercicio, nomeDaMaquinaNaLista, PREFIXO_DA_PRIMEIRA_MAQUINA, SEM_VAGA_DE_MAQUINA, semVagaDeMaquina } from '../../dominio/aparelho';
import { pesosDoRascunho, rascunhoDaPilha, textoDaPilha, type RascunhoDaPilha } from '../../dominio/pilhaDaMaquina';
import { todasAsSessoes } from '../../dominio/semanasDoTreino';
import { mascaraDeNumero, numeroParaTela } from '../../dominio/formatos';
import { useAparelhosDoAluno } from '../../offline/AlunoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { CampoNumerico } from '../../ui/Campos';
import { ChipsMultiplos } from '../../ui/ChipsDeFiltro';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { comIcones, ListaComIcones } from '../../ui/ListaComIcones';
import { MensagemDeErro } from '../../ui/Campo';
import { focarPrimeiroComErro } from '../../ui/erros';
import { Texto } from '../../ui/Texto';
import { useUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';
import { useEscolherEquipamento } from '../EquipamentoDoExercicio';
import { LinhaQueAbre } from '../LinhaQueAbre';
import { PesosDaMaquina } from '../PesosDaMaquina';

const chave = (kg: number) => String(Math.round(kg * 100));
const deChave = (c: string) => Number(c) / 100;
const mascara = (t: string) => mascaraDeNumero(t, 2);
type Formulario = FormularioDaAcademia;

/** Pesos para marcar: os comuns mais os que o aluno já tem, do maior para o menor (ou ao contrário). */
function opcoesDe(comuns: readonly number[], marcados: readonly number[], ordem: 'asc' | 'desc') {
  const todos = [...new Set([...comuns, ...marcados].map(chave))].map(deChave).sort((a, b) => (ordem === 'asc' ? a - b : b - a));
  return todos.map((kg) => ({ valor: chave(kg), rotulo: `${numeroParaTela(kg, 2)} kg` }));
}

/** Campo "Outro peso" + "Adicionar" de uma lista de pesos. */
export function OutroPeso({ rotulo, rotuloAcessivel = rotulo, lista, maximo, autoFocus, aoAdicionar }: {
  rotulo: string;
  /** Nome para o leitor de tela quando o rótulo visível se repete na tela ("Outro peso, do lado esquerdo"). */
  rotuloAcessivel?: string;
  lista: readonly number[];
  maximo: number;
  autoFocus?: boolean;
  aoAdicionar: (kg: number) => void;
}) {
  const [valor, setValor] = useState<number | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const cheio = lista.length >= maximo;
  const adicionar = () => {
    if (valor == null) return setErro('Digite o peso para adicionar.');
    if (!pesoDoInventarioValido(valor)) return setErro(ERRO_DO_PESO_DO_INVENTARIO);
    setErro(null);
    setValor(null);
    aoAdicionar(valor);
  };
  return (
    <View style={estilos.outro}>
      <View style={estilos.campo}>
        <CampoNumerico rotulo={rotulo} rotuloAcessivel={rotuloAcessivel} autoFocus={autoFocus} sufixo="kg" sufixoNaCaixa valor={valor} aoMudar={(v) => { setValor(v); setErro(null); }} mascara={mascara} erro={erro} />
      </View>
      <Botao rotulo="Adicionar" rotuloAcessivel={`Adicionar: ${rotuloAcessivel.toLowerCase()}`} tipo="acao" style={estilos.adicionar} aoTocar={adicionar} desabilitado={cheio}
        motivo={cheio ? `No máximo ${maximo}.` : undefined} />
    </View>
  );
}

/** Os pesos de anilha da academia: os comuns em chips e "Outra anilha" (aqui e em "Minhas anilhas" do treino). */
export function AnilhasDaAcademia({ marcadas, aoMudar }: { marcadas: readonly number[]; aoMudar: (kg: number[]) => void }) {
  return (
    <>
      <ChipsMultiplos rotulo="Anilhas da academia" rotuloVisivel={false} opcoes={opcoesDe(ANILHAS_COMUNS, marcadas, 'desc')} marcados={marcadas.map(chave)}
        aoMudar={(m) => aoMudar(m.map(deChave))} />
      <OutroPeso rotulo="Outra anilha" lista={marcadas} maximo={ANILHAS_MAXIMO} aoAdicionar={(kg) => aoMudar([...new Set([...marcadas, kg])])} />
    </>
  );
}

type Tela =
  | { qual: 'inicio' | 'anilhas' | 'halteres' | 'soltos' | 'adicionar' }
  | { qual: 'maquina'; maquina: { id: string; apelido: string }; exercicioId: string | null; nome: string };
const INICIO: Tela = { qual: 'inicio' };

/**
 * Perfil › Minha academia (planos `docs/planos/academia-e-cargas-possiveis-21-12.md` e `carga-e-bateria.md`): tudo o que o aluno
 * informou, uma linha para cada coisa (anilhas, halteres, pesos soltos e as máquinas de pino, cada uma com as placas dela), e
 * cada linha abre a sua tela. Cada tela salva só a parte dela; voltar não perde o que foi mexido, e fechar com mudança pergunta
 * "Sair sem salvar?". Fica na conta do aluno (`preferencias.academia` e a memória de máquinas), em kg.
 */
export function FolhaMinhaAcademia({ aoFechar }: { aoFechar: () => void }) {
  const { preferencias, escolherPreferencia } = useTema();
  const { avisar } = useAviso();
  const unidade = useUnidadeDeCarga();
  const guardarEquipamento = useEscolherEquipamento();
  const { aparelhos, alterar, painel } = useAparelhosDoAluno();
  const [inicial, setInicial] = useState(() => formularioDaAcademia(preferencias.academia));
  const [f, setF] = useState(inicial);
  const [tentou, setTentou] = useState(false);
  const [tela, setTela] = useState<Tela>(INICIO);
  /** Os pesos de máquina mexidos e ainda não salvos. */
  const [rascunhos, setRascunhos] = useState<Record<string, RascunhoDaPilha>>({});
  const menorRef = useRef<TextInput>(null);
  const maiorRef = useRef<TextInput>(null);
  const passoDoHalterRef = useRef<TextInput>(null);
  const pesosDe = (id: string) => aparelhos.find((a) => a.id === id)?.pesos;
  const mudouOFormulario = JSON.stringify(f) !== JSON.stringify(inicial);
  const mudouMaquina = Object.entries(rascunhos).some(([id, r]) => JSON.stringify(r) !== JSON.stringify(rascunhoDaPilha(pesosDe(id), unidade)));
  // A conta pode chegar depois de a folha abrir (celular novo): a parte que o aluno não mexeu passa a ser a salva.
  const [daConta, setDaConta] = useState(() => JSON.stringify(preferencias.academia));
  if (JSON.stringify(preferencias.academia) !== daConta) {
    setDaConta(JSON.stringify(preferencias.academia));
    const agora = formularioDaAcademia(preferencias.academia);
    const mexidas = (Object.keys(agora) as (keyof Formulario)[]).filter((k) => JSON.stringify(f[k]) !== JSON.stringify(inicial[k]));
    setF({ ...agora, ...Object.fromEntries(mexidas.map((k) => [k, f[k]])) });
    setInicial(agora);
  }
  const { fechar, aviso } = useFecharComAviso(true, mudouOFormulario || mudouMaquina, aoFechar);
  const erros = errosDaAcademia(f);
  const mudar = (parcial: Partial<Formulario>) => setF((antes) => ({ ...antes, ...parcial }));
  const voltar = () => { setTentou(false); setTela(INICIO); };

  const doPlano = (painel?.treino ? todasAsSessoes(painel.treino.conteudo) : []).flatMap((s) => s.exercicios);
  const nomes = new Map(doPlano.flatMap((e) => (e.exercicioId ? [[e.exercicioId, e.nome] as const] : [])));
  const maquinas = aparelhos.flatMap((a) => (!a.arquivado && a.pesos ? [{ id: a.id, apelido: a.apelido, nome: nomeDaMaquinaNaLista(a, nomes), pesos: a.pesos }] : []));
  // Os do treino de agora que podem ser de pino e ainda não têm os pesos.
  const semPesos = [...nomes].flatMap(([exercicioId, nome]) => {
    const e = doPlano.find((x) => x.exercicioId === exercicioId)!;
    const tipo = tipoDoExercicio(preferencias.tipoDeEquipamentoPorExercicio, e);
    const dePino = tipo ? tipo.startsWith('PILHA') : e.modalidade !== 'CARDIO' && e.modalidade !== 'PESO_CORPORAL';
    const maquina = maquinaDoExercicio(aparelhos, exercicioId);
    return dePino && !maquina?.pesos ? [{ exercicioId, nome, maquina: { id: maquina?.id ?? `${PREFIXO_DA_PRIMEIRA_MAQUINA}${exercicioId}`, apelido: maquina?.apelido ?? nome.slice(0, APELIDO_MAXIMO) } }] : [];
  });

  /** Grava só a parte da tela; sem academia, as anilhas sugeridas não entram de carona. */
  const salvarParte = (parte: Partial<Formulario>) => {
    const salva = preferencias.academia;
    const academia = academiaDoFormulario({ ...formularioDaAcademia(salva), ...(!salva && { anilhas: [] }), ...parte });
    escolherPreferencia({ academia });
    setDaConta(JSON.stringify(academia));
    setInicial((antes) => ({ ...antes, ...parte }));
    avisar(academia ? 'Academia salva.' : 'Academia removida. A sugestão de carga volta a ser a de sempre.', 'sucesso');
    voltar();
  };
  const salvarHalteres = () => {
    setTentou(true);
    if (erros.halteres) {
      const halter = [[f.halterMenor, menorRef], [f.halterMaior, maiorRef], [f.halterPasso, passoDoHalterRef]] as const;
      focarPrimeiroComErro(erros, [['halteres', (halter.find(([v]) => v == null) ?? halter[0])[1]]]);
      return;
    }
    salvarParte({ halterMenor: f.halterMenor, halterMaior: f.halterMaior, halterPasso: f.halterPasso });
  };

  const daMaquina = tela.qual === 'maquina' ? rascunhos[tela.maquina.id] ?? rascunhoDaPilha(pesosDe(tela.maquina.id), unidade) : null;
  const pesosNovos = daMaquina && pesosDoRascunho(daMaquina);
  const salvarMaquina = () => {
    if (tela.qual !== 'maquina' || !pesosNovos) return;
    const { maquina, exercicioId } = tela;
    if (semVagaDeMaquina(aparelhos, maquina.id)) { avisar(SEM_VAGA_DE_MAQUINA, 'perigo'); return; }
    void alterar((atuais) => comPesos(atuais, maquina, pesosNovos));
    const e = doPlano.find((x) => x.exercicioId === exercicioId);
    if (exercicioId && e && !tipoDoExercicio(preferencias.tipoDeEquipamentoPorExercicio, e)?.startsWith('PILHA')) guardarEquipamento(exercicioId, 'PILHA');
    setRascunhos((antes) => Object.fromEntries(Object.entries(antes).filter(([id]) => id !== maquina.id)));
    avisar('Pesos da máquina salvos.', 'sucesso');
    voltar();
  };

  const titulo = { inicio: 'Minha academia', anilhas: 'Anilhas', halteres: 'Halteres', soltos: 'Anilhas em cima da pilha', adicionar: 'Adicionar máquina', maquina: 'Pesos da máquina' }[tela.qual];
  const rodape = tela.qual === 'anilhas'
    ? <Botao cheio rotulo="Salvar anilhas" aoTocar={() => salvarParte({ anilhas: f.anilhas })} desabilitado={!!preferencias.academia?.anilhasKg.length && JSON.stringify(f.anilhas) === JSON.stringify(inicial.anilhas)} motivo="Nada mudou." />
    : tela.qual === 'halteres' ? <Botao cheio rotulo="Salvar halteres" aoTocar={salvarHalteres} />
    : tela.qual === 'soltos' ? <Botao cheio rotulo="Salvar pesos soltos" aoTocar={() => salvarParte({ auxiliares: f.auxiliares })} />
    : tela.qual === 'maquina' ? <Botao cheio rotulo="Salvar pesos" aoTocar={salvarMaquina} desabilitado={!pesosNovos} motivo={pesosNovos ? undefined : 'Informe a primeira placa, de quanto em quanto e a última.'} />
    : undefined;

  return (
    <Folha visivel lateral detalhe titulo={titulo} subtitulo={tela.qual === 'maquina' ? tela.nome : undefined}
      iconeDoTitulo={tela.qual === 'inicio' ? undefined : <IconeBotao Icone={ArrowLeft} rotulo="Voltar para Minha academia" moldura aoTocar={voltar} />}
      aoFechar={tela.qual === 'inicio' ? fechar : voltar} aoFecharNoX={fechar} rodape={rodape}>
      <View style={estilos.corpo}>
        {tela.qual === 'inicio' ? (
          <>
            <LinhaQueAbre Icone={Dumbbell} titulo="Anilhas" resumo={textoDosPesos(preferencias.academia?.anilhasKg)} aoTocar={() => setTela({ qual: 'anilhas' })} />
            <LinhaQueAbre Icone={Weight} titulo="Halteres" resumo={textoDosHalteres(preferencias.academia?.halteresKg)} aoTocar={() => setTela({ qual: 'halteres' })} />
            <LinhaQueAbre Icone={Plus} titulo="Anilhas em cima da pilha" resumo={textoDosPesos(preferencias.academia?.pilha.auxiliaresKg)} aoTocar={() => setTela({ qual: 'soltos' })} />
            <View style={estilos.topo}>
              <Texto variante="bloco" nivel={3} style={estilos.campo}>Máquinas de pino</Texto>
              <Botao rotulo="Adicionar" rotuloAcessivel="Adicionar máquina de pino" tipo="fantasma" tamanho="pequeno" Icone={Plus} aoTocar={() => setTela({ qual: 'adicionar' })} />
            </View>
            {maquinas.length ? maquinas.map((m) => (
              <LinhaQueAbre key={m.id} Icone={Rows3} titulo={m.nome} resumo={textoDaPilha(m.pesos, unidade)}
                aoTocar={() => setTela({ qual: 'maquina', maquina: { id: m.id, apelido: m.apelido }, exercicioId: null, nome: m.nome })} />
            )) : <Texto variante="pequeno">Nenhuma com os pesos informados.</Texto>}
            <ListaComIcones itens={comIcones(COMO_FUNCIONA_A_ACADEMIA, [Info, Rows3, Dumbbell, Ruler, Smartphone])} compacta />
          </>
        ) : tela.qual === 'anilhas' ? (
          <>
            <Texto variante="pequeno">Marque os pesos que existem. Vale para barra e para máquina com anilhas dos dois lados.</Texto>
            <AnilhasDaAcademia marcadas={f.anilhas} aoMudar={(anilhas) => mudar({ anilhas })} />
          </>
        ) : tela.qual === 'soltos' ? (
          <>
            <Texto variante="pequeno">Os pesos soltos que vão em cima da pilha das máquinas.</Texto>
            <ChipsMultiplos rotulo="Pesos soltos da pilha" rotuloVisivel={false} opcoes={opcoesDe(AUXILIARES_COMUNS, f.auxiliares, 'asc')} marcados={f.auxiliares.map(chave)}
              aoMudar={(m) => mudar({ auxiliares: m.map(deChave) })} />
            <OutroPeso rotulo="Outro peso solto" lista={f.auxiliares} maximo={AUXILIARES_MAXIMO} aoAdicionar={(kg) => mudar({ auxiliares: [...new Set([...f.auxiliares, kg])] })} />
          </>
        ) : tela.qual === 'halteres' ? (
          <>
            <Texto variante="pequeno">Do mais leve ao mais pesado, de quanto em quanto.</Texto>
            <View style={estilos.tres}>
              <View style={estilos.campo}>
                <CampoNumerico ref={menorRef} rotulo="Menor" sufixo="kg" sufixoNaCaixa valor={f.halterMenor} aoMudar={(v) => mudar({ halterMenor: v })} mascara={mascara} />
              </View>
              <View style={estilos.campo}>
                <CampoNumerico ref={maiorRef} rotulo="Maior" sufixo="kg" sufixoNaCaixa valor={f.halterMaior} aoMudar={(v) => mudar({ halterMaior: v })} mascara={mascara} />
              </View>
              <View style={estilos.campo}>
                <CampoNumerico ref={passoDoHalterRef} rotulo="De quanto em quanto" sufixo="kg" sufixoNaCaixa valor={f.halterPasso} aoMudar={(v) => mudar({ halterPasso: v })} mascara={mascara} />
              </View>
            </View>
            {tentou && erros.halteres ? <MensagemDeErro erro={erros.halteres} /> : null}
          </>
        ) : tela.qual === 'adicionar' ? (
          semPesos.length ? semPesos.map((e) => (
            <LinhaQueAbre key={e.exercicioId} Icone={Rows3} titulo={e.nome} resumo="Informar os pesos"
              aoTocar={() => setTela({ qual: 'maquina', maquina: e.maquina, exercicioId: e.exercicioId, nome: e.nome })} />
          )) : <Texto variante="suave">Os exercícios de máquina do seu treino já têm os pesos informados. Você também pode informar em “Carga e ajustes”, na série.</Texto>
        ) : tela.qual === 'maquina' ? (
          <PesosDaMaquina key={tela.maquina.id} rascunho={daMaquina!} aoMudar={(r) => setRascunhos((antes) => ({ ...antes, [tela.maquina.id]: r }))}
            outras={maquinas.filter((m) => m.id !== tela.maquina.id)} />
        ) : null}
      </View>
      {aviso}
    </Folha>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(1.5) },
  topo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), marginTop: espaco(1) },
  outro: { flexDirection: 'row', alignItems: 'flex-end', gap: espaco(1) },
  campo: { flex: 1, minWidth: 140 },
  // Na base do campo: o `Botao` sozinho sobe para a altura do rótulo.
  adicionar: { alignSelf: 'flex-end' },
  tres: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1.5) },
});
