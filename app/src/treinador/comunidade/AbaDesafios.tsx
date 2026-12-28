import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  cancelarDesafio, encerrarDesafio, excluirDesafio, listarDesafiosDaEquipe, listarFilaDeValidacao, publicarDesafio, registrarPremioEntregue, revisarDesafio,
} from '../../api/comunidade';
import type { Desafio, FilaDeValidacao, PodResumo } from '../../api/comunidadeTipos';
import { DESAFIO_REVISAO_MAXIMA, motivoParaNaoEncerrar } from '../../dominio/desafios';
import { plural } from '../../dominio/formatos';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { textoDoErro } from '../../ui/erros';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { Grade } from '../../ui/Grade';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { CartaoDoCampeonato } from './CartaoDoCampeonato';
import { FolhaDoCampeonato } from './FolhaDoCampeonato';
import { FolhaDoDesafio } from './FolhaDoDesafio';
import { FolhaParaValidar } from './FolhaParaValidar';

type Acao = 'publicar' | 'excluir' | 'cancelar' | 'encerrar' | 'premio' | 'revisar';

const ACOES: Record<Acao, { titulo: string; mensagem: string; confirmar: string; feito: string; perigo?: boolean; chamar: (id: string, texto: string) => Promise<unknown> }> = {
  publicar: { titulo: 'Publicar o campeonato?', mensagem: 'Regras, exercício, datas e prêmio não mudam mais. A turma é avisada no mural e no sino.',
    confirmar: 'Publicar', feito: 'Campeonato publicado.', chamar: publicarDesafio },
  excluir: { titulo: 'Excluir o rascunho?', mensagem: 'O rascunho sai em definitivo.', confirmar: 'Excluir rascunho', feito: 'Rascunho excluído.',
    perigo: true, chamar: excluirDesafio },
  cancelar: { titulo: 'Cancelar o campeonato?', mensagem: 'Não haverá resultado. Quem participa passa a ver o campeonato como cancelado.',
    confirmar: 'Cancelar campeonato', feito: 'Campeonato cancelado.', perigo: true, chamar: cancelarDesafio },
  encerrar: { titulo: 'Encerrar o campeonato?', mensagem: 'O placar vira o resultado e não muda mais. A turma é avisada no mural e no sino.',
    confirmar: 'Encerrar campeonato', feito: 'Campeonato encerrado.', chamar: encerrarDesafio },
  premio: { titulo: 'Registrar a entrega do prêmio?', mensagem: 'Fica anotado com a data de hoje. O app não paga nem cobra nada.',
    confirmar: 'Registrar entrega', feito: 'Entrega registrada.', chamar: registrarPremioEntregue },
  revisar: { titulo: 'Registrar revisão do resultado', mensagem: 'A justificativa aparece junto do resultado. O placar não muda.',
    confirmar: 'Salvar revisão', feito: 'Revisão registrada.', chamar: revisarDesafio },
};

