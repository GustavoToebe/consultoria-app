import { useState, type Ref } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import { registrarPeso } from '../api/rotas';
import type { RegistroPeso } from '../api/tipos';
import { erroDoPeso } from '../dominio/blocosDeFotos';
import { dataParaTela } from '../dominio/formatos';
import { pesoComCasas } from '../dominio/variacaoDoPeso';
import { espaco } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { CampoNumerico } from '../ui/Campos';
import { CampoLeitura } from '../ui/CampoLeitura';
import { MensagemErro } from '../ui/Estados';
import { textoDoErro } from '../ui/erros';
import { Folha } from '../ui/Folha';
import { Texto } from '../ui/Texto';

const ROTULO = 'Peso neste dia';

/** O peso de um dia: editável, ou só leitura quando foi o aluno que informou. Opcional; dado sensível, nunca em log. */
export function CampoPesoDoDia({ ref, registro, soLeitura, valor, aoMudar, aoValidade, autoFocus }: {
  ref?: Ref<TextInput>;
  registro: RegistroPeso | null;
  soLeitura: boolean;
  valor: number | null;
  aoMudar: (kg: number | null) => void;
  aoValidade?: (valido: boolean) => void;
  autoFocus?: boolean;
}) {
  if (soLeitura && registro) {
    return (
      <View style={estilos.leitura}>
        <CampoLeitura rotulo={`${ROTULO} (kg)`} valor={pesoComCasas(registro.pesoKg)} numerico />
        <Texto variante="pequeno">Informado pelo aluno</Texto>
      </View>
    );
  }
  return <CampoNumerico ref={ref} rotulo={ROTULO} sufixo="kg" valor={valor} aoMudar={aoMudar} aoValidade={aoValidade} erro={erroDoPeso(valor)} autoFocus={autoFocus} />;
}

/** Grava o peso do dia no mesmo registro do cartão Peso; a observação que a equipe já tinha escrito continua. */
export const gravarPesoDoDia = (alunoId: string, data: string, pesoKg: number, registro: RegistroPeso | null) =>
  registrarPeso(alunoId, { data, pesoKg, observacao: registro?.observacao ?? null });

/** "+ Peso" (ou o lápis do peso que a equipe registrou) no bloco de uma data das fotos. */
export function FolhaPesoDoDia({ alunoId, data, registro, aoFechar, aoSalvar }: {
  alunoId: string; data: string; registro: RegistroPeso | null; aoFechar: () => void; aoSalvar: () => void;
}) {
  const [peso, setPeso] = useState<number | null>(registro?.pesoKg ?? null);
  const [valido, setValido] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const motivo = !valido ? 'Confira o número.' : peso === null ? 'Informe o peso.' : erroDoPeso(peso);
  const salvar = () => {
    if (motivo || peso === null) return;
    setSalvando(true);
    setErro(null);
    gravarPesoDoDia(alunoId, data, peso, registro).then(aoSalvar, (e: unknown) => { setSalvando(false); setErro(e); });
  };
  return (
    <Folha visivel titulo={`Peso em ${dataParaTela(data)}`} aoFechar={aoFechar} rodape={<>
      <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoFechar} />
      <Botao rotulo="Salvar peso" carregando={salvando} desabilitado={!!motivo} motivo={motivo} aoTocar={salvar} />
    </>}>
      <View style={estilos.campo}>
        <CampoPesoDoDia registro={registro} soLeitura={false} valor={peso} aoMudar={setPeso} aoValidade={setValido} autoFocus />
      </View>
      <Texto variante="pequeno">Entra no gráfico e na comparação nesta data. O peso atual continua o da data mais recente.</Texto>
      {erro ? <MensagemErro texto={textoDoErro(erro)} /> : null}
    </Folha>
  );
}

const estilos = StyleSheet.create({
  campo: { width: 180 },
  leitura: { gap: espaco(0.25) },
});
