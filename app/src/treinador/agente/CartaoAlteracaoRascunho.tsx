import { router, usePathname, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import type { AlteracaoDoAgente } from '../../api/tipos';
import { JANELA_DO_PAINEL_AO_LADO, linhasDaAlteracao, MOTIVO_NAO_DESFAZ, podeDesfazer, type MensagemNaTela } from '../../dominio/agente';
import { textoDoResultado, type ResultadoDoItem } from '../../dominio/editorDaPasta';
import { abrirPlano, PERMISSOES_DO_PLANO } from '../../dominio/permissoes';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { textoDoErro } from '../../ui/erros';
import { useSaidaGuardada } from '../../ui/GuardaDeSaida';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { useAgente } from './agente';
import { publicarRascunho } from './rascunhoNaTela';

type Problemas = Extract<ResultadoDoItem, { tipo: 'avisos' | 'erros' }>;

/**
 * O que o assistente mudou no rascunho de um plano: antes e depois, com Desfazer, Abrir no editor e Publicar (só na última
 * alteração do plano). Nada vai ao aluno sem o Publicar daqui ou do editor, sempre com a confirmação. `bloqueio`: por que
 * não dá para mexer agora.
 */
export function CartaoAlteracaoRascunho({ mensagem, alteracao: a, bloqueio }: { mensagem: MensagemNaTela; alteracao: AlteracaoDoAgente; bloqueio: string | null }) {
  const agente = useAgente()!;
  const { pode } = useSessao();
  const { cores } = useTema();
  const { avisar } = useAviso();
  const { confirmar } = useSaidaGuardada();
  const { width } = useWindowDimensions();
  const caminho = usePathname();
  const [passo, setPasso] = useState<'perguntar' | 'enviando' | Problemas | null>(null);
  const tipo = a.tipo === 'TREINO' ? 'treino' : 'dieta';
  const publicada = agente.publicadas.has(a.id);
  const encerrada = a.desfeita || publicada;
  const ultima = podeDesfazer(agente.mensagens, a);
  const motivo = bloqueio ?? (ultima ? null : MOTIVO_NAO_DESFAZ);
  const destino = abrirPlano(tipo, a.planoId, pode).href;
  const nestaTela = caminho === destino;
  const resultado = passo && typeof passo === 'object' ? passo : null;
  const problemas = resultado?.tipo === 'avisos' ? resultado.avisos : resultado?.erros ?? [];
  const comErros = resultado?.tipo === 'erros';

  const abrir = () => {
    setPasso(null);
    if (width < JANELA_DO_PAINEL_AO_LADO) agente.fechar();
    confirmar(() => router.navigate(destino as Href));
  };
  const publicar = async (confirmarAvisos: boolean) => {
    setPasso('enviando');
    const r = await publicarRascunho(tipo, a.planoId, confirmarAvisos).catch((e: unknown): ResultadoDoItem => ({ tipo: 'falha', mensagem: textoDoErro(e) }));
    if (r.tipo === 'avisos' || r.tipo === 'erros') {
      setPasso(r);
      return;
    }
    setPasso(null);
    if (r.tipo === 'publicado') agente.marcarPublicado(a.planoId);
    avisar(textoDoResultado(r), r.tipo === 'publicado' ? 'sucesso' : 'perigo');
  };

  return (
    <Cartao titulo={`Rascunho ${tipo === 'treino' ? 'do treino' : 'da dieta'}`} nivel={3}
      aoLadoDoTitulo={a.desfeita ? <Selo texto="Desfeita" /> : publicada ? <Selo texto="Publicado" tipo="sucesso" /> : undefined}>
      <View role="list" style={estilos.linhas}>
        {linhasDaAlteracao(mensagem, a).map((l, i) => (
          <View key={i} role="listitem">
            {'texto' in l ? <Texto cor={a.desfeita ? 'suave' : undefined}>{l.texto}</Texto> : (
              <>
                <View style={estilos.par}>
                  <Texto variante="pequeno" style={estilos.rotulo}>Antes</Texto>
                  <Texto cor="suave" style={estilos.valor}>{l.antes}</Texto>
                </View>
                <View style={estilos.par}>
                  <Texto variante="pequeno" style={estilos.rotulo}>Depois</Texto>
                  <Texto cor={a.desfeita ? 'suave' : undefined} style={[estilos.valor, !a.desfeita && estilos.forte]}>{l.depois}</Texto>
                </View>
              </>
            )}
          </View>
        ))}
      </View>
      {bloqueio && agente.foraDoEditor.has(a.planoId) ? (
        <Texto variante="suave" cor={cores.atencao}>O editor aberto ainda mostra o rascunho de antes, porque tem alterações suas não salvas.</Texto>
      ) : null}
      {encerrada && nestaTela ? null : (
        <LinhaDeAcoes>
          {encerrada ? null : (
            <Botao rotulo="Desfazer" tipo="secundario" tamanho="pequeno" carregando={agente.desfazendo === a.id} desabilitado={motivo !== null}
              motivo={motivo ?? undefined} aoTocar={() => agente.desfazer(a)} />
          )}
          {nestaTela ? null : <Botao rotulo="Abrir no editor" tipo="secundario" tamanho="pequeno" aoTocar={abrir} />}
          {encerrada || motivo || !pode(PERMISSOES_DO_PLANO[tipo].publicar) ? null : (
            <Botao rotulo="Publicar" rotuloAcessivel={`Publicar ${tipo}`} tipo="secundario" tamanho="pequeno" aoTocar={() => setPasso('perguntar')} />
          )}
        </LinhaDeAcoes>
      )}
      <PainelConfirmacao visivel={passo !== null} titulo={comErros ? 'Corrija antes de publicar' : `Publicar ${tipo}?`}
        mensagem={comErros ? 'O rascunho tem erros que impedem a publicação:'
          : resultado ? 'O rascunho tem avisos. Confira antes de publicar:'
            : 'O aluno passa a ver o rascunho inteiro deste plano, não só o que o assistente mudou.'}
        rotuloConfirmar={comErros ? (nestaTela ? 'Entendi' : 'Abrir no editor') : resultado ? 'Publicar mesmo assim' : `Publicar ${tipo}`}
        carregando={passo === 'enviando'} aoCancelar={() => setPasso(null)}
        aoConfirmar={() => { if (!comErros) void publicar(resultado !== null); else if (nestaTela) setPasso(null); else abrir(); }}>
        {problemas.length ? (
          <View role="list" style={estilos.linhas}>
            {problemas.slice(0, 5).map((p, i) => <Texto key={i} role="listitem">• {p.mensagem}</Texto>)}
            {problemas.length > 5 ? <Texto variante="suave">E mais {problemas.length - 5}, no editor.</Texto> : null}
          </View>
        ) : null}
      </PainelConfirmacao>
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  linhas: { gap: espaco(1) },
  par: { flexDirection: 'row', alignItems: 'baseline', gap: espaco(1) },
  rotulo: { width: 48 },
  valor: { flex: 1, minWidth: 0 },
  forte: { fontFamily: fontes.semi },
});
