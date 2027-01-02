use std::collections::HashMap;
use std::future::Future;
use std::pin::Pin;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex as StdMutex, RwLock};
use std::time::Duration;

use base64::Engine;
use base64::engine::general_purpose::STANDARD as BASE64_PADRAO;
use reqwest::header::{
    ACCEPT, AUTHORIZATION, CACHE_CONTROL, CONTENT_TYPE, DATE, HeaderName, HeaderValue,
};
use reqwest::multipart::{Form, Part};
use reqwest::redirect::Policy;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::sync::{Mutex as AsyncMutex, MutexGuard};
use url::Url;

use crate::config::{AmbienteDesktop, ConfigDesktop, validar_url_api};
use crate::erro::ErroDesktop;

/// Evento emitido para todas as janelas quando o estado da sessão muda.
pub const EVENTO_SESSAO_ALTERADA: &str = "desktop://sessao-alterada";

const CABECALHO_CLIENTE_NOME: &str = "x-treinos-cliente";
const CABECALHO_CLIENTE_VALOR: &str = "nativo";
const CABECALHO_IDEMPOTENCIA_NOME: &str = "idempotency-key";
const LIMITE_CHAVE_IDEMPOTENCIA: usize = 128;
const CONTA_COFRE_ATIVA: &str = "sessao_ativa";
const TIMEOUT_PADRAO_MS: u64 = 15_000;
const TIMEOUT_MAXIMO_MS: u64 = 180_000;
const TIMEOUT_LOGOUT_MS: u64 = 4_000;
/// A API confirmou que o usuário foi desativado ou excluído: só aí o banco local sai junto com a sessão.
const CODIGO_ACESSO_RETIRADO: &str = "ACESSO_RETIRADO";
const MENSAGEM_SEM_CONEXAO: &str = "Sem conexão com o servidor. Tente novamente.";

/// Códigos de erro de negócio que nunca disparam renovação automática em 401.
const CODIGOS_SEM_RENOVACAO: [&str; 5] = [
    "CONFLITO_EDICAO",
    "PLANO_INVALIDO",
    "CONFIRMAR_AVISOS",
    "MFA_CODIGO_INVALIDO",
    "MFA_SENHA_INVALIDA",
];

/// Tipo de alteração de sessão propagada entre janelas.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TipoEventoSessao {
    Encerrada,
    Renovada,
    Autenticada,
}

/// Payload do evento `desktop://sessao-alterada`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EventoSessaoAlterada {
    pub tipo: TipoEventoSessao,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub motivo: Option<String>,
}

/// Métodos HTTP permitidos para a API do Overtraining.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum MetodoHttp {
    Get,
    Post,
    Put,
    Patch,
    Delete,
}

impl MetodoHttp {
    pub fn de_str(valor: &str) -> Result<Self, ErroDesktop> {
        match valor.trim().to_ascii_uppercase().as_str() {
            "GET" => Ok(Self::Get),
            "POST" => Ok(Self::Post),
            "PUT" => Ok(Self::Put),
            "PATCH" => Ok(Self::Patch),
            "DELETE" => Ok(Self::Delete),
            _ => Err(ErroDesktop::ConfiguracaoInvalida(
                "Método HTTP não permitido para requisições da API.".to_string(),
            )),
        }
    }

    fn para_reqwest(self) -> reqwest::Method {
        match self {
            Self::Get => reqwest::Method::GET,
            Self::Post => reqwest::Method::POST,
            Self::Put => reqwest::Method::PUT,
            Self::Patch => reqwest::Method::PATCH,
            Self::Delete => reqwest::Method::DELETE,
        }
    }
}

/// Nome do serviço no cofre nativo do sistema operacional, isolado por ambiente.
pub fn nome_servico_cofre(ambiente: AmbienteDesktop) -> &'static str {
    match ambiente {
        AmbienteDesktop::Producao => "app.overtraining.desktop.producao",
        AmbienteDesktop::Piloto => "app.overtraining.desktop.piloto",
        AmbienteDesktop::Dev => "app.overtraining.desktop.dev",
    }
}

/// Contrato abstrato do cofre de credenciais para permitir testes unitários isolados sem tocar no SO.
pub trait CofreCredenciais: Send + Sync {
    fn salvar(&self, servico: &str, conta: &str, segredo: &str) -> Result<(), ErroDesktop>;
    fn ler(&self, servico: &str, conta: &str) -> Result<Option<String>, ErroDesktop>;
    fn apagar(&self, servico: &str, conta: &str) -> Result<(), ErroDesktop>;
}

/// Implementação real apoiada no cofre nativo (Windows Credential Manager / macOS Keychain).
#[derive(Debug, Default)]
pub struct CofreSistema;

impl CofreCredenciais for CofreSistema {
    fn salvar(&self, servico: &str, conta: &str, segredo: &str) -> Result<(), ErroDesktop> {
        let entrada = keyring::Entry::new(servico, conta).map_err(|_| {
            ErroDesktop::Interno(
                "Não foi possível acessar o cofre de credenciais do sistema.".to_string(),
            )
        })?;
        entrada.set_password(segredo).map_err(|_| {
            ErroDesktop::Interno(
                "Não foi possível salvar a credencial no cofre do sistema.".to_string(),
            )
        })
    }

    fn ler(&self, servico: &str, conta: &str) -> Result<Option<String>, ErroDesktop> {
        let entrada = keyring::Entry::new(servico, conta).map_err(|_| {
            ErroDesktop::Interno(
                "Não foi possível acessar o cofre de credenciais do sistema.".to_string(),
            )
        })?;
        match entrada.get_password() {
            Ok(segredo) => Ok(Some(segredo)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(_) => Err(ErroDesktop::Interno(
                "Não foi possível ler a credencial no cofre do sistema.".to_string(),
            )),
        }
    }

    fn apagar(&self, servico: &str, conta: &str) -> Result<(), ErroDesktop> {
        let entrada = keyring::Entry::new(servico, conta).map_err(|_| {
            ErroDesktop::Interno(
                "Não foi possível acessar o cofre de credenciais do sistema.".to_string(),
            )
        })?;
        match entrada.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(_) => Err(ErroDesktop::Interno(
                "Não foi possível remover a credencial do cofre do sistema.".to_string(),
            )),
        }
    }
}

/// Implementação em memória para testes unitários determinísticos.
#[derive(Debug, Default)]
pub struct CofreEmMemoria {
    itens: StdMutex<HashMap<(String, String), String>>,
}

impl CofreEmMemoria {
    pub fn novo() -> Self {
        Self::default()
    }

    pub fn quantidade(&self) -> usize {
        self.itens.lock().map(|g| g.len()).unwrap_or(0)
    }
}

impl CofreCredenciais for CofreEmMemoria {
    fn salvar(&self, servico: &str, conta: &str, segredo: &str) -> Result<(), ErroDesktop> {
        let mut guarda = self.itens.lock().map_err(|_| {
            ErroDesktop::Interno("Falha interna ao gravar no cofre em memória.".to_string())
        })?;
        guarda.insert(
            (servico.to_string(), conta.to_string()),
            segredo.to_string(),
        );
        Ok(())
    }

    fn ler(&self, servico: &str, conta: &str) -> Result<Option<String>, ErroDesktop> {
        let guarda = self.itens.lock().map_err(|_| {
            ErroDesktop::Interno("Falha interna ao ler do cofre em memória.".to_string())
        })?;
        Ok(guarda
            .get(&(servico.to_string(), conta.to_string()))
            .cloned())
    }

    fn apagar(&self, servico: &str, conta: &str) -> Result<(), ErroDesktop> {
        let mut guarda = self.itens.lock().map_err(|_| {
            ErroDesktop::Interno("Falha interna ao apagar do cofre em memória.".to_string())
        })?;
        guarda.remove(&(servico.to_string(), conta.to_string()));
        Ok(())
    }
}

/// Parte de um envio multipart/form-data vindo da WebView.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ParteMultipart {
    pub nome: String,
    #[serde(default)]
    pub valor_texto: Option<String>,
    #[serde(default)]
    pub arquivo_base64: Option<String>,
    #[serde(default)]
    pub nome_arquivo: Option<String>,
    #[serde(default)]
    pub tipo_conteudo: Option<String>,
}

/// Corpo interno enviado pelo transporte HTTP.
#[derive(Debug, Clone)]
pub enum CorpoHttpInterno {
    Vazio,
    Json(Value),
    Bytes {
        dados: Vec<u8>,
        tipo_conteudo: Option<String>,
    },
    Multipart(Vec<ParteMultipart>),
}

/// Requisição HTTP validada e pronta para envio pelo transporte.
#[derive(Debug, Clone)]
pub struct RequisicaoHttpInterna {
    pub metodo: MetodoHttp,
    pub url: String,
    pub autorizacao: Option<String>,
    pub aceita: Option<String>,
    pub chave_idempotencia: Option<String>,
    /// Vai em `X-Dono-Do-Envio`; a API só o usa para recusar o envio de outra conta.
    pub dono_do_envio: Option<String>,
    pub sem_cache: bool,
    pub corpo: CorpoHttpInterno,
    pub timeout_ms: u64,
}

/// Resposta bruta do transporte HTTP.
#[derive(Debug, Clone)]
pub struct RespostaHttpInterna {
    pub status: u16,
    pub content_type: Option<String>,
    /// Cabeçalho `Date`: a hora do servidor.
    pub data: Option<String>,
    pub corpo: Vec<u8>,
}

/// Falha de transporte (rede, timeout ou bloqueio de redirecionamento).
#[derive(Debug, Clone)]
pub enum ErroTransporte {
    SemConexao(String),
    Interno(String),
}

pub type FuturoTransporte<'a> =
    Pin<Box<dyn Future<Output = Result<RespostaHttpInterna, ErroTransporte>> + Send + 'a>>;

/// Abstração de transporte HTTP para permitir mocks determinísticos em testes unitários.
pub trait TransporteHttp: Send + Sync {
    fn enviar<'a>(&'a self, requisicao: RequisicaoHttpInterna) -> FuturoTransporte<'a>;
}

/// Transporte real baseado em `reqwest` com TLS rustls e redirecionamentos desabilitados.
pub struct TransporteReqwest {
    cliente: reqwest::Client,
}

impl TransporteReqwest {
    pub fn novo() -> Result<Self, ErroDesktop> {
        let cliente = reqwest::Client::builder()
            .user_agent(concat!("OvertrainingDesktop/", env!("CARGO_PKG_VERSION")))
            .redirect(Policy::none())
            .use_rustls_tls()
            .timeout(Duration::from_millis(TIMEOUT_PADRAO_MS))
            .build()
            .map_err(|_| {
                ErroDesktop::Interno(
                    "Não foi possível inicializar o cliente HTTP seguro.".to_string(),
                )
            })?;
        Ok(Self { cliente })
    }
}

