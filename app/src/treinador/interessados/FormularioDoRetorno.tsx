import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import type { ResponsavelEquipe } from '../../api/equipeTipos';
import { dataDaTelaNaFaixa, erroDaData } from '../../dominio/datasValidas';
import { dataParaTela, somarDias } from '../../dominio/formatos';
import { ATALHOS_DO_RETORNO, LIMITES_INSCRICAO } from '../../dominio/inscricoes';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CampoData } from '../../ui/Campos';
import { Escolha } from '../../ui/Escolha';
import { EscolhaEmFolha } from '../../ui/EscolhaEmFolha';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';

const SEM_RESPONSAVEL = '';

export interface CorpoDoRetorno { descricao: string; data: string; responsavelId: string | null }

/** Marcar ou reagendar um retorno: o que fazer, quando (atalhos de um toque ou a data digitada) e quem faz. */
export function FormularioDoRetorno({ inicial, rotuloSalvar, responsaveis, ocupado, aoCancelar, aoSalvar }: {
  inicial: { descricao: string; data: string | null; responsavelId: string | null };
  rotuloSalvar: string;
  responsaveis: readonly ResponsavelEquipe[];
  ocupado: boolean;
  aoCancelar: () => void;
  aoSalvar: (corpo: CorpoDoRetorno) => void;
}) {
  const hoje = useHojeEmBrasilia();
  const { usuario } = useSessao();
  const [descricao, setDescricao] = useState(inicial.descricao);
  const [data, setData] = useState(inicial.data ? dataParaTela(inicial.data) : '');
  // Retorno novo sempre tem responsável: sem um, quem está marcando.
  const [responsavelId, setResponsavelId] = useState(inicial.responsavelId ?? usuario?.id ?? SEM_RESPONSAVEL);
  const [tentou, setTentou] = useState(false);
  const iso = dataDaTelaNaFaixa(data, 'PLANEJAMENTO');
  const erroDescricao = !descricao.trim() ? 'Escreva o que fazer.' : null;
  const erroData = !iso ? erroDaData(data, 'Data do retorno', 'PLANEJAMENTO') ?? 'Informe a data.' : null;
  const atalhos = ATALHOS_DO_RETORNO.map((a) => ({ valor: dataParaTela(somarDias(hoje, a.dias)), rotulo: a.rotulo }));
  const salvar = () => {
    setTentou(true);
    if (erroDescricao || erroData || !iso) return;
    aoSalvar({ descricao: descricao.trim(), data: iso, responsavelId: responsavelId || null });
  };
  return (
    <View style={estilos.formulario}>
      <Campo rotulo="O que fazer" valor={descricao} aoMudar={setDescricao} maxLength={LIMITES_INSCRICAO.retorno}
        erro={tentou ? erroDescricao : null} placeholder="Ex.: ligar para falar do plano" />
      <Escolha rotulo="Quando" opcoes={atalhos} valor={data} aoMudar={setData} />
      <CampoData rotulo="Data do retorno" regra="PLANEJAMENTO" valor={data} aoMudar={setData} erro={tentou ? erroData : null} />
      <EscolhaEmFolha rotulo="Responsável" valor={responsavelId} aoMudar={setResponsavelId}
        opcoes={responsaveis.map((r) => ({ valor: r.id, rotulo: r.nome }))} rotuloDoValor={usuario && responsavelId === usuario.id ? usuario.nome : 'Membro inativo'} />
      <LinhaDeAcoes>
        <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoCancelar} />
        <Botao rotulo={rotuloSalvar} aoTocar={salvar} carregando={ocupado} />
      </LinhaDeAcoes>
    </View>
  );
}

const estilos = StyleSheet.create({
  formulario: { gap: espaco(1.5) },
});
