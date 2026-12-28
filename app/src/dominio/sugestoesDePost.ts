/**
 * Ideias prontas do editor de posts: pelo menos três por dia, sempre as mesmas para a mesma data, tiradas de uma lista fixa. São
 * sugestões, não tendências: o app não mede popularidade e não diz que mede. Sem conselho de treino, dieta ou saúde, sem número
 * inventado e sem dado de aluno; o que está entre colchetes é a pessoa que completa.
 */
export interface SugestaoDePost {
  id: string;
  titulo: string;
  objetivo: string;
  publico: string;
  paginas: { titulo: string; texto: string; textoAlternativo: string }[];
  legenda: string;
}

const p = (titulo: string, texto: string) => ({ titulo, texto, textoAlternativo: `Texto na imagem: “${titulo}” ${texto}`.trim() });
const NOVOS = 'Quem ainda não é aluno';
const ALUNOS = 'Alunos da consultoria';
const TODOS = 'Alunos e quem está chegando';

export const SUGESTOES: readonly SugestaoDePost[] = [
  { id: 'como-funciona', titulo: 'Como funciona a consultoria', objetivo: 'Explicar o serviço', publico: NOVOS, legenda: 'Ficou com dúvida em algum passo? Me chama e eu explico.', paginas: [
    p('Como funciona a minha consultoria', 'Do primeiro contato ao acompanhamento, passo a passo.'), p('1. A gente conversa', 'Você conta a sua rotina, o seu objetivo e o que já tentou.'),
    p('2. Você recebe o plano no app', 'Tudo num lugar só, para abrir na hora de treinar.'), p('3. Eu acompanho', 'Você registra, eu vejo e a gente ajusta junto.'), p('Quer começar?', 'Me chama e eu explico os planos.')] },
  { id: 'perguntas-antes', titulo: 'Perguntas antes de contratar', objetivo: 'Tirar dúvidas', publico: NOVOS, legenda: 'Tem outra pergunta? Escreve aqui embaixo.', paginas: [
    p('3 perguntas para fazer antes de contratar um treinador', ''), p('Como é o acompanhamento?', 'Saiba com que frequência vocês vão se falar e por onde.'), p('Como o plano chega até você?', 'Pergunte onde fica, como você registra e quem tira dúvidas.'), p('O que está incluído?', 'Peça tudo por escrito, do prazo às formas de pagamento.')] },
  { id: 'bastidores', titulo: 'Bastidores do meu trabalho', objetivo: 'Mostrar quem está por trás', publico: TODOS, legenda: 'Esse é o meu dia. E o seu, como costuma ser?', paginas: [
    p('O que acontece antes de o seu plano ficar pronto', ''), p('Eu leio tudo o que você contou', 'Rotina, horários, preferências e o que não funciona para você.'), p('Monto, reviso e só então envio', 'Nada sai sem eu conferir.'), p('E depois eu continuo por perto', 'O plano é o começo da conversa.')] },
  { id: 'semana-corrida', titulo: 'Semana corrida', objetivo: 'Ajudar na organização', publico: ALUNOS, legenda: 'Salva este post para a próxima semana cheia.', paginas: [
    p('Semana corrida? Organize assim', ''), p('Olhe a agenda no domingo', 'Marque os horários que já são seus.'), p('Deixe a mochila pronta na véspera', 'Uma decisão a menos de manhã.'), p('Não deu? Me avisa', 'A gente ajusta a semana juntos.')] },
  { id: 'registro', titulo: 'Por que registrar', objetivo: 'Engajar os alunos', publico: ALUNOS, legenda: 'Já registrou o de hoje?', paginas: [
    p('Por que eu peço para você registrar', ''), p('Porque a memória engana', 'O registro mostra o que foi feito de verdade.'), p('Porque é com ele que eu ajusto o plano', 'Sem registro eu trabalho no escuro.')] },
  { id: 'quem-sou', titulo: 'Quem sou eu', objetivo: 'Me apresentar', publico: NOVOS, legenda: 'Prazer! Me conta de onde você me acompanha.', paginas: [
    p('Prazer, eu sou [seu nome]', '[Sua formação e o seu registro profissional]'), p('Como eu cheguei aqui', '[Conte em duas frases a sua história]'), p('Com quem eu trabalho', '[Descreva quem você atende]'), p('Vamos conversar?', 'Me chama por aqui.')] },
  { id: 'vagas', titulo: 'Vagas abertas', objetivo: 'Divulgar vagas', publico: NOVOS, legenda: 'Me chama para saber dos planos e dos horários.', paginas: [
    p('Vagas abertas para [mês]', 'Atendimento [online ou presencial]'), p('O que está incluído', '[Liste o que o seu plano oferece]'), p('Como garantir a sua', 'Me chama e eu mando os detalhes.')] },
  { id: 'check-in', titulo: 'Como responder a atualização', objetivo: 'Orientar os alunos', publico: ALUNOS, legenda: 'Responder bem leva poucos minutos e me ajuda muito.', paginas: [
    p('Como responder bem a sua atualização', ''), p('Conte como foi de verdade', 'Semana ruim também é informação.'), p('Escreva o que atrapalhou', 'Viagem, trabalho, sono, vontade. Tudo ajuda a ajustar.'), p('Não deixe para depois', 'Quanto antes chega, antes eu respondo.')] },
  { id: 'duvidas-comuns', titulo: 'Dúvidas que eu mais recebo', objetivo: 'Tirar dúvidas', publico: TODOS, legenda: 'Qual é a sua dúvida? Respondo nos comentários.', paginas: [
    p('Dúvidas que chegam para mim', 'E o que eu costumo responder.'), p('Posso começar do zero?', '[Escreva a sua resposta]'), p('Preciso de academia?', '[Escreva a sua resposta]'), p('E se eu faltar?', '[Escreva a sua resposta]')] },
  { id: 'app', titulo: 'Tudo no app', objetivo: 'Mostrar o app', publico: NOVOS, legenda: 'Quer ver como é por dentro? Me chama.', paginas: [
    p('Seu plano no celular', 'Sem planilha perdida e sem print de conversa.'), p('Você abre e segue', 'O treino do dia já aparece na tela.'), p('Você registra e eu vejo', 'O acompanhamento fica num lugar só.')] },
  { id: 'recomeco', titulo: 'Parou? Dá para voltar', objetivo: 'Reaproximar quem sumiu', publico: TODOS, legenda: 'Marca aqui alguém que está querendo voltar.', paginas: [
    p('Parou por um tempo?', 'Acontece com muita gente.'), p('Voltar não é começar atrasado', 'É só retomar de onde dá.'), p('Me chama', 'A gente combina um recomeço que caiba na sua rotina.')] },
  { id: 'indicacao', titulo: 'Indique um amigo', objetivo: 'Pedir indicação', publico: ALUNOS, legenda: 'Obrigado por confiar no meu trabalho.', paginas: [
    p('Conhece alguém que quer começar?', ''), p('Me indica', '[Explique como funciona a sua indicação]')] },
  { id: 'horarios', titulo: 'Horários de atendimento', objetivo: 'Informar', publico: ALUNOS, legenda: 'Salva para consultar quando precisar.', paginas: [
    p('Quando eu respondo', '[Dias e horários]'), p('Por onde falar comigo', '[Canal para dúvidas] e [canal para urgências]')] },
  { id: 'motivacao', titulo: 'Constância sem perfeição', objetivo: 'Engajar os alunos', publico: TODOS, legenda: 'Qual foi a sua pequena vitória desta semana?', paginas: [
    p('Não precisa ser perfeito', 'Precisa caber na sua vida.'), p('Fez o possível hoje?', 'Então hoje contou.')] },
  { id: 'mitos-do-servico', titulo: 'O que uma consultoria não é', objetivo: 'Explicar o serviço', publico: NOVOS, legenda: 'Alguma dessas ideias te segurava?', paginas: [
    p('O que a consultoria não é', ''), p('Não é um PDF que some', 'O plano muda quando a sua rotina muda.'), p('Não é cobrança', 'É conversa e ajuste.'), p('Não é igual para todo mundo', 'Começa pelo que você me conta.')] },
  { id: 'enquete', titulo: 'Manhã ou noite?', objetivo: 'Puxar conversa', publico: TODOS, legenda: 'Conta nos comentários: manhã ou noite?', paginas: [
    p('Você treina de manhã ou à noite?', 'Conta aqui embaixo.')] },
  { id: 'preparar-primeiro-dia', titulo: 'Primeiro dia', objetivo: 'Receber alunos novos', publico: ALUNOS, legenda: 'Está chegando agora? Seja bem-vindo.', paginas: [
    p('Seu primeiro dia comigo', ''), p('Abra o app e olhe com calma', 'Veja o que tem em cada aba.'), p('Assista antes de fazer', 'Os exercícios têm vídeo quando eu coloco um.'), p('Pergunte sem receio', 'Dúvida cedo evita erro depois.')] },
  { id: 'agradecimento', titulo: 'Obrigado', objetivo: 'Agradecer', publico: ALUNOS, legenda: 'Obrigado por estar aqui.', paginas: [
    p('Obrigado por confiar no meu trabalho', 'Cada mensagem de vocês faz diferença.')] },
  { id: 'planos', titulo: 'Conheça os planos', objetivo: 'Divulgar os planos', publico: NOVOS, legenda: 'Me chama e eu te ajudo a escolher.', paginas: [
    p('Qual plano combina com você?', ''), p('[Nome do plano 1]', '[O que inclui e para quem é]'), p('[Nome do plano 2]', '[O que inclui e para quem é]'), p('Ficou na dúvida?', 'Me chama e a gente vê juntos.')] },
  { id: 'feriado', titulo: 'Funcionamento no feriado', objetivo: 'Informar', publico: ALUNOS, legenda: 'Qualquer dúvida, me chama antes do feriado.', paginas: [
    p('Atendimento no feriado', '[Datas em que você atende e em que não atende]')] },
  { id: 'comunidade', titulo: 'Treinar acompanhado', objetivo: 'Engajar os alunos', publico: TODOS, legenda: 'Marca quem treina com você.', paginas: [
    p('Quem é a sua dupla de treino?', 'Marca aqui.'), p('Sem dupla por enquanto?', 'Me conta: eu estou por aqui.')] },
];

export const SUGESTOES_POR_DIA = 3;

/**
 * As do dia (`AAAA-MM-DD`), quantas a linha da tela mostra (`quantas`, até a lista inteira): as mesmas na mesma data, e a cada
 * dia a fila anda três.
 */
export function sugestoesDoDia(hoje: string, quantas = SUGESTOES_POR_DIA): SugestaoDePost[] {
  const dia = Math.floor(Date.parse(`${hoje}T00:00:00Z`) / 86_400_000);
  return Array.from({ length: Math.min(quantas, SUGESTOES.length) }, (_, i) => SUGESTOES[(dia * SUGESTOES_POR_DIA + i) % SUGESTOES.length]);
}