impl TransporteHttp for TransporteReqwest {
    fn enviar<'a>(&'a self, requisicao: RequisicaoHttpInterna) -> FuturoTransporte<'a> {
        Box::pin(async move {
            let mut builder = self
                .cliente
                .request(requisicao.metodo.para_reqwest(), &requisicao.url)
                .timeout(Duration::from_millis(requisicao.timeout_ms))
                .header(
                    HeaderName::from_static(CABECALHO_CLIENTE_NOME),
                    HeaderValue::from_static(CABECALHO_CLIENTE_VALOR),
                );

            if let Some(aceita) = requisicao.aceita {
                let valor = HeaderValue::from_str(&aceita).map_err(|_| {
                    ErroTransporte::Interno("Cabeçalho Accept inválido.".to_string())
                })?;
                builder = builder.header(ACCEPT, valor);
            }

            if let Some(chave_idempotencia) = requisicao.chave_idempotencia {
                let valor = HeaderValue::from_str(&chave_idempotencia).map_err(|_| {
                    ErroTransporte::Interno("Cabeçalho Idempotency-Key inválido.".to_string())
                })?;
                builder =
                    builder.header(HeaderName::from_static(CABECALHO_IDEMPOTENCIA_NOME), valor);
            }

            if let Some(dono) = requisicao.dono_do_envio {
                let valor = HeaderValue::from_str(&dono).map_err(|_| {
                    ErroTransporte::Interno("Cabeçalho X-Dono-Do-Envio inválido.".to_string())
                })?;
                builder = builder.header(HeaderName::from_static("x-dono-do-envio"), valor);
            }

            if requisicao.sem_cache {
                builder = builder.header(CACHE_CONTROL, HeaderValue::from_static("no-store"));
            }

            if let Some(token) = requisicao.autorizacao {
                let valor = HeaderValue::from_str(&format!("Bearer {token}")).map_err(|_| {
                    ErroTransporte::Interno("Cabeçalho de autorização inválido.".to_string())
                })?;
                builder = builder.header(AUTHORIZATION, valor);
            }

            builder = match requisicao.corpo {
                CorpoHttpInterno::Vazio => builder,
                CorpoHttpInterno::Json(valor) => builder.json(&valor),
                CorpoHttpInterno::Bytes {
                    dados,
                    tipo_conteudo,
                } => {
                    if let Some(tipo) = tipo_conteudo {
                        let valor = HeaderValue::from_str(&tipo).map_err(|_| {
                            ErroTransporte::Interno("Cabeçalho Content-Type inválido.".to_string())
                        })?;
                        builder = builder.header(CONTENT_TYPE, valor);
                    }
                    builder.body(dados)
                }
                CorpoHttpInterno::Multipart(partes) => {
                    let mut form = Form::new();
                    for parte in partes {
                        if let Some(texto) = parte.valor_texto {
                            form = form.text(parte.nome, texto);
                        } else if let Some(b64) = parte.arquivo_base64 {
                            let bytes = BASE64_PADRAO.decode(b64.as_bytes()).map_err(|_| {
                                ErroTransporte::Interno(
                                    "Arquivo codificado em base64 inválido.".to_string(),
                                )
                            })?;
                            let mut item = Part::bytes(bytes);
                            if let Some(nome_arq) = parte.nome_arquivo {
                                item = item.file_name(nome_arq);
                            }
                            if let Some(mime) = parte.tipo_conteudo {
                                item = item.mime_str(&mime).map_err(|_| {
                                    ErroTransporte::Interno(
                                        "Tipo MIME inválido no envio de arquivo.".to_string(),
                                    )
                                })?;
                            }
                            form = form.part(parte.nome, item);
                        }
                    }
                    builder.multipart(form)
                }
            };

            let resposta = builder.send().await.map_err(|_| {
                ErroTransporte::SemConexao(
                    "Sem conexão com o servidor. Tente novamente.".to_string(),
                )
            })?;

            let status = resposta.status().as_u16();
            let content_type = resposta
                .headers()
                .get(CONTENT_TYPE)
                .and_then(|v| v.to_str().ok())
                .map(str::to_string);
            let data = resposta
                .headers()
                .get(DATE)
                .and_then(|v| v.to_str().ok())
                .map(str::to_string);
            let corpo = resposta
                .bytes()
                .await
                .map_err(|_| {
                    ErroTransporte::SemConexao(
                        "A conexão foi interrompida ao ler a resposta do servidor.".to_string(),
                    )
                })?
                .to_vec();

            Ok(RespostaHttpInterna {
                status,
                content_type,
                data,
                corpo,
            })
        })
    }
}

/// Entrada do comando `sessao_requisicao_api`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EntradaRequisicaoApi {
    pub caminho: String,
    #[serde(default = "metodo_padrao_get")]
    pub metodo: String,
    #[serde(default)]
    pub corpo_json: Option<Value>,
    #[serde(default)]
    pub corpo_texto: Option<String>,
    #[serde(default)]
    pub corpo_base64: Option<String>,
    #[serde(default)]
    pub corpo_multipart: Option<Vec<ParteMultipart>>,
    #[serde(default)]
    pub tipo_conteudo: Option<String>,
    #[serde(default)]
    pub aceita: Option<String>,
    #[serde(default)]
    pub sem_renovar: bool,
    #[serde(default)]
    pub binario: bool,
    #[serde(default)]
    pub sem_cache: bool,
    #[serde(default)]
    pub limite_ms: Option<u64>,
    #[serde(default)]
    pub usuario_esperado: Option<String>,
    #[serde(default)]
    pub dono_do_envio: Option<String>,
    #[serde(default, alias = "chave_idempotencia")]
    pub chave_idempotencia: Option<String>,
}

fn metodo_padrao_get() -> String {
    "GET".to_string()
}

/// Resposta estruturada devolvida à WebView pelo comando `sessao_requisicao_api`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RespostaApiDesktop {
    pub status: u16,
    pub ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub content_type: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub corpo_json: Option<Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub corpo_texto: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub corpo_base64: Option<String>,
    pub sessao_encerrada: bool,
    pub troca_de_usuario: bool,
    pub acesso_retirado: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub erro_rede_codigo: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub erro_rede_mensagem: Option<String>,
    /// Hora do servidor (cabeçalho `Date`); confirma o relógio do computador antes de apagar cópia sem uso.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub data_servidor: Option<String>,
}

/// Resposta do comando `sessao_estado` (sem nunca expor tokens).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResumoEstadoSessao {
    pub autenticado: bool,
    pub ambiente: AmbienteDesktop,
    pub usuario_id: Option<String>,
    pub consultoria_id: Option<String>,
    pub tem_refresh_no_cofre: bool,
}

/// Entrada do comando `sessao_definir_tokens`.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EntradaDefinirTokens {
    pub access_token: String,
    #[serde(default)]
    pub refresh_token: Option<String>,
    #[serde(default)]
    pub usuario_id: Option<String>,
    #[serde(default)]
    pub consultoria_id: Option<String>,
}

/// Entrada opcional do comando `sessao_encerrar`.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EntradaEncerrarSessao {
    #[serde(default)]
    pub motivo: Option<String>,
    #[serde(default)]
    pub revogar_remoto: Option<bool>,
}

/// Resultado do comando `sessao_renovar`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "situacao", rename_all = "snake_case")]
pub enum RespostaRenovacaoDesktop {
    Renovada {
        sessao: Value,
    },
    Encerrada {
        #[serde(rename = "acessoRetirado")]
        acesso_retirado: bool,
    },
    TrocaDeUsuario,
    SemConexao {
        codigo: String,
        mensagem: String,
    },
}

#[derive(Debug, Clone, Default)]
struct MetadadosSessao {
    usuario_id: Option<String>,
    consultoria_id: Option<String>,
    ultimo_login_sanitizado: Option<Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RegistroCofre {
    refresh_token: String,
    #[serde(default)]
    usuario_id: Option<String>,
    #[serde(default)]
    consultoria_id: Option<String>,
}

#[derive(Debug, Clone)]
struct TokensCapturados {
    access_token: String,
    refresh_token: Option<String>,
    usuario_id: Option<String>,
    consultoria_id: Option<String>,
}

#[derive(Debug, Clone)]
enum DesfechoRenovacaoInterna {
    Renovada {
        sessao_sanitizada: Option<Value>,
        evento: Option<EventoSessaoAlterada>,
    },
    Encerrada {
        evento: Option<EventoSessaoAlterada>,
    },
    TrocaDeUsuario {
        evento: Option<EventoSessaoAlterada>,
    },
    SemConexao {
        codigo: String,
        mensagem: String,
    },
}

/// Estado seguro da sessão gerenciado pelo processo Rust do Tauri.
/// - Access token reside apenas em memória (`RwLock<Option<String>>`).
/// - Refresh token reside exclusivamente no cofre do SO (`CofreCredenciais`).
/// - Renovação concorrente é serializada via `AsyncMutex` + geração atômica (`AtomicU64`).
pub struct EstadoSessao {
    ambiente: AmbienteDesktop,
    api_url: RwLock<String>,
    access_token: RwLock<Option<String>>,
    metadados: RwLock<MetadadosSessao>,
    geracao: AtomicU64,
    /// A última recusa da renovação foi [`CODIGO_ACESSO_RETIRADO`]; vale até a próxima sessão.
    acesso_retirado: AtomicBool,
    trava_renovacao: AsyncMutex<()>,
    cofre: Arc<dyn CofreCredenciais>,
    /// Refresh que o servidor já trocou e o cofre recusou gravar: vale sobre o do cofre, que ficou com o já usado.
    registro_pendente: RwLock<Option<RegistroCofre>>,
    transporte: Arc<dyn TransporteHttp>,
}

impl EstadoSessao {
    /// Cria o estado de sessão para produção/execução real com `CofreSistema` e `TransporteReqwest`.
    pub fn novo(config: &ConfigDesktop) -> Result<Self, ErroDesktop> {
        let transporte = Arc::new(TransporteReqwest::novo()?);
        let cofre = Arc::new(CofreSistema);
        Ok(Self::com_dependencias(config, cofre, transporte))
    }

    /// Construtor com injeção de dependências para testes unitários isolados.
    pub fn com_dependencias(
        config: &ConfigDesktop,
        cofre: Arc<dyn CofreCredenciais>,
        transporte: Arc<dyn TransporteHttp>,
    ) -> Self {
        let mut metadados_iniciais = MetadadosSessao::default();
        if let Ok(Some(registro)) = ler_registro_cofre(cofre.as_ref(), config.ambiente) {
            metadados_iniciais.usuario_id = registro.usuario_id;
            metadados_iniciais.consultoria_id = registro.consultoria_id;
        }
        Self {
            ambiente: config.ambiente,
            api_url: RwLock::new(config.url_api.clone()),
            access_token: RwLock::new(None),
            metadados: RwLock::new(metadados_iniciais),
            geracao: AtomicU64::new(0),
            acesso_retirado: AtomicBool::new(false),
            trava_renovacao: AsyncMutex::new(()),
            cofre,
            registro_pendente: RwLock::new(None),
            transporte,
        }
    }

    pub fn api_url_atual(&self) -> String {
        self.api_url.read().map(|g| g.clone()).unwrap_or_default()
    }

    /// Impede renovação e logout enquanto a guarda viver; `None` se uma em andamento não terminar no prazo.
    pub async fn segurar_renovacao(&self, prazo: Duration) -> Option<MutexGuard<'_, ()>> {
        tokio::time::timeout(prazo, self.trava_renovacao.lock())
            .await
            .ok()
    }

    pub fn geracao_atual(&self) -> u64 {
        self.geracao.load(Ordering::Acquire)
    }

    pub fn resumo_estado(&self) -> Result<ResumoEstadoSessao, ErroDesktop> {
        let tem_access = self
            .access_token
            .read()
            .map(|g| g.is_some())
            .unwrap_or(false);
        let metadados = self.metadados.read().map(|g| g.clone()).unwrap_or_default();
        let tem_refresh_no_cofre = self.registro_atual()?.is_some();

        Ok(ResumoEstadoSessao {
            autenticado: tem_access,
            ambiente: self.ambiente,
            usuario_id: metadados.usuario_id,
            consultoria_id: metadados.consultoria_id,
            tem_refresh_no_cofre,
        })
    }

    pub fn configurar_api_url(&self, nova_url: &str) -> Result<String, ErroDesktop> {
        if !self.ambiente.eh_dev() {
            return Err(ErroDesktop::NaoAutorizado(
                "Alterar a URL da API só é permitido em ambiente de desenvolvimento.".to_string(),
            ));
        }
        let validada = validar_url_api(nova_url, self.ambiente)?;
        let normalizada = validada.as_str().trim_end_matches('/').to_string();
        let mut guarda = self.api_url.write().map_err(|_| {
            ErroDesktop::Interno("Falha interna ao atualizar o endereço da API.".to_string())
        })?;
        *guarda = normalizada.clone();
        Ok(normalizada)
    }

    pub fn definir_tokens(
        &self,
        entrada: EntradaDefinirTokens,
    ) -> Result<(ResumoEstadoSessao, EventoSessaoAlterada), ErroDesktop> {
        let access = entrada.access_token.trim().to_string();
        if access.is_empty() {
            return Err(ErroDesktop::ConfiguracaoInvalida(
                "Access token vazio não pode ser armazenado.".to_string(),
            ));
        }

        if let Some(refresh) = entrada
            .refresh_token
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            self.gravar_registro(&RegistroCofre {
                refresh_token: refresh.to_string(),
                usuario_id: entrada.usuario_id.clone(),
                consultoria_id: entrada.consultoria_id.clone(),
            })?;
        }

        if let Ok(mut guarda_token) = self.access_token.write() {
            *guarda_token = Some(access);
        }
        if let Ok(mut guarda_meta) = self.metadados.write() {
            if entrada.usuario_id.is_some() {
                guarda_meta.usuario_id = entrada.usuario_id;
            }
            if entrada.consultoria_id.is_some() {
                guarda_meta.consultoria_id = entrada.consultoria_id;
            }
            guarda_meta.ultimo_login_sanitizado = None;
        }
        self.acesso_retirado.store(false, Ordering::Release);
        self.geracao.fetch_add(1, Ordering::AcqRel);

