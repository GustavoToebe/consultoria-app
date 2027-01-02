//! Foco, temporizadores, alarmes e cronômetro do treinador: quem conta é este módulo, com a janela escondida ou não. A regra é
//! de `relogio_motor.rs`; aqui ficam o banco cifrado, o tique, o som e as notificações.
//!
//! O banco é um por conta, à parte do principal (`bancos/relogio/`, com chave própria no cofre): o "Sair" apaga o principal, e
//! os alarmes só se calam até a mesma conta entrar. Com o principal fechado não há relógio aberto.

use std::fs;
use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::Duration;

use chrono::{Local, Utc};
use serde_json::{Value, json};
use tauri::{AppHandle, Emitter, Manager, State, WebviewWindow};

use crate::banco::{
    BancoConta, EstadoBanco, ProvedorChaveBanco, ProvedorChaveSistema, hash_opaco_conta,
    limpar_banco_conta, resolver_diretorio_bancos, validar_conta_com_sessao,
};
use crate::config::{AmbienteDesktop, ConfigDesktop};
use crate::erro::{ErroDesktop, sanitizar_mensagem};
use crate::painel::{self, LABEL_PAINEL};
use crate::relogio_motor::{Acao, Agora, Evento, Motor, Tipo};
use crate::sessao::EstadoSessao;
use crate::sistema::mostrar_notificacao;

/// Para todas as janelas, a cada mudança (não a cada segundo); `null` = a conta fechou.
const EVENTO_RELOGIO: &str = "overtraining:relogio";
const CHAVE: &str = "relogio";
const PASTA: &str = "relogio";
/// Sem ninguém para parar, o som cala depois disto; o aviso fica na tela.
const LIMITE_DO_SOM_MS: i64 = 5 * 60_000;

/// Ordem das visões: a resposta de um comando e o evento de um tique podem chegar trocados à tela.
static ORDEM: AtomicU64 = AtomicU64::new(1);

struct Aberto {
    conta: String,
    banco: BancoConta,
    motor: Motor,
    /// Falso: a última gravação falhou; tenta de novo a cada tique, e a tela avisa.
    guardado: bool,
    soando: bool,
}

impl Aberto {
    /// Anda, grava e acerta o som. Gravar vem antes de avisar: reabrir não avisa de novo.
    fn andar(&mut self, agora: Agora, mudou: bool) -> (bool, Vec<Evento>) {
        let (andou, eventos) = self.motor.avancar(agora);
        let mudou = mudou || andou || !self.guardado;
        if mudou {
            self.guardado = self
                .motor
                .gravar()
                .and_then(|texto| self.banco.kv_gravar(CHAVE, &texto))
                .is_ok();
        }
        let deve = self.motor.deve_soar(agora, LIMITE_DO_SOM_MS);
        if deve != self.soando {
            self.soando = deve;
            if deve {
                // Sem som no computador, ficam a notificação e o aviso na tela.
                let _ = som::alarme();
            } else {
                som::parar();
            }
        }
        let fim_do_foco =
            |e: &Evento| matches!(e, Evento::FocoTerminou { .. } | Evento::PausaTerminou);
        if !deve && eventos.iter().any(fim_do_foco) {
            som::aviso();
        }
        (mudou, eventos)
    }

    fn visao(&self, agora: Agora) -> Value {
        let mut visao = self.motor.visao(agora);
        visao["naoGuardado"] = json!(!self.guardado);
        visao["ordem"] = json!(ORDEM.fetch_add(1, Ordering::Relaxed));
        visao
    }
}

/// Fecha a conta: o que estava tocando se cala.
fn fechar_aberto(aberto: Option<Aberto>) -> bool {
    if aberto.as_ref().is_some_and(|a| a.soando) {
        som::parar();
    }
    aberto.is_some()
}

/// De quem é o relógio pedido.
struct Conta<'a> {
    ambiente: AmbienteDesktop,
    consultoria_id: &'a str,
    usuario_id: &'a str,
}

