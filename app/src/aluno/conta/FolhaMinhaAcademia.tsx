import { Dumbbell, Info, Ruler, Smartphone } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import { useFecharComAviso } from '../../comunidade/useFecharComAviso';
import { ANILHAS_COMUNS, ANILHAS_MAXIMO, AUXILIARES_COMUNS, AUXILIARES_MAXIMO, COMO_FUNCIONA_A_ACADEMIA, pesoDoInventarioValido } from '../../dominio/cargasPossiveis';
import { academiaDoFormulario, ERRO_DO_PESO_DO_INVENTARIO, errosDaAcademia, formularioDaAcademia, type ErrosDaAcademia, type FormularioDaAcademia } from '../../dominio/minhaAcademia';
import { mascaraDeNumero, numeroParaTela } from '../../dominio/formatos';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { CampoNumerico } from '../../ui/Campos';
import { ChipsMultiplos } from '../../ui/ChipsDeFiltro';
import { Folha } from '../../ui/Folha';
import { comIcones, ListaComIcones } from '../../ui/ListaComIcones';
import { MensagemDeErro } from '../../ui/Campo';
import { focarPrimeiroComErro } from '../../ui/erros';

import { Texto } from '../../ui/Texto';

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

/**
 * Perfil › Minha academia (plano `docs/planos/academia-e-cargas-possiveis-21-12.md`): o que a academia do aluno tem, tudo em kg
 * (a unidade de exibição não muda o cadastro). Anilhas marcadas em chips (as 20, 10, 5 e 2,5 já vêm marcadas na primeira vez),
 * a pilha das máquinas (passo, máximo e pesos soltos) e os halteres por faixa. Fica só neste aparelho (`preferencias.academia`);
 * desmarcar tudo e salvar tira a academia. Fechar com mudança pergunta "Sair sem salvar?".
 */
