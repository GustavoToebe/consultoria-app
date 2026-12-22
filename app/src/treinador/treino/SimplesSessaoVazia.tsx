import { Copy, HeartPulse, Import, NotebookTabs, Plus } from 'lucide-react-native';
import { useState } from 'react';

import { Campo } from '../../ui/Campo';
import { BlocoAdicionar, BotaoDoBloco } from '../plano/BlocoAdicionar';

/**
 * Sessão vazia no modo Simples (`docs/planos/modo-simples-do-editor.md`): o mesmo bloco tracejado da `SessaoVazia`, com a
 * busca do exercício à vista (Enter abre a biblioteca já com o termo) e os atalhos de começar de um dia pronto ou copiar
 * outro dia deste treino. Sem prévia para o aluno (D10). O dia de descanso continua na `SessaoVazia`.
 */
export function SimplesSessaoVazia({ aoBuscar, aoNovoExercicio, aoNovoCardio, aoUsarDiaPronto, aoCopiarDia, aoTrazerPronto }: {
  /** Enter na busca: a biblioteca abre com o termo (vazio = como "Adicionar exercício"). */
  aoBuscar: (termo: string) => void;
  aoNovoExercicio: () => void;
  aoNovoCardio: () => void;
  aoUsarDiaPronto: () => void;
  /** Sem ele (nenhuma outra sessão com exercícios) o "Copiar de outro dia" não aparece. */
  aoCopiarDia?: () => void;
  /** Só com o plano sem exercício nenhum: arquivo ou texto como mais um jeito de começar. */
  aoTrazerPronto?: () => void;
}) {
  const [termo, setTermo] = useState('');
  return (
    <BlocoAdicionar titulo="Monte esta sessão" descricao="Busque um exercício ou comece de um dia pronto.">
      <Campo rotulo="Buscar exercício" valor={termo} aoMudar={setTermo} placeholder="Ex.: supino, agachamento" autoCorrect={false}
        returnKeyType="search" onSubmitEditing={() => aoBuscar(termo.trim())} />
      {/* Um destaque só por área (25/11): o exercício em `acao`; o resto neutro, como na `SessaoVazia`. */}
      <BotaoDoBloco rotulo="Adicionar exercício" tipo="acao" Icone={Plus} aoTocar={aoNovoExercicio} />
      <BotaoDoBloco rotulo="Adicionar cardio" tipo="secundario" Icone={HeartPulse} aoTocar={aoNovoCardio} />
      <BotaoDoBloco rotulo="Ou comece de um dia pronto" tipo="secundario" Icone={NotebookTabs} aoTocar={aoUsarDiaPronto} />
      {aoTrazerPronto ? <BotaoDoBloco rotulo="Trazer pronto" tipo="secundario" Icone={Import} aoTocar={aoTrazerPronto} /> : null}
      {aoCopiarDia ? <BotaoDoBloco rotulo="Copiar de outro dia deste treino" tipo="secundario" Icone={Copy} aoTocar={aoCopiarDia} /> : null}
    </BlocoAdicionar>
  );
}
