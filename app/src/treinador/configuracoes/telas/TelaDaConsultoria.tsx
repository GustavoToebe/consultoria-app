import { Fragment, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { consultoria } from '../../../api/rotas';
import type { ConsultoriaResponse } from '../../../api/tipos';
import { Cabecalho } from '../../../ui/Cabecalho';
import { Esqueleto } from '../../../ui/Esqueleto';
import { MensagemErro } from '../../../ui/Estados';
import { espaco } from '../../../tema/tokens';
import { textoDoErro } from '../../../ui/erros';
import { Tela, useAlinhamentoDoBloco } from '../../../ui/Tela';
import { useCarregar } from '../../../ui/useCarregar';

export interface PropsDoFormulario {
  consultoria: ConsultoriaResponse;
  aoSalvar: (c: ConsultoriaResponse) => void;
  aoConflito: () => void;
}

/**
 * Casca das três telas que leem `GET /consultoria` e gravam o mesmo `PUT /consultoria/marca` (Marca, Contato e Padrões do
 * acompanhamento): cabeçalho, esqueleto na primeira carga, erro com "Tentar de novo" e o formulário. No conflito (outra aba
 * ou outra destas telas gravou antes) recarrega e recria o formulário com os valores atuais. Com `largura`, cabeçalho e
 * corpo ficam num bloco só desse teto (o cabeçalho termina onde o conteúdo termina): colado à lista com as Configurações em
 * duas colunas (06/12) e centralizado fora delas (`useAlinhamentoDoBloco`). Sem ela, como sempre (Marca e Contato).
 */
export function TelaDaConsultoria({ titulo, descricao, formulario, largura }: {
  titulo: string;
  descricao: string;
  formulario: (props: PropsDoFormulario) => ReactNode;
  largura?: number;
}) {
  const { dados, erro, carregando, recarregar, definir } = useCarregar('consultoria', () => consultoria());
  const [conflitos, setConflitos] = useState(0);
  const alinhamento = useAlinhamentoDoBloco();
  const conteudo = (
    <>
      <Cabecalho titulo={titulo} descricao={descricao} />
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : null}
      {!dados && carregando ? <Esqueleto /> : null}
      {dados ? (
        <Fragment key={conflitos ? `${conflitos}:${dados.versao}` : 0}>
          {formulario({
            consultoria: dados,
            aoSalvar: definir,
            aoConflito: () => {
              recarregar();
              setConflitos((n) => n + 1);
            },
          })}
        </Fragment>
      ) : null}
    </>
  );
  return (
    <Tela bordas={['top']}>
      {largura === undefined ? conteudo : <View testID="bloco-da-tela" style={[estilos.bloco, { maxWidth: largura, alignSelf: alinhamento }]}>{conteudo}</View>}
    </Tela>
  );
}

// O mesmo vão que a `Tela` dá entre os blocos.
const estilos = StyleSheet.create({ bloco: { width: '100%', gap: espaco(3) } });

