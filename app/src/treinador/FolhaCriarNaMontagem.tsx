import { BookOpen, Pencil, Plus } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';

import { useSessao } from '../sessao/SessaoProvider';
import { Botao } from '../ui/Botao';
import { Campo } from '../ui/Campo';
import { MensagemErro } from '../ui/Estados';
import { Folha } from '../ui/Folha';
import { ListaComIcones } from '../ui/ListaComIcones';
import { Texto } from '../ui/Texto';
import { useAtrasado, useCarregar } from '../ui/useCarregar';
import { textoDoErro } from '../ui/erros';

export function FolhaCriarNaMontagem<T extends { id: string; nome: string }>({ inicial, tipo, contexto, grupo = '', similares, aoUsar, salvar, valido, campos, aoFechar, permitirLocal = true }: {
  inicial: string; tipo: 'exercício' | 'alimento'; contexto: 'treino' | 'dieta'; grupo?: string; similares: (nome: string, grupo: string) => Promise<T[]>;
  aoUsar: (item: T) => void; salvar: (nome: string, biblioteca: boolean) => Promise<void>;
  valido: boolean; campos: ReactNode; aoFechar: () => void; permitirLocal?: boolean;
}) {
  const { pode } = useSessao();
  const biblioteca = pode('BIBLIOTECA_ALTERAR');
  const [nome, setNome] = useState(inicial);
  const emEnvio = useRef(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const termo = nome.trim();
  const busca = useAtrasado(termo);
  const grupoDaBusca = useAtrasado(grupo.trim());
  const consulta = pode('BIBLIOTECA_LER') && busca.length >= 2 ? `similares-na-montagem-${tipo}-${busca}\u0000${grupoDaBusca}` : null;
  const { dados, dadosDeOutraChave } = useCarregar(consulta, () => similares(busca, grupoDaBusca));
  const opcoes = consulta && busca === termo && grupoDaBusca === grupo.trim() && !dadosDeOutraChave ? dados ?? [] : [];
  return (
    <Folha visivel titulo={`Criar ${tipo}`} aoFechar={ocupado ? () => undefined : aoFechar}
      rodape={<Botao rotulo={biblioteca ? 'Salvar na biblioteca' : contexto === 'treino' ? 'Usar só neste treino' : 'Usar só nesta dieta'} carregando={ocupado}
        desabilitado={!valido || !termo || (!biblioteca && !permitirLocal)}
        aoTocar={() => {
          if (emEnvio.current) return;
          emEnvio.current = true;
          setErro(null);
          setOcupado(true);
          void salvar(termo, biblioteca).catch(setErro).finally(() => { emEnvio.current = false; setOcupado(false); });
        }} />}>
      <Campo rotulo="Nome" valor={nome} aoMudar={setNome} maxLength={tipo === 'exercício' ? 120 : 160} />
      {opcoes.length > 0 ? <Texto variante="subtitulo">Já existe parecido:</Texto> : null}
      {opcoes.map((item) => <Botao key={item.id} tipo="fantasma" rotulo={`Usar existente: ${item.nome}`}
        desabilitado={ocupado} aoTocar={() => aoUsar(item)} />)}
      {campos}
      <ListaComIcones itens={[
        { icone: BookOpen, texto: biblioteca ? 'Fica salvo na biblioteca da consultoria.' : 'Fica salvo só aqui no plano.' },
        { icone: Plus, texto: tipo === 'exercício' ? 'Já entra neste treino.' : 'Já entra nesta refeição.' },
        ...(biblioteca ? [{ icone: Pencil, texto: 'Dá para completar depois na Biblioteca.' }] : []),
      ]} />
      {erro ? <MensagemErro texto={textoDoErro(erro)} /> : null}
    </Folha>
  );
}
