import { Library, Plus, Repeat, X } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { AlternativaDeExercicio, ExercicioPlano } from '../../api/tipos';
import { motivoSemAdicionarAlternativa, removerAlternativa } from '../../dominio/alternativasDoExercicio';
import { MAXIMO_DE_ALTERNATIVAS } from '../../dominio/exercicioDoDia';
import type { Problemas } from '../../dominio/validacaoDeSerie';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { MensagemDeErro } from '../../ui/Campo';
import { Folha, LARGURA_FOLHA } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { ListaComIcones } from '../../ui/ListaComIcones';
import { Texto } from '../../ui/Texto';

/**
 * "Alternativas de troca" do ⋯ da linha do Simples: o corpo do `AlternativasDoExercicio` (chips com "trocar em todas" e
 * remover, "Adicionar alternativa"), aberto, numa folha. "Adicionar alternativa" fecha esta folha antes de abrir a da
 * biblioteca (duas folhas empilhadas confundem o voltar).
 */
export function FolhaAlternativasDoExercicio({ exercicio: e, erros = {}, aoMudar, aoAdicionar, aoTrocarEmTodas, aoFechar }: {
  exercicio: ExercicioPlano;
  erros?: Problemas;
  aoMudar: (e: ExercicioPlano) => void;
  aoAdicionar: () => void;
  aoTrocarEmTodas: (alternativa: AlternativaDeExercicio) => void;
  aoFechar: () => void;
}) {
  const { cores } = useTema();
  const lista = e.alternativas ?? [];
  const erroDaLinha = (i: number) => {
    const p = `alternativas[${i}].`;
    return erros[`${p}exercicioId`] ?? erros[`${p}nome`] ?? erros[`${p}videoUrl`] ?? null;
  };
  const motivo = motivoSemAdicionarAlternativa(e);
  const nome = e.nome.trim() || 'o exercício';
  return (
    <Folha visivel titulo={`Alternativas de troca · ${lista.length} de ${MAXIMO_DE_ALTERNATIVAS}`} aoFechar={aoFechar} largura={LARGURA_FOLHA}
      rodape={<Botao rotulo="Concluir" tipo="primario" aoTocar={aoFechar} />}>
      <View style={estilos.corpo}>
        <ListaComIcones itens={[
          { icone: Repeat, texto: `O aluno pode trocar ${nome} por uma destas só no dia, com as mesmas séries.` },
          { icone: Library, texto: `Até ${MAXIMO_DE_ALTERNATIVAS}, da biblioteca e do mesmo tipo.` },
        ]} />
        <View role="list" style={estilos.chips}>
          {lista.map((a, i) => {
            const erro = erroDaLinha(i);
            const nomeDela = a.nome || 'Alternativa sem nome';
            return (
              // Com índice: um rascunho com repetida (a API recusa "Alternativa repetida") não mistura os chips.
              <View key={`${i}:${a.exercicioId}`} role="listitem" style={[estilos.chip, { borderColor: erro ? cores.perigo : cores.bordaCampo, backgroundColor: cores.superficie2 }]}>
                <Texto style={estilos.nome} numberOfLines={1}>{nomeDela}</Texto>
                {e.exercicioId ? <IconeBotao compacto Icone={Repeat} rotulo={`Trocar em todas as sessões: ${nome} por ${nomeDela}`} aoTocar={() => aoTrocarEmTodas(a)} /> : null}
                <IconeBotao compacto Icone={X} rotulo={`Remover a alternativa ${nomeDela}`} aoTocar={() => aoMudar(removerAlternativa(e, i))} />
              </View>
            );
          })}
          <Botao rotulo="Adicionar alternativa" rotuloAcessivel={`Adicionar alternativa a ${nome}`} tipo="acao" Icone={Plus}
            aoTocar={() => { aoFechar(); aoAdicionar(); }} desabilitado={!!motivo} motivo={motivo ?? undefined} />
        </View>
        {lista.map((a, i) => {
          const erro = erroDaLinha(i);
          return erro ? <MensagemDeErro key={`erro-${i}`} erro={`${a.nome || 'Alternativa sem nome'}: ${erro}`} /> : null;
        })}
        {erros.alternativas ? <MensagemDeErro erro={erros.alternativas} /> : null}
        {lista.length && !e.exercicioId ? (
          <Texto variante="pequeno">Para trocar em todas as sessões, ligue este exercício à biblioteca pelo “Trocar exercício”.</Texto>
        ) : null}
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(1.5) },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  chip: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: RAIO, paddingLeft: espaco(1.5), maxWidth: '100%', minHeight: 44 },
  nome: { flexShrink: 1, marginRight: espaco(0.25) },
});
