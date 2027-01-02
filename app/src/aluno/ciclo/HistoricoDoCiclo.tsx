import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { RegistroDeCicloApi } from '../../api/tipos';
import { diferencaEmDias } from '../../dominio/cicloMenstrual';
import { dataDaTela, dataParaTela } from '../../dominio/formatos';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { ParDeDatas } from '../../ui/CamposEmLinha';
import { CampoData } from '../../ui/Campos';
import { Cartao } from '../../ui/Cartao';
import { Folha } from '../../ui/Folha';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';

/** À vista antes do "Mostrar todos": a API manda até 24 meses. */
const PRIMEIROS = 6;

/** As menstruações registradas, da mais nova para a mais antiga. `aoRegistrar`: só fora do Ciclo natural, onde não há o cartão do anel. */
export function HistoricoDoCiclo({ registros, aoEditar, aoExcluir, aoRegistrar }: {
  registros: readonly RegistroDeCicloApi[];
  aoEditar: (registro: RegistroDeCicloApi) => void;
  aoExcluir: (id: string) => void;
  aoRegistrar?: () => void;
}) {
  const [apagar, setApagar] = useState<{ id: string; texto: string } | null>(null);
  const [todos, setTodos] = useState(false);
  return (
    <Cartao titulo="Histórico" acoes={aoRegistrar ? <Botao rotulo="Registrar outra data" tipo="secundario" tamanho="pequeno" aoTocar={aoRegistrar} /> : undefined}>
      {registros.length === 0 ? <Texto variante="suave">As menstruações que você registrar aparecem aqui.</Texto> : (
        <View>
          {(todos ? registros : registros.slice(0, PRIMEIROS)).map((r) => {
            const texto = `${dataParaTela(r.inicio)} a ${r.fim ? dataParaTela(r.fim) : 'em andamento'}`;
            const dias = r.fim ? diferencaEmDias(r.inicio, r.fim) + 1 : null;
            return (
              <View key={r.id} style={estilos.linha}>
                <View style={estilos.textos}>
                  <Texto numerico>{texto}</Texto>
                  {dias ? <Texto variante="pequeno" numerico>{dias === 1 ? '1 dia' : `${dias} dias`}</Texto> : null}
                </View>
                <Botao rotulo="Editar" rotuloAcessivel={`Editar ${texto}`} tipo="secundario" tamanho="pequeno" aoTocar={() => aoEditar(r)} />
                <Botao rotulo="Excluir" rotuloAcessivel={`Excluir ${texto}`} tipo="secundario" tamanho="pequeno" aoTocar={() => setApagar({ id: r.id, texto })} />
              </View>
            );
          })}
        </View>
      )}
      {!todos && registros.length > PRIMEIROS ? <Botao rotulo="Mostrar todos" tipo="fantasma" aoTocar={() => setTodos(true)} /> : null}
      <PainelConfirmacao visivel={apagar !== null} titulo="Excluir este ciclo?" mensagem={apagar ? `${apagar.texto}. Esta ação não volta.` : undefined} rotuloConfirmar="Excluir" perigo
        aoCancelar={() => setApagar(null)} aoConfirmar={() => { if (apagar) aoExcluir(apagar.id); setApagar(null); }} />
    </Cartao>
  );
}

/** Registrar outra data, ou editar um período. Monte só com a folha aberta. */
export function FolhaRegistro({ registro, exigeFim, ocupado, aoFechar, aoSalvar }: {
  registro: RegistroDeCicloApi | null;
  /** Fora do Ciclo natural não fica menstruação em andamento. */
  exigeFim: boolean;
  ocupado: boolean;
  aoFechar: () => void;
  aoSalvar: (inicio: string, fim: string | null) => void;
}) {
  const [inicio, setInicio] = useState(registro ? dataParaTela(registro.inicio) : '');
  const [fim, setFim] = useState(registro?.fim ? dataParaTela(registro.fim) : '');
  const de = dataDaTela(inicio);
  const ate = fim.trim() ? dataDaTela(fim) ?? null : null;
  const falta = !de ? 'Informe o início.' : (exigeFim || fim.trim() !== '') && !ate ? 'Informe o fim.' : null;
  return (
    <Folha visivel titulo={registro ? 'Editar ciclo' : 'Registrar outra data'} aoFechar={aoFechar}
      rodape={<Botao rotulo="Salvar" desabilitado={!!falta} motivo={falta ?? undefined} carregando={ocupado} aoTocar={() => { if (de) aoSalvar(de, ate); }} />}>
      <ParDeDatas>
        <CampoData rotulo="Início" valor={inicio} aoMudar={setInicio} />
        <CampoData rotulo={exigeFim ? 'Fim' : 'Fim (opcional)'} valor={fim} aoMudar={setFim} />
      </ParDeDatas>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), flexWrap: 'wrap', paddingVertical: espaco(0.5) },
  textos: { flexGrow: 1, flexShrink: 1, flexBasis: 150 },
});
