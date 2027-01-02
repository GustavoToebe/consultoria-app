import { ArrowLeftRight, ClipboardCheck, Copy, LibraryBig, TrendingUp, Undo2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { NomeLigado } from '../../../api/tipos';
import { plural } from '../../../dominio/formatos';
import { type EscolhaDaLigacao, type LinhaDaLigacao, nomesCitados, nomesNoMesmoExercicio } from '../../../dominio/ligarExercicios';
import { useTema } from '../../../tema/TemaProvider';
import { espaco } from '../../../tema/tokens';
import { Botao } from '../../../ui/Botao';
import { Interruptor } from '../../../ui/Campos';
import { Alerta, MensagemErro } from '../../../ui/Estados';
import { textoDoErro } from '../../../ui/erros';
import { Folha } from '../../../ui/Folha';
import { type ItemComIcone, ListaComIcones } from '../../../ui/ListaComIcones';
import { Texto } from '../../../ui/Texto';

export type NomeMarcado = LinhaDaLigacao & { escolha: EscolhaDaLigacao };

/** O que muda e o que não muda, antes de ligar. "Lembrar para as próximas vezes" nasce desligado a cada abertura. */
export function FolhaConfirmarLigacao({ marcados, ligados, trocaLivre, podeEnsinar, enviando, erro, aoConfirmar, aoFechar }: {
  marcados: readonly NomeMarcado[];
  ligados: readonly NomeLigado[];
  trocaLivre: boolean;
  podeEnsinar: boolean;
  enviando: boolean;
  erro: unknown;
  aoConfirmar: (lembrar: boolean) => void;
  aoFechar: () => void;
}) {
  const { cores } = useTema();
  const [lembrar, setLembrar] = useState(false);
  const quantos = plural(marcados.length, 'exercício', 'exercícios');
  const doCatalogo = marcados.filter((m) => m.escolha.origem === 'catalogo').length;
  const repetidos = nomesNoMesmoExercicio(marcados, ligados);
  const efeitos: ItemComIcone[] = [
    trocaLivre ? { icone: ArrowLeftRight, texto: 'O botão “Trocar exercício” aparece para o aluno.' }
      : { icone: ArrowLeftRight, tom: 'aviso', texto: 'A troca livre está desligada: só ligar não faz “Trocar exercício” aparecer.' },
    { icone: ClipboardCheck, texto: 'O treino do aluno e os nomes que você escreveu não mudam, e nada é publicado de novo.' },
    ...(marcados.some((m) => m.alunos > 0) ? [{ icone: TrendingUp, texto: 'As cargas já registradas passam a valer na carga anterior, no gráfico e nos próximos recordes.' }] : []),
    ...(marcados.some((m) => m.modelos > 0) ? [{ icone: Copy, texto: 'O modelo passa a usar o exercício da biblioteca nos próximos treinos.' }] : []),
    ...(doCatalogo ? [{ icone: LibraryBig, texto: `${plural(doCatalogo, 'exercício do catálogo padrão entra', 'exercícios do catálogo padrão entram')} na sua biblioteca, sem duplicar.` }] : []),
    { icone: Undo2, texto: 'Dá para desfazer depois, na aba Ligados.' },
  ];
  return (
    <Folha visivel titulo={`Ligar ${quantos} à biblioteca?`} aoFechar={() => { if (!enviando) aoFechar(); }}
      statusDoRodape={erro ? <MensagemErro texto={textoDoErro(erro)} /> : undefined}
      rodape={(
        <>
          <Botao rotulo="Cancelar" tipo="secundario" desabilitado={enviando} aoTocar={aoFechar} />
          <Botao rotulo={`Ligar ${quantos}`} carregando={enviando} aoTocar={() => aoConfirmar(lembrar)} />
        </>
      )}>
      <ListaComIcones itens={efeitos} compacta />
      {repetidos.length ? (
        <Alerta tom="atencao" titulo="Nomes diferentes no mesmo exercício">
          {repetidos.map((r) => <Texto key={r.exercicio} cor={cores.texto}>{`${nomesCitados(r.nomes)} passam a ser ${r.exercicio}.`}</Texto>)}
          <Texto cor={cores.texto}>Se um aluno treina com mais de um desses nomes, as cargas e os recordes deles passam a contar juntos.</Texto>
        </Alerta>
      ) : null}
      <View role="list" aria-label="O que será ligado">
        {marcados.map((m, i) => (
          <View key={m.chave} role="listitem" style={[estilos.par, i ? { borderTopWidth: 1, borderTopColor: cores.divisor } : null]}>
            <Texto style={estilos.nome}>{m.nome}</Texto>
            <Texto variante="suave" style={estilos.nome}>{`→ ${m.escolha.nome}`}</Texto>
          </View>
        ))}
      </View>
      {podeEnsinar && marcados.some((m) => m.escolha.origem !== 'dicionario') ? (
        <Interruptor rotulo="Lembrar para as próximas vezes" valor={lembrar} aoMudar={setLembrar} ajuda="Estes nomes entram no Dicionário da consultoria." />
      ) : null}
    </Folha>
  );
}

const estilos = StyleSheet.create({
  // Nome longo quebra dentro da metade dele; no celular a seta desce para a linha de baixo.
  par: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(2), rowGap: 2, paddingVertical: espaco(1) },
  nome: { flexGrow: 1, flexShrink: 1, flexBasis: 200 },
});
