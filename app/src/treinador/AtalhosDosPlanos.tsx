import { router } from 'expo-router';
import { Apple, Dumbbell, PersonStanding, Plus, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { PastaResumo, TipoPlano } from '../api/tipos';
import { atalhosDosPlanos } from '../dominio/atalhosDosPlanos';
import { PERMISSOES_DO_PLANO, rotaDaVisualizacao, rotaDoEditor } from '../dominio/permissoes';
import type { PlanosDaPasta } from '../dominio/publicarPasta';
import { useSessao } from '../sessao/SessaoProvider';
import { espaco } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { useSaidaGuardada } from '../ui/GuardaDeSaida';
import { FolhaNovoPlano, podeCriarPlano } from './CartaoPlanos';
import type { CargaDosPlanos } from './usePlanosDaPasta';

const ICONES: Record<TipoPlano, LucideIcon> = { treino: Dumbbell, dieta: Apple, mobilidade: PersonStanding };

/**
 * Treino, Dieta e Mobilidade no Planejamento do Resumo (31/12): um toque até o editor do plano da pasta (a visualização, para
 * quem só lê) ou até a mesma folha de criar da pasta, quando ela não tem plano do tipo. A regra é `dominio/atalhosDosPlanos`.
 */
export function AtalhosDosPlanos({ alunoId, pasta, planos, cargas, falhou, aoAbrirPasta, aoCriar }: {
  alunoId: string;
  pasta: PastaResumo;
  planos: PlanosDaPasta;
  cargas: Record<TipoPlano, CargaDosPlanos>;
  falhou: Partial<Record<TipoPlano, boolean>>;
  aoAbrirPasta: () => void;
  /** Criou e ficou na ficha: as listas buscam de novo. */
  aoCriar: () => void;
}) {
  const { pode, temFuncionalidade } = useSessao();
  const { confirmar } = useSaidaGuardada();
  const [criando, setCriando] = useState<TipoPlano | null>(null);
  const atalhos = atalhosDosPlanos({
    planos, falhou,
    le: (t) => pode(PERMISSOES_DO_PLANO[t].ler),
    altera: (t) => pode(PERMISSOES_DO_PLANO[t].alterar),
    podeCriar: (t) => podeCriarPlano(t, pode, temFuncionalidade),
  });
  if (!atalhos.length) return null;
  return (
    <View style={estilos.linha} testID="atalhos-dos-planos">
      {atalhos.map(({ tipo, rotulo, nome, acao }) => (
        <Botao key={tipo} rotulo={rotulo} rotuloAcessivel={nome} tipo="secundario" Icone={acao.tipo === 'criar' ? Plus : ICONES[tipo]} carregando={acao.tipo === 'carregando'}
          aoTocar={() => {
            if (acao.tipo === 'criar') setCriando(tipo);
            else if (acao.tipo === 'pasta') confirmar(aoAbrirPasta);
            else if (acao.tipo === 'abrir') confirmar(() => router.push(acao.edita ? rotaDoEditor(tipo, acao.planoId) : rotaDaVisualizacao(tipo, acao.planoId)));
          }} />
      ))}
      {criando ? (
        <FolhaNovoPlano tipo={criando} alunoId={alunoId} pasta={pasta} planos={cargas[criando].dados ?? []} aoFechar={() => setCriando(null)} aoCriar={aoCriar} />
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1), marginTop: espaco(1) },
});
