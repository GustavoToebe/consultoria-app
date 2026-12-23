import { MessagesSquare } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { aluno as buscarAluno, conversaDoAgente, conversasDoAgente } from '../../api/rotas';
import type { ResumoDaConversa } from '../../api/tipos';
import { hojeEmBrasilia } from '../../dominio/agendaPresencial';
import { comArtigo, quandoDaConversa, type AlunoDoContexto } from '../../dominio/agente';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { codigoApi, textoDoErro } from '../../ui/erros';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { ItemDeLista } from '../../ui/ItemDeLista';
import { useCarregar } from '../../ui/useCarregar';
import { useAgente, useIdentidadeDoAgente } from './agente';

/** As conversas guardadas de quem está logado (o servidor as mantém por 90 dias): tocar reabre, e o próximo pedido continua nela. */
export function FolhaDeConversas({ aoFechar }: { aoFechar: () => void }) {
  const agente = useAgente()!;
  const { nome } = useIdentidadeDoAgente();
  const { pode } = useSessao();
  const [abrindo, setAbrindo] = useState<string | null>(null);
  const [erroAoAbrir, setErroAoAbrir] = useState<unknown>(null);
  // Fechou a folha antes de a conversa chegar: a que está na tela fica.
  const aberta = useRef(true);
  useEffect(() => {
    aberta.current = true;
    return () => { aberta.current = false; };
  }, []);
  const seDesligou = (e: unknown): never => {
    if (codigoApi(e) === 'AGENTE_INDISPONIVEL') agente.desligado();
    throw e;
  };
  const lista = useCarregar('agente-conversas', () => conversasDoAgente().catch(seDesligou));

  const alunoDaConversa = async (id: string | null): Promise<AlunoDoContexto | null> => {
    if (!id) return null;
    const ficha = pode('ALUNO_LER') ? await buscarAluno(id).catch(() => null) : null;
    // O servidor continua no aluno da conversa mesmo sem a ficha: o contexto aparece, sem o nome.
    return { id, nome: ficha?.nome ?? 'Aluno da conversa' };
  };
  const abrir = async (c: ResumoDaConversa) => {
    if (c.id === agente.conversaId) {
      aoFechar();
      return;
    }
    setAbrindo(c.id);
    setErroAoAbrir(null);
    try {
      const [conversa, aluno] = await Promise.all([conversaDoAgente(c.id).catch(seDesligou), alunoDaConversa(c.alunoContextoId)]);
      if (!aberta.current) return;
      agente.reabrirConversa(conversa, aluno);
      aoFechar();
    } catch (e) {
      if (!aberta.current) return;
      setErroAoAbrir(e);
      setAbrindo(null);
    }
  };

  const hoje = hojeEmBrasilia();
  return (
    <Folha visivel titulo="Conversas" aoFechar={aoFechar}>
      {erroAoAbrir ? <MensagemErro texto={`Não deu para abrir a conversa. ${textoDoErro(erroAoAbrir)}`} erro={erroAoAbrir} /> : null}
      {lista.erro ? <MensagemErro texto={`Não deu para carregar as conversas. ${textoDoErro(lista.erro)}`} erro={lista.erro} tentarDeNovo={lista.recarregar} />
        : !lista.dados ? <Esqueleto texto="Carregando conversas" cartoes={2} />
          : !lista.dados.length ? <Vazio Icone={MessagesSquare} titulo="Nenhuma conversa ainda" texto={`O que você conversar com ${comArtigo(nome)} fica guardado aqui por 90 dias.`} />
            : (
              <View role="list" aria-label="Conversas anteriores" style={estilos.lista}>
                {lista.dados.map((c) => (
                  <View key={c.id} role="listitem">
                    <ItemDeLista titulo={c.titulo} detalhe={abrindo === c.id ? 'Abrindo…' : quandoDaConversa(c.atualizadoEm, hoje)}
                      selo={c.id === agente.conversaId ? { texto: 'Na tela', tipo: 'neutro' } : undefined} desabilitado={abrindo !== null} aoTocar={() => void abrir(c)} />
                  </View>
                ))}
              </View>
            )}
    </Folha>
  );
}

const estilos = StyleSheet.create({ lista: { gap: espaco(1) } });