impl Conta<'_> {
    fn hash(&self) -> Result<String, ErroDesktop> {
        hash_opaco_conta(self.ambiente, self.consultoria_id, self.usuario_id)
    }

    /// Outro arquivo e outra chave no cofre, para não sair com o banco principal.
    fn usuario_do_relogio(&self) -> String {
        format!("{}:relogio", self.usuario_id.trim())
    }
}

pub struct EstadoRelogio {
    aberto: Mutex<Option<Aberto>>,
    provedor: Arc<dyn ProvedorChaveBanco>,
}

impl Default for EstadoRelogio {
    fn default() -> Self {
        Self::novo()
    }
}

impl EstadoRelogio {
    pub fn novo() -> Self {
        Self::com_provedor(Arc::new(ProvedorChaveSistema))
    }

    fn com_provedor(provedor: Arc<dyn ProvedorChaveBanco>) -> Self {
        Self {
            aberto: Mutex::new(None),
            provedor,
        }
    }

    fn trancar(&self) -> Result<MutexGuard<'_, Option<Aberto>>, ErroDesktop> {
        self.aberto
            .lock()
            .map_err(|_| ErroDesktop::Interno("Falha ao acessar o relógio.".to_string()))
    }

    /// Abre o relógio da conta ou o passa do disco para a memória (e de volta) quando o computador compartilhado muda. Só com
    /// o banco principal dela aberto: pedido que chega depois do "Sair" não acorda os alarmes.
    fn abrir(
        &self,
        bancos: &Path,
        conta: &Conta<'_>,
        compartilhado: bool,
        principal: &EstadoBanco,
        agora: Agora,
    ) -> Result<(Value, Vec<Evento>), ErroDesktop> {
        let hash = conta.hash()?;
        let mut guarda = self.trancar()?;
        let da_conta = guarda.as_ref().is_some_and(|a| a.conta == hash);
        if !da_conta && !principal.conta_aberta(&hash) {
            return Err(ErroDesktop::NaoAutorizado(
                "Entre na conta para usar o relógio.".to_string(),
            ));
        }
        if let Some(aberto) = guarda
            .as_mut()
            .filter(|a| a.conta == hash && a.banco.computador_compartilhado() == compartilhado)
        {
            let (_, eventos) = aberto.andar(agora, false);
            return Ok((aberto.visao(agora), eventos));
        }
        let pasta = bancos.join(PASTA);
        let banco = BancoConta::abrir(
            &pasta,
            conta.ambiente,
            conta.consultoria_id,
            &conta.usuario_do_relogio(),
            compartilhado,
            self.provedor.as_ref(),
        )?;
        let anterior = guarda.take();
        let (motor, soando) =
            if let Some(Aberto { motor, soando, .. }) = anterior.filter(|_| da_conta) {
                // A conexão antiga já fechou aqui: o arquivo dela pode sair do disco.
                (motor, soando)
            } else {
                let motor = match banco.kv_ler(CHAVE)? {
                    Some(texto) => Motor::ler(&texto, agora)?,
                    None => Motor::novo(agora),
                };
                (motor, false)
            };
        let mut aberto = Aberto {
            conta: hash,
            banco,
            motor,
            guardado: false,
            soando,
        };
        let (_, eventos) = aberto.andar(agora, true);
        let visao = aberto.visao(agora);
        *guarda = Some(aberto);
        if compartilhado {
            self.apagar(bancos, conta)?;
            // Os das outras contas deste computador também; a chave que sobra no cofre não abre mais nada.
            remover_pasta(&pasta)?;
        }
        Ok((visao, eventos))
    }

    fn apagar(&self, bancos: &Path, conta: &Conta<'_>) -> Result<(), ErroDesktop> {
        limpar_banco_conta(
            &bancos.join(PASTA),
            conta.ambiente,
            conta.consultoria_id,
            &conta.usuario_do_relogio(),
            self.provedor.as_ref(),
        )
    }

    /// Fecha se for desta conta; com `apagar`, tira também do disco. Devolve se havia o que fechar.
    fn sair(&self, bancos: &Path, conta: &Conta<'_>, apagar: bool) -> Result<bool, ErroDesktop> {
        let hash = conta.hash()?;
        let mut guarda = self.trancar()?;
        let fechou = fechar_aberto(guarda.take_if(|a| a.conta == hash));
        if apagar {
            self.apagar(bancos, conta)?;
        }
        Ok(fechou)
    }

    fn agir(&self, acao: Acao, agora: Agora) -> Result<Passo, ErroDesktop> {
        let mut guarda = self.trancar()?;
        let aberto = guarda.as_mut().ok_or_else(|| {
            ErroDesktop::NaoAutorizado("Entre na conta para usar o relógio.".to_string())
        })?;
        // O que venceu antes do toque acontece antes dele, e é avisado mesmo que ele seja recusado.
        let (_, mut eventos) = aberto.andar(agora, false);
        let recusa = aberto.motor.agir(acao, agora).err();
        eventos.extend(aberto.andar(agora, true).1);
        Ok(Passo {
            visao: aberto.visao(agora),
            eventos,
            recusa,
        })
    }
}