        let resumo = self.resumo_estado()?;
        let evento = EventoSessaoAlterada {
            tipo: TipoEventoSessao::Autenticada,
            motivo: None,
        };
        Ok((resumo, evento))
    }

    pub async fn encerrar_sessao(
        &self,
        motivo: Option<String>,
        revogar_remoto: bool,
    ) -> Result<Option<EventoSessaoAlterada>, ErroDesktop> {
        let _trava = self.trava_renovacao.lock().await;
        // Cofre que falha não impede a saída: limpa a memória, avisa o servidor e só então devolve o erro.
        let (registro_anterior, leitura) = match self.registro_atual() {
            Ok(registro) => (registro, Ok(())),
            Err(erro) => (None, Err(erro)),
        };
        let token_anterior = self.access_token.read().ok().and_then(|g| g.clone());

        let tinha_sessao = registro_anterior.is_some() || token_anterior.is_some();

        // Limpa memória e cofre imediatamente e avança a geração para invalidar requisições em voo.
        let limpeza = self.limpar_estado_interno();
        self.geracao.fetch_add(1, Ordering::AcqRel);

        if revogar_remoto && tinha_sessao {
            let url_base = self.api_url_atual();
            if let Ok(url_logout) = validar_caminho_api(&url_base, "/auth/logout") {
                let corpo = match registro_anterior {
                    Some(reg) => {
                        CorpoHttpInterno::Json(json!({ "refreshToken": reg.refresh_token }))
                    }
                    None => CorpoHttpInterno::Vazio,
                };
                let _ = self
                    .transporte
                    .enviar(RequisicaoHttpInterna {
                        metodo: MetodoHttp::Post,
                        url: url_logout.to_string(),
                        autorizacao: token_anterior,
                        aceita: Some("application/json".to_string()),
                        chave_idempotencia: None,
                        dono_do_envio: None,
                        sem_cache: true,
                        corpo,
                        timeout_ms: TIMEOUT_LOGOUT_MS,
                    })
                    .await;
            }
        }

        leitura.and(limpeza)?;

        if tinha_sessao || motivo.is_some() {
            Ok(Some(EventoSessaoAlterada {
                tipo: TipoEventoSessao::Encerrada,
                motivo,
            }))
        } else {
            Ok(None)
        }
    }

    /// Executa uma requisição validada para a API com single-flight refresh em 401.
    pub async fn executar_requisicao(
        &self,
        entrada: EntradaRequisicaoApi,
    ) -> Result<(RespostaApiDesktop, Option<EventoSessaoAlterada>), ErroDesktop> {
        let metodo = MetodoHttp::de_str(&entrada.metodo)?;
        let url_base = self.api_url_atual();
        let url = validar_caminho_api(&url_base, &entrada.caminho)?;

        if let Some(ref aceita) = entrada.aceita {
            validar_valor_cabecalho("Accept", aceita)?;
        }
        if let Some(ref tipo) = entrada.tipo_conteudo {
            validar_valor_cabecalho("Content-Type", tipo)?;
        }
        let chave_idempotencia = match entrada.chave_idempotencia.as_deref() {
            Some(chave) => {
                validar_valor_cabecalho("Idempotency-Key", chave)?;
                let limpa = chave.trim();
                if limpa.is_empty() || limpa.len() > LIMITE_CHAVE_IDEMPOTENCIA {
                    return Err(ErroDesktop::ConfiguracaoInvalida(
                        "Valor inválido para o cabeçalho Idempotency-Key.".to_string(),
                    ));
                }
                Some(limpa.to_string())
            }
            None => None,
        };

        let timeout_ms = entrada
            .limite_ms
            .unwrap_or(TIMEOUT_PADRAO_MS)
            .clamp(1_000, TIMEOUT_MAXIMO_MS);

        let corpo = construir_corpo_interno(&entrada)?;

        let geracao_inicial = self.geracao.load(Ordering::Acquire);
        let usuario_inicial = entrada.usuario_esperado.clone().or_else(|| {
            self.metadados
                .read()
                .ok()
                .and_then(|g| g.usuario_id.clone())
        });

        // O token é um só para todas as janelas: o envio de quem já saiu não vai com o login de outra pessoa.
        if self.de_outra_conta(&entrada) {
            return Ok((
                resposta_erro_rede("SEM_CONEXAO", MENSAGEM_SEM_CONEXAO.to_string()),
                None,
            ));
        }

        let primeira_resposta = match self
            .enviar_uma_vez(
                metodo,
                url.as_str(),
                entrada.aceita.as_deref(),
                chave_idempotencia.as_deref(),
                entrada.dono_do_envio.as_deref(),
                entrada.sem_cache,
                corpo.clone(),
                timeout_ms,
            )
            .await
        {
            Ok(resp) => resp,
            Err(ErroTransporte::SemConexao(msg)) => {
                return Ok((resposta_erro_rede("SEM_CONEXAO", msg), None));
            }
            Err(ErroTransporte::Interno(msg)) => {
                return Err(ErroDesktop::Interno(msg));
            }
        };

        if recusa_de_borda(&primeira_resposta) {
            return Ok((
                resposta_erro_rede("SEM_CONEXAO", MENSAGEM_SEM_CONEXAO.to_string()),
                None,
            ));
        }

        // Bloqueia redirecionamentos (3xx): nunca segue redirecionamento cross-origin nem vaza credenciais.
        if (300..400).contains(&primeira_resposta.status) {
            return Err(ErroDesktop::UrlApiNaoPermitida(
                "Redirecionamentos automáticos da API são bloqueados por segurança.".to_string(),
            ));
        }

        if primeira_resposta.status == 401
            && !entrada.sem_renovar
            && deve_tentar_renovar(&primeira_resposta.corpo)
        {
            match self
                .renovar_sessao_interno(geracao_inicial, usuario_inicial.as_deref())
                .await?
            {
                DesfechoRenovacaoInterna::Renovada { evento, .. } => {
                    if self.de_outra_conta(&entrada) {
                        return Ok((
                            resposta_erro_rede("SEM_CONEXAO", MENSAGEM_SEM_CONEXAO.to_string()),
                            evento,
                        ));
                    }
                    // No máximo 1 repetição autorizada por requisição.
                    let segunda_resposta = match self
                        .enviar_uma_vez(
                            metodo,
                            url.as_str(),
                            entrada.aceita.as_deref(),
                            chave_idempotencia.as_deref(),
                            entrada.dono_do_envio.as_deref(),
                            entrada.sem_cache,
                            corpo,
                            timeout_ms,
                        )
                        .await
                    {
                        Ok(resp) => resp,
                        Err(ErroTransporte::SemConexao(msg)) => {
                            return Ok((resposta_erro_rede("SEM_CONEXAO", msg), evento));
                        }
                        Err(ErroTransporte::Interno(msg)) => {
                            return Err(ErroDesktop::Interno(msg));
                        }
                    };

                    if recusa_de_borda(&segunda_resposta) {
                        return Ok((
                            resposta_erro_rede("SEM_CONEXAO", MENSAGEM_SEM_CONEXAO.to_string()),
                            evento,
                        ));
                    }

                    if (300..400).contains(&segunda_resposta.status) {
                        return Err(ErroDesktop::UrlApiNaoPermitida(
                            "Redirecionamentos automáticos da API são bloqueados por segurança."
                                .to_string(),
                        ));
                    }

                    let (formatada, evento_captura) = self.finalizar_resposta(
                        &entrada.caminho,
                        entrada.binario,
                        segunda_resposta,
                    )?;
                    return Ok((formatada, evento_captura.or(evento)));
                }
                DesfechoRenovacaoInterna::Encerrada { evento } => {
                    let (mut formatada, _) = self.finalizar_resposta(
                        &entrada.caminho,
                        entrada.binario,
                        primeira_resposta,
                    )?;
                    formatada.sessao_encerrada = true;
                    formatada.acesso_retirado = self.acesso_retirado.load(Ordering::Acquire);
                    return Ok((formatada, evento));
                }
                DesfechoRenovacaoInterna::TrocaDeUsuario { evento } => {
                    let (mut formatada, _) = self.finalizar_resposta(
                        &entrada.caminho,
                        entrada.binario,
                        primeira_resposta,
                    )?;
                    formatada.sessao_encerrada = true;
                    formatada.troca_de_usuario = true;
                    return Ok((formatada, evento));
                }
                DesfechoRenovacaoInterna::SemConexao { codigo, mensagem } => {
                    return Ok((resposta_erro_rede(&codigo, mensagem), None));
                }
            }
        }

        self.finalizar_resposta(&entrada.caminho, entrada.binario, primeira_resposta)
    }

    /// Quem a WebView diz que é o dono do pedido não é quem está com a sessão. Sem um dos dois, não há o que comparar.
    fn de_outra_conta(&self, entrada: &EntradaRequisicaoApi) -> bool {
        let esperado = entrada.dono_do_envio.as_deref().or(if entrada.sem_renovar {
            None
        } else {
            entrada.usuario_esperado.as_deref()
        });
        let atual = self
            .metadados
            .read()
            .ok()
            .and_then(|g| g.usuario_id.clone());
        matches!((esperado, atual.as_deref()), (Some(e), Some(a)) if e != a)
    }

    /// Renova a sessão sob demanda (ex.: abertura fria ou retorno online), compartilhando o mesmo single-flight.
    pub async fn renovar_sessao_comando(
        &self,
        usuario_esperado: Option<&str>,
    ) -> Result<(RespostaRenovacaoDesktop, Option<EventoSessaoAlterada>), ErroDesktop> {
        let geracao_inicial = self.geracao.load(Ordering::Acquire);
        match self
            .renovar_sessao_interno(geracao_inicial, usuario_esperado)
            .await?
        {
            DesfechoRenovacaoInterna::Renovada {
                sessao_sanitizada,
                evento,
            } => {
                let sessao = sessao_sanitizada.unwrap_or_else(|| json!({ "accessToken": "" }));
                Ok((RespostaRenovacaoDesktop::Renovada { sessao }, evento))
            }
            DesfechoRenovacaoInterna::Encerrada { evento } => {
                let acesso_retirado = self.acesso_retirado.load(Ordering::Acquire);
                Ok((
                    RespostaRenovacaoDesktop::Encerrada { acesso_retirado },
                    evento,
                ))
            }
            DesfechoRenovacaoInterna::TrocaDeUsuario { evento } => {
                Ok((RespostaRenovacaoDesktop::TrocaDeUsuario, evento))
            }
            DesfechoRenovacaoInterna::SemConexao { codigo, mensagem } => Ok((
                RespostaRenovacaoDesktop::SemConexao { codigo, mensagem },
                None,
            )),
        }
    }

    /// Renovação single-flight com dupla verificação de geração/época da sessão.
    async fn renovar_sessao_interno(
        &self,
        geracao_inicial: u64,
        usuario_esperado: Option<&str>,
    ) -> Result<DesfechoRenovacaoInterna, ErroDesktop> {
        let _trava = self.trava_renovacao.lock().await;

        let geracao_atual = self.geracao.load(Ordering::Acquire);
        if geracao_atual > geracao_inicial {
            let token_atual = self.access_token.read().ok().and_then(|g| g.clone());
            let meta_atual = self.metadados.read().map(|g| g.clone()).unwrap_or_default();

            if token_atual.is_some() {
                if let (Some(esperado), Some(atual)) =
                    (usuario_esperado, meta_atual.usuario_id.as_deref())
                    && esperado != atual
                {
                    return Ok(DesfechoRenovacaoInterna::TrocaDeUsuario { evento: None });
                }
                return Ok(DesfechoRenovacaoInterna::Renovada {
                    sessao_sanitizada: meta_atual.ultimo_login_sanitizado,
                    evento: None,
                });
            }
            return Ok(DesfechoRenovacaoInterna::Encerrada { evento: None });
        }

        let registro = match self.registro_atual()? {
            Some(reg) if !reg.refresh_token.trim().is_empty() => reg,
            _ => {
                let tinha_token = self
                    .access_token
                    .read()
                    .map(|g| g.is_some())
                    .unwrap_or(false);
                self.limpar_estado_interno()?;
                self.geracao.fetch_add(1, Ordering::AcqRel);
                let evento = if tinha_token {
                    Some(EventoSessaoAlterada {
                        tipo: TipoEventoSessao::Encerrada,
                        motivo: Some("sem_credencial".to_string()),
                    })
                } else {
                    None
                };
                return Ok(DesfechoRenovacaoInterna::Encerrada { evento });
            }
        };

        // Antes do POST: o servidor troca o refresh, e reenviar o antigo derruba as sessões (o app então apaga o banco
        // local). Cofre que não grava, nada sai daqui.
        self.gravar_registro(&registro)?;

        let url_base = self.api_url_atual();
        let url_refresh = validar_caminho_api(&url_base, "/auth/refresh")?;

        let resposta = match self
            .transporte
            .enviar(RequisicaoHttpInterna {
                metodo: MetodoHttp::Post,
                url: url_refresh.to_string(),
                autorizacao: None,
                aceita: Some("application/json".to_string()),
                chave_idempotencia: None,
                dono_do_envio: None,
                sem_cache: true,
                corpo: CorpoHttpInterno::Json(json!({ "refreshToken": registro.refresh_token })),
                timeout_ms: TIMEOUT_PADRAO_MS,
            })
            .await
        {
            Ok(resp) => resp,
            Err(ErroTransporte::SemConexao(msg)) => {
                // Sem conexão não apaga a sessão: permite uso offline e retomada posterior.
                return Ok(DesfechoRenovacaoInterna::SemConexao {
                    codigo: "SEM_CONEXAO".to_string(),
                    mensagem: msg,
                });
            }
            Err(ErroTransporte::Interno(msg)) => {
                return Err(ErroDesktop::Interno(msg));
            }
        };

        // Só a recusa da nossa API, com o código dela, limpa memória e cofre.
        if let Some(codigo) = codigo_da_recusa(&resposta) {
            let retirado = codigo == CODIGO_ACESSO_RETIRADO;
            self.acesso_retirado.store(retirado, Ordering::Release);
            self.limpar_estado_interno()?;
            self.geracao.fetch_add(1, Ordering::AcqRel);
            let motivo = if retirado {
                "acesso_retirado"
            } else {
                "sessao_revogada"
            };
            return Ok(DesfechoRenovacaoInterna::Encerrada {
                evento: Some(EventoSessaoAlterada {
                    tipo: TipoEventoSessao::Encerrada,
                    motivo: Some(motivo.to_string()),
                }),
            });
        }

        // Todo o resto (429, 5xx, HTML de borda ou de portal cativo, resposta sem tokens) mantém a sessão guardada.
        let sessao = (200..300)
            .contains(&resposta.status)
            .then(|| serde_json::from_slice::<Value>(&resposta.corpo).ok())
            .flatten()
            .and_then(|mut corpo| {
                extrair_e_sanitizar_tokens("/auth/refresh", &mut corpo)
                    .map(|tokens| (corpo, tokens))
            });
        let Some((corpo_json, tokens)) = sessao else {
            let (codigo, mensagem) = extrair_erro_servidor(&resposta.corpo, resposta.status);
            return Ok(DesfechoRenovacaoInterna::SemConexao { codigo, mensagem });
        };

        if let (Some(esperado), Some(recebido)) = (usuario_esperado, tokens.usuario_id.as_deref())
            && esperado != recebido
        {
            self.limpar_estado_interno()?;
            self.geracao.fetch_add(1, Ordering::AcqRel);
            return Ok(DesfechoRenovacaoInterna::TrocaDeUsuario {
                evento: Some(EventoSessaoAlterada {
                    tipo: TipoEventoSessao::Encerrada,
                    motivo: Some("troca_de_usuario".to_string()),
                }),
            });
        }

        let novo_refresh = tokens.refresh_token.unwrap_or(registro.refresh_token);
        let novo_registro = RegistroCofre {
            refresh_token: novo_refresh,
            usuario_id: tokens.usuario_id.clone().or(registro.usuario_id),
            consultoria_id: tokens.consultoria_id.clone().or(registro.consultoria_id),
        };
        // O servidor já trocou: falhar aqui descartaria o único refresh válido.
        if self.gravar_registro(&novo_registro).is_err() {
            self.guardar_pendente(novo_registro);
        }

        if let Ok(mut guarda_token) = self.access_token.write() {
            *guarda_token = Some(tokens.access_token);
        }
        if let Ok(mut guarda_meta) = self.metadados.write() {
            if tokens.usuario_id.is_some() {
                guarda_meta.usuario_id = tokens.usuario_id;
            }
            if tokens.consultoria_id.is_some() {
                guarda_meta.consultoria_id = tokens.consultoria_id;
            }
            guarda_meta.ultimo_login_sanitizado = Some(corpo_json.clone());
        }
        self.acesso_retirado.store(false, Ordering::Release);
        self.geracao.fetch_add(1, Ordering::AcqRel);

        Ok(DesfechoRenovacaoInterna::Renovada {
            sessao_sanitizada: Some(corpo_json),
            evento: Some(EventoSessaoAlterada {
                tipo: TipoEventoSessao::Renovada,
                motivo: None,
            }),
        })
    }

    #[allow(clippy::too_many_arguments)]
    async fn enviar_uma_vez(
        &self,
        metodo: MetodoHttp,
        url: &str,
        aceita: Option<&str>,
        chave_idempotencia: Option<&str>,
        dono_do_envio: Option<&str>,
        sem_cache: bool,
        corpo: CorpoHttpInterno,
        timeout_ms: u64,
    ) -> Result<RespostaHttpInterna, ErroTransporte> {
        let autorizacao = self.access_token.read().ok().and_then(|g| g.clone());
        self.transporte
            .enviar(RequisicaoHttpInterna {
                metodo,
                url: url.to_string(),
                autorizacao,
                aceita: aceita.map(str::to_string),
                chave_idempotencia: chave_idempotencia.map(str::to_string),
                dono_do_envio: dono_do_envio.map(str::to_string),
                sem_cache,
                corpo,
                timeout_ms,
            })
            .await
    }

    fn finalizar_resposta(
        &self,
        caminho: &str,
        binario: bool,
        resposta: RespostaHttpInterna,
    ) -> Result<(RespostaApiDesktop, Option<EventoSessaoAlterada>), ErroDesktop> {
        let ok = (200..300).contains(&resposta.status);
        let eh_json = eh_json(&resposta);

        if resposta.status == 204 {
            return Ok((
                RespostaApiDesktop {
                    status: 204,
                    ok: true,
                    content_type: resposta.content_type,
                    data_servidor: resposta.data,
                    corpo_json: None,
                    corpo_texto: None,
                    corpo_base64: None,
                    sessao_encerrada: false,
                    troca_de_usuario: false,
                    acesso_retirado: false,
                    erro_rede_codigo: None,
                    erro_rede_mensagem: None,
                },
                None,
            ));
        }

        if ok && binario {
            return Ok((
                RespostaApiDesktop {
                    status: resposta.status,
                    ok: true,
                    content_type: resposta.content_type,
                    data_servidor: resposta.data,
                    corpo_json: None,
                    corpo_texto: None,
                    corpo_base64: Some(BASE64_PADRAO.encode(&resposta.corpo)),
                    sessao_encerrada: false,
                    troca_de_usuario: false,
                    acesso_retirado: false,
                    erro_rede_codigo: None,
                    erro_rede_mensagem: None,
                },
                None,
            ));
        }

        if (eh_json || (!ok && !resposta.corpo.is_empty()))
            && let Ok(mut valor_json) = serde_json::from_slice::<Value>(&resposta.corpo)
        {
            let mut evento = None;
            if ok && let Some(tokens) = extrair_e_sanitizar_tokens(caminho, &mut valor_json) {
                evento = Some(self.aplicar_tokens_capturados(caminho, tokens, &valor_json)?);
            }
            return Ok((
                RespostaApiDesktop {
                    status: resposta.status,
                    ok,
                    content_type: resposta.content_type,
                    data_servidor: resposta.data,
                    corpo_json: Some(valor_json),
                    corpo_texto: None,
                    corpo_base64: None,
                    sessao_encerrada: false,
                    troca_de_usuario: false,
                    acesso_retirado: false,
                    erro_rede_codigo: None,
                    erro_rede_mensagem: None,
                },
                evento,
            ));
        }

        let texto = String::from_utf8_lossy(&resposta.corpo).into_owned();
        Ok((
            RespostaApiDesktop {
                status: resposta.status,
                ok,
                content_type: resposta.content_type,
                data_servidor: resposta.data,
                corpo_json: None,
                corpo_texto: if texto.is_empty() { None } else { Some(texto) },
                corpo_base64: None,
                sessao_encerrada: false,
                troca_de_usuario: false,
                acesso_retirado: false,
                erro_rede_codigo: None,
                erro_rede_mensagem: None,
            },
            None,
        ))
    }

    fn aplicar_tokens_capturados(
        &self,
        caminho: &str,
        tokens: TokensCapturados,
        payload_sanitizado: &Value,
    ) -> Result<EventoSessaoAlterada, ErroDesktop> {
        if let Some(refresh) = tokens.refresh_token {
            let registro = RegistroCofre {
                refresh_token: refresh,
                usuario_id: tokens.usuario_id.clone(),
                consultoria_id: tokens.consultoria_id.clone(),
            };
            if let Err(erro) = self.gravar_registro(&registro) {
                // Na mesma conta o servidor já trocou a sessão: descartar perderia a resposta (códigos de recuperação).
                let mesma_conta = registro.usuario_id.is_some()
                    && self
                        .metadados
                        .read()
                        .is_ok_and(|meta| meta.usuario_id == registro.usuario_id);
                if !mesma_conta {
                    return Err(erro);
                }
                self.guardar_pendente(registro);
            }
        }

        if let Ok(mut guarda_token) = self.access_token.write() {
            *guarda_token = Some(tokens.access_token);
        }
        if let Ok(mut guarda_meta) = self.metadados.write() {
            if tokens.usuario_id.is_some() {
                guarda_meta.usuario_id = tokens.usuario_id;
            }
            if tokens.consultoria_id.is_some() {
                guarda_meta.consultoria_id = tokens.consultoria_id;
            }
            guarda_meta.ultimo_login_sanitizado = Some(payload_sanitizado.clone());
        }
        self.acesso_retirado.store(false, Ordering::Release);
        self.geracao.fetch_add(1, Ordering::AcqRel);

        let path = caminho.split('?').next().unwrap_or(caminho);
        let tipo = if path == "/auth/refresh" {
            TipoEventoSessao::Renovada
        } else {
            TipoEventoSessao::Autenticada
        };
        Ok(EventoSessaoAlterada { tipo, motivo: None })
    }

    fn registro_atual(&self) -> Result<Option<RegistroCofre>, ErroDesktop> {
        match self.registro_pendente.read().ok().and_then(|g| g.clone()) {
            Some(pendente) => Ok(Some(pendente)),
            None => ler_registro_cofre(self.cofre.as_ref(), self.ambiente),
        }
    }

    /// Gravou: o cofre volta a ser a fonte.
    fn gravar_registro(&self, registro: &RegistroCofre) -> Result<(), ErroDesktop> {
        salvar_registro_cofre(self.cofre.as_ref(), self.ambiente, registro)?;
        self.esquecer_pendente();
        Ok(())
    }

    fn guardar_pendente(&self, registro: RegistroCofre) {
        if let Ok(mut pendente) = self.registro_pendente.write() {
            *pendente = Some(registro);
        }
    }

    fn esquecer_pendente(&self) {
        if let Ok(mut pendente) = self.registro_pendente.write() {
            *pendente = None;
        }
    }

    fn limpar_estado_interno(&self) -> Result<(), ErroDesktop> {
        self.esquecer_pendente();
        if let Ok(mut guarda_token) = self.access_token.write() {
            *guarda_token = None;
        }
        if let Ok(mut guarda_meta) = self.metadados.write() {
            *guarda_meta = MetadadosSessao::default();
        }
        self.cofre
            .apagar(nome_servico_cofre(self.ambiente), CONTA_COFRE_ATIVA)
    }
}

