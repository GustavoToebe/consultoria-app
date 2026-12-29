import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';

import { POST_NOVO, TelaDoPost } from '../../../treinador/posts/TelaDoPost';

/** `/novo` (com `sugestao`, `over=1`, `texto=1`, `feedback=1` (o que foi juntado nas atualizações, só na memória) ou `ideia`, o texto de um tema de hoje) ou o id. Ao ser salvo, o post novo ganha o endereço dele sem remontar a tela. */
export default function PostAberto() {
  const { id, sugestao, over, texto, feedback, ideia } = useLocalSearchParams<{ id: string; sugestao?: string; over?: string; texto?: string; feedback?: string; ideia?: string | string[] }>();
  const [criado, setCriado] = useState<string | null>(null);
  const aoCriar = useCallback((novo: string) => {
    setCriado(novo);
    router.setParams({ id: novo, sugestao: undefined, over: undefined, texto: undefined, feedback: undefined, ideia: undefined });
  }, []);
  const aberto = id === criado ? POST_NOVO : id;
  return <TelaDoPost key={aberto} id={aberto} sugestao={sugestao} ideia={typeof ideia === 'string' ? ideia : undefined} escrever={over === '1'} colar={texto === '1'} comFeedbacks={feedback === '1'} aoCriar={aoCriar} />;
}