struct Passo {
    visao: Value,
    eventos: Vec<Evento>,
    recusa: Option<ErroDesktop>,
}

fn remover_pasta(pasta: &Path) -> Result<(), ErroDesktop> {
    match fs::remove_dir_all(pasta) {
        Err(erro) if erro.kind() != std::io::ErrorKind::NotFound => Err(ErroDesktop::Interno(
            "Não foi possível apagar os alarmes deste computador.".to_string(),
        )),
        _ => Ok(()),
    }
}

/// Milissegundos de um relógio que não muda com a hora do sistema e conta a suspensão.
#[cfg(not(target_os = "macos"))]
fn continuo_ms() -> i64 {
    use std::sync::OnceLock;
    use std::time::Instant;
    // No Windows o `Instant` é o QueryPerformanceCounter, que inclui a suspensão e a hibernação.
    static INICIO: OnceLock<Instant> = OnceLock::new();
    i64::try_from(INICIO.get_or_init(Instant::now).elapsed().as_millis()).unwrap_or(i64::MAX)
}

/// No macOS o `Instant` para na suspensão; o CLOCK_MONOTONIC_RAW, não.
#[cfg(target_os = "macos")]
fn continuo_ms() -> i64 {
    unsafe extern "C" {
        fn clock_gettime_nsec_np(relogio: u32) -> u64;
    }
    const CLOCK_MONOTONIC_RAW: u32 = 4;
    (unsafe { clock_gettime_nsec_np(CLOCK_MONOTONIC_RAW) } / 1_000_000) as i64
}

fn agora() -> Agora {
    let utc = Utc::now();
    Agora {
        continuo_ms: continuo_ms(),
        utc_ms: utc.timestamp_millis(),
        local: utc.with_timezone(&Local).naive_local(),
    }
}

/// Título e corpo da notificação. Nada disto vai a log.
fn texto_do_evento(evento: &Evento, sem_nomes: bool) -> (String, String) {
    let escondido = |nome: &str| if sem_nomes { "" } else { nome }.to_string();
    let com_nome = |hora: &str, nome: &str| {
        let nome = escondido(nome);
        if nome.is_empty() {
            hora.to_string()
        } else {
            format!("{hora} · {nome}")
        }
    };
    match evento {
        Evento::Tocou { tipo, nome, hora } => match tipo {
            Tipo::Alarme => (
                com_nome(&format!("Alarme das {hora}"), nome),
                "Abra o Overtraining para parar ou adiar.".to_string(),
            ),
            Tipo::Temporizador => (
                com_rotulo("Temporizador", &escondido(nome)),
                "O tempo acabou. Abra o Overtraining para parar o som.".to_string(),
            ),
        },
        Evento::NaoTocou { tipo, nome, hora } => match tipo {
            Tipo::Alarme => (
                format!("Alarme das {hora} não tocou"),
                com_nome(
                    "O computador estava suspenso ou com o Overtraining fechado",
                    nome,
                ),
            ),
            Tipo::Temporizador => (
                com_rotulo("Temporizador não tocou", &escondido(nome)),
                format!(
                    "Ele terminou às {hora}, com o computador suspenso ou o Overtraining fechado."
                ),
            ),
        },
        Evento::FocoTerminou { minutos, avisos } => (
            "Sessão de foco concluída".to_string(),
            match avisos {
                0 => format!("{minutos} min de foco."),
                1 => format!("{minutos} min de foco. 1 aviso chegou nesse tempo."),
                n => format!("{minutos} min de foco. {n} avisos chegaram nesse tempo."),
            },
        ),
        Evento::PausaTerminou => (
            "A pausa acabou".to_string(),
            "Pronto para mais uma sessão?".to_string(),
        ),
    }
}