/// Valida estritamente o caminho relativo da API e monta a URL final exclusivamente sobre `base_api_url`.
pub fn validar_caminho_api(base_api_url: &str, caminho: &str) -> Result<Url, ErroDesktop> {
    if caminho.is_empty() || !caminho.starts_with('/') {
        return Err(ErroDesktop::UrlApiNaoPermitida(
            "O caminho da API deve começar com '/'.".to_string(),
        ));
    }

    if caminho.chars().any(char::is_control) {
        return Err(ErroDesktop::UrlApiNaoPermitida(
            "O caminho da API contém caracteres de controle não permitidos.".to_string(),
        ));
    }

    if caminho.contains('\\')
        || caminho.contains("://")
        || caminho.contains("//")
        || caminho.contains("..")
        || caminho.contains('#')
    {
        return Err(ErroDesktop::UrlApiNaoPermitida(
            "O caminho da API contém sequência não permitida.".to_string(),
        ));
    }

    let parte_path = caminho.split('?').next().unwrap_or(caminho);
    let path_minusculo = parte_path.to_ascii_lowercase();
    for proibido in [
        "%2e%2e", "%2e.", ".%2e", "%5c", "%2f%2f", "%0d", "%0a", "%00",
    ] {
        if path_minusculo.contains(proibido) {
            return Err(ErroDesktop::UrlApiNaoPermitida(
                "O caminho da API contém codificação não permitida.".to_string(),
            ));
        }
    }

    let base = Url::parse(base_api_url.trim()).map_err(|_| {
        ErroDesktop::UrlApiNaoPermitida("URL base da API configurada é inválida.".to_string())
    })?;

    let completa_str = format!("{}{}", base_api_url.trim().trim_end_matches('/'), caminho);
    let completa = Url::parse(&completa_str).map_err(|_| {
        ErroDesktop::UrlApiNaoPermitida("Não foi possível montar o endereço da API.".to_string())
    })?;

    if completa.scheme() != base.scheme()
        || completa.host_str() != base.host_str()
        || completa.port_or_known_default() != base.port_or_known_default()
        || !completa.username().is_empty()
        || completa.password().is_some()
    {
        return Err(ErroDesktop::UrlApiNaoPermitida(
            "O destino final diverge da origem autorizada da API.".to_string(),
        ));
    }

    let base_path = base.path().trim_end_matches('/');
    if !base_path.is_empty() {
        let prefixo = format!("{base_path}/");
        if completa.path() != base_path && !completa.path().starts_with(&prefixo) {
            return Err(ErroDesktop::UrlApiNaoPermitida(
                "O destino final escapa do prefixo autorizado da API.".to_string(),
            ));
        }
    }

    Ok(completa)
}

