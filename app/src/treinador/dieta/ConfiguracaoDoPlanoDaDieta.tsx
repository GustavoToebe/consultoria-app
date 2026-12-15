import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { ConteudoDieta, VariacaoDaDieta } from '../../api/tipos';
import { dataDaTelaNaFaixa } from '../../dominio/datasValidas';
import { AGUA_MAXIMA, AGUA_MINIMA, aguaValida, textoDaAgua } from '../../dominio/dieta';
import { avisoDoModoNoEditor, MODOS_DE_EXIBICAO, modoDaDieta } from '../../dominio/exibicaoDosValores';
import { dataParaTela, numeroParaTela } from '../../dominio/formatos';
import { resumoDaConfiguracaoDaDieta } from '../../dominio/resumoDaDieta';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { Campo } from '../../ui/Campo';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { CampoData, CampoNumerico } from '../../ui/Campos';
import { Escolha } from '../../ui/Escolha';
import { Texto } from '../../ui/Texto';
import { ConfiguracaoDoPlano } from '../plano/ConfiguracaoDoPlano';
import type { usePlanoEditor } from '../plano/usePlanoEditor';
import { VariacoesDaDieta } from './VariacoesDaDieta';

/**
 * "Configuração do plano" da dieta (30/11): uma linha recolhível no topo do editor, com o resumo à vista também fechada
 * ("Mesma dieta todos os dias · Água —", `resumoDaConfiguracaoDaDieta`). Aberta: título (com o período da pasta na dica, 10/12), objetivo,
 * data de início, profissional e água por dia (configuração, não resumo: saiu do Total do dia) e os "Dias da semana" da
 * variação aberta. As abas das variações e o aviso dos dias ficam fora, à vista (`VariacoesNoTopo`). O modelo não tem
 * data de início (C59). Nasce fechada (11/12); `aberta` abre na montagem (quem monta remonta por `key` para abrir).
 * "O que o aluno vê" (D1 de 14/12, `exibicaoValores`): Tudo, Sem kcal ou Só quantidades, só para quem altera; o editor
 * continua mostrando tudo, e o resumo à vista diz quando o aluno não vê tudo ("Aluno vê sem kcal").
 */
export function ConfiguracaoDoPlanoDaDieta({ editor, modelo, aberta = false, focar, aoMudar, variacao, aoAbrirVariacao, comDesfazer, leitura = false }: {
  editor: ReturnType<typeof usePlanoEditor<ConteudoDieta>>;
  modelo: boolean;
  aberta?: boolean;
  /** Caminho do problema que a abriu: o campo dele recebe o foco. */
  focar?: string | null;
  /** Campos da raiz (objetivo, data, profissional, água), pelo `mudar` do editor (que completa os nomes das refeições). */
  aoMudar: (parcial: Partial<ConteudoDieta>) => void;
  variacao: VariacaoDaDieta | null;
  aoAbrirVariacao: (uid: string) => void;
  comDesfazer: (rotulo: string, mudanca: (a: ConteudoDieta) => ConteudoDieta) => void;
  /** O editor em leitura (15/12): Título, Período e os campos da dieta como valores, sem campos ("—" no que falta). */
  leitura?: boolean;
}) {
  const estado = editor.estado;
  if (!estado) return null;
  const c = estado.conteudo;
  const resumo = [resumoDaConfiguracaoDaDieta(c), avisoDoModoNoEditor(c.exibicaoValores)].filter(Boolean).join(' · ');
  if (leitura) {
    const n = c.variacoes.length;
    return (
      <ConfiguracaoDoPlano editor={editor} modelo={modelo} leitura resumo={resumo}>
        <CampoLeitura rotulo="Objetivo" valor={c.objetivo?.trim()} />
        <View style={estilos.dados}>
          {modelo ? null : <View style={estilos.dado}><CampoLeitura rotulo="Data de início" numerico valor={c.dataInicio ? dataParaTela(c.dataInicio) : null} /></View>}
          <View style={estilos.dado}><CampoLeitura rotulo="Profissional" valor={c.profissional?.trim()} /></View>
          <View style={estilos.dado}><CampoLeitura rotulo="Água por dia" numerico valor={textoDaAgua(c.aguaLitros)} /></View>
          <View style={estilos.dado}><CampoLeitura rotulo="Semana" valor={n === 0 ? 'Mesma dieta todos os dias' : `${n} ${n === 1 ? 'variação' : 'variações'} por dia`} /></View>
        </View>
      </ConfiguracaoDoPlano>
    );
  }
  return (
    <ConfiguracaoDoPlano
      editor={editor}
      modelo={modelo}
      // Plano de pasta (10/12, como o treino): o período na dica do Título, sem a linha solta "Período: …".
      periodoNaDica
      aberta={aberta}
      focar={focar}
      descricao="Título, período, objetivo, profissional, água por dia, o que o aluno vê e dias da semana da dieta."
      resumo={resumo}>
      <CamposDaDieta conteudo={c} aoMudar={aoMudar} modelo={modelo} />
      <OQueOAlunoVe conteudo={c} aoMudar={aoMudar} modelo={modelo} />
      <VariacoesDaDieta conteudo={c} aberta={variacao} aoAbrir={aoAbrirVariacao}
        alterar={(mudanca) => editor.alterarConteudo(mudanca)} comDesfazer={comDesfazer} />
    </ConfiguracaoDoPlano>
  );
}