fn com_rotulo(rotulo: &str, nome: &str) -> String {
    if nome.is_empty() {
        rotulo.to_string()
    } else {
        format!("{rotulo}: {nome}")
    }
}

/// Direto na notificação, sem a deduplicação de 60 s de `sistema_notificar`: cada disparo é um aviso.
fn anunciar(app: &AppHandle, visao: &Value, eventos: &[Evento]) {
    let _ = app.emit(EVENTO_RELOGIO, visao);
    for evento in eventos {
        let (titulo, corpo) = texto_do_evento(evento, painel::nomes_escondidos(app));
        let com_som = !matches!(evento, Evento::NaoTocou { .. });
        let _ = mostrar_notificacao(
            app,
            &sanitizar_mensagem(&titulo),
            &sanitizar_mensagem(&corpo),
            com_som,
        );
    }
}

/// Um tique: devolve quanto esperar até o próximo.
fn tique(app: &AppHandle) -> Duration {
    let agora = agora();
    let passo = app
        .state::<EstadoRelogio>()
        .trancar()
        .ok()
        .and_then(|mut guarda| {
            let aberto = guarda.as_mut()?;
            let estava_guardado = aberto.guardado;
            let (mudou, eventos) = aberto.andar(agora, false);
            // Gravação que continua falhando não redesenha a tela a cada segundo.
            let mostrar = mudou && (estava_guardado || aberto.guardado || !eventos.is_empty());
            Some((
                aberto.motor.espera_ms(agora),
                mostrar.then(|| (aberto.visao(agora), eventos)),
            ))
        });
    let Some((espera, novidade)) = passo else {
        return Duration::from_secs(1);
    };
    if let Some((visao, eventos)) = novidade {
        anunciar(app, &visao, &eventos);
    }
    Duration::from_millis(u64::try_from(espera).unwrap_or(1000))
}

pub fn iniciar(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        loop {
            let espera = tique(&app);
            tokio::time::sleep(espera).await;
        }
    });
}

/// O banco principal fechou (sessão recusada, saída): os alarmes se calam e ficam guardados.
pub(crate) fn fechar(app: &AppHandle) {
    let fechou = app
        .state::<EstadoRelogio>()
        .trancar()
        .is_ok_and(|mut guarda| fechar_aberto(guarda.take()));
    if fechou {
        let _ = app.emit(EVENTO_RELOGIO, Value::Null);
    }
}

/// Outra conta entrando: a anterior se cala.
pub(crate) fn fechar_se_outra(app: &AppHandle, hash: &str) {
    let outra = app
        .state::<EstadoRelogio>()
        .trancar()
        .is_ok_and(|guarda| guarda.as_ref().is_some_and(|a| a.conta != hash));
    if outra {
        fechar(app);
    }
}

/// Fim da conta neste computador; com `apagar` (conta excluída, acesso retirado), os alarmes saem do disco.
pub(crate) fn sair(
    app: &AppHandle,
    consultoria_id: &str,
    usuario_id: &str,
    apagar: bool,
) -> Result<(), ErroDesktop> {
    let conta = Conta {
        ambiente: app.state::<ConfigDesktop>().ambiente,
        consultoria_id,
        usuario_id,
    };
    let fechou =
        app.state::<EstadoRelogio>()
            .sair(&resolver_diretorio_bancos(app)?, &conta, apagar)?;
    if fechou {
        let _ = app.emit(EVENTO_RELOGIO, Value::Null);
    }
    Ok(())
}

