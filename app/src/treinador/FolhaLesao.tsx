import { Check } from 'lucide-react-native';
import { useEffect, useId, useRef, useState } from 'react';
import { Pressable, StyleSheet, type TextInput, useWindowDimensions, View } from 'react-native';

import { alterarLesao, registrarLesao } from '../api/rotas';
import type { Lesao, SituacaoLesao } from '../api/tipos';
import { ToggleGroup, ToggleGroupItem } from '../components/ui/toggle-group';
import { hojeEmBrasilia } from '../dominio/agendaPresencial';
import {
  analisarLesao, colunasDaGrade, escolherRegiao, formularioDaLesao, LADOS, type LadoDaLesao, LIMITE_DA_DESCRICAO, LIMITE_DA_OBSERVACAO,
  LIMITE_DA_OUTRA, lesaoAlterada, OPCOES_DE_REGIAO, OUTRA, type RegiaoEscolhida, temFim, temLado, trocarSituacao,
} from '../dominio/folhaDeLesao';
import { maiorDivisorAte } from '../dominio/colunasSemBuraco';
import { dataParaTela } from '../dominio/formatos';
import { useFecharComAviso } from '../comunidade/useFecharComAviso';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, misturar, RAIO_CONTROLE } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { DicaDoBotao } from '../ui/DicaDoBotao';
import { Campo } from '../ui/Campo';
import { CampoData } from '../ui/Campos';
import { Escolha } from '../ui/Escolha';
import { MensagemErro } from '../ui/Estados';
import { textoDoErro } from '../ui/erros';
import { Folha, LARGURA_FOLHA } from '../ui/Folha';
import { SeloDePrivacidade } from '../ui/RotuloDoCampo';
import { Texto } from '../ui/Texto';
import { ContadorDeCaracteres } from './dieta/ContadorDeCaracteres';

const SITUACOES: { valor: SituacaoLesao; rotulo: string }[] = [
  { valor: 'ATIVA', rotulo: 'Ativa' },
  { valor: 'EM_RECUPERACAO', rotulo: 'Em recuperação' },
  { valor: 'RECUPERADA', rotulo: 'Recuperada' },
];

const REGIOES_DA_GRADE = OPCOES_DE_REGIAO.map((r) => ({ valor: r, rotulo: r }));
const DICA_DO_FIM = 'Preencha quando a lesão estiver recuperada';
/**
 * Quem vê: a lesão INTEIRA, não só os cuidados (15/12, conferido no código): toda rota de lesão exige `ALUNO_SENSIVEL_LER`,
 * o aluno não tem rota nem tela de lesão e a exportação só leva a seção com a mesma permissão.
 */
export const PRIVACIDADE_DA_LESAO = 'Dado de saúde';
/** O que o selo quer dizer, no ⓘ dele (o mesmo `SeloDePrivacidade` do CPF e das tags). */
export const DICA_DA_PRIVACIDADE_DA_LESAO = 'Só quem tem acesso a dados sensíveis vê. O aluno não vê.';

/**
 * Registrar e Editar lesão (ficha: folha de lesão, 24/11; grade, lado e datas, 26/11; revisão de 15/12,
 * `docs/planos/ficha-folha-de-lesao.md`). No topo, o selo de privacidade da lesão inteira. A região é uma grade sem buraco
 * (`GradeDaLesao`), com a borda âmbar enquanto não há escolha; "Outra" abre o "Qual região?" (com o foco) e o lado só aparece
 * para a região que tem lado. O texto que a API recebe é montado como antes (`textoDaRegiao`). Situação e, abaixo, Início e
 * Fim lado a lado (empilhados na folha estreita), cada um com "Usar hoje" (Brasília) dentro do campo; o Fim só se edita com
 * "Recuperada" (ao marcar, o foco vai a ele e sugere hoje ou o fim gravado; fora dela, apagado, mostra o fim gravado, que
 * nunca é apagado). O lugar da dica e do Fim é sempre o mesmo: trocar a situação não mexe a altura da folha. Salvar apagado
 * diz o que falta na dica do botão (`DicaDoBotao`); fechar com alteração pergunta "Sair sem salvar?". Nada disto vai a log:
 * lesão é dado sensível.
 */
