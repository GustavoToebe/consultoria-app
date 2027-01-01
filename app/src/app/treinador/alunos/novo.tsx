import { router } from 'expo-router';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { consultoria, criarAluno } from '../../../api/rotas';
import { CPF_EM_USO } from '../../../dominio/cadastroDoAluno';
import { partesDeLiberar } from '../../../dominio/liberarAluno';
import { espaco, LARGURA_MENU_LATERAL } from '../../../tema/tokens';
import { FormAluno } from '../../../treinador/FormAluno';
import { useAviso } from '../../../ui/Aviso';
import { useSessao } from '../../../sessao/SessaoProvider';
import { Botao } from '../../../ui/Botao';
import { Cabecalho } from '../../../ui/Cabecalho';
import { codigoApi, errosPorCampo, textoDoErro } from '../../../ui/erros';
import { useSaidaGuardada, useSairSemPerguntar } from '../../../ui/GuardaDeSaida';
import { Tela } from '../../../ui/Tela';
import { useCarregar } from '../../../ui/useCarregar';

/**
 * Novo aluno. No PC usa a largura útil (como Números); o formulário traz as mesmas quatro seções da ficha (cartões com
 * título, h2 logo abaixo do h1), na mesma regra dos Dados do aluno: duas colunas de 420 px que descem para uma quando não
 * cabem, na mesma ordem. O Salvar fica também no cabeçalho (21/12, o canto direito estava vazio), ao lado do Cancelar no PC;
 * salvo, a ficha abre com a `FolhaLiberarAluno` (enviar acesso, usar pacote e contratar plano, cada parte com a permissão dela);
 * deixar para depois é "Concluir". Sem nenhuma das permissões, só o aviso "Aluno cadastrado.".
 */
export default function NovoAluno() {
  const { width } = useWindowDimensions();
  const { pode, pagamentosHabilitados } = useSessao();
  const { avisar } = useAviso();
  const { confirmar } = useSaidaGuardada();
  const sairSemPerguntar = useSairSemPerguntar();
  const lista = '/treinador/alunos' as const;
  // Ciclo e meta do peso padrão da consultoria, ditos no formulário; quem não pode ler a consultoria fica sem a dica.
  const padrao = useCarregar('consultoria-ciclo', () => consultoria().then((c) => ({ dias: c.diasAtualizacaoPadrao, meta: c.metaDoPeso }), () => null)).dados;
  const noPc = width >= LARGURA_MENU_LATERAL;
  const cancelar = () => confirmar(() => (router.canGoBack() ? router.back() : router.replace(lista)));
  return (
    <Tela bordas={['top']} folga={noPc ? espaco(3.5) : undefined}>
      <FormAluno
        rotuloSalvar="Salvar aluno"
        diasPadrao={padrao?.dias ?? null}
        metaPadrao={padrao?.meta}
        aoCancelar={cancelar}
        topo={(salvar) => (
          <Cabecalho titulo="Novo aluno" descricao="Cadastre o aluno e, depois, convide-o para entrar no app. Só o nome é obrigatório." voltar={lista}
            trilha={[{ rotulo: 'Alunos', href: lista }, { rotulo: 'Novo aluno' }]} acoesNaLinha
            acoes={(
              // No celular só o Salvar: a seta já é o cancelar, e o Cancelar continua no fim do formulário.
              <View style={estilos.acoes} accessibilityRole="toolbar" accessibilityLabel="Ações do cadastro">
                {noPc ? <Botao rotulo="Cancelar" tipo="secundario" aoTocar={cancelar} /> : null}
                {salvar}
              </View>
            )} />
        )}
        aoSalvar={async (dados) => {
          const aluno = await criarAluno(dados).catch((e: unknown) => {
            // Quem salvou pelo topo não vê o rodapé: o erro sai também no aviso (o do limite do plano, do formulário, vem por cima).
            avisar(Object.keys(errosPorCampo(e)).length > 0 || codigoApi(e) === CPF_EM_USO ? 'Corrija os campos marcados.' : textoDoErro(e), 'perigo');
            throw e;
          });
          // A folha já diz "Aluno cadastrado"; sem nenhuma parte para oferecer, quem diz é o aviso.
          const oferecer = partesDeLiberar({ pode, pagamentosHabilitados });
          if (!oferecer) avisar('Aluno cadastrado.', 'sucesso');
          // Cadastrado: a guarda do formulário ainda está montada, mas não há mais o que perder.
          sairSemPerguntar(() => router.replace(`/treinador/alunos/${aluno.id}${oferecer ? '?liberar=1' : ''}`));
        }}
      />
    </Tela>
  );
}

const estilos = StyleSheet.create({
  acoes: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: espaco(1) },
});