/// Aviso do Overtraining no meio do foco: `true` = ficou guardado para o fim.
pub(crate) fn guardar_aviso(app: &AppHandle, titulo: &str, corpo: &str) -> bool {
    let agora = agora();
    let visao = app
        .state::<EstadoRelogio>()
        .trancar()
        .ok()
        .and_then(|mut guarda| {
            let aberto = guarda.as_mut()?;
            if !aberto.motor.guardar_aviso(titulo, corpo, agora) {
                return None;
            }
            let (_, eventos) = aberto.andar(agora, true);
            Some((aberto.visao(agora), eventos))
        });
    if let Some((visao, eventos)) = &visao {
        anunciar(app, visao, eventos);
    }
    visao.is_some()
}

/// O retrato de agora, para o painel que acabou de abrir; nada com o relógio fechado.
pub(crate) fn visao_atual(app: &AppHandle) -> Option<Value> {
    let estado = app.try_state::<EstadoRelogio>()?;
    let guarda = estado.trancar().ok()?;
    guarda.as_ref().map(|aberto| aberto.visao(agora()))
}

#[tauri::command]
pub fn relogio_abrir(
    app: AppHandle,
    estado: State<'_, EstadoRelogio>,
    banco: State<'_, EstadoBanco>,
    config: State<'_, ConfigDesktop>,
    consultoria_id: String,
    usuario_id: String,
    computador_compartilhado: bool,
) -> Result<Value, ErroDesktop> {
    if let Some(sessao) = app.try_state::<EstadoSessao>() {
        validar_conta_com_sessao(&sessao.resumo_estado()?, &consultoria_id, &usuario_id)?;
    }
    let conta = Conta {
        ambiente: config.ambiente,
        consultoria_id: &consultoria_id,
        usuario_id: &usuario_id,
    };
    let (visao, eventos) = estado.abrir(
        &resolver_diretorio_bancos(&app)?,
        &conta,
        computador_compartilhado,
        &banco,
        agora(),
    )?;
    anunciar(&app, &visao, &eventos);
    Ok(visao)
}

#[tauri::command]
pub fn relogio_agir(
    app: AppHandle,
    janela: WebviewWindow,
    estado: State<'_, EstadoRelogio>,
    acao: Acao,
) -> Result<Value, ErroDesktop> {
    if janela.label() == LABEL_PAINEL && !acao.eh_do_foco() {
        return Err(ErroDesktop::NaoAutorizado(
            "O painel só cuida do foco.".to_string(),
        ));
    }
    let passo = estado.agir(acao, agora())?;
    anunciar(&app, &passo.visao, &passo.eventos);
    passo.recusa.map_or(Ok(passo.visao), Err)
}

/// O som é o do próprio Windows, tocado fora da notificação: a dela toca uma vez só, e some com "Não incomodar" ligado.
/// Declaração própria do winmm, sem crate nova.
#[cfg(windows)]
mod som {
    use std::ptr::null_mut;

    const SND_ASYNC: u32 = 0x0001;
    const SND_NODEFAULT: u32 = 0x0002;
    const SND_LOOP: u32 = 0x0008;
    const SND_ALIAS: u32 = 0x0001_0000;
    const SND_FILENAME: u32 = 0x0002_0000;

    #[link(name = "winmm")]
    unsafe extern "system" {
        fn PlaySoundW(som: *const u16, modulo: *mut std::ffi::c_void, opcoes: u32) -> i32;
    }

    fn tocar(nome: &str, opcoes: u32) -> bool {
        let nome: Vec<u16> = nome.encode_utf16().chain([0]).collect();
        unsafe {
            PlaySoundW(
                nome.as_ptr(),
                null_mut(),
                opcoes | SND_ASYNC | SND_NODEFAULT,
            ) != 0
        }
    }

    /// O som de alarme escolhido no Windows; com o esquema "Sem sons", o arquivo padrão dele.
    pub fn alarme() -> bool {
        let arquivo = std::env::var("SystemRoot").unwrap_or_else(|_| "C:\\Windows".to_string())
            + "\\Media\\Alarm01.wav";
        tocar("Notification.Looping.Alarm", SND_ALIAS | SND_LOOP)
            || tocar(&arquivo, SND_FILENAME | SND_LOOP)
    }