/** Aba "Campeonatos" da equipe: a fila "Para validar", a lista e o detalhe; sem `podeGerir` (só leitura), sem fila nem ações. */
export function AbaDesafios({ podeGerir, grupos, criando, validarAoAbrir, aoFecharCriacao, aoCriar }: {
  podeGerir: boolean;
  grupos: readonly PodResumo[];
  criando: boolean;
  /** Veio do Início ("Validar vídeos"): a fila já abre, se houver o que validar. */
  validarAoAbrir: boolean;
  aoFecharCriacao: () => void;
  aoCriar: () => void;
}) {
  const { avisar } = useAviso();
  const lista = useCarregar('desafios-da-equipe', () => listarDesafiosDaEquipe());
  const fila = useCarregar(podeGerir ? 'campeonatos-para-validar' : null, () => listarFilaDeValidacao());
  const [editando, setEditando] = useState<Desafio | null>(null);
  const [abertoId, setAbertoId] = useState<string | null>(null);
  // A fila aberta: `campeonato` escolhe por onde começa (o do cartão); nulo = a mais antiga.
  const [validando, setValidando] = useState<{ campeonato: string | null } | null>(validarAoAbrir ? { campeonato: null } : null);
  const [pedido, setPedido] = useState<{ acao: Acao; desafio: Desafio } | null>(null);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const dados = pedido ? ACOES[pedido.acao] : null;
  const aberto = lista.dados?.find((d) => d.id === abertoId);
  const paraValidar = fila.dados?.total ?? 0;
  // Sem nada a validar, o pedido de abrir a fila acaba aqui: ela não pode saltar na tela numa recarga.
  if (validando && fila.dados && !fila.dados.itens.length) setValidando(null);

  const pedir = (acao: Acao, desafio: Desafio) => { setTexto(desafio.revisao ?? ''); setPedido({ acao, desafio }); };
  const confirmar = async () => {
    if (!pedido || !dados) return;
    setEnviando(true);
    try {
      await dados.chamar(pedido.desafio.id, texto.trim());
      avisar(dados.feito, 'sucesso');
      setPedido(null);
    } catch (e) {
      avisar(textoDoErro(e), 'perigo');
    }
    setEnviando(false);
    lista.recarregar();
    fila.recarregar();
  };

  const fecharFolha = () => { setEditando(null); aoFecharCriacao(); };
  const salvo = () => { fecharFolha(); avisar('Rascunho salvo.', 'sucesso'); lista.recarregar(); };
  const filaMudou = (nova: FilaDeValidacao) => { fila.definir(nova); lista.recarregar(); };
  const validar = (d: Desafio) => { setAbertoId(null); setValidando({ campeonato: d.id }); };

  /** O próximo passo de cada campeonato, no cartão (`secundario`: repete na lista). */
  const proximoDe = (d: Desafio) => {
    if (!podeGerir) return undefined;
    const botao = (rotulo: string, aoTocar: () => void) => <Botao rotulo={rotulo} rotuloAcessivel={`${rotulo}: ${d.titulo}`} tipo="secundario" aoTocar={aoTocar} />;
    if (d.situacao === 'RASCUNHO') return botao('Publicar', () => pedir('publicar', d));
    if (d.situacao === 'CANCELADO') return undefined;
    if (d.paraValidar) return botao(d.paraValidar === 1 ? 'Validar 1 vídeo' : `Validar ${d.paraValidar} vídeos`, () => validar(d));
    if (d.situacao === 'EM_VALIDACAO') return botao('Encerrar', () => pedir('encerrar', d));
    if (d.situacao === 'ENCERRADO' && !d.premioEntregueEm) return botao('Prêmio entregue', () => pedir('premio', d));
    return undefined;
  };

  /** Todas as ações, no rodapé do detalhe, a principal por último. */
  const acoesDe = (d: Desafio) => {
    if (!podeGerir || d.situacao === 'CANCELADO') return undefined;
    if (d.situacao === 'RASCUNHO') {
      return (
        <>
          <Botao rotulo="Excluir" tipo="perigo" aoTocar={() => pedir('excluir', d)} />
          <Botao rotulo="Editar" tipo="secundario" aoTocar={() => { setAbertoId(null); setEditando(d); }} />
          <Botao rotulo="Publicar" tipo="primario" aoTocar={() => pedir('publicar', d)} />
        </>
      );
    }
    if (d.situacao === 'ENCERRADO') {
      return (
        <>
          <Botao rotulo="Registrar revisão" tipo="secundario" aoTocar={() => pedir('revisar', d)} />
          {d.premioEntregueEm ? null : <Botao rotulo="Prêmio entregue" tipo="primario" aoTocar={() => pedir('premio', d)} />}
        </>
      );
    }
    const falta = motivoParaNaoEncerrar(d);
    return (
      <>
        <Botao rotulo="Cancelar campeonato" tipo="perigo" aoTocar={() => pedir('cancelar', d)} />
        {d.situacao === 'EM_VALIDACAO' ? (
          <Botao rotulo="Encerrar campeonato" tipo={falta ? 'secundario' : 'primario'} desabilitado={!!falta} motivo={falta ?? undefined}
            aoTocar={() => pedir('encerrar', d)} />
        ) : null}
        {falta ? <Botao rotulo="Validar vídeos" tipo="primario" aoTocar={() => validar(d)} /> : null}
      </>
    );
  };

  return (
    <View style={estilos.blocos}>
      {fila.erro ? <MensagemErro texto="Não foi possível carregar os vídeos para validar." erro={fila.erro} tentarDeNovo={fila.recarregar} /> : null}
      {podeGerir && paraValidar ? (
        <Cartao titulo="Para validar" acoes={<Selo tipo="atencao" texto={plural(paraValidar, 'vídeo', 'vídeos')} />}>
          <View style={estilos.paraValidar}>
            <Texto style={estilos.texto}>Só tentativa validada entra no placar. Os alunos esperam a sua decisão.</Texto>
            <Botao rotulo="Validar vídeos" tipo="primario" aoTocar={() => setValidando({ campeonato: null })} />
          </View>
        </Cartao>
      ) : null}

      {lista.erro ? <MensagemErro texto={textoDoErro(lista.erro)} erro={lista.erro} tentarDeNovo={lista.recarregar} />
        : !lista.dados ? <Esqueleto />
          : !lista.dados.length ? (
            <Vazio titulo="Nenhum campeonato ainda" texto="Crie uma disputa de constância ou de marca, com o prêmio que você combinar."
              acao={podeGerir ? { rotulo: 'Criar o primeiro campeonato', tipo: 'acao', aoTocar: aoCriar } : undefined} />
          ) : (
            <Grade gap={espaco(2)} alinhar="inicio">
              {lista.dados.map((d) => <CartaoDoCampeonato key={d.id} desafio={d} proximo={proximoDe(d)} aoVer={() => setAbertoId(d.id)} />)}
            </Grade>
          )}

      {aberto ? <FolhaDoCampeonato key={aberto.id} desafio={aberto} acoes={acoesDe(aberto)} aoFechar={() => setAbertoId(null)} /> : null}

      {(criando || editando) && podeGerir ? (
        <FolhaDoDesafio original={editando ?? undefined} grupos={grupos} aoFechar={fecharFolha} aoSalvar={salvo} />
      ) : null}

      {validando && podeGerir && fila.dados?.itens.length ? (
        <FolhaParaValidar fila={fila.dados} campeonato={validando.campeonato} aoMudar={filaMudou} aoFechar={() => setValidando(null)} />
      ) : null}

      <PainelConfirmacao
        visivel={!!pedido}
        titulo={dados?.titulo ?? ''}
        mensagem={dados && pedido ? `${pedido.desafio.titulo}. ${dados.mensagem}` : undefined}
        rotuloConfirmar={dados?.confirmar ?? ''}
        rotuloCancelar="Voltar"
        perigo={dados?.perigo}
        carregando={enviando}
        desabilitado={pedido?.acao === 'revisar' && !texto.trim()}
        motivo="Escreva a justificativa."
        aoConfirmar={() => void confirmar()}
        aoCancelar={() => setPedido(null)}>
        {pedido?.acao === 'revisar' ? (
          <Campo rotulo="Justificativa" valor={texto} aoMudar={setTexto} linhas={3} maxLength={DESAFIO_REVISAO_MAXIMA} />
        ) : null}
      </PainelConfirmacao>
    </View>
  );
}

const estilos = StyleSheet.create({
  blocos: { gap: espaco(3) },
  paraValidar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(2) },
  texto: { flexGrow: 1, flexShrink: 1, flexBasis: 280 },
});
