import { StyleSheet, View } from 'react-native';

import { pedeOFimDaAberta, ROTULO_DO_MOMENTO, type RegistroDeCiclo, type TipoDeMomento } from '../../dominio/cicloMenstrual';
import { dataDaTela, dataParaTela } from '../../dominio/formatos';
import { espaco } from '../../tema/tokens';
import { CampoData } from '../../ui/Campos';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { RotuloDoCampo } from '../../ui/RotuloDoCampo';
import { Texto } from '../../ui/Texto';

export interface FormDoMomento {
  tipo: TipoDeMomento | null;
  desde: string;
  /** Só com menstruação em andamento e um momento fora do Ciclo natural. */
  fimDaAberta: string;
}

const OPCOES = (Object.keys(ROTULO_DO_MOMENTO) as TipoDeMomento[]).map((valor) => ({ valor, rotulo: ROTULO_DO_MOMENTO[valor] }));

/** O momento e desde quando, na folha de ligar e em "Mudar momento". O que falta é `faltaNoMomento`, no botão de quem usa. */
export function CamposDoMomento({ form, aoMudar, aberta }: {
  form: FormDoMomento; aoMudar: (form: FormDoMomento) => void; aberta: RegistroDeCiclo | null;
}) {
  return (
    <View style={estilos.campos}>
      <View style={estilos.campo}>
        <RotuloDoCampo rotulo="Meu momento" />
        <EscolhaSuspensa<TipoDeMomento | null> rotulo="Meu momento" rotuloFora semBusca semEscolha="Escolher" opcoes={OPCOES} valor={form.tipo}
          aoMudar={(tipo) => aoMudar({ ...form, tipo })} />
      </View>
      <CampoData rotulo="Desde quando" regra="REGISTRO" valor={form.desde} aoMudar={(desde) => aoMudar({ ...form, desde })} />
      {pedeOFimDaAberta(form.tipo, aberta) ? (
        <>
          <Texto variante="suave">Sua menstruação de {dataParaTela(aberta!.inicio)} está sem data de fim. Informe quando terminou.</Texto>
          <CampoData rotulo="Quando terminou" valor={form.fimDaAberta} aoMudar={(fimDaAberta) => aoMudar({ ...form, fimDaAberta })} />
        </>
      ) : null}
    </View>
  );
}

/** O fim a gravar junto da troca, em ISO; nulo quando não é pedido. */
export function fimAGravar(form: FormDoMomento, aberta: RegistroDeCiclo | null): string | null {
  return pedeOFimDaAberta(form.tipo, aberta) ? dataDaTela(form.fimDaAberta) ?? null : null;
}

const estilos = StyleSheet.create({ campos: { gap: espaco(2) }, campo: { gap: espaco(0.5) } });