    /// Fim do foco e da pausa: um toque curto.
    pub fn aviso() {
        tocar("Notification.Default", SND_ALIAS);
    }

    pub fn parar() {
        unsafe {
            PlaySoundW(std::ptr::null(), null_mut(), 0);
        }
    }

    #[cfg(test)]
    mod tests {
        /// Depende da placa de som e do Windows da máquina: rodar à mão (`--ignored`). Cala na mesma hora.
        #[test]
        #[ignore = "toca um instante na máquina"]
        fn o_windows_aceita_o_som_de_alarme() {
            let tocou = super::alarme();
            super::parar();
            assert!(tocou);
        }
    }
}

/// shortcut: fora do Windows o som é só o da notificação, uma vez; trocar por um som contínuo quando houver Mac para testar.
#[cfg(not(windows))]
mod som {
    pub fn alarme() -> bool {
        false
    }
    pub fn aviso() {}
    pub fn parar() {}
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::banco::tests::{ProvedorChaveMemoria, diretorio_temporario_teste};
    use std::path::PathBuf;

    const AMBIENTE: AmbienteDesktop = AmbienteDesktop::Dev;

    struct Mundo {
        bancos: PathBuf,
        principal: EstadoBanco,
        relogio: EstadoRelogio,
        agora: Agora,
    }

