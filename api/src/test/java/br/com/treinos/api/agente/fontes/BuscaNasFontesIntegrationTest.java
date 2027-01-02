package br.com.treinos.api.agente.fontes;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.tenant.TenantContext;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.ApplicationContext;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Os 30 casos da busca nas fontes (docs/planos/over-do-treinador-24-12.md, "Busca e citação"): material fictício, procurando só com
 * as palavras da própria pergunta (o pior caso, sem o modelo escolher sinônimos). Acerto = o trecho certo entre os 5 primeiros;
 * abaixo de 85% a busca textual não serve e o limite não se baixa.
 */
@AutoConfigureMockMvc
public class BuscaNasFontesIntegrationTest extends AbstractIntegrationTest {

    /** {@code [título, texto]} por fonte; cada item é um trecho. */
    private static final String[][] TREINO = {
            {"Volume semanal", "Para hipertrofia, trabalho com 10 a 20 séries por semana para cada grupo muscular. Iniciante começa perto de 10 e só sobe quando para de progredir."},
            {"Frequência", "Cada músculo é treinado duas vezes por semana. Uma única sessão com muito volume rende menos do que dividir em dois dias."},
            {"Divisão para quem treina três dias", "Com três dias disponíveis uso corpo inteiro. A divisão ABC só entra quando o aluno consegue vir pelo menos cinco vezes."},
            {"Divisão para quatro dias", "Com quatro dias faço superiores e inferiores alternados: segunda e quinta a parte de cima, terça e sexta pernas."},
            {"Iniciantes", "Nos primeiros três meses o objetivo é aprender os movimentos. Poucos exercícios, sempre os mesmos, sem técnicas avançadas."},
            {"Descanso entre séries", "Nos exercícios compostos o intervalo é de 2 a 3 minutos. Nos isoladores, de 60 a 90 segundos basta."},
            {"Proximidade da falha", "Deixo de 1 a 3 repetições na reserva na maioria das séries. Falha só na última série de exercício em máquina."},
            {"Faixa de repetições", "A maior parte do trabalho fica entre 6 e 15 repetições. Acima de 20 o desconforto limita antes do músculo."},
            {"Progressão de carga", "Quando o aluno bate o topo da faixa de repetições em todas as séries, subo a carga na semana seguinte em cerca de 2,5 a 5 por cento."},
            {"Semana de descarga", "A cada seis a oito semanas faço um deload: metade das séries e a mesma carga, para o corpo recuperar."},
            {"Aquecimento", "Cinco minutos de atividade leve e depois duas ou três séries de preparação com carga crescente no primeiro exercício."},
            {"Cadência", "Descida controlada em cerca de dois segundos e subida com intenção de acelerar. Não conto cadência lenta demais."},
            {"Amplitude", "Amplitude completa sempre que a articulação permitir. Meia repetição só com objetivo claro."},
            {"Ordem dos exercícios", "O músculo prioritário vem primeiro na sessão, quando o aluno está descansado. Abdômen e panturrilha ficam no fim."},
            {"Duração da sessão", "O treino deve caber em 45 a 75 minutos. Se passar disso, tiro exercício acessório antes de cortar descanso."}};
    private static final String[][] TECNICAS = {
            {"Drop set", "Ao chegar perto da falha, reduzo cerca de 20 por cento do peso e continuo sem intervalo. Uso no máximo em um exercício por músculo."},
            {"Rest-pause", "Faço a série perto da falha, respiro 15 segundos e volto para mais algumas repetições, até somar o total combinado."},
            {"Cluster", "Blocos de poucas repetições com pausas curtas, mantendo carga alta. Serve para força nos básicos."},
            {"Bi-set e superset", "Dois exercícios seguidos, de preferência de músculos opostos, como bíceps e tríceps, quando falta tempo."},
            {"Pré-exaustão", "Um isolador antes do composto para o músculo alvo trabalhar mais, por exemplo crucifixo antes do supino."},
            {"Pirâmide", "A carga sobe e as repetições caem a cada série. Gosto para quem precisa de referência de aquecimento."},
            {"Excêntrica lenta", "Três a quatro segundos descendo o peso, em alunos com experiência, durante um bloco curto."},
            {"Quando usar técnicas", "Técnica de intensidade só para intermediário ou avançado, e sempre no último exercício daquele músculo."}};
    private static final String[][] EXECUCAO = {
            {"Agachamento", "Pés na largura dos ombros, joelhos acompanham a ponta dos pés e o tronco firme. Desço até onde a lombar não arredonda."},
            {"Supino", "Escápulas juntas e apoiadas no banco, pés no chão e a barra toca o meio do peito. Cotovelos a uns 45 graus."},
            {"Levantamento terra", "A barra sai colada na canela, coluna neutra, e empurro o chão com as pernas antes de estender o quadril."},
            {"Remada", "Puxo com o cotovelo em direção ao quadril, sem balançar o tronco. Seguro um instante com as costas contraídas."},
            {"Puxada na frente", "Puxo a barra até o alto do peito, ombros para baixo, sem jogar o corpo para trás."},
            {"Desenvolvimento", "Sentado com encosto, desço os halteres até a altura da orelha, sem travar o cotovelo em cima."},
            {"Elevação lateral", "Cotovelos levemente flexionados, subo até a linha do ombro, carga moderada e sem impulso."},
            {"Rosca direta", "Cotovelos parados ao lado do corpo. Se precisar balançar para subir, o peso está alto."},
            {"Elevação pélvica", "Costas apoiadas no banco, queixo recolhido, subo o quadril contraindo os glúteos sem hiperestender a lombar."},
            {"Panturrilha", "Pausa de um segundo embaixo, alongando bem, e outra em cima. Séries mais longas, de 12 a 20."},
            {"Máquina ou peso livre", "Os dois servem. Uso peso livre nos padrões básicos e máquina quando quero chegar perto da falha com segurança."}};
    private static final String[][] DIETA = {
            {"Proteína", "Recomendo de 1,6 a 2,2 gramas de proteína por quilo de peso por dia, repartida em 3 a 5 refeições."},
            {"Carboidrato", "O carboidrato é o combustível do treino: ajusto a quantidade depois de fechar proteína e gordura."},
            {"Gorduras", "Gordura nunca abaixo de 0,6 grama por quilo, priorizando azeite, castanhas, ovos e peixe."},
            {"Fibras e vegetais", "Pelo menos duas porções de verdura e legumes no almoço e no jantar, e três frutas no dia."},
            {"Água", "Meta de 35 a 40 ml de água por quilo. Urina clara é o sinal de que está bom."},
            {"Perda de gordura", "No emagrecimento uso um déficit moderado, com perda de 0,5 a 1 por cento do peso corporal por semana."},
            {"Ganho de massa", "Para ganhar massa, um superávit pequeno. Se o peso sobe mais de 0,5 por cento por semana, reduzo as calorias."},
            {"Antes do treino", "Uma a duas horas antes, refeição com carboidrato e proteína e pouca gordura, para não pesar no estômago."},
            {"Depois do treino", "Não existe janela apertada. A refeição seguinte, com proteína, dentro de algumas horas já resolve."},
            {"Fim de semana", "No sábado e domingo mantenho a proteína e os horários; uma refeição livre é permitida, o dia livre inteiro não."},
            {"Álcool", "Bebida alcoólica atrapalha o sono e a recuperação. Se for beber, no máximo duas doses e nunca no lugar da comida."},
            {"Trocas de alimentos", "Arroz pode ser trocado por batata, mandioca ou macarrão. Frango por carne magra, peixe ou ovos."},
            {"Fome à noite", "Para quem belisca depois do jantar, deixo uma ceia com iogurte ou queijo branco e fruta."},
            {"Creatina", "Creatina monoidratada, 3 a 5 gramas por dia, em qualquer horário, sem necessidade de saturação."},
            {"Cafeína", "Cafeína antes do treino ajuda no rendimento; evito depois das 16 horas para não tirar o sono."},
            {"Adoçante e refrigerante zero", "Podem entrar com moderação quando ajudam a manter a adesão."},
            {"Comer fora", "Em restaurante, monte o prato começando pela salada e pela carne, depois o acompanhamento."}};
    private static final String[][] ATENDIMENTO = {
            {"Atualização semanal", "Toda semana o aluno manda peso, como foram os treinos, fome e sono. Respondo em até dois dias."},
            {"Fotos", "Fotos a cada quatro semanas, de frente, lado e costas, mesma luz, mesma distância e em jejum."},
            {"Peso na balança", "Peso ao acordar, depois do banheiro, três vezes na semana. Olho a média, nunca um dia isolado."},
            {"Quando mudar o plano", "Só mexo na dieta quando a média de peso fica parada por duas semanas com boa adesão."},
            {"Aluno que não segue", "Se a adesão está baixa, simplifico antes de apertar: menos refeições, comidas de que gosta, uma meta por vez."},
            {"Dor durante o exercício", "Dor articular não se treina por cima. Troco o exercício, reduzo a amplitude e peço avaliação se continuar."},
            {"Viagem", "Viajando, treino de corpo inteiro com halteres ou peso do corpo, de 30 minutos, e foco na proteína."},
            {"Sono", "Menos de sete horas por noite compromete resultado. Antes de subir volume, pergunto como está dormindo."},
            {"Cardio", "Duas a três sessões de 20 a 30 minutos, longe do treino de pernas quando possível."},
            {"Passos", "Para o emagrecimento, meta de 8 a 10 mil passos por dia, subindo aos poucos."},
            {"Como falar com o aluno", "Mensagem curta, direta e sem bronca. Primeiro o que foi bem, depois um ajuste."},
            {"Aluno parado há semanas", "Quem sumiu volta com metade do volume por duas semanas, sem cobrar o tempo perdido."}};

