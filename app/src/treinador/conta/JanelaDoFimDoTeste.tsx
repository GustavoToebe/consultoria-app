import { router, usePathname } from 'expo-router';
import { CalendarDays, ShieldCheck, UsersRound } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { reservarAvisoDoTeste, resumoDaConta } from '../../api/assinatura';
import { acessoAoAssinar } from '../../dominio/assinatura';
import { plataformaDoApp } from '../../dominio/financeiro';
import { lembretePodeAbrir } from '../../dominio/passeio';
import { diaDoFechamento, ultimoDiaDoTeste } from '../../dominio/prazoTeste';
import { telaLivreParaJanela, textoDosGuardados, tituloDaJanela } from '../../dominio/testeGratis';
import { useSessao } from '../../sessao/SessaoProvider';
import { Botao } from '../../ui/Botao';
import { Folha } from '../../ui/Folha';
import { useSaidaGuardada } from '../../ui/GuardaDeSaida';
import { useJanelaAberta } from '../../ui/historicoDasFolhas';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { ListaComIcones } from '../../ui/ListaComIcones';
import { usePasseio } from '../../ui/Passeio';
import { useCarregar } from '../../ui/useCarregar';
import { useDiasDoTeste, useTesteDaConsultoria } from './testeEmCurso';

/**
 * Janela de quando faltam 2 dias e no último, só para quem pode assinar. O servidor libera uma vez por dia e por pessoa em
 * qualquer aparelho. Só pede (e só abre) numa lista do menu, sem outra janela, editor pendente ou passeio por cima; fora
 * disso, espera a próxima tela livre.
 */
export function JanelaDoFimDoTeste() {
  const { usuario, perfilEquipe, suporte, pagarNoIos, pagarNoAndroid } = useSessao();
  const relogio = useTesteDaConsultoria();
  const dias = useDiasDoTeste(relogio);
  const caminho = usePathname();
  const haJanela = useJanelaAberta();
  const { situacao } = usePasseio();
  const { confirmar } = useSaidaGuardada();
  const podeAssinar = acessoAoAssinar({
    administrador: perfilEquipe?.acessoTotal === true, suporte: !!suporte,
    plataforma: plataformaDoApp(Platform.OS), chaves: { pagarNoIos, pagarNoAndroid },
  }).pode;
  const chave = podeAssinar && (dias === 1 || dias === 2) ? `${usuario?.id}:${dias}` : null;
  const livre = telaLivreParaJanela(caminho) && !haJanela && lembretePodeAbrir(situacao);
  const pedida = useRef<string | null>(null);
  const [janela, setJanela] = useState<{ chave: string; aberta: boolean } | null>(null);

  useEffect(() => {
    if (!chave || !livre || pedida.current === chave) return;
    pedida.current = chave;
    reservarAvisoDoTeste().then(
      ({ mostrar }) => { if (mostrar) setJanela({ chave, aberta: false }); },
      // Falhou (sem internet): tenta de novo na próxima tela.
      () => { pedida.current = null; },
    );
  }, [chave, livre, caminho]);

  // A resposta pode chegar com a pessoa já noutra tela: a janela fica guardada até a próxima livre.
  if (janela && !janela.aberta && janela.chave === chave && livre) setJanela({ chave, aberta: true });

  const resumo = useCarregar(janela ? 'janela-do-teste:resumo' : null, () => resumoDaConta());
  if (!janela?.aberta || janela.chave !== chave || !relogio) return null;

  const fechar = () => setJanela(null);
  const escolher = () => { fechar(); confirmar(() => router.navigate('/treinador/minha-conta')); };
  return (
    <Folha visivel titulo={tituloDaJanela(dias)} aoFechar={fechar} rodape={
      <LinhaDeAcoes alinhar="fim">
        <Botao rotulo="Agora não" tipo="secundario" aoTocar={fechar} />
        <Botao rotulo="Escolher plano" aoTocar={escolher} />
      </LinhaDeAcoes>
    }>
      <ListaComIcones itens={[
        { icone: CalendarDays, tom: 'aviso', nome: `Vai até ${ultimoDiaDoTeste(relogio.fim)}`, texto: `No dia ${diaDoFechamento(relogio.fim)} o acesso fecha` },
        { icone: ShieldCheck, nome: 'Nada é apagado', texto: textoDosGuardados(resumo.dados?.alunos) },
        { icone: UsersRound, nome: 'Sua equipe e seus alunos também ficam sem acesso', texto: 'Ninguém entra nem abre o treino até você assinar' },
      ]} />
    </Folha>
  );
}