    fn conta(usuario_id: &str) -> Conta<'_> {
        Conta {
            ambiente: AMBIENTE,
            consultoria_id: "consultoria-1",
            usuario_id,
        }
    }

    impl Mundo {
        fn novo(nome: &str) -> Self {
            let provedor = Arc::new(ProvedorChaveMemoria::default());
            Self {
                bancos: diretorio_temporario_teste(nome),
                principal: EstadoBanco::com_provedor(provedor.clone()),
                relogio: EstadoRelogio::com_provedor(provedor),
                agora: agora(),
            }
        }

        fn entrar(&self, usuario: &str, compartilhado: bool) -> Result<Value, ErroDesktop> {
            self.principal.abrir_conta(
                &self.bancos,
                AMBIENTE,
                "consultoria-1",
                usuario,
                compartilhado,
            )?;
            self.abrir(usuario, compartilhado)
        }

        fn abrir(&self, usuario: &str, compartilhado: bool) -> Result<Value, ErroDesktop> {
            self.relogio
                .abrir(
                    &self.bancos,
                    &conta(usuario),
                    compartilhado,
                    &self.principal,
                    self.agora,
                )
                .map(|(visao, _)| visao)
        }

        /// O "Sair": o principal sai do disco; o relógio só com `apagar`.
        fn sair(&self, usuario: &str, apagar: bool) {
            self.principal
                .apagar_conta(&self.bancos, AMBIENTE, "consultoria-1", usuario)
                .unwrap();
            self.relogio
                .sair(&self.bancos, &conta(usuario), apagar)
                .unwrap();
        }

        fn criar_alarme(&self) {
            let acao = json!({ "tipo": "ALARME_SALVAR", "id": null, "nome": "Fictício", "hora": "07:00", "dias": ["MONDAY"] });
            self.relogio
                .agir(serde_json::from_value(acao).unwrap(), self.agora)
                .unwrap();
        }

        fn arquivos_do_relogio(&self) -> usize {
            fs::read_dir(self.bancos.join(PASTA)).map_or(0, |pasta| {
                pasta
                    .flatten()
                    .filter(|a| a.path().extension().is_some_and(|e| e == "sqlite3"))
                    .count()
            })
        }
    }

    fn alarmes(visao: &Value) -> usize {
        visao["alarmes"].as_array().unwrap().len()
    }

    #[test]
    fn depois_do_sair_os_alarmes_voltam_so_para_a_mesma_conta() {
        let m = Mundo::novo("relogio_sair");
        m.entrar("usuario-1", false).unwrap();
        m.criar_alarme();
        m.sair("usuario-1", false);
        assert!(
            m.relogio.trancar().unwrap().is_none(),
            "não toca depois do Sair"
        );
        assert!(
            m.abrir("usuario-1", false).is_err(),
            "pedido atrasado de outra janela não acorda os alarmes"
        );

        assert_eq!(alarmes(&m.entrar("usuario-2", false).unwrap()), 0);
        m.sair("usuario-2", false);
        assert_eq!(alarmes(&m.entrar("usuario-1", false).unwrap()), 1);
        let _ = fs::remove_dir_all(&m.bancos);
    }

    #[test]
    fn conta_excluida_ou_acesso_retirado_apaga_os_alarmes() {
        let m = Mundo::novo("relogio_apagar");
        m.entrar("usuario-1", false).unwrap();
        m.criar_alarme();
        m.sair("usuario-1", true);
        assert_eq!(m.arquivos_do_relogio(), 0);
        assert_eq!(alarmes(&m.entrar("usuario-1", false).unwrap()), 0);
        let _ = fs::remove_dir_all(&m.bancos);
    }

    #[test]
    fn computador_compartilhado_nao_deixa_nada_no_disco() {
        let m = Mundo::novo("relogio_compartilhado");
        m.entrar("usuario-2", false).unwrap();
        m.criar_alarme();
        m.sair("usuario-2", false);
        m.entrar("usuario-1", false).unwrap();
        m.criar_alarme();
        assert_eq!(m.arquivos_do_relogio(), 2);

        // Ligado no meio do uso: a pessoa segue com os alarmes, e o disco fica limpo.
        assert_eq!(alarmes(&m.abrir("usuario-1", true).unwrap()), 1);
        assert_eq!(m.arquivos_do_relogio(), 0);
        // Desligado de volta, eles voltam ao disco.
        assert_eq!(alarmes(&m.abrir("usuario-1", false).unwrap()), 1);
        assert_eq!(m.arquivos_do_relogio(), 1);

        m.abrir("usuario-1", true).unwrap();
        m.sair("usuario-1", false);
        assert_eq!(alarmes(&m.entrar("usuario-1", true).unwrap()), 0);
        let _ = fs::remove_dir_all(&m.bancos);
    }

    #[test]
    fn o_arquivo_do_relogio_nao_tem_texto_legivel() {
        let m = Mundo::novo("relogio_cifrado");
        m.entrar("usuario-1", false).unwrap();
        m.criar_alarme();
        m.sair("usuario-1", false);
        let arquivo = fs::read_dir(m.bancos.join(PASTA))
            .unwrap()
            .flatten()
            .find(|a| a.path().extension().is_some_and(|e| e == "sqlite3"))
            .unwrap();
        let bytes = fs::read(arquivo.path()).unwrap();
        assert!(!bytes.windows(8).any(|j| j == &"Fictício".as_bytes()[..8]));
        let _ = fs::remove_dir_all(&m.bancos);
    }

    #[test]
    fn alarme_perdido_diz_a_hora_e_nao_promete_som() {
        let (titulo, _) = texto_do_evento(
            &Evento::NaoTocou {
                tipo: Tipo::Alarme,
                nome: String::new(),
                hora: "07:00".into(),
            },
            false,
        );
        assert_eq!(titulo, "Alarme das 07:00 não tocou");
    }

    #[test]
    fn com_nomes_escondidos_a_notificacao_nao_leva_o_nome() {
        for tipo in [Tipo::Alarme, Tipo::Temporizador] {
            for evento in [
                Evento::Tocou {
                    tipo,
                    nome: "Ligar para Fulano".into(),
                    hora: "07:00".into(),
                },
                Evento::NaoTocou {
                    tipo,
                    nome: "Ligar para Fulano".into(),
                    hora: "07:00".into(),
                },
            ] {
                let (titulo, corpo) = texto_do_evento(&evento, true);
                assert!(!format!("{titulo} {corpo}").contains("Fulano"), "{titulo}");
                let (titulo, corpo) = texto_do_evento(&evento, false);
                assert!(format!("{titulo} {corpo}").contains("Fulano"), "{titulo}");
            }
        }
    }
}