    private static final Map<String, String[][]> FONTES = Map.of("Método de treino", TREINO, "Técnicas", TECNICAS,
            "Execução dos exercícios", EXECUCAO, "Diretrizes de dieta", DIETA, "Atendimento", ATENDIMENTO);

    /** {@code [pergunta, título do trecho certo]}. */
    private static final String[][] CASOS = {
            {"Quantas séries por semana devo passar para cada músculo?", "Volume semanal"},
            {"Quantas vezes na semana treinar o mesmo grupo?", "Frequência"},
            {"Que divisão de treino montar para quem só vai três vezes?", "Divisão para quem treina três dias"},
            {"Qual o intervalo de descanso nos exercícios compostos?", "Descanso entre séries"},
            {"O aluno precisa chegar na falha em todas as séries?", "Proximidade da falha"},
            {"Quando aumentar a carga do aluno?", "Progressão de carga"},
            {"De quanto em quanto tempo fazer deload?", "Semana de descarga"},
            {"Como aquecer antes do primeiro exercício?", "Aquecimento"},
            {"Qual exercício vem primeiro no treino?", "Ordem dos exercícios"},
            {"Como faço um drop set?", "Drop set"},
            {"Para que serve o rest-pause?", "Rest-pause"},
            {"Posso usar técnicas avançadas com iniciante?", "Iniciantes"},
            {"Onde a barra toca no supino?", "Supino"},
            {"Como posicionar os joelhos no agachamento?", "Agachamento"},
            {"Como executar a elevação pélvica sem forçar a lombar?", "Elevação pélvica"},
            {"Quanta proteína por quilo o aluno precisa?", "Proteína"},
            {"Quanta água beber por dia?", "Água"},
            {"Qual o déficit para emagrecer?", "Perda de gordura"},
            {"O que comer antes de treinar?", "Antes do treino"},
            {"Existe janela anabólica depois do treino?", "Depois do treino"},
            {"Pode tomar bebida alcoólica?", "Álcool"},
            {"Posso trocar o arroz por outra coisa?", "Trocas de alimentos"},
            {"Qual a dose de creatina?", "Creatina"},
            {"Com que frequência pedir fotos de atualização?", "Fotos"},
            {"Quando devo mudar a dieta se o peso estagnou?", "Quando mudar o plano"},
            {"O que fazer quando o aluno sente dor no exercício?", "Dor durante o exercício"},
            {"Como treinar durante uma viagem?", "Viagem"},
            {"Quantos passos diários pedir?", "Passos"},
            {"Como lidar com aluno que não está seguindo a dieta?", "Aluno que não segue"},
            {"Meu aluno dorme pouco, isso atrapalha?", "Sono"}};

