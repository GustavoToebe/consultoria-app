import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { apagarCiclo, exportarMeuCiclo } from '../../api/rotas';
import { ehCicloDesligado } from '../../dominio/cicloDesligado';
import { hojeDoCiclo } from '../../dominio/cicloMenstrual';
import { textoDaExportacao } from '../../dominio/privacidade';
import { espaco } from '../../tema/tokens';
import { baixarJson } from '../../treinador/privacidade/baixarJson';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { textoDoErro } from '../../ui/erros';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';

/** Levar embora ou apagar o que ficou guardado: vale com o acompanhamento ligado (nas configurações) e desligado (na Conta). */
export function BaixarOuApagar({ aoApagar, children }: { aoApagar: () => void; children?: ReactNode }) {
  const { avisar } = useAviso();
  const [ocupado, setOcupado] = useState<'BAIXAR' | 'APAGAR' | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  const falhou = (e: unknown) => { setOcupado(null); if (!ehCicloDesligado(e)) avisar(textoDoErro(e), 'perigo'); };
  const baixar = () => {
    setOcupado('BAIXAR');
    exportarMeuCiclo().then((tudo) => baixarJson(`meu-ciclo-${hojeDoCiclo()}.json`, textoDaExportacao(tudo))).then(
      () => { setOcupado(null); avisar('Arquivo gerado. Guarde com cuidado: ele tem dados de saúde.', 'sucesso'); }, falhou,
    );
  };
  const apagar = () => {
    setConfirmar(false);
    setOcupado('APAGAR');
    apagarCiclo().then(() => { setOcupado(null); avisar('Registros apagados.', 'sucesso'); aoApagar(); }, falhou);
  };
  return (
    <View style={estilos.bloco}>
      <Botao rotulo="Baixar meus registros" tipo="secundario" carregando={ocupado === 'BAIXAR'} aoTocar={baixar} />
      {children}
      <Botao rotulo="Apagar todos os registros" tipo="perigo" carregando={ocupado === 'APAGAR'} aoTocar={() => setConfirmar(true)} />
      <PainelConfirmacao visivel={confirmar} titulo="Apagar todos os registros?" mensagem="Momentos, datas, sintomas e o acompanhamento saem. Esta ação não volta."
        rotuloConfirmar="Apagar tudo" perigo aoCancelar={() => setConfirmar(false)} aoConfirmar={apagar} />
    </View>
  );
}

const estilos = StyleSheet.create({ bloco: { gap: espaco(1.5) } });