fn validar_valor_cabecalho(nome: &str, valor: &str) -> Result<(), ErroDesktop> {
    if valor.len() > 512 || valor.chars().any(char::is_control) {
        return Err(ErroDesktop::ConfiguracaoInvalida(format!(
            "Valor inválido para o cabeçalho {nome}."
        )));
    }
    Ok(())
}

fn construir_corpo_interno(
    entrada: &EntradaRequisicaoApi,
) -> Result<CorpoHttpInterno, ErroDesktop> {
    if let Some(ref partes) = entrada.corpo_multipart {
        return Ok(CorpoHttpInterno::Multipart(partes.clone()));
    }
    if let Some(ref b64) = entrada.corpo_base64 {
        let dados = BASE64_PADRAO.decode(b64.as_bytes()).map_err(|_| {
            ErroDesktop::ConfiguracaoInvalida("Corpo em base64 inválido.".to_string())
        })?;
        return Ok(CorpoHttpInterno::Bytes {
            dados,
            tipo_conteudo: entrada.tipo_conteudo.clone(),
        });
    }
    if let Some(ref texto) = entrada.corpo_texto {
        return Ok(CorpoHttpInterno::Bytes {
            dados: texto.as_bytes().to_vec(),
            tipo_conteudo: entrada.tipo_conteudo.clone(),
        });
    }
    if let Some(ref json_val) = entrada.corpo_json {
        return Ok(CorpoHttpInterno::Json(json_val.clone()));
    }
    Ok(CorpoHttpInterno::Vazio)
}

fn eh_json(resposta: &RespostaHttpInterna) -> bool {
    resposta
        .content_type
        .as_deref()
        .is_some_and(|ct| ct.to_ascii_lowercase().contains("application/json"))
}

/// O código da recusa da renovação, só quando veio da nossa API.
fn codigo_da_recusa(resposta: &RespostaHttpInterna) -> Option<String> {
    if !eh_json(resposta) {
        return None;
    }
    let corpo = serde_json::from_slice::<Value>(&resposta.corpo).ok()?;
    let codigo = corpo.get("codigo")?.as_str()?;
    matches!(
        (resposta.status, codigo),
        (401, "SESSAO_EXPIRADA" | CODIGO_ACESSO_RETIRADO) | (403, "ACESSO_BLOQUEADO")
    )
    .then(|| codigo.to_string())
}

/// 401 ou 403 que não é JSON não saiu da API (bloqueio por país ou desafio da Cloudflare): conta como sem conexão.
fn recusa_de_borda(resposta: &RespostaHttpInterna) -> bool {
    matches!(resposta.status, 401 | 403) && !eh_json(resposta)
}

fn deve_tentar_renovar(corpo: &[u8]) -> bool {
    let codigo = serde_json::from_slice::<Value>(corpo)
        .ok()
        .and_then(|v| v.get("codigo").and_then(Value::as_str).map(str::to_string));

    match codigo.as_deref() {
        Some(cod) => !CODIGOS_SEM_RENOVACAO.contains(&cod),
        None => true,
    }
}

fn extrair_erro_servidor(corpo: &[u8], status: u16) -> (String, String) {
    if let Ok(valor) = serde_json::from_slice::<Value>(corpo) {
        let codigo = valor
            .get("codigo")
            .and_then(Value::as_str)
            .unwrap_or("ERRO_SERVIDOR")
            .to_string();
        let mensagem = valor
            .get("message")
            .or_else(|| valor.get("mensagem"))
            .and_then(Value::as_str)
            .unwrap_or("Não foi possível falar com o servidor agora.")
            .to_string();
        return (codigo, mensagem);
    }
    (
        format!("HTTP_{status}"),
        "Não foi possível falar com o servidor agora.".to_string(),
    )
}

fn resposta_erro_rede(codigo: &str, mensagem: String) -> RespostaApiDesktop {
    RespostaApiDesktop {
        status: 0,
        ok: false,
        content_type: None,
        data_servidor: None,
        corpo_json: None,
        corpo_texto: None,
        corpo_base64: None,
        sessao_encerrada: false,
        troca_de_usuario: false,
        acesso_retirado: false,
        erro_rede_codigo: Some(codigo.to_string()),
        erro_rede_mensagem: Some(mensagem),
    }
}

fn rota_emite_sessao(caminho: &str) -> bool {
    let path = caminho.split('?').next().unwrap_or(caminho);
    matches!(
        path,
        "/auth/login"
            | "/auth/login/escolher"
            | "/auth/otp/verificar"
            | "/auth/refresh"
            | "/auth/cadastro-confirmar"
            | "/auth/cadastro-treinador/confirmar"
            | "/auth/trocar-senha"
            | "/eu/senha"
            | "/eu/senha/criar"
            | "/eu/mfa/ativar"
            | "/eu/mfa/desativar"
            | "/publico/convites/aceitar"
            | "/publico/convites-equipe/aceitar"
    ) || path.starts_with("/auth/mfa/")
        || path.starts_with("/auth/convite")
}

/// Captura `accessToken` e `refreshToken` de respostas de autenticação e sanitiza o payload
/// devolvido à WebView (removendo `refreshToken` e limpando `accessToken`).
fn extrair_e_sanitizar_tokens(caminho: &str, corpo_json: &mut Value) -> Option<TokensCapturados> {
    if !rota_emite_sessao(caminho) {
        return None;
    }

    if let Some(capturado) = extrair_de_objeto_sessao(corpo_json) {
        return Some(capturado);
    }

    if let Some(sessao_aninhada) = corpo_json.get_mut("sessao") {
        return extrair_de_objeto_sessao(sessao_aninhada);
    }

    None
}

fn extrair_de_objeto_sessao(valor: &mut Value) -> Option<TokensCapturados> {
    let obj = valor.as_object_mut()?;
    let access_token = obj
        .get("accessToken")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())?
        .to_string();

    let refresh_token = obj
        .remove("refreshToken")
        .and_then(|v| v.as_str().map(str::to_string))
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    // Mantém o campo presente como string vazia para o contrato TS, sem nunca expor o JWT real à WebView.
    obj.insert("accessToken".to_string(), Value::String(String::new()));

    let usuario_id = obj
        .get("usuario")
        .and_then(|u| u.get("id"))
        .and_then(Value::as_str)
        .map(str::to_string);
    let consultoria_id = obj
        .get("marca")
        .and_then(|m| m.get("id"))
        .and_then(Value::as_str)
        .map(str::to_string);

    Some(TokensCapturados {
        access_token,
        refresh_token,
        usuario_id,
        consultoria_id,
    })
}

fn salvar_registro_cofre(
    cofre: &dyn CofreCredenciais,
    ambiente: AmbienteDesktop,
    registro: &RegistroCofre,
) -> Result<(), ErroDesktop> {
    let serializado = serde_json::to_string(registro).map_err(|_| {
        ErroDesktop::Interno("Não foi possível serializar a credencial para o cofre.".to_string())
    })?;
    cofre.salvar(
        nome_servico_cofre(ambiente),
        CONTA_COFRE_ATIVA,
        &serializado,
    )
}

fn ler_registro_cofre(
    cofre: &dyn CofreCredenciais,
    ambiente: AmbienteDesktop,
) -> Result<Option<RegistroCofre>, ErroDesktop> {
    let Some(bruto) = cofre.ler(nome_servico_cofre(ambiente), CONTA_COFRE_ATIVA)? else {
        return Ok(None);
    };
    if let Ok(registro) = serde_json::from_str::<RegistroCofre>(&bruto) {
        if registro.refresh_token.trim().is_empty() {
            return Ok(None);
        }
        return Ok(Some(registro));
    }
    let limpo = bruto.trim().to_string();
    if limpo.is_empty() {
        return Ok(None);
    }
    Ok(Some(RegistroCofre {
        refresh_token: limpo,
        usuario_id: None,
        consultoria_id: None,
    }))
}

fn emitir_evento_sessao(app: &AppHandle, evento: Option<EventoSessaoAlterada>) {
    if let Some(payload) = evento {
        let _ = app.emit(EVENTO_SESSAO_ALTERADA, payload);
    }
}

#[tauri::command]
pub async fn sessao_requisicao_api(
    app: AppHandle,
    estado: State<'_, EstadoSessao>,
    entrada: EntradaRequisicaoApi,
) -> Result<RespostaApiDesktop, ErroDesktop> {
    crate::inicio::aguardar_decisao(&app).await;
    let (resposta, evento) = estado.executar_requisicao(entrada).await?;
    emitir_evento_sessao(&app, evento);
    Ok(resposta)
}

#[tauri::command]
pub async fn sessao_renovar(
    app: AppHandle,
    estado: State<'_, EstadoSessao>,
    usuario_esperado: Option<String>,
) -> Result<RespostaRenovacaoDesktop, ErroDesktop> {
    crate::inicio::aguardar_decisao(&app).await;
    let (resposta, evento) = estado
        .renovar_sessao_comando(usuario_esperado.as_deref())
        .await?;
    emitir_evento_sessao(&app, evento);
    Ok(resposta)
}

#[tauri::command]
pub fn sessao_estado(estado: State<'_, EstadoSessao>) -> Result<ResumoEstadoSessao, ErroDesktop> {
    estado.resumo_estado()
}

#[tauri::command]
pub fn sessao_definir_tokens(
    app: AppHandle,
    estado: State<'_, EstadoSessao>,
    entrada: EntradaDefinirTokens,
) -> Result<ResumoEstadoSessao, ErroDesktop> {
    let (resumo, evento) = estado.definir_tokens(entrada)?;
    emitir_evento_sessao(&app, Some(evento));
    Ok(resumo)
}

#[tauri::command]
pub async fn sessao_encerrar(
    app: AppHandle,
    estado: State<'_, EstadoSessao>,
    entrada: Option<EntradaEncerrarSessao>,
) -> Result<(), ErroDesktop> {
    let opcoes = entrada.unwrap_or_default();
    let revogar_remoto = opcoes.revogar_remoto.unwrap_or(true);
    // Com erro do cofre a sessão já saiu da memória: arquivos e janelas fecham do mesmo jeito.
    let resultado = estado.encerrar_sessao(opcoes.motivo, revogar_remoto).await;

    if let Some(estado_arquivos) = app.try_state::<crate::arquivos::EstadoArquivos>() {
        estado_arquivos.limpar_tudo();
    }
    if let Some(estado_janelas) = app.try_state::<crate::janelas::EstadoJanelas>() {
        estado_janelas.limpar_sessao();
    }
    // O painel fica: sem sessão ele só mostra "Entre no Overtraining".
    crate::painel::limpar(&app);
    for (label, janela) in app.webview_windows() {
        if label != crate::janelas::LABEL_JANELA_PRINCIPAL && label != crate::painel::LABEL_PAINEL {
            let _ = janela.close();
        }
    }

    emitir_evento_sessao(&app, resultado?);
    Ok(())
}