    /** {@code [pergunta, título do trecho certo]}: a rodada com o modelo real do Over mede a citação com os mesmos casos. */
    public static List<String[]> perguntas() {
        return List.of(CASOS);
    }

    /** O mesmo material nas provas do Over ({@code ProvasDoOverIntegrationTest}). */
    public static void semear(ApplicationContext spring, UUID consultoria, UUID usuario) {
        semear(consultoria, usuario, spring.getBean(AgenteFonteRepository.class), spring.getBean(AgenteFonteTrechoRepository.class));
    }

    private static void semear(UUID consultoria, UUID usuario, AgenteFonteRepository fontes, AgenteFonteTrechoRepository trechos) {
        TenantContext.executarComo(consultoria, () -> {
            FONTES.forEach((nome, partes) -> {
                AgenteFonte f = new AgenteFonte(UUID.randomUUID(), nome, AgenteFonte.Tipo.TEXTO, usuario, Instant.now());
                f.situacao = AgenteFonte.Situacao.PRONTA;
                f.usarEmTreinos = true;
                f.usarEmDietas = true;
                UUID id = fontes.save(f).id;
                for (int i = 0; i < partes.length; i++) {
                    trechos.save(new AgenteFonteTrecho(id, i + 1, partes[i][0], null, partes[i][0] + "\n" + partes[i][1]));
                }
            });
            return null;
        });
    }

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private BuscaNasFontes busca;
    @Autowired private AgenteFonteRepository fontes;
    @Autowired private AgenteFonteTrechoRepository trechos;