export function FolhaMinhaAcademia({ aoFechar }: { aoFechar: () => void }) {
  const { preferencias, escolherPreferencia } = useTema();

  const { avisar } = useAviso();
  const [inicial] = useState(() => formularioDaAcademia(preferencias.academia));
  const [f, setF] = useState(inicial);
  const [tentou, setTentou] = useState(false);
  const passoRef = useRef<TextInput>(null);
  const maximoRef = useRef<TextInput>(null);
  const menorRef = useRef<TextInput>(null);
  const maiorRef = useRef<TextInput>(null);
  const passoDoHalterRef = useRef<TextInput>(null);
  const mudou = JSON.stringify(f) !== JSON.stringify(inicial) || !preferencias.academia;
  const { fechar, aviso } = useFecharComAviso(true, JSON.stringify(f) !== JSON.stringify(inicial), aoFechar);
  const erros = errosDaAcademia(f);
  const temErro = Object.keys(erros).length > 0;
  const mudar = (parcial: Partial<Formulario>) => setF((antes) => ({ ...antes, ...parcial }));

  const salvar = () => {
    setTentou(true);
    if (temErro) {
      // O erro dos halteres fica no fim da folha: o foco leva a tela até o primeiro campo que precisa de ajuste.
      const halter = [[f.halterMenor, menorRef], [f.halterMaior, maiorRef], [f.halterPasso, passoDoHalterRef]] as const;
      focarPrimeiroComErro(erros, [['passo', passoRef], ['maximo', maximoRef], ['halteres', (halter.find(([v]) => v == null) ?? halter[0])[1]]]);
      return;
    }
    const academia = academiaDoFormulario(f);
    escolherPreferencia({ academia });
    avisar(academia ? 'Academia salva.' : 'Academia removida. A sugestão de carga volta a ser a de sempre.', 'sucesso');
    aoFechar();
  };
  const erroVisivel = (k: keyof ErrosDaAcademia) => (tentou || k !== 'halteres' ? erros[k] ?? null : null);

  return (
    <Folha visivel lateral detalhe titulo="Minha academia" aoFechar={fechar}
      rodape={<>
        <Botao rotulo="Cancelar" tipo="secundario" aoTocar={fechar} />
        <Botao rotulo="Salvar academia" aoTocar={salvar} desabilitado={!mudou} motivo={!mudou ? 'Nada mudou.' : undefined} />
      </>}>
      <ListaComIcones itens={comIcones(COMO_FUNCIONA_A_ACADEMIA, [Info, Ruler, Dumbbell, Smartphone])} compacta />

      <View style={estilos.secao}>
        <Texto variante="bloco" nivel={3}>Anilhas</Texto>
        <Texto variante="pequeno">Marque os pesos que existem. Vale para barra e para máquina com anilhas dos dois lados.</Texto>
        <AnilhasDaAcademia marcadas={f.anilhas} aoMudar={(anilhas) => mudar({ anilhas })} />
      </View>

      <View style={estilos.secao}>
        <Texto variante="bloco" nivel={3}>Pilha das máquinas</Texto>
        <Texto variante="pequeno">Máquina de pino: um passo só para a academia toda.</Texto>
        <View style={estilos.dois}>
          <View style={estilos.campo}>
            <CampoNumerico ref={passoRef} rotulo="Passo da pilha" sufixo="kg" sufixoNaCaixa valor={f.passo} aoMudar={(v) => mudar({ passo: v })} mascara={mascara}
              ajuda="O peso de cada furo." erro={erroVisivel('passo')} />
          </View>
          <View style={estilos.campo}>
            <CampoNumerico ref={maximoRef} rotulo="Máximo (opcional)" sufixo="kg" sufixoNaCaixa valor={f.maximo} aoMudar={(v) => mudar({ maximo: v })} mascara={mascara}
              ajuda="O último furo." erro={erroVisivel('maximo')} />
          </View>
        </View>
        <ChipsMultiplos rotulo="Pesos soltos da pilha (opcional)" opcoes={opcoesDe(AUXILIARES_COMUNS, f.auxiliares, 'asc')} marcados={f.auxiliares.map(chave)}
          aoMudar={(m) => mudar({ auxiliares: m.map(deChave) })} />
        <OutroPeso rotulo="Outro peso solto" lista={f.auxiliares} maximo={AUXILIARES_MAXIMO} aoAdicionar={(kg) => mudar({ auxiliares: [...new Set([...f.auxiliares, kg])] })} />
      </View>

      <View style={estilos.secao}>
        <Texto variante="bloco" nivel={3}>Halteres</Texto>
        <Texto variante="pequeno">Do mais leve ao mais pesado, de quanto em quanto.</Texto>
        <View style={estilos.tres}>
          <View style={estilos.campo}>
            <CampoNumerico ref={menorRef} rotulo="Menor" sufixo="kg" sufixoNaCaixa valor={f.halterMenor} aoMudar={(v) => mudar({ halterMenor: v })} mascara={mascara} />
          </View>
          <View style={estilos.campo}>
            <CampoNumerico ref={maiorRef} rotulo="Maior" sufixo="kg" sufixoNaCaixa valor={f.halterMaior} aoMudar={(v) => mudar({ halterMaior: v })} mascara={mascara} />
          </View>
          <View style={estilos.campo}>
            <CampoNumerico ref={passoDoHalterRef} rotulo="De quanto em quanto" sufixo="kg"
 sufixoNaCaixa valor={f.halterPasso} aoMudar={(v) => mudar({ halterPasso: v })} mascara={mascara} />
          </View>
        </View>
        {erroVisivel('halteres') ? <MensagemDeErro erro={erros.halteres as string} /> : null}
      </View>
      {aviso}
    </Folha>
  );
}

const estilos = StyleSheet.create({
  secao: { gap: espaco(1.5), marginTop: espaco(2) },
  outro: { flexDirection: 'row', alignItems: 'flex-end', gap: espaco(1) },
  campo: { flex: 1, minWidth: 140 },
  // Na base do campo: o `Botao` sozinho sobe para a altura do rótulo.
  adicionar: { alignSelf: 'flex-end' },
  dois: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1.5) },
  tres: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1.5) },
});