#[tauri::command]
pub fn sessao_configurar_api_url(
    estado: State<'_, EstadoSessao>,
    url_api: String,
) -> Result<String, ErroDesktop> {
    estado.configurar_api_url(&url_api)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::VecDeque;
    use std::sync::atomic::{AtomicBool, AtomicUsize};

    #[test]
    fn escolher_a_conta_tambem_abre_sessao_e_o_refresh_nao_chega_a_tela() {
        let mut corpo = serde_json::json!({ "accessToken": "a", "refreshToken": "r" });
        assert!(extrair_e_sanitizar_tokens("/auth/login/escolher", &mut corpo).is_some());
        assert!(corpo.get("refreshToken").is_none());

        for rota in ["/auth/otp/verificar", "/eu/senha/criar"] {
            assert!(rota_emite_sessao(rota), "{rota}");
        }
    }

    type ManipuladorMock =
        Arc<dyn Fn(RequisicaoHttpInterna) -> FuturoTransporte<'static> + Send + Sync>;

    struct TransporteMock {
        chamadas: StdMutex<Vec<RequisicaoHttpInterna>>,
        manipulador: ManipuladorMock,
    }

    impl TransporteMock {
        fn novo<F, Fut>(func: F) -> Arc<Self>
        where
            F: Fn(RequisicaoHttpInterna) -> Fut + Send + Sync + 'static,
            Fut: Future<Output = Result<RespostaHttpInterna, ErroTransporte>> + Send + 'static,
        {
            Arc::new(Self {
                chamadas: StdMutex::new(Vec::new()),
                manipulador: Arc::new(move |req| Box::pin(func(req))),
            })
        }

        fn chamadas(&self) -> Vec<RequisicaoHttpInterna> {
            self.chamadas.lock().unwrap().clone()
        }
    }

    impl TransporteHttp for TransporteMock {
        fn enviar<'a>(&'a self, requisicao: RequisicaoHttpInterna) -> FuturoTransporte<'a> {
            self.chamadas.lock().unwrap().push(requisicao.clone());
            let fut = (self.manipulador)(requisicao);
            Box::pin(fut)
        }
    }

    fn resposta_json(status: u16, valor: Value) -> RespostaHttpInterna {
        RespostaHttpInterna {
            status,
            content_type: Some("application/json".to_string()),
            data: None,
            corpo: serde_json::to_vec(&valor).unwrap(),
        }
    }

    fn config_dev() -> ConfigDesktop {
        ConfigDesktop::nova(AmbienteDesktop::Dev, "http://localhost:8088/api").unwrap()
    }

    fn config_prod() -> ConfigDesktop {
        ConfigDesktop::nova(AmbienteDesktop::Producao, "https://overtraining.app/api").unwrap()
    }

    fn entrada_get(caminho: &str) -> EntradaRequisicaoApi {
        EntradaRequisicaoApi {
            caminho: caminho.to_string(),
            metodo: "GET".to_string(),
            corpo_json: None,
            corpo_texto: None,
            corpo_base64: None,
            corpo_multipart: None,
            tipo_conteudo: None,
            aceita: Some("application/json".to_string()),
            sem_renovar: false,
            binario: false,
            sem_cache: false,
            limite_ms: None,
            usuario_esperado: None,
            dono_do_envio: None,
            chave_idempotencia: None,
        }
    }

    #[test]
    fn leva_o_dono_do_envio_ate_o_transporte() {
        rodar_async(async {
            let transporte = TransporteMock::novo(|_| async { Ok(resposta_json(200, json!({}))) });
            let sessao = EstadoSessao::com_dependencias(
                &config_dev(),
                Arc::new(CofreEmMemoria::novo()),
                transporte.clone(),
            );
            let entrada: EntradaRequisicaoApi = serde_json::from_value(json!({
                "caminho": "/aluno/agua", "donoDoEnvio": "aluno-ficticio"
            }))
            .unwrap();
            sessao.executar_requisicao(entrada).await.unwrap();
            assert_eq!(
                transporte.chamadas()[0].dono_do_envio.as_deref(),
                Some("aluno-ficticio")
            );
        });
    }

    #[test]
    fn pedido_de_quem_nao_esta_com_a_sessao_nem_sai() {
        rodar_async(async {
            let transporte = TransporteMock::novo(|_| async {
                Ok(resposta_json(
                    200,
                    json!({ "accessToken": "a", "refreshToken": "r", "usuario": { "id": "outra-pessoa" } }),
                ))
            });
            let sessao = EstadoSessao::com_dependencias(
                &config_dev(),
                Arc::new(CofreEmMemoria::novo()),
                transporte.clone(),
            );
            let mut login = entrada_get("/auth/login");
            login.metodo = "POST".to_string();
            login.sem_renovar = true;
            sessao.executar_requisicao(login).await.unwrap();

            let mut comum = entrada_get("/aluno/agua");
            comum.usuario_esperado = Some("aluno-ficticio".to_string());
            let mut com_dono = entrada_get("/aluno/agua");
            com_dono.dono_do_envio = Some("aluno-ficticio".to_string());
            for entrada in [comum, com_dono] {
                let (resposta, _) = sessao.executar_requisicao(entrada).await.unwrap();
                assert_eq!(resposta.status, 0);
            }
            assert_eq!(transporte.chamadas().len(), 1);
        });
    }

    #[test]
    fn valida_caminhos_api_estritamente() {
        let base = "https://overtraining.app/api";

        let valida = validar_caminho_api(base, "/alunos/123?ativos=true").unwrap();
        assert_eq!(
            valida.as_str(),
            "https://overtraining.app/api/alunos/123?ativos=true"
        );

        let rejeitados = [
            "",
            "alunos/123",
            "https://evil.com/roubo",
            "http://localhost:8088/api/alunos",
            "//evil.com/roubo",
            "/alunos//duplo",
            "/../etc/passwd",
            "/alunos/../outro",
            "/alunos/%2e%2e/segredo",
            "/alunos\\windows",
            "/alunos\r\nX-Injetado: 1",
            "/alunos\nquebra",
            "/alunos?url=https://evil.com",
            "/alunos#fragmento",
        ];

        for caminho in rejeitados {
            assert!(
                validar_caminho_api(base, caminho).is_err(),
                "Caminho perigoso deveria ser rejeitado: {caminho:?}"
            );
        }
    }

    fn rodar_async<F: Future>(futuro: F) -> F::Output {
        tokio::runtime::Builder::new_multi_thread()
            .worker_threads(4)
            .enable_time()
            .build()
            .expect("Runtime tokio de teste deve inicializar")
            .block_on(futuro)
    }

    #[test]
    fn single_flight_tres_tarefas_concorrentes_fazem_apenas_um_refresh() {
        rodar_async(async {
            let cofre = Arc::new(CofreEmMemoria::novo());
            let contagem_refresh = Arc::new(AtomicUsize::new(0));
            let contagem_refresh_clone = Arc::clone(&contagem_refresh);

            let transporte = TransporteMock::novo(move |req| {
                let contagem_refresh = Arc::clone(&contagem_refresh_clone);
                async move {
                    if req.url.ends_with("/auth/refresh") {
                        contagem_refresh.fetch_add(1, Ordering::SeqCst);
                        // Atraso curto para garantir que as outras duas tarefas fiquem aguardando o lock.
                        tokio::time::sleep(Duration::from_millis(40)).await;
                        return Ok(resposta_json(
                            200,
                            json!({
                                "accessToken": "token-novo-seguro",
                                "refreshToken": "refresh-rotacionado",
                                "expiresIn": 900,
                                "usuario": { "id": "treinador-1" },
                                "marca": { "id": "consultoria-1" }
                            }),
                        ));
                    }

                    if req.autorizacao.as_deref() == Some("token-novo-seguro") {
                        return Ok(resposta_json(200, json!({ "ok": true, "url": req.url })));
                    }

                    Ok(resposta_json(
                        401,
                        json!({ "status": 401, "codigo": "TOKEN_EXPIRADO", "message": "Expirado." }),
                    ))
                }
            });

            let estado = Arc::new(EstadoSessao::com_dependencias(
                &config_dev(),
                cofre.clone(),
                transporte.clone(),
            ));

            estado
                .definir_tokens(EntradaDefinirTokens {
                    access_token: "token-expirado".to_string(),
                    refresh_token: Some("refresh-inicial".to_string()),
                    usuario_id: Some("treinador-1".to_string()),
                    consultoria_id: Some("consultoria-1".to_string()),
                })
                .unwrap();

            let e1 = Arc::clone(&estado);
            let e2 = Arc::clone(&estado);
            let e3 = Arc::clone(&estado);

            let t1 =
                tokio::spawn(async move { e1.executar_requisicao(entrada_get("/alunos/1")).await });
            let t2 =
                tokio::spawn(async move { e2.executar_requisicao(entrada_get("/alunos/2")).await });
            let t3 =
                tokio::spawn(async move { e3.executar_requisicao(entrada_get("/alunos/3")).await });

            let (resp1, _) = t1.await.unwrap().unwrap();
            let (resp2, _) = t2.await.unwrap().unwrap();
            let (resp3, _) = t3.await.unwrap().unwrap();

            assert_eq!(resp1.status, 200);
            assert_eq!(resp2.status, 200);
            assert_eq!(resp3.status, 200);
            assert_eq!(contagem_refresh.load(Ordering::SeqCst), 1);

            let registro_cofre = ler_registro_cofre(cofre.as_ref(), AmbienteDesktop::Dev)
                .unwrap()
                .expect("Refresh rotacionado deve estar salvo no cofre");
            assert_eq!(registro_cofre.refresh_token, "refresh-rotacionado");
        });
    }

    #[test]
    fn renovacao_segura_nao_toca_o_transporte_e_a_segunda_guarda_vence_o_prazo() {
        rodar_async(async {
            let transporte = TransporteMock::novo(|_| async { Ok(resposta_json(500, json!({}))) });
            let estado = EstadoSessao::com_dependencias(
                &config_dev(),
                Arc::new(CofreEmMemoria::novo()),
                transporte.clone(),
            );
            let prazo = Duration::from_millis(20);

            let guarda = estado.segurar_renovacao(prazo).await;
            assert!(guarda.is_some());
            assert!(estado.segurar_renovacao(prazo).await.is_none());
            let renovacao = tokio::time::timeout(prazo, estado.renovar_sessao_comando(None)).await;
            assert!(renovacao.is_err());
            assert!(transporte.chamadas().is_empty());

            drop(guarda);
            assert!(estado.segurar_renovacao(prazo).await.is_some());
        });
    }

    #[test]
    fn revogacao_no_refresh_limpa_memoria_e_cofre_e_bloqueia_as_tres_tarefas() {
        rodar_async(async {
            let cofre = Arc::new(CofreEmMemoria::novo());
            let contagem_refresh = Arc::new(AtomicUsize::new(0));
            let contagem_refresh_clone = Arc::clone(&contagem_refresh);

            let transporte = TransporteMock::novo(move |req| {
                let contagem_refresh = Arc::clone(&contagem_refresh_clone);
                async move {
                    if req.url.ends_with("/auth/refresh") {
                        contagem_refresh.fetch_add(1, Ordering::SeqCst);
                        tokio::time::sleep(Duration::from_millis(30)).await;
                        return Ok(resposta_json(
                            401,
                            json!({ "status": 401, "codigo": "SESSAO_EXPIRADA", "message": "Revogada." }),
                        ));
                    }
                    Ok(resposta_json(
                        401,
                        json!({ "status": 401, "codigo": "TOKEN_EXPIRADO", "message": "Expirado." }),
                    ))
                }
            });

            let estado = Arc::new(EstadoSessao::com_dependencias(
                &config_dev(),
                cofre.clone(),
                transporte.clone(),
            ));

            estado
                .definir_tokens(EntradaDefinirTokens {
                    access_token: "token-expirado".to_string(),
                    refresh_token: Some("refresh-revogado".to_string()),
                    usuario_id: Some("treinador-1".to_string()),
                    consultoria_id: Some("consultoria-1".to_string()),
                })
                .unwrap();

            let e1 = Arc::clone(&estado);
            let e2 = Arc::clone(&estado);
            let e3 = Arc::clone(&estado);

            let t1 =
                tokio::spawn(async move { e1.executar_requisicao(entrada_get("/alunos/1")).await });
            let t2 =
                tokio::spawn(async move { e2.executar_requisicao(entrada_get("/alunos/2")).await });
            let t3 =
                tokio::spawn(async move { e3.executar_requisicao(entrada_get("/alunos/3")).await });

            let (resp1, ev1) = t1.await.unwrap().unwrap();
            let (resp2, ev2) = t2.await.unwrap().unwrap();
            let (resp3, ev3) = t3.await.unwrap().unwrap();

            assert_eq!(contagem_refresh.load(Ordering::SeqCst), 1);
            for resp in [&resp1, &resp2, &resp3] {
                assert_eq!(resp.status, 401);
                assert!(resp.sessao_encerrada);
            }

            // Exatamente um evento de encerramento é emitido para propagação.
            let eventos: Vec<_> = [ev1, ev2, ev3].into_iter().flatten().collect();
            assert_eq!(eventos.len(), 1);
            assert_eq!(eventos[0].tipo, TipoEventoSessao::Encerrada);

            // Memória e cofre limpos.
            let resumo = estado.resumo_estado().unwrap();
            assert!(!resumo.autenticado);
            assert!(!resumo.tem_refresh_no_cofre);
            assert!(resumo.usuario_id.is_none());
            assert_eq!(cofre.quantidade(), 0);
        });
    }

    #[test]
    fn encerrar_limpa_cofre_e_outra_conta_nao_herda_credencial_anterior() {
        rodar_async(async {
            let cofre = Arc::new(CofreEmMemoria::novo());
            let transporte = TransporteMock::novo(|req| async move {
                if req.url.ends_with("/auth/logout") {
                    return Ok(RespostaHttpInterna {
                        status: 204,
                        content_type: None,
                        data: None,
                        corpo: Vec::new(),
                    });
                }
                Ok(resposta_json(401, json!({ "codigo": "SESSAO_EXPIRADA" })))
            });

            let estado =
                EstadoSessao::com_dependencias(&config_dev(), cofre.clone(), transporte.clone());

            estado
                .definir_tokens(EntradaDefinirTokens {
                    access_token: "token-conta-a".to_string(),
                    refresh_token: Some("refresh-conta-a".to_string()),
                    usuario_id: Some("conta-a".to_string()),
                    consultoria_id: Some("consultoria-a".to_string()),
                })
                .unwrap();

            let geracao_antes = estado.geracao_atual();
            let evento = estado
                .encerrar_sessao(Some("sair".to_string()), true)
                .await
                .unwrap();

            assert_eq!(
                evento,
                Some(EventoSessaoAlterada {
                    tipo: TipoEventoSessao::Encerrada,
                    motivo: Some("sair".to_string()),
                })
            );
            assert!(estado.geracao_atual() > geracao_antes);
            assert_eq!(cofre.quantidade(), 0);

            // Logout remoto recebeu o refresh token da conta A.
            let chamadas = transporte.chamadas();
            assert_eq!(chamadas.len(), 1);
            assert!(chamadas[0].url.ends_with("/auth/logout"));

            // Tentativa de renovação posterior não encontra nada da conta A.
            let (renovacao, _) = estado
                .renovar_sessao_comando(Some("conta-b"))
                .await
                .unwrap();
            assert!(matches!(
                renovacao,
                RespostaRenovacaoDesktop::Encerrada { .. }
            ));

            // Nova conta entra de forma completamente isolada.
            estado
                .definir_tokens(EntradaDefinirTokens {
                    access_token: "token-conta-b".to_string(),
                    refresh_token: Some("refresh-conta-b".to_string()),
                    usuario_id: Some("conta-b".to_string()),
                    consultoria_id: Some("consultoria-b".to_string()),
                })
                .unwrap();

            let resumo = estado.resumo_estado().unwrap();
            assert!(resumo.autenticado);
            assert_eq!(resumo.usuario_id.as_deref(), Some("conta-b"));
            assert_eq!(resumo.consultoria_id.as_deref(), Some("consultoria-b"));

            let registro = ler_registro_cofre(cofre.as_ref(), AmbienteDesktop::Dev)
                .unwrap()
                .unwrap();
            assert_eq!(registro.refresh_token, "refresh-conta-b");
            assert_ne!(registro.refresh_token, "refresh-conta-a");
        });
    }

    #[test]
    fn captura_tokens_no_login_e_remove_refresh_token_do_payload_da_webview() {
        rodar_async(async {
            let cofre = Arc::new(CofreEmMemoria::novo());
            let transporte = TransporteMock::novo(|_req| async move {
                Ok(resposta_json(
                    200,
                    json!({
                        "accessToken": "jwt-secreto-do-servidor",
                        "refreshToken": "refresh-super-secreto",
                        "expiresIn": 900,
                        "usuario": { "id": "u-42", "nome": "Treinador Teste" },
                        "marca": { "id": "c-77", "nome": "Consultoria Teste" }
                    }),
                ))
            });

            let estado = EstadoSessao::com_dependencias(&config_dev(), cofre.clone(), transporte);

            let mut entrada = entrada_get("/auth/login");
            entrada.metodo = "POST".to_string();
            entrada.sem_renovar = true;
            entrada.corpo_json = Some(json!({ "email": "teste@exemplo.com", "senha": "123" }));

            let (resposta, evento) = estado.executar_requisicao(entrada).await.unwrap();

            assert!(resposta.ok);
            assert_eq!(
                evento,
                Some(EventoSessaoAlterada {
                    tipo: TipoEventoSessao::Autenticada,
                    motivo: None,
                })
            );

            let corpo = resposta.corpo_json.expect("Resposta JSON deve existir");
            assert!(
                corpo.get("refreshToken").is_none(),
                "refreshToken nunca deve ser devolvido à WebView"
            );
            assert_eq!(
                corpo.get("accessToken").and_then(Value::as_str),
                Some(""),
                "JWT real não deve ser exposto à WebView"
            );
            assert_eq!(corpo["usuario"]["id"], "u-42");

            // Mas o Rust armazenou o refresh no cofre e o access em memória.
            let resumo = estado.resumo_estado().unwrap();
            assert!(resumo.autenticado);
            assert!(resumo.tem_refresh_no_cofre);
            assert_eq!(resumo.usuario_id.as_deref(), Some("u-42"));
            assert_eq!(resumo.consultoria_id.as_deref(), Some("c-77"));

            let no_cofre = ler_registro_cofre(cofre.as_ref(), AmbienteDesktop::Dev)
                .unwrap()
                .unwrap();
            assert_eq!(no_cofre.refresh_token, "refresh-super-secreto");
        });
    }

    #[test]
    fn captura_tokens_aninhados_no_mfa_ativar_e_bloqueia_redirecionamentos() {
        rodar_async(async {
            let cofre = Arc::new(CofreEmMemoria::novo());
            let transporte = TransporteMock::novo(|req| async move {
                if req.url.ends_with("/eu/mfa/ativar") {
                    return Ok(resposta_json(
                        200,
                        json!({
                            "codigosDeRecuperacao": ["ABC-123"],
                            "sessao": {
                                "accessToken": "jwt-pos-mfa",
                                "refreshToken": "refresh-pos-mfa",
                                "expiresIn": 900,
                                "usuario": { "id": "u-mfa" },
                                "marca": { "id": "c-mfa" }
                            }
                        }),
                    ));
                }
                Ok(RespostaHttpInterna {
                    status: 302,
                    content_type: None,
                    data: None,
                    corpo: Vec::new(),
                })
            });

            let estado = EstadoSessao::com_dependencias(&config_dev(), cofre.clone(), transporte);

            let mut entrada_mfa = entrada_get("/eu/mfa/ativar");
            entrada_mfa.metodo = "POST".to_string();
            let (resp, _) = estado.executar_requisicao(entrada_mfa).await.unwrap();
            let corpo = resp.corpo_json.unwrap();
            assert!(corpo["sessao"].get("refreshToken").is_none());
            assert_eq!(corpo["sessao"]["accessToken"], "");
            assert_eq!(
                ler_registro_cofre(cofre.as_ref(), AmbienteDesktop::Dev)
                    .unwrap()
                    .unwrap()
                    .refresh_token,
                "refresh-pos-mfa"
            );

            // Redirecionamento 302 deve ser recusado.
            let erro = estado
                .executar_requisicao(entrada_get("/redirecionamento"))
                .await
                .unwrap_err();
            assert_eq!(erro.codigo(), "URL_API_NAO_PERMITIDA");
        });
    }

    #[test]
    fn codigos_de_regra_de_negocio_em_401_nao_disparam_refresh() {
        rodar_async(async {
            let cofre = Arc::new(CofreEmMemoria::novo());
            let contagem_refresh = Arc::new(AtomicUsize::new(0));
            let contagem_clone = Arc::clone(&contagem_refresh);

            let transporte = TransporteMock::novo(move |req| {
                let contagem = Arc::clone(&contagem_clone);
                async move {
                    if req.url.ends_with("/auth/refresh") {
                        contagem.fetch_add(1, Ordering::SeqCst);
                    }
                    Ok(resposta_json(
                        401,
                        json!({ "status": 401, "codigo": "MFA_CODIGO_INVALIDO", "message": "Código inválido." }),
                    ))
                }
            });

            let estado = EstadoSessao::com_dependencias(&config_dev(), cofre, transporte);
            estado
                .definir_tokens(EntradaDefinirTokens {
                    access_token: "token-ok".to_string(),
                    refresh_token: Some("refresh-ok".to_string()),
                    usuario_id: Some("u-1".to_string()),
                    consultoria_id: None,
                })
                .unwrap();

            let (resp, evento) = estado
                .executar_requisicao(entrada_get("/eu/mfa/ativar"))
                .await
                .unwrap();

            assert_eq!(resp.status, 401);
            assert!(!resp.sessao_encerrada);
            assert!(evento.is_none());
            assert_eq!(contagem_refresh.load(Ordering::SeqCst), 0);
        });
    }

    #[test]
    fn configurar_api_url_bloqueado_em_producao_e_validado_em_dev() {
        let cofre = Arc::new(CofreEmMemoria::novo());
        let transporte = TransporteMock::novo(|_| async {
            Ok(RespostaHttpInterna {
                status: 204,
                content_type: None,
                data: None,
                corpo: Vec::new(),
            })
        });

        let prod =
            EstadoSessao::com_dependencias(&config_prod(), cofre.clone(), transporte.clone());
        assert!(
            prod.configurar_api_url("http://localhost:8088/api")
                .is_err()
        );

        let dev = EstadoSessao::com_dependencias(&config_dev(), cofre, transporte);
        assert_eq!(
            dev.configurar_api_url("http://127.0.0.1:9000/api/")
                .unwrap(),
            "http://127.0.0.1:9000/api"
        );
        assert!(dev.configurar_api_url("https://evil.com/api").is_err());
    }

    #[test]
    fn propaga_chave_idempotencia_e_rejeita_cabecalho_invalido() {
        rodar_async(async {
            let cofre = Arc::new(CofreEmMemoria::novo());
            let transporte = TransporteMock::novo(|_req| async move {
                Ok(resposta_json(200, json!({ "ok": true })))
            });

            let estado =
                EstadoSessao::com_dependencias(&config_dev(), cofre.clone(), transporte.clone());

            let mut entrada = entrada_get("/treinador/planos/plano-1");
            entrada.metodo = "PUT".to_string();
            entrada.chave_idempotencia = Some("idem-chave-segura-123".to_string());

            let (resp, _) = estado.executar_requisicao(entrada).await.unwrap();
            assert!(resp.ok);

            let chamadas = transporte.chamadas();
            assert_eq!(chamadas.len(), 1);
            assert_eq!(
                chamadas[0].chave_idempotencia.as_deref(),
                Some("idem-chave-segura-123")
            );

            // Rejeita caracteres de controle (injeção de cabeçalho CRLF).
            let mut entrada_crlf = entrada_get("/treinador/planos/plano-1");
            entrada_crlf.chave_idempotencia = Some("abc\r\nX-Injected: 1".to_string());
            assert!(estado.executar_requisicao(entrada_crlf).await.is_err());

            // Rejeita chave acima do limite de 128 caracteres.
            let mut entrada_longa = entrada_get("/treinador/planos/plano-1");
            entrada_longa.chave_idempotencia = Some("a".repeat(129));
            assert!(estado.executar_requisicao(entrada_longa).await.is_err());

            // Rejeita chave vazia/espacos.
            let mut entrada_vazia = entrada_get("/treinador/planos/plano-1");
            entrada_vazia.chave_idempotencia = Some("   ".to_string());
            assert!(estado.executar_requisicao(entrada_vazia).await.is_err());

            // Aceita deserializacao via camelCase e snake_case.
            let deserializada: EntradaRequisicaoApi = serde_json::from_value(json!({
                "caminho": "/alunos",
                "chaveIdempotencia": "chave-camel-1"
            }))
            .expect("camelCase deve deserializar");
            assert_eq!(
                deserializada.chave_idempotencia.as_deref(),
                Some("chave-camel-1")
            );
        });
    }

    #[test]
    fn devolve_a_hora_do_servidor_do_cabecalho_date() {
        rodar_async(async {
            let transporte = TransporteMock::novo(|_req| async move {
                Ok(RespostaHttpInterna {
                    data: Some("Fri, 01 Jan 2027 12:00:00 GMT".to_string()),
                    ..resposta_json(200, json!({ "status": "UP" }))
                })
            });
            let estado = EstadoSessao::com_dependencias(
                &config_dev(),
                Arc::new(CofreEmMemoria::novo()),
                transporte,
            );

            let (resp, _) = estado
                .executar_requisicao(entrada_get("/actuator/health"))
                .await
                .unwrap();

            assert_eq!(
                resp.data_servidor.as_deref(),
                Some("Fri, 01 Jan 2027 12:00:00 GMT")
            );
        });
    }

    /// Grava só enquanto restar permissão: a pessoa negando o pedido do chaveiro do macOS.
    /// `trancado` nega também a leitura e o apagamento.
    struct CofreQueNega {
        dentro: CofreEmMemoria,
        gravacoes: AtomicUsize,
        trancado: AtomicBool,
    }

    impl CofreQueNega {
        fn conferir_tranca(&self) -> Result<(), ErroDesktop> {
            if self.trancado.load(Ordering::SeqCst) {
                return Err(ErroDesktop::Interno("Cofre trancado.".to_string()));
            }
            Ok(())
        }
    }

    impl CofreCredenciais for CofreQueNega {
        fn salvar(&self, servico: &str, conta: &str, segredo: &str) -> Result<(), ErroDesktop> {
            if self.gravacoes.load(Ordering::SeqCst) == 0 {
                return Err(ErroDesktop::Interno("Gravação negada.".to_string()));
            }
            self.gravacoes.fetch_sub(1, Ordering::SeqCst);
            self.dentro.salvar(servico, conta, segredo)
        }

        fn ler(&self, servico: &str, conta: &str) -> Result<Option<String>, ErroDesktop> {
            self.conferir_tranca()?;
            self.dentro.ler(servico, conta)
        }

        fn apagar(&self, servico: &str, conta: &str) -> Result<(), ErroDesktop> {
            self.conferir_tranca()?;
            self.dentro.apagar(servico, conta)
        }
    }

    fn sessao_com_cofre_que_nega() -> (Arc<CofreQueNega>, Arc<TransporteMock>, EstadoSessao) {
        let cofre = Arc::new(CofreQueNega {
            dentro: CofreEmMemoria::novo(),
            gravacoes: AtomicUsize::new(usize::MAX),
            trancado: AtomicBool::new(false),
        });
        let transporte = TransporteMock::novo(|req| async move {
            let sessao = json!({
                "accessToken": "token-novo",
                "refreshToken": "refresh-2",
                "usuario": { "id": "treinador-1" },
                "marca": { "id": "consultoria-1" }
            });
            Ok(resposta_json(
                200,
                if req.url.ends_with("/eu/mfa/ativar") {
                    json!({ "codigosDeRecuperacao": ["ABC-123"], "sessao": sessao })
                } else {
                    sessao
                },
            ))
        });
        let estado =
            EstadoSessao::com_dependencias(&config_dev(), cofre.clone(), transporte.clone());
        estado
            .definir_tokens(EntradaDefinirTokens {
                access_token: "token".to_string(),
                refresh_token: Some("refresh-1".to_string()),
                usuario_id: Some("treinador-1".to_string()),
                consultoria_id: Some("consultoria-1".to_string()),
            })
            .unwrap();
        (cofre, transporte, estado)
    }

    fn refresh_enviado(requisicao: &RequisicaoHttpInterna) -> String {
        match &requisicao.corpo {
            CorpoHttpInterno::Json(corpo) => corpo["refreshToken"].as_str().unwrap().to_string(),
            outro => panic!("corpo inesperado: {outro:?}"),
        }
    }

    #[test]
    fn cofre_que_nao_grava_segura_o_refresh_antes_de_sair_para_a_rede() {
        rodar_async(async {
            let (cofre, transporte, estado) = sessao_com_cofre_que_nega();
            cofre.gravacoes.store(0, Ordering::SeqCst);

            assert!(estado.renovar_sessao_comando(None).await.is_err());
            assert!(transporte.chamadas().is_empty());
            let guardado = ler_registro_cofre(cofre.as_ref(), AmbienteDesktop::Dev).unwrap();
            assert_eq!(guardado.unwrap().refresh_token, "refresh-1");
        });
    }

    #[test]
    fn segunda_gravacao_negada_nao_reenvia_o_refresh_ja_usado() {
        rodar_async(async {
            let (cofre, transporte, estado) = sessao_com_cofre_que_nega();
            cofre.gravacoes.store(1, Ordering::SeqCst);

            let (resposta, _) = estado.renovar_sessao_comando(None).await.unwrap();
            assert!(matches!(
                resposta,
                RespostaRenovacaoDesktop::Renovada { .. }
            ));

            // Ainda negando: nada sai.
            assert!(estado.renovar_sessao_comando(None).await.is_err());
            assert_eq!(transporte.chamadas().len(), 1);

            cofre.gravacoes.store(usize::MAX, Ordering::SeqCst);
            estado.renovar_sessao_comando(None).await.unwrap();
            assert_eq!(refresh_enviado(&transporte.chamadas()[1]), "refresh-2");
            let guardado = ler_registro_cofre(cofre.as_ref(), AmbienteDesktop::Dev).unwrap();
            assert_eq!(guardado.unwrap().refresh_token, "refresh-2");
        });
    }

    #[test]
    fn cofre_que_nega_na_mesma_conta_entrega_a_resposta_e_usa_o_token_novo() {
        rodar_async(async {
            let (cofre, transporte, estado) = sessao_com_cofre_que_nega();
            cofre.gravacoes.store(0, Ordering::SeqCst);

            let (resposta, _) = estado
                .executar_requisicao(entrada_get("/eu/mfa/ativar"))
                .await
                .unwrap();
            let corpo = resposta.corpo_json.unwrap();
            assert_eq!(corpo["codigosDeRecuperacao"][0], "ABC-123");
            assert!(corpo["sessao"].get("refreshToken").is_none());

            estado
                .executar_requisicao(entrada_get("/alunos"))
                .await
                .unwrap();
            assert_eq!(
                transporte.chamadas()[1].autorizacao.as_deref(),
                Some("token-novo")
            );
            let guardado = ler_registro_cofre(cofre.as_ref(), AmbienteDesktop::Dev).unwrap();
            assert_eq!(guardado.unwrap().refresh_token, "refresh-1");
            let em_uso = estado.registro_atual().unwrap().unwrap();
            assert_eq!(em_uso.refresh_token, "refresh-2");

            // Resposta de outra conta não vira pendente: segue como erro.
            estado.metadados.write().unwrap().usuario_id = Some("outra".to_string());
            estado.esquecer_pendente();
            assert!(
                estado
                    .executar_requisicao(entrada_get("/eu/mfa/ativar"))
                    .await
                    .is_err()
            );
            assert!(estado.registro_pendente.read().unwrap().is_none());
        });
    }

    #[test]
    fn encerrar_com_cofre_trancado_limpa_a_memoria_e_ainda_faz_logout() {
        rodar_async(async {
            let (cofre, transporte, estado) = sessao_com_cofre_que_nega();
            cofre.trancado.store(true, Ordering::SeqCst);
            let geracao = estado.geracao_atual();

            assert!(estado.encerrar_sessao(None, true).await.is_err());

            assert!(estado.access_token.read().unwrap().is_none());
            assert!(estado.metadados.read().unwrap().usuario_id.is_none());
            assert!(estado.geracao_atual() > geracao);
            let logout = &transporte.chamadas()[0];
            assert!(logout.url.ends_with("/auth/logout"));
            assert_eq!(logout.autorizacao.as_deref(), Some("token"));
        });
    }

    #[test]
    fn encerrar_sem_conseguir_apagar_esquece_o_pendente_e_o_revoga() {
        rodar_async(async {
            let (cofre, transporte, estado) = sessao_com_cofre_que_nega();
            cofre.gravacoes.store(1, Ordering::SeqCst);
            estado.renovar_sessao_comando(None).await.unwrap();
            cofre.trancado.store(true, Ordering::SeqCst);

            assert!(estado.encerrar_sessao(None, true).await.is_err());

            assert_eq!(refresh_enviado(&transporte.chamadas()[1]), "refresh-2");
            assert!(estado.registro_pendente.read().unwrap().is_none());
        });
    }

    fn resposta_html(status: u16) -> RespostaHttpInterna {
        RespostaHttpInterna {
            status,
            content_type: Some("text/html; charset=UTF-8".to_string()),
            data: None,
            corpo: b"<!DOCTYPE html><title>Just a moment...</title>".to_vec(),
        }
    }

    /// Sessão com refresh no cofre e sem access: cada renovação recebe a próxima resposta da fila.
    fn sessao_com_respostas(
        respostas: Vec<Result<RespostaHttpInterna, ErroTransporte>>,
    ) -> (Arc<CofreEmMemoria>, EstadoSessao) {
        let cofre = Arc::new(CofreEmMemoria::novo());
        salvar_registro_cofre(
            cofre.as_ref(),
            AmbienteDesktop::Dev,
            &RegistroCofre {
                refresh_token: "refresh-1".to_string(),
                usuario_id: Some("u-1".to_string()),
                consultoria_id: Some("c-1".to_string()),
            },
        )
        .unwrap();
        let fila = Arc::new(StdMutex::new(VecDeque::from(respostas)));
        let transporte = TransporteMock::novo(move |_| {
            let proxima = fila.lock().unwrap().pop_front().expect("resposta prevista");
            async move { proxima }
        });
        let estado = EstadoSessao::com_dependencias(&config_dev(), cofre.clone(), transporte);
        (cofre, estado)
    }

    #[test]
    fn resposta_perdida_na_rotacao_pede_novo_login_sem_acesso_retirado() {
        rodar_async(async {
            let (cofre, estado) = sessao_com_respostas(vec![
                Err(ErroTransporte::SemConexao("caiu".to_string())),
                Ok(resposta_json(401, json!({ "codigo": "SESSAO_EXPIRADA" }))),
            ]);

            let (primeira, _) = estado.renovar_sessao_comando(None).await.unwrap();
            assert!(matches!(
                primeira,
                RespostaRenovacaoDesktop::SemConexao { .. }
            ));
            assert_eq!(cofre.quantidade(), 1);

            let (segunda, evento) = estado.renovar_sessao_comando(None).await.unwrap();
            assert!(matches!(
                segunda,
                RespostaRenovacaoDesktop::Encerrada {
                    acesso_retirado: false
                }
            ));
            assert_eq!(evento.unwrap().motivo.as_deref(), Some("sessao_revogada"));
            assert_eq!(cofre.quantidade(), 0);
        });
    }

    #[test]
    fn so_a_recusa_com_codigo_da_api_encerra_a_sessao() {
        rodar_async(async {
            for resposta in [
                resposta_html(403),
                resposta_html(401),
                resposta_html(200),
                resposta_html(404),
                resposta_json(401, json!({ "message": "sem código" })),
                resposta_json(403, json!({ "codigo": "OUTRO" })),
                resposta_json(403, json!({ "codigo": "SESSAO_EXPIRADA" })),
                resposta_json(200, json!({ "outra": "coisa" })),
            ] {
                let status = resposta.status;
                let (cofre, estado) = sessao_com_respostas(vec![Ok(resposta)]);
                let (renovacao, evento) = estado.renovar_sessao_comando(None).await.unwrap();
                assert!(
                    matches!(renovacao, RespostaRenovacaoDesktop::SemConexao { .. }),
                    "status {status}"
                );
                assert!(evento.is_none());
                assert_eq!(cofre.quantidade(), 1, "status {status}");
            }

            let (cofre, estado) = sessao_com_respostas(vec![Ok(resposta_json(
                403,
                json!({ "codigo": "ACESSO_BLOQUEADO" }),
            ))]);
            let (renovacao, _) = estado.renovar_sessao_comando(None).await.unwrap();
            assert!(matches!(
                renovacao,
                RespostaRenovacaoDesktop::Encerrada {
                    acesso_retirado: false
                }
            ));
            assert_eq!(cofre.quantidade(), 0);
        });
    }

    #[test]
    fn acesso_retirado_chega_a_quem_chamou_e_ao_evento() {
        rodar_async(async {
            let (cofre, estado) = sessao_com_respostas(vec![
                Ok(resposta_json(401, json!({ "codigo": "TOKEN_EXPIRADO" }))),
                Ok(resposta_json(401, json!({ "codigo": "ACESSO_RETIRADO" }))),
            ]);

            let (resposta, evento) = estado
                .executar_requisicao(entrada_get("/eu"))
                .await
                .unwrap();

            assert!(resposta.sessao_encerrada);
            assert!(resposta.acesso_retirado);
            assert_eq!(evento.unwrap().motivo.as_deref(), Some("acesso_retirado"));
            assert_eq!(cofre.quantidade(), 0);

            // Quem renova depois, já sem credencial, ouve o mesmo; a sessão seguinte começa limpa.
            let (renovacao, _) = estado.renovar_sessao_comando(None).await.unwrap();
            assert!(matches!(
                renovacao,
                RespostaRenovacaoDesktop::Encerrada {
                    acesso_retirado: true
                }
            ));
            estado
                .definir_tokens(EntradaDefinirTokens {
                    access_token: "token".to_string(),
                    refresh_token: None,
                    usuario_id: Some("u-2".to_string()),
                    consultoria_id: None,
                })
                .unwrap();
            assert!(!estado.acesso_retirado.load(Ordering::Acquire));
        });
    }

    #[test]
    fn bloqueio_de_borda_em_rota_comum_conta_como_sem_conexao() {
        rodar_async(async {
            for status in [401, 403] {
                let (cofre, estado) = sessao_com_respostas(vec![Ok(resposta_html(status))]);
                let (resposta, evento) = estado
                    .executar_requisicao(entrada_get("/eu"))
                    .await
                    .unwrap();
                assert_eq!(resposta.status, 0);
                assert!(!resposta.sessao_encerrada);
                assert!(evento.is_none());
                assert_eq!(cofre.quantidade(), 1);
            }
        });
    }
}