    @Test
    void osTrintaCasosAchamOTrechoCertoEntreOsCincoPrimeiros() throws Exception {
        UUID usuario = UUID.fromString(new ApiDeTeste(mvc, json).novoTreinador().path("usuario").path("id").asString());
        UUID consultoria = jdbc.queryForObject("select consultoria_id from usuario where id = ?", UUID.class, usuario);
        semear(consultoria, usuario, fontes, trechos);
        Map<UUID, String> titulos = TenantContext.executarComo(consultoria,
                () -> trechos.findAll().stream().collect(Collectors.toMap(t -> t.id, t -> t.titulo)));

        List<String> erros = new ArrayList<>();
        for (String[] caso : CASOS) {
            List<String> achados = busca.buscar(consultoria, List.of(caso[0]), true, true, false, 5).stream().map(titulos::get).toList();
            if (!achados.contains(caso[1])) erros.add(caso[0] + " -> esperava " + caso[1] + ", veio " + achados);
        }

        System.out.println("BUSCA_30_CASOS acertos=" + (CASOS.length - erros.size()) + "/" + CASOS.length);
        erros.forEach(e -> System.out.println("BUSCA_30_CASOS erro: " + e));
        assertThat(CASOS.length).isEqualTo(30);
        assertThat((CASOS.length - erros.size()) / (double) CASOS.length).as(String.join("\n", erros)).isGreaterThanOrEqualTo(0.85);
    }
}
