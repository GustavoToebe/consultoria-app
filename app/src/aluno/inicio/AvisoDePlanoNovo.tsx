import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { Dumbbell } from 'lucide-react-native';
import { useEffect } from 'react';

import {
  chaveDoPlanoVisto, destinoDoPlanoNovo, lerVersoesVistas, planosNovos, precisaDaBase, TITULO_DO_PLANO_NOVO,
  versoesParaGravar, type TipoDoPlanoNovo, type VersoesAtuais,
} from '../../dominio/avisoDePlanoNovo';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { useCarregar } from '../../ui/useCarregar';
import { subtituloDoPlanoNovo } from '../../dominio/avisosDoInicio';
import { CartaoDeAviso } from './CartaoDeAviso';

/**
 * "Seu novo plano está disponível" no topo do Início (27/11; desenho único dos avisos em 15/12, `CartaoDeAviso`): ícone de
 * treino na cor de ação, "Publicado pelo seu treinador · hoje", "Ver o plano" e o "×". Aparece quando a versão publicada em
 * uso (treino do pacote, dieta) não é a última vista neste aparelho (`dominio/avisoDePlanoNovo`); ver ou fechar grava as
 * atuais e o aviso some. Leitura do aparelho que falhou: não avisa.
 */
export function AvisoDePlanoNovo({ atuais, publicadoEm }: { atuais: VersoesAtuais; publicadoEm: Partial<Record<TipoDoPlanoNovo, string | null>> }) {
  const { usuario } = useSessao();
  const { cores } = useTema();
  const chave = usuario ? chaveDoPlanoVisto(usuario.id) : null;
  const leitura = useCarregar(chave, (c) => AsyncStorage.getItem(c));
  const { definir } = leitura;
  const lida = chave !== null && !leitura.carregando && !leitura.erro;
  const vistas = lida ? lerVersoesVistas(leitura.dados) : null;
  const base = lida && precisaDaBase(atuais, vistas);
  const { treino, dieta } = atuais;

  // Primeira vez neste aparelho: as versões em uso viram as vistas, sem aviso (`precisaDaBase`).
  useEffect(() => {
    if (!base || !chave) return;
    const valor = JSON.stringify(versoesParaGravar({ treino, dieta }, null));
    AsyncStorage.setItem(chave, valor).then(() => definir(valor, chave), () => undefined);
  }, [base, chave, treino, dieta, definir]);

  const novos = lida ? planosNovos(atuais, vistas) : [];
  if (!chave || novos.length === 0) return null;

  const marcarVisto = () => {
    const valor = JSON.stringify(versoesParaGravar(atuais, vistas));
    definir(valor, chave);
    // Gravar falhou: o aviso volta na próxima abertura, nada se perde.
    AsyncStorage.setItem(chave, valor).catch(() => undefined);
  };
  // O mais recente dos planos novos.
  const quando = novos.map((t) => publicadoEm[t]).filter((d): d is string => !!d).sort().at(-1);
  return (
    <CartaoDeAviso
      testID="aviso-plano-novo"
      titulo={TITULO_DO_PLANO_NOVO}
      subtitulo={subtituloDoPlanoNovo(quando)}
      Icone={Dumbbell}
      cor={cores.acao}
      acao={{ rotulo: 'Ver o plano', aoTocar: () => { marcarVisto(); router.push(destinoDoPlanoNovo(novos)); } }}
      dispensar={{ rotulo: 'Fechar o aviso do plano novo', aoTocar: marcarVisto }}
    />
  );
}
