import { useEffect, useState } from 'react';

import { avisarEmblemas, listarEmblemas, marcarNovidadesVistas } from '../../api/gamificacao';
import type { Emblema, ModoDaGamificacao, NovidadesDaGamificacao } from '../../api/gamificacaoTipos';
import { maisProximos, porFamilia } from '../../dominio/gamificacao';
import { ListaDeEmblemas } from '../../gamificacao/LinhaDoEmblema';
import { CaixaSelecao } from '../../ui/CaixaSelecao';
import { Cartao } from '../../ui/Cartao';
import { textoDoErro } from '../../ui/erros';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { FolhaDoEmblema } from './FolhaDoEmblema';

/** "Falta pouco", a galeria por família (o ganho abre o painel, com "Compartilhar") e a preferência do aviso. Abrir a galeria marca os emblemas novos como vistos. */
export function EmblemasDoAluno({ avisar, novas, modo }: { avisar: boolean; novas?: NovidadesDaGamificacao; modo: ModoDaGamificacao }) {
  const emblemas = useCarregar('emblemas', () => listarEmblemas());
  const [escolha, setEscolha] = useState(avisar);
  const [falha, setFalha] = useState<unknown>(null);
  const [aberto, setAberto] = useState<Emblema | null>(null);
  useEffect(() => {
    if (novas && (novas.emblemas.length || novas.conquistasAtualizadas)) void marcarNovidadesVistas().catch(() => undefined);
  }, [novas]);

  if (!emblemas.dados) {
    return emblemas.erro
      ? <MensagemErro texto={textoDoErro(emblemas.erro)} erro={emblemas.erro} tentarDeNovo={emblemas.recarregar} />
      : <Esqueleto texto="Carregando os emblemas" cartoes={2} />;
  }
  const todos = emblemas.dados;
  const novos = new Set(novas?.emblemas.map((e) => e.tipo));
  const perto = maisProximos(todos);
  const mudarAviso = async (valor: boolean) => {
    setEscolha(valor);
    setFalha(null);
    try {
      await avisarEmblemas(valor);
    } catch (erro) {
      setEscolha(!valor);
      setFalha(erro);
    }
  };

  return (
    <>
      {novas?.conquistasAtualizadas ? <Texto>Suas conquistas foram atualizadas.</Texto> : null}
      {novos.size ? (
        <Cartao titulo="Novos">
          <ListaDeEmblemas itens={todos.filter((e) => novos.has(e.tipo))} novos={novos} aoAbrir={setAberto} />
        </Cartao>
      ) : null}
      {perto.length ? (
        <Cartao titulo="Falta pouco">
          <ListaDeEmblemas itens={perto} />
        </Cartao>
      ) : null}
      {porFamilia(todos).map((g) => (
        <Cartao key={g.familia} titulo={g.nome} recolhivel resumo={`${g.ganhos} de ${g.itens.length}`}>
          <ListaDeEmblemas itens={g.itens} novos={novos} aoAbrir={setAberto} />
        </Cartao>
      ))}
      <CaixaSelecao rotulo="Avisar quando eu ganhar um emblema" marcado={escolha}
        ajuda={`Aviso no sino e no celular, também ao chegar a um elo novo${modo === 'TEMPORADA' ? ' e no fim da temporada' : ''}.`} aoMudar={(v) => void mudarAviso(v)} />
      {falha ? <MensagemErro texto={textoDoErro(falha)} erro={falha} /> : null}
      <FolhaDoEmblema emblema={aberto} aoFechar={() => setAberto(null)} />
    </>
  );
}