/**
 * Objetivo, data de início, profissional (como no topo do PDF do Saraiva) e água por dia. O modelo não tem data de início
 * (C59). Ocupa a largura toda da coluna (regra "sem faixa vazia", 07/12: o teto de `LARGURA_EDITOR` saiu); a data tem teto e a
 * água tem a largura da ajuda dela numa linha.
 */
function CamposDaDieta({ conteudo, aoMudar, modelo }: { conteudo: ConteudoDieta; aoMudar: (p: Partial<ConteudoDieta>) => void; modelo: boolean }) {
  const [inicio, setInicio] = useState(dataParaTela(conteudo.dataInicio));
  return (
    <View style={estilos.medida}>
      <Campo rotulo="Objetivo (opcional)" valor={conteudo.objetivo ?? ''} aoMudar={(t) => aoMudar({ objetivo: t || null })} maxLength={200} />
      <View style={estilos.grade}>
        {modelo ? null : <View style={estilos.campo}>
          <CampoData
            rotulo="Data de início (opcional)"
            nome="Data de início da dieta"
            regra="PLANEJAMENTO"
            valor={inicio}
            aoMudar={(t) => {
              setInicio(t);
              const iso = dataDaTelaNaFaixa(t, 'PLANEJAMENTO');
              if (iso !== undefined) aoMudar({ dataInicio: iso });
            }}
          />
        </View>}
        <View style={estilos.cresce}>
          <Campo rotulo="Profissional (opcional)" valor={conteudo.profissional ?? ''} aoMudar={(t) => aoMudar({ profissional: t || null })} maxLength={120} />
        </View>
        <View style={estilos.agua}>
          <CampoNumerico
            rotulo="Água por dia, em litros (opcional)"
            valor={conteudo.aguaLitros ?? null}
            aoMudar={(aguaLitros) => aoMudar({ aguaLitros })}
            erro={aguaValida(conteudo.aguaLitros ?? null) ? null : `De ${numeroParaTela(AGUA_MINIMA)} a ${AGUA_MAXIMA} L, com uma casa decimal.`}
            ajuda="Aparece no início e na dieta do aluno. Vazio não aparece."
          />
        </View>
      </View>
    </View>
  );
}

/** Os três modos num segmento e a frase do escolhido embaixo (como a "Forma do PDF"); some para quem não altera a dieta. */
function OQueOAlunoVe({ conteudo, aoMudar, modelo }: { conteudo: ConteudoDieta; aoMudar: (p: Partial<ConteudoDieta>) => void; modelo: boolean }) {
  const { pode } = useSessao();
  if (!pode(modelo ? 'MODELO_ALTERAR' : 'DIETA_ALTERAR')) return null;
  const modo = modoDaDieta(conteudo);
  return (
    <View style={estilos.exibicao}>
      <Escolha rotulo="O que o aluno vê" opcoes={MODOS_DE_EXIBICAO.map(({ valor, rotulo }) => ({ valor, rotulo }))} valor={modo}
        aoMudar={(exibicaoValores) => aoMudar({ exibicaoValores })} />
      <Texto variante="suave">{MODOS_DE_EXIBICAO.find((m) => m.valor === modo)?.descricao} Vale na dieta e no PDF do aluno; aqui você vê tudo.</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  dados: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(4), rowGap: espaco(2) },
  dado: { minWidth: 160 },
  exibicao: { gap: espaco(1) },
  // O mesmo vão da peça comum (`ConfiguracaoDoPlano`) entre os campos.
  medida: { width: '100%', gap: espaco(2) },
  cresce: { flex: 1, minWidth: 220, gap: espaco(1) },
  grade: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: espaco(1.5) },
  campo: { minWidth: 190, flexGrow: 1, flexBasis: 200, maxWidth: 240 },
  // "Aparece no início e na dieta do aluno. Vazio não aparece." numa linha (quebrava em 320).
  agua: { flexGrow: 1, flexBasis: 380, maxWidth: 400 },
});
