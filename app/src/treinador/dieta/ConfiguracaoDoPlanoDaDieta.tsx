import { Minus, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { aluno, objetivosDeDieta, responsaveisEquipe } from '../../api/rotas';
import type { ConteudoDieta } from '../../api/tipos';
import { AGUA_MAXIMA, AGUA_MINIMA, aguaValida, ERRO_DA_AGUA, passoDaAgua, textoDaAgua } from '../../dominio/dieta';
import { MODOS_DE_EXIBICAO, modoDaDieta } from '../../dominio/exibicaoDosValores';
import { resumoDaDieta, sugestoesDeObjetivo } from '../../dominio/resumoDaConfiguracao';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { useCarregarDaSessao } from '../../ui/cacheDaSessao';
import { Campo, MensagemDeErro } from '../../ui/Campo';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { CampoNumerico } from '../../ui/Campos';
import { Escolha } from '../../ui/Escolha';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { IconeBotao } from '../../ui/IconeBotao';
import { Texto } from '../../ui/Texto';
import { chaveDoAluno } from '../plano/cacheDosPlanos';
import { ConfiguracaoDoPlano } from '../plano/ConfiguracaoDoPlano';
import type { usePlanoEditor } from '../plano/usePlanoEditor';
import { type AplicarNasVariacoes, criarPrimeiraVariacao, DiasDaSemanaDaDieta } from './VariacoesDaDieta';

interface Props {
  editor: ReturnType<typeof usePlanoEditor<ConteudoDieta>>;
  modelo: boolean;
  aberta?: boolean;
  /** Caminho do problema que a abriu: o campo dele recebe o foco. */
  focar?: string | null;
  /** Campos da raiz (objetivo, profissional, água), pelo `mudar` do editor (que completa os nomes das refeições). */
  aoMudar: (parcial: Partial<ConteudoDieta>) => void;
  aoAbrirVariacao: (uid: string) => void;
  aplicarNasVariacoes: AplicarNasVariacoes;
  /** O editor em leitura (15/12): os campos como valores, sem botões ("—" no que falta). */
  leitura?: boolean;
}

/**
 * "Configuração do plano" da dieta em três blocos (22/12): Plano (título, objetivo, profissional e o período da pasta), O que o
 * aluno vê (os valores e a água por dia) e Dias da semana (só leitura; as variações mudam nas abas, `VariacoesNoTopo`). Nasce
 * recolhida, com o resumo em chips. A data de início da dieta saiu da tela, mas o valor gravado continua indo no conteúdo: o
 * aluno e o PDF mostram o início do período da pasta.
 */
export function ConfiguracaoDoPlanoDaDieta({ editor, modelo, aberta = false, focar, aoMudar, aoAbrirVariacao, aplicarNasVariacoes, leitura = false }: Props) {
  const { pode } = useSessao();
  const estado = editor.estado;
  if (!estado) return null;
  const c = estado.conteudo;
  const campos = { conteudo: c, aoMudar };
  return (
    <ConfiguracaoDoPlano editor={editor} modelo={modelo} aberta={aberta} focar={focar} leitura={leitura} resumo={resumoDaDieta(c)} blocos={[
      { titulo: 'O que o aluno vê', conteudo: leitura ? <>
        <CampoLeitura rotulo="Valores" valor={MODOS_DE_EXIBICAO.find((m) => m.valor === modoDaDieta(c))?.rotulo} />
        <CampoLeitura rotulo="Água por dia" numerico valor={textoDaAgua(c.aguaLitros)} />
      </> : <>
        {pode(modelo ? 'MODELO_ALTERAR' : 'DIETA_ALTERAR') ? <ValoresDoAluno {...campos} /> : null}
        <Agua {...campos} />
      </> },
      { titulo: 'Dias da semana', conteudo: <DiasDaSemanaDaDieta conteudo={c} aoCriar={leitura ? undefined : () => criarPrimeiraVariacao(c, aplicarNasVariacoes, aoAbrirVariacao)} /> },
    ]}>
      {leitura ? <>
        <CampoLeitura rotulo="Objetivo" valor={c.objetivo?.trim()} />
        <CampoLeitura rotulo="Profissional" valor={c.profissional?.trim()} />
      </> : <>
        <Objetivo {...campos} />
        <Profissional {...campos} alunoId={modelo ? null : estado.plano.alunoId} />
      </>}
    </ConfiguracaoDoPlano>
  );
}

interface PropsDoCampo { conteudo: ConteudoDieta; aoMudar: (p: Partial<ConteudoDieta>) => void }

/** Texto livre, com os objetivos já usados na consultoria como sugestão embaixo (os que contêm o que foi digitado). */
function Objetivo({ conteudo: c, aoMudar }: PropsDoCampo) {
  const { pode } = useSessao();
  // Se falhar, o campo continua servindo: só não há sugestão.
  const usados = useCarregarDaSessao(pode('DIETA_ALTERAR') ? 'objetivos-de-dieta' : null, () => objetivosDeDieta()).dados ?? [];
  const sugestoes = sugestoesDeObjetivo(usados, c.objetivo);
  return (
    <View style={estilos.campo}>
      <Campo rotulo="Objetivo (opcional)" valor={c.objetivo ?? ''} aoMudar={(t) => aoMudar({ objetivo: t || null })} maxLength={200} />
      {sugestoes.length ? (
        <View role="group" aria-label="Objetivos já usados" style={estilos.atalhos}>
          {sugestoes.map((s) => <Botao key={s} rotulo={s} rotuloAcessivel={`${s}, usar este objetivo`} tipo="secundario" tamanho="pequeno" style={estilos.atalho} aoTocar={() => aoMudar({ objetivo: s })} />)}
        </View>
      ) : null}
    </View>
  );
}

/** O valor da opção "Outro nome": nenhum nome o tem (o campo corta os espaços das pontas). */
const OUTRO = ' ';

/**
 * Quem assina a dieta: um membro da equipe ou "Outro nome", que abre o campo. Vazio, oferece o treinador responsável pelo
 * aluno (nunca preenche sozinho). Um nome antigo fora da equipe continua na lista.
 */
function Profissional({ conteudo: c, aoMudar, alunoId }: PropsDoCampo & { alunoId: string | null }) {
  const { cores } = useTema();
  const { pode } = useSessao();
  const equipe = useCarregarDaSessao(pode('ALUNO_LER') || pode('INSCRICAO_LER') ? 'responsaveis-da-dieta' : null, () => responsaveisEquipe()).dados ?? [];
  const ficha = useCarregarDaSessao(alunoId && !c.profissional ? chaveDoAluno(alunoId) : null, () => aluno(alunoId ?? '')).dados;
  const [outro, setOutro] = useState(false);
  const atual = c.profissional?.trim() || null;
  const nomes = [...new Set(equipe.map((p) => p.nome.trim()))];
  const responsavel = ficha?.id === alunoId ? equipe.find((p) => p.id === ficha?.responsavelId)?.nome.trim() : undefined;
  return (
    <View style={estilos.campo}>
      <Texto variante="rotulo" cor={cores.texto} accessible={false}>Profissional (opcional)</Texto>
      <EscolhaSuspensa<string | null> rotulo="Profissional (opcional)" titulo="Profissional" rotuloFora semBusca valor={outro ? OUTRO : atual}
        opcoes={[
          { valor: null, rotulo: 'Não informado' },
          ...nomes.map((nome) => ({ valor: nome, rotulo: nome })),
          ...(atual && !outro && !nomes.includes(atual) ? [{ valor: atual, rotulo: atual }] : []),
          { valor: OUTRO, rotulo: 'Outro nome' },
        ]}
        aoMudar={(v) => {
          setOutro(v === OUTRO);
          // O nome de um membro não vira rascunho do "Outro nome"; o que já era de fora continua, para corrigir.
          if (v !== OUTRO) aoMudar({ profissional: v });
          else if (atual && nomes.includes(atual)) aoMudar({ profissional: null });
        }} />
      {outro ? <Campo rotulo="Nome do profissional" valor={c.profissional ?? ''} aoMudar={(t) => aoMudar({ profissional: t || null })} maxLength={120} autoFocus /> : null}
      {!atual && !outro && responsavel ? (
        <Botao rotulo={`Usar ${responsavel}`} rotuloAcessivel={`Usar ${responsavel}, responsável pelo aluno`} tipo="secundario" tamanho="pequeno" style={estilos.atalho} aoTocar={() => aoMudar({ profissional: responsavel })} />
      ) : null}
    </View>
  );
}

/** Os três modos num segmento e, embaixo, o que o aluno recebe no escolhido (a mesma regra do app dele e do PDF). */
function ValoresDoAluno({ conteudo: c, aoMudar }: PropsDoCampo) {
  const modo = modoDaDieta(c);
  return (
    <View style={estilos.campo}>
      <Escolha descricao="O que o aluno vê" opcoes={MODOS_DE_EXIBICAO.map(({ valor, rotulo }) => ({ valor, rotulo }))} valor={modo} aoMudar={(exibicaoValores) => aoMudar({ exibicaoValores })} />
      <Texto variante="suave" aria-live="polite">{`${MODOS_DE_EXIBICAO.find((m) => m.valor === modo)?.descricao}. Vale também no PDF.`}</Texto>
    </View>
  );
}

const ATALHOS_DA_AGUA = [2, 3, 4];

/** Água por dia: digitar (com vírgula), − e + de 0,25 L ou os atalhos. */
function Agua({ conteudo: c, aoMudar }: PropsDoCampo) {
  const { cores } = useTema();
  const litros = c.aguaLitros ?? null;
  const mudar = (aguaLitros: number | null) => aoMudar({ aguaLitros });
  const valida = aguaValida(litros);
  return (
    <View style={estilos.campo}>
      <Texto variante="rotulo" cor={cores.texto} accessible={false}>Água por dia (opcional)</Texto>
      <View style={estilos.agua}>
        <IconeBotao moldura Icone={Minus} rotulo="Diminuir 0,25 L" desabilitado={litros === null || litros <= AGUA_MINIMA} motivo="Já está no mínimo." aoTocar={() => mudar(passoDaAgua(litros, -1))} />
        <View style={estilos.litros}>
          <CampoNumerico rotulo="Água por dia (opcional)" rotuloOculto rotuloAcessivel="Água por dia (opcional), em litros" sufixo="L" sufixoNaCaixa valor={litros} aoMudar={mudar}
            erro={valida ? null : ERRO_DA_AGUA} erroSemTexto />
        </View>
        <IconeBotao moldura Icone={Plus} rotulo="Aumentar 0,25 L" desabilitado={litros !== null && litros >= AGUA_MAXIMA} motivo="Já está no máximo." aoTocar={() => mudar(passoDaAgua(litros, 1))} />
        <View role="group" aria-label="Atalhos da água por dia" style={estilos.atalhos}>
          {ATALHOS_DA_AGUA.map((l) => <Botao key={l} rotulo={`${l} L`} rotuloAcessivel={`${l} L por dia`} tipo="secundario" tamanho="pequeno" style={estilos.atalho} aoTocar={() => mudar(l)} />)}
        </View>
      </View>
      {valida ? <Texto variante="pequeno">Vazio não aparece para o aluno.</Texto> : <MensagemDeErro erro={ERRO_DA_AGUA} />}
    </View>
  );
}

const estilos = StyleSheet.create({
  campo: { gap: espaco(0.75) },
  atalhos: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(0.75) },
  atalho: { alignSelf: 'flex-start', maxWidth: '100%' },
  agua: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(0.5) },
  litros: { width: 104 },
});