export function FolhaLesao({ alunoId, lesao, aoFechar, aoSalvar }: { alunoId: string; lesao: Lesao | null; aoFechar: () => void; aoSalvar: () => void }) {
  // O que a folha abriu: a referência do "Sair sem salvar?" e do Fim que volta ao marcar "Recuperada" de novo.
  const [aberto] = useState(() => formularioDaLesao(lesao));
  const [form, setForm] = useState(aberto);
  // O foco vai ao "Qual região?" só quando a pessoa escolhe "Outra", não quando a edição já abre nela.
  const [focarOutra, setFocarOutra] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const idDaDica = useId();
  const campoDoFim = useRef<TextInput>(null);
  // O foco vai ao Fim só quando a pessoa marca "Recuperada" (o campo nasce nesse momento).
  const [focarFim, setFocarFim] = useState(false);
  useEffect(() => {
    if (focarFim) campoDoFim.current?.focus();
  }, [focarFim]);
  const { corpo, motivo, erroDoFim } = analisarLesao(form);
  const { fechar, aviso } = useFecharComAviso(true, lesaoAlterada(aberto, form), aoFechar);
  const mudar = (parte: Partial<typeof form>) => setForm((f) => ({ ...f, ...parte }));
  const hoje = () => dataParaTela(hojeEmBrasilia());
  const comFim = temFim(form.situacao);

  const salvar = () => {
    if (!corpo) return;
    setSalvando(true);
    setErro(null);
    (lesao ? alterarLesao(alunoId, lesao.id, corpo) : registrarLesao(alunoId, corpo)).then(aoSalvar, (e: unknown) => {
      setSalvando(false);
      setErro(e);
    });
  };

  return (
    <Folha
      visivel
      titulo={lesao ? 'Editar lesão' : 'Registrar lesão'}
      aoFechar={fechar}
      telaCheiaNoCelular
      rodape={
        <>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={fechar} />
          <DicaDoBotao rotulo="Salvar" acima motivo={salvando ? undefined : motivo ?? undefined}>
            {(motivoNoBotao) => <Botao rotulo="Salvar" aoTocar={salvar} carregando={salvando} desabilitado={!corpo} motivo={motivoNoBotao} />}
          </DicaDoBotao>
        </>
      }>
      <View style={estilos.privacidade}><SeloDePrivacidade texto={PRIVACIDADE_DA_LESAO} dica={DICA_DA_PRIVACIDADE_DA_LESAO} /></View>
      <View style={estilos.regiao}>
        <GradeDaLesao<RegiaoEscolhida> rotulo="Região do corpo (obrigatória)" opcoes={REGIOES_DA_GRADE} valor={form.regiao} reserva={2}
          pendente={form.regiao === null}
          aoMudar={(regiao) => {
            if (!regiao) return;
            setForm((f) => escolherRegiao(f, regiao));
            setFocarOutra(regiao === OUTRA);
          }} />
        {form.regiao === OUTRA ? (
          <Campo rotulo="Qual região?" valor={form.outra} aoMudar={(outra) => mudar({ outra })} maxLength={LIMITE_DA_OUTRA}
            placeholder="Ex.: antebraço, costela" autoFocus={focarOutra} />
        ) : null}
        {temLado(form.regiao) ? (
          <GradeDaLesao<LadoDaLesao> rotulo="Lado (opcional)" opcoes={LADOS} valor={form.lado} reserva={1} limpavel aoMudar={(lado) => mudar({ lado })} />
        ) : null}
      </View>
      <Escolha rotulo="Situação" opcoes={SITUACOES} valor={form.situacao}
        aoMudar={(situacao) => {
          setForm((f) => trocarSituacao(f, situacao, aberto.fim || hoje(), aberto.fim));
          setFocarFim(temFim(situacao));
        }} />
      <View style={estilos.datas}>
        <View style={estilos.data}>
          <CampoData rotulo="Início (opcional)" nome="Início da lesão" regra="REGISTRO" valor={form.inicio} aoMudar={(inicio) => mudar({ inicio })}
            acaoExtra={<UsarHoje campo="Início" aoTocar={() => mudar({ inicio: hoje() })} />} />
        </View>
        <View style={estilos.data}>
          {comFim ? (
            <CampoData ref={campoDoFim} rotulo="Fim (opcional)" nome="Fim da lesão" regra="REGISTRO" valor={form.fim} aoMudar={(fim) => mudar({ fim })} erro={erroDoFim}
              acaoExtra={<UsarHoje campo="Fim" aoTocar={() => mudar({ fim: hoje() })} />} />
          ) : (
            // Desabilitado: o `Campo` (o mesmo de dentro do `CampoData`, sem o calendário) para ligar a dica por `aria-describedby`.
            // Mostra o fim gravado, se houver: apagado, mas visível (não se apaga dado).
            <Campo rotulo="Fim (opcional)" valor={form.fim} aoMudar={() => undefined} editable={false} placeholder="DD/MM/AAAA"
              aria-disabled ajudaForaDoCampo={{ id: idDaDica, texto: DICA_DO_FIM }} />
          )}
          {/* A dica fica sempre no desenho (some só da vista e da leitura): trocar a situação não muda a altura, nem com o texto ampliado. */}
          <Texto variante="pequeno" nativeID={idDaDica} aria-hidden={comFim} style={comFim && estilos.invisivel}>{DICA_DO_FIM}</Texto>
        </View>
      </View>
      <View style={estilos.texto}>
        <Campo rotulo="O que é (opcional)" valor={form.descricao} aoMudar={(descricao) => mudar({ descricao })} maxLength={LIMITE_DA_DESCRICAO}
          linhas={2} placeholder="Ex.: tendinite, entorse, pós-cirúrgico" />
        <ContadorDeCaracteres usados={form.descricao.length} maximo={LIMITE_DA_DESCRICAO} />
      </View>
      <View style={estilos.texto}>
        <Campo rotulo="Cuidados no treino (opcional)" valor={form.observacao} aoMudar={(observacao) => mudar({ observacao })}
          maxLength={LIMITE_DA_OBSERVACAO} linhas={3} placeholder="Ex.: evitar carga acima da cabeça" />
        <ContadorDeCaracteres usados={form.observacao.length} maximo={LIMITE_DA_OBSERVACAO} />
      </View>
      {erro ? <MensagemErro texto={textoDoErro(erro)} /> : null}
      {aviso}
    </Folha>
  );
}

