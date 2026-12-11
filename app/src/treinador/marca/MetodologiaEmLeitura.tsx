import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import type { Configuracao } from '../../api/tipos';
import { barraDoTipo } from '../../aluno/PartesDaSerie';
import { corDoTipoDeSerie } from '../../dominio/corDaSerie';
import { colunasDe, duasColunasCom } from '../../dominio/grade';
import { resumoDoTipo, tipoTrabalho } from '../../dominio/metodologia';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_TEXTO_CORRIDO, RAIO } from '../../tema/tokens';
import { Cartao } from '../../ui/Cartao';
import { Grade } from '../../ui/Grade';
import { Texto } from '../../ui/Texto';

const VAO = espaco(2);
/** As mesmas colunas do `CartaoMetodologia`: as três listas lado a lado com 360 px ou mais; o "Geral" em duas com 320. */
const colunasDasListas = colunasDe(360, VAO, 3);
const colunasDoGeral = duasColunasCom(320, espaco(3));

/**
 * A metodologia só para ler (visualização do modelo, Frente 4 passo 3): o arranjo do `CartaoMetodologia` (o "Geral" na
 * largura toda e as três listas em cartões da mesma altura), com o que cada item diz por extenso e nenhum controle: sem
 * campo, ⋯, "Adicionar" nem a troca livre do aluno (opção da consultoria que grava na hora; fica só no editor).
 */
export function MetodologiaEmLeitura({ configuracao: c }: { configuracao: Partial<Configuracao> | null }) {
  const { identificacao } = useTema();
  // Só o que veio salvo: o que falta fica "—" ou vazio, nunca a metodologia padrão no lugar.
  const tipos = c?.tipos ?? [];
  const tecnicas = c?.tecnicas ?? [];
  const combinacoes = c?.combinacoes ?? [];
  const ws = tipoTrabalho(c);
  return (
    <View style={estilos.pagina}>
      <Cartao titulo="Geral">
        <Grade colunas={colunasDoGeral} gap={espaco(3)}>
          <View key="carga" style={estilos.coluna}>
            <Dado rotulo="Arredondar a sugestão de carga do aluno para" valor={c?.arredondamentoKg == null ? null : `${String(c.arredondamentoKg).replace('.', ',')} kg`} />
            <Dado rotulo="Rodapé do PDF" valor={c?.rodapePdf} />
          </View>
          <View key="pdf" style={estilos.coluna}>
            <Dado rotulo="Instruções do treino (vão no fim do PDF)" valor={c?.instrucoesTreino} />
          </View>
        </Grade>
      </Cartao>
      <Grade colunas={colunasDasListas} gap={VAO} ultimaLinha="esticar">
        <Lista key="tipos" titulo={`Tipos de série · ${tipos.length}`} descricao="Para que cada série serve." vazio="Nenhum tipo de série.">
          {tipos.map((t) => {
            const chave = corDoTipoDeSerie(t.codigo, t.papel);
            return <Item key={t.codigo} titulo={t.nome.trim() || t.codigo} resumo={resumoDoTipo(t, ws)} explicacao={t.explicacao}
              style={barraDoTipo(chave ? identificacao?.[chave]?.cor ?? null : null)} />;
          })}
        </Lista>
        <Lista key="tecnicas" titulo={`Técnicas · ${tecnicas.length}`} descricao="O que o aluno lê em cada técnica." vazio="Nenhuma técnica. As séries ficam só com 'Nenhuma'.">
          {tecnicas.map((t) => <Item key={t.tipo} titulo={t.nome.trim() || t.tipo} explicacao={t.explicacao} />)}
        </Lista>
        <Lista key="combinacoes" titulo={`Combinações de exercícios · ${combinacoes.length}`} descricao="Como juntar exercícios na sessão." vazio="Nenhuma combinação.">
          {combinacoes.map((k) => <Item key={k.tipo} titulo={k.nome.trim() || k.tipo} explicacao={k.explicacao} />)}
        </Lista>
      </Grade>
    </View>
  );
}

function Dado({ rotulo, valor }: { rotulo: string; valor: string | null | undefined }) {
  return (
    <View style={estilos.dado}>
      <Texto variante="rotulo">{rotulo}</Texto>
      <Texto style={estilos.leitura}>{valor?.trim() || '—'}</Texto>
    </View>
  );
}

function Lista({ titulo, descricao, vazio, children }: { titulo: string; descricao: string; vazio: string; children: ReactNode[] }) {
  return (
    <View style={estilos.encher}>
      <Cartao titulo={titulo} descricao={descricao} preencher style={estilos.encher}>
        {children.length ? <View style={estilos.itens}>{children}</View> : <Texto variante="suave">{vazio}</Texto>}
      </Cartao>
    </View>
  );
}

/** Um item da lista: a faixa do `ItemDaMetodologia` sem o abrir nem o ⋯; o que o editor guarda no item aberto vem à vista. */
function Item({ titulo, resumo, explicacao, style }: { titulo: string; resumo?: string; explicacao?: string | null; style?: StyleProp<ViewStyle> }) {
  const { cores } = useTema();
  return (
    <View style={[estilos.item, { backgroundColor: cores.superficie2, borderColor: cores.borda }, style]}>
      <Texto variante="bloco" nivel={3}>{titulo}</Texto>
      {resumo ? <Texto variante="suave" numerico>{resumo}</Texto> : null}
      {explicacao?.trim() ? <Texto variante="pequeno" style={estilos.leitura}>{explicacao.trim()}</Texto> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  pagina: { gap: VAO },
  encher: { flexGrow: 1 },
  coluna: { flexGrow: 1, gap: espaco(2) },
  dado: { gap: 2 },
  leitura: { maxWidth: LARGURA_TEXTO_CORRIDO },
  itens: { gap: espaco(1) },
  item: { borderWidth: 1, borderRadius: RAIO, paddingHorizontal: espaco(1.5), paddingVertical: espaco(1), gap: 2 },
});
