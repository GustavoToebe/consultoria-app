import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  cancelarDesafio, excluirDesafio, listarDesafiosDaEquipe, publicarDesafio, registrarPremioEntregue, revisarDesafio,
} from '../../api/comunidade';
import type { Desafio, PodResumo } from '../../api/comunidadeTipos';
import { CartaoDoDesafio } from '../../comunidade/CartaoDoDesafio';
import { DESAFIO_REVISAO_MAXIMA } from '../../dominio/desafios';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { textoDoErro } from '../../ui/erros';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { Grade } from '../../ui/Grade';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { useCarregar } from '../../ui/useCarregar';
import { FolhaDoDesafio } from './FolhaDoDesafio';

type Acao = 'publicar' | 'excluir' | 'cancelar' | 'premio' | 'revisar';

const ACOES: Record<Acao, { titulo: string; mensagem: string; confirmar: string; feito: string; perigo?: boolean; chamar: (id: string, texto: string) => Promise<unknown> }> = {
  publicar: { titulo: 'Publicar o desafio?', mensagem: 'Critério, datas e prêmio não mudam mais. A turma é avisada no mural e no sino.',
    confirmar: 'Publicar', feito: 'Desafio publicado.', chamar: publicarDesafio },
  excluir: { titulo: 'Excluir o rascunho?', mensagem: 'O rascunho sai em definitivo.', confirmar: 'Excluir rascunho', feito: 'Rascunho excluído.',
    perigo: true, chamar: excluirDesafio },
  cancelar: { titulo: 'Cancelar o desafio?', mensagem: 'Não haverá resultado. Quem participa passa a ver o desafio como cancelado.',
    confirmar: 'Cancelar desafio', feito: 'Desafio cancelado.', perigo: true, chamar: cancelarDesafio },
  premio: { titulo: 'Registrar a entrega do prêmio?', mensagem: 'Fica anotado com a data de hoje. O app não paga nem cobra nada.',
    confirmar: 'Registrar entrega', feito: 'Entrega registrada.', chamar: registrarPremioEntregue },
  revisar: { titulo: 'Registrar revisão do resultado', mensagem: 'A justificativa aparece junto do resultado. O placar não muda.',
    confirmar: 'Salvar revisão', feito: 'Revisão registrada.', chamar: revisarDesafio },
};

/** Aba "Desafios" da equipe: a lista com o placar; sem `podeGerir` (só leitura), sem ações. */
export function AbaDesafios({ podeGerir, grupos, criando, aoFecharCriacao, aoCriar }: {
  podeGerir: boolean;
  grupos: readonly PodResumo[];
  criando: boolean;
  aoFecharCriacao: () => void;
  aoCriar: () => void;
}) {
  const { avisar } = useAviso();
  const lista = useCarregar('desafios-da-equipe', () => listarDesafiosDaEquipe());
  const [editando, setEditando] = useState<Desafio | null>(null);
  const [pedido, setPedido] = useState<{ acao: Acao; desafio: Desafio } | null>(null);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const dados = pedido ? ACOES[pedido.acao] : null;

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
  };

  const fecharFolha = () => { setEditando(null); aoFecharCriacao(); };
  const salvo = () => { fecharFolha(); avisar('Rascunho salvo.', 'sucesso'); lista.recarregar(); };

  const acoesDe = (d: Desafio) => {
    if (!podeGerir || d.situacao === 'CANCELADO') return undefined;
    if (d.situacao === 'RASCUNHO') {
      return (
        <LinhaDeAcoes>
          <Botao rotulo="Excluir" tipo="perigo" aoTocar={() => pedir('excluir', d)} />
          <Botao rotulo="Editar" tipo="secundario" aoTocar={() => setEditando(d)} />
          <Botao rotulo="Publicar" tipo="primario" aoTocar={() => pedir('publicar', d)} />
        </LinhaDeAcoes>
      );
    }
    if (d.situacao === 'ENCERRADO') {
      return (
        <LinhaDeAcoes>
          <Botao rotulo="Registrar revisão" tipo="secundario" aoTocar={() => pedir('revisar', d)} />
          {d.premioEntregueEm ? null : <Botao rotulo="Prêmio entregue" tipo="primario" aoTocar={() => pedir('premio', d)} />}
        </LinhaDeAcoes>
      );
    }
    return (
      <LinhaDeAcoes>
        <Botao rotulo="Cancelar desafio" tipo="perigo" aoTocar={() => pedir('cancelar', d)} />
      </LinhaDeAcoes>
    );
  };

  return (
    <View style={estilos.blocos}>
      {lista.erro ? <MensagemErro texto={textoDoErro(lista.erro)} erro={lista.erro} tentarDeNovo={lista.recarregar} />
        : !lista.dados ? <Esqueleto />
          : !lista.dados.length ? <Vazio texto="Nenhum desafio ainda." acao={podeGerir ? { rotulo: 'Criar o primeiro desafio', aoTocar: aoCriar } : undefined} />
            : (
              <Grade gap={espaco(2)} alinhar="inicio">
                {lista.dados.map((d) => <CartaoDoDesafio key={d.id} desafio={d} acoes={acoesDe(d)} />)}
              </Grade>
            )}

      {(criando || editando) && podeGerir ? (
        <FolhaDoDesafio original={editando ?? undefined} grupos={grupos} aoFechar={fecharFolha} aoSalvar={salvo} />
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
});