/** "Usar hoje" dentro do campo de data, à esquerda do calendário: pílula pequena, o alvo de toque é a altura toda do campo. */
function UsarHoje({ campo, aoTocar }: { campo: string; aoTocar: () => void }) {
  const { cores } = useTema();
  const [emCima, setEmCima] = useState(false);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Usar hoje no ${campo}`} onPress={aoTocar}
      onHoverIn={() => setEmCima(true)} onHoverOut={() => setEmCima(false)} style={estilos.usarHoje}>
      <View style={[estilos.pilulaDoHoje, { backgroundColor: emCima ? cores.sobre : cores.superficie2, borderColor: cores.bordaCampo }]}>
        <Texto style={[estilos.textoDoHoje, { color: cores.texto }]}>Usar hoje</Texto>
      </View>
    </Pressable>
  );
}

const VAO = espaco(0.75);

/**
 * Uma escolha (radiogroup com setas, do mesmo primitivo do `Escolha`) em grade de colunas iguais, para a região e o lado
 * ficarem alinhados. O escolhido tem ✓ e o tonal da cor de ação (o mesmo dos dias da `FaixaDaSemana`). As colunas vêm da
 * largura medida (`colunasDaGrade`, reduzidas pela regra sem buraco; antes da medida, a estimativa pela janela, para não saltar ao abrir). O rótulo da opção
 * quebra linha em vez de cortar; com o texto ampliado o ✓ desce para cima do nome. Todas as opções têm a altura da linha
 * mais alta (medida), como no `ui/GradeDeOpcoes`. `pendente`: borda âmbar suave em volta da grade enquanto falta a escolha
 * obrigatória (o motivo do Salvar apagado). Fica aqui e não no `ui/GradeDeOpcoes` porque este anda pelas setas (`ToggleGroup`).
 */
function GradeDaLesao<T extends string>({ rotulo, opcoes, valor, aoMudar, reserva, limpavel, pendente }: {
  rotulo: string; opcoes: readonly { valor: T; rotulo: string }[]; valor: T | null; aoMudar: (valor: T | null) => void; reserva: 1 | 2; limpavel?: boolean;
  pendente?: boolean;
}) {
  const { cores, fatorTexto } = useTema();
  const alturas = useRef<number[]>([]);
  const [maisAlta, setMaisAlta] = useState<{ chave: string; altura: number } | null>(null);
  const { width: janela } = useWindowDimensions();
  const [largura, setLargura] = useState<number | null>(null);
  const [emCima, setEmCima] = useState<T | null>(null);
  // Sem buraco (11/12): as colunas que cabem, reduzidas até a última linha ficar cheia (9 regiões em 3 ou 1; 3 lados em 3 ou 1).
  const colunas = maiorDivisorAte(opcoes.length, colunasDaGrade(largura ?? Math.min(janela, LARGURA_FOLHA) - espaco(4), fatorTexto, reserva, VAO));
  const linhas = Array.from({ length: Math.ceil(opcoes.length / colunas) }, (_, i) => opcoes.slice(i * colunas, (i + 1) * colunas));
  // A altura da linha mais alta vale para todas; mudou a largura, as colunas ou o texto, cada linha volta à própria e mede de novo.
  const chave = `${Math.round(largura ?? 0)}:${colunas}:${fatorTexto}`;
  const alturaMinima = maisAlta?.chave === chave ? maisAlta.altura : ALVO_TOQUE;
  const medir = (i: number, altura: number) => {
    alturas.current[i] = altura;
    const maior = Math.max(...alturas.current.slice(0, linhas.length).filter((h) => h > 0));
    setMaisAlta((atual) => (atual?.chave === chave && atual.altura >= maior ? atual : { chave, altura: maior }));
  };
  return (
    <View style={estilos.grupo} onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
      <Texto variante="rotulo" cor={cores.texto} aria-hidden>{rotulo}</Texto>
      <ToggleGroup type="single" role="radiogroup" accessibilityRole="radiogroup" accessibilityLabel={rotulo} value={valor ?? ''}
        onValueChange={(v) => {
          const opcao = opcoes.find((o) => o.valor === v);
          if (opcao) aoMudar(opcao.valor);
          else if (limpavel && !v) aoMudar(null);
        }}
        style={[estilos.grade, { borderColor: pendente ? misturar(cores.superficie, cores.atencao, 0.7) : 'transparent' }]}>
        {linhas.map((linha, i) => (
          <View key={i} style={estilos.linha} onLayout={(e) => medir(i, e.nativeEvent.layout.height)}>
            {linha.map((o) => {
              const ativo = o.valor === valor;
              const cor = ativo ? cores.acao : cores.texto;
              return (
                <ToggleGroupItem key={o.valor} value={o.valor} role="radio" accessibilityRole="radio" accessibilityLabel={o.rotulo}
                  accessibilityState={{ checked: ativo }}
                  onHoverIn={() => setEmCima(o.valor)} onHoverOut={() => setEmCima((v) => (v === o.valor ? null : v))}
                  // Estilo fixo (o `Slot` do primitivo na web descarta o estilo em função); o mouse em cima vem do estado.
                  style={[estilos.opcao, { minHeight: alturaMinima,
                    backgroundColor: ativo ? cores.acaoSuave : emCima === o.valor ? cores.sobre : cores.superficie,
                    borderColor: ativo ? (emCima === o.valor ? cores.acao : misturar(cores.acaoSuave, cores.acao, 0.35)) : cores.bordaCampo,
                  }]}>
                  {ativo ? <Check size={16} color={cor} strokeWidth={2.5} /> : null}
                  <Texto style={[estilos.textoDaOpcao, { color: cor, fontFamily: ativo ? fontes.semi : fontes.medio }]}>{o.rotulo}</Texto>
                </ToggleGroupItem>
              );
            })}
          </View>
        ))}
      </ToggleGroup>
    </View>
  );
}

const estilos = StyleSheet.create({
  regiao: { gap: espaco(1.5) },
  grupo: { gap: espaco(0.5) },
  // A largura inline vence o `w-fit` que o grupo põe na web.
  // A borda (âmbar quando pendente, transparente depois) fica sempre no desenho: escolher não mexe a altura.
  grade: { width: '100%', flexDirection: 'column', alignItems: 'stretch', gap: VAO, borderWidth: 1, borderRadius: RAIO_CONTROLE + 2, padding: 2, margin: -3 },
  linha: { flexDirection: 'row', gap: VAO },
  opcao: {
    // O primitivo usa `flex-1` e altura fixa na web; aqui colunas iguais (base 0) e altura pelo conteúdo.
    flexBasis: 0, flexGrow: 1, flexShrink: 1, minWidth: 0, height: 'auto', minHeight: ALVO_TOQUE,
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', alignContent: 'center', justifyContent: 'center', columnGap: 6,
    paddingHorizontal: espaco(1), paddingVertical: 4, borderRadius: RAIO_CONTROLE, borderWidth: 1,
  },
  textoDaOpcao: { fontSize: 14, textAlign: 'center', flexShrink: 1 },
  // Início | Fim em duas colunas iguais; abaixo de ~480 px de folha (2 × 232 + vão) o Fim desce.
  datas: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(2), rowGap: espaco(1.5) },
  data: { flexGrow: 1, flexShrink: 1, flexBasis: 232, minWidth: 0, gap: espaco(0.25) },
  invisivel: { opacity: 0 },
  usarHoje: { height: '100%', justifyContent: 'center', paddingLeft: espaco(0.5) },
  pilulaDoHoje: { borderWidth: 1, borderRadius: RAIO_CONTROLE, paddingHorizontal: espaco(0.75), paddingVertical: 2 },
  textoDoHoje: { fontFamily: fontes.semi, fontSize: 13 },
  texto: { gap: espaco(0.25) },
  privacidade: { flexDirection: 'row' },
});
