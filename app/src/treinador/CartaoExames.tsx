import { useMemo } from 'react';
import { StyleSheet } from 'react-native';

import { examesDaEquipe } from '../api/exames';
import { PainelDeExames } from '../exames/PainelDeExames';
import { useSessao } from '../sessao/SessaoProvider';
import { Cartao } from '../ui/Cartao';

/**
 * Aba Exames da ficha (V169, `docs/planos/exames-de-sangue-21-12.md`): exames de sangue do aluno, enviados por ele ou cadastrados
 * pela equipe. Só aparece com `EXAME_LER` + `ALUNO_SENSIVEL_LER` (`dominio/fichaDoAluno`); cadastrar, corrigir, conferir e apagar
 * pedem `EXAME_ALTERAR`. O app só organiza o que o laudo traz: não interpreta nem recomenda.
 */
export function CartaoExames({ alunoId, anonimizado, esticar }: { alunoId: string; anonimizado: boolean; esticar?: boolean }) {
  const { pode } = useSessao();
  const fonte = useMemo(() => examesDaEquipe(alunoId), [alunoId]);
  return (
    <Cartao titulo="Exames de sangue" style={esticar ? estilos.esticar : undefined}>
      <PainelDeExames fonte={fonte} podeAlterar={pode('EXAME_ALTERAR') && !anonimizado} />
    </Cartao>
  );
}

const estilos = StyleSheet.create({ esticar: { flexGrow: 1 } });
