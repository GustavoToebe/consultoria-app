import { NotebookTabs, UserRound, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { aluno } from '../../api/rotas';
import type { TipoPlano } from '../../api/tipos';
import { avisoDoPlanoDoAluno, AVISO_DO_MODELO } from '../../dominio/planoDoAluno';
import { avisoDoEditor } from '../../dominio/planosAtivos';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Alerta } from '../../ui/Estados';
import { Texto } from '../../ui/Texto';
import { useCarregarDaSessao } from '../../ui/cacheDaSessao';
import { chaveDoAluno } from './cacheDosPlanos';

/**
 * Nome do aluno dono do plano, para o título do editor. Usa a mesma leitura da ficha (no cache da sessão); se falhar (ou o
 * perfil não puder ler o aluno), devolve null e o título fica genérico ("Treino do aluno").
 */
export function useNomeDoAluno(alunoId: string | null | undefined): string | null {
  const carga = useCarregarDaSessao(alunoId ? chaveDoAluno(alunoId) : null, () => aluno(alunoId ?? ''));
  return carga.dados?.nome ?? null;
}

function Faixa({ Icone, texto }: { Icone: LucideIcon; texto: string }) {
  const { cores } = useTema();
  return (
    <View style={estilos.faixa}>
      <Icone size={16} color={cores.textoSuave} />
      <Texto variante="suave" style={estilos.texto}>{texto}</Texto>
    </View>
  );
}

/**
 * Faixa do editor do plano do aluno: a cópia é só dele e o modelo do Planejamento não muda. Com `alunoId`, avisa também
 * (Alerta de atenção, só informação: nada é bloqueado) quando o plano comercial ativo não inclui este item (D13); enquanto
 * a ficha carrega, se a leitura falhar ou sem `planosAtivos`, nada aparece. `semFrase`: a frase mora no ⓘ do título (editor de
 * treino, 09/12) e fica só o aviso, que some sem deixar caixa vazia.
 */
export function FaixaDoPlanoDoAluno({ tipo, alunoId, semFrase = false }: { tipo: TipoPlano; alunoId?: string; semFrase?: boolean }) {
  // A mesma leitura do nome (`useNomeDoAluno`), pelo cache da sessão: um pedido só, e nenhum a cada troca de editor.
  const ficha = useCarregarDaSessao(alunoId ? chaveDoAluno(alunoId) : null, () => aluno(alunoId ?? ''));
  const aviso = avisoDoEditor(tipo, ficha.dados?.id === alunoId ? ficha.dados?.planosAtivos : null);
  return (
    <>
      {semFrase ? null : <Faixa Icone={UserRound} texto={avisoDoPlanoDoAluno(tipo)} />}
      {aviso ? <Alerta tom="atencao" texto={aviso} /> : null}
    </>
  );
}

/** Faixa do editor de modelo: é o molde, e as cópias já entregues aos alunos não mudam. */
export function FaixaDoModelo() {
  return <Faixa Icone={NotebookTabs} texto={AVISO_DO_MODELO} />;
}

const estilos = StyleSheet.create({
  faixa: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1) },
  texto: { flex: 1 },
});
