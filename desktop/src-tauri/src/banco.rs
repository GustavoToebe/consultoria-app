use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use aes_gcm::aead::{Aead, Payload};
use aes_gcm::{Aes256Gcm, KeyInit, Nonce};
use base64::Engine;
use base64::engine::general_purpose::STANDARD as BASE64_PADRAO;
use chrono::Utc;
use rand::RngCore;
use rand::rngs::OsRng;
use rusqlite::{Connection, OpenFlags, OptionalExtension, params};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Emitter, Manager, State};
use uuid::Uuid;

use crate::config::{AmbienteDesktop, ConfigDesktop};
use crate::erro::{ErroDesktop, sanitizar_mensagem};
use crate::relogio;
use crate::sessao::{EstadoSessao, ResumoEstadoSessao};

/// Evento emitido para todas as janelas sempre que o resumo da fila de sincronização mudar.
pub const EVENTO_SYNC_ESTADO: &str = "desktop://sync-estado";

/// Versão atual do esquema SQLite local do desktop.
pub const VERSAO_ESQUEMA_ATUAL: i64 = 1;

/// Janela padrão (em horas) para desbloqueio offline sem revalidação online.
pub const POLITICA_OFFLINE_HORAS_PADRAO: i64 = 8;

/// Tolerância máxima de ajuste retroativo do relógio do sistema operacional (5 minutos).
pub const TOLERANCIA_RELOGIO_ATRASADO_SEGUNDOS: i64 = 5 * 60;

const VERSAO_ENVELOPE_CIFRADO: u8 = 0x01;
const TAMANHO_CHAVE_BYTES: usize = 32;
const TAMANHO_NONCE_BYTES: usize = 12;
const TAMANHO_TAG_GCM_BYTES: usize = 16;

const TABELA_KV: &str = "kv_registros";
const TABELA_RASCUNHOS: &str = "rascunhos";
const TABELA_FILA: &str = "fila_sincronizacao";
const MAXIMO_BACKUPS_POR_CONTA: usize = 2;

/// Estado de um rascunho armazenado localmente.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum EstadoRascunho {
    SalvoLocal,
    Sincronizando,
    Sincronizado,
    PrecisaRevisao,
}

impl EstadoRascunho {
    pub fn como_str(self) -> &'static str {
        match self {
            Self::SalvoLocal => "salvo_local",
            Self::Sincronizando => "sincronizando",
            Self::Sincronizado => "sincronizado",
            Self::PrecisaRevisao => "precisa_revisao",
        }
    }

    pub fn de_str(valor: &str) -> Result<Self, ErroDesktop> {
        match valor {
            "salvo_local" => Ok(Self::SalvoLocal),
            "sincronizando" => Ok(Self::Sincronizando),
            "sincronizado" => Ok(Self::Sincronizado),
            "precisa_revisao" => Ok(Self::PrecisaRevisao),
            _ => Err(ErroDesktop::Interno(
                "Estado de rascunho inválido no banco local.".to_string(),
            )),
        }
    }
}

/// Estado de um item na fila de sincronização offline.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum EstadoItemFila {
    Pendente,
    Sincronizando,
    Conflito,
    Erro,
    Concluido,
    Descartado,
}

impl EstadoItemFila {
    pub fn como_str(self) -> &'static str {
        match self {
            Self::Pendente => "pendente",
            Self::Sincronizando => "sincronizando",
            Self::Conflito => "conflito",
            Self::Erro => "erro",
            Self::Concluido => "concluido",
            Self::Descartado => "descartado",
        }
    }

    pub fn de_str(valor: &str) -> Result<Self, ErroDesktop> {
        match valor {
            "pendente" => Ok(Self::Pendente),
            "sincronizando" => Ok(Self::Sincronizando),
            "conflito" => Ok(Self::Conflito),
            "erro" => Ok(Self::Erro),
            "concluido" => Ok(Self::Concluido),
            "descartado" => Ok(Self::Descartado),
            _ => Err(ErroDesktop::Interno(
                "Estado de item da fila inválido no banco local.".to_string(),
            )),
        }
    }
}

/// Estado agregado exibido na BarraDeEstadoDesktop em todas as janelas.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum EstadoGeralSync {
    Sincronizado,
    SalvoLocalmente,
    Sincronizando,
    PrecisaRevisao,
}

/// Resumo numérico e estado geral da fila de sincronização offline.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResumoFilaSync {
    pub pendentes: u64,
    pub sincronizando: u64,
    pub conflitos: u64,
    pub erros: u64,
    pub estado_geral: EstadoGeralSync,
}

impl ResumoFilaSync {
    pub fn vazio() -> Self {
        Self {
            pendentes: 0,
            sincronizando: 0,
            conflitos: 0,
            erros: 0,
            estado_geral: EstadoGeralSync::Sincronizado,
        }
    }
}

/// Rascunho descriptografado retornado pela camada de persistência local.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RascunhoLocal {
    pub id: String,
    pub tipo: String,
    pub recurso_id: String,
    pub revisao_original: Option<String>,
    pub payload_json: String,
    pub estado: EstadoRascunho,
    pub atualizado_em: i64,
}

/// Dados opcionais para enfileirar a sincronização junto com o salvamento do rascunho.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EntradaItemFila {
    pub id: Option<String>,
    pub chave_idempotencia: String,
    pub metodo: String,
    pub caminho_api: String,
    pub revisao_original: Option<String>,
    pub payload_json: String,
}

/// Entrada do comando de salvamento de rascunho (com enfileiramento atômico opcional).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EntradaSalvarRascunho {
    pub id: String,
    pub tipo: String,
    pub recurso_id: String,
    pub revisao_original: Option<String>,
    pub payload_json: String,
    pub estado: Option<EstadoRascunho>,
    pub enfileirar: Option<EntradaItemFila>,
}

/// Item descriptografado da fila de sincronização offline.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ItemFilaSincronizacao {
    pub id: String,
    pub chave_idempotencia: String,
    pub metodo: String,
    pub caminho_api: String,
    pub revisao_original: Option<String>,
    pub payload_json: String,
    pub estado: EstadoItemFila,
    pub tentativas: i64,
    pub erro_sanitizado: Option<String>,
    pub rascunho_id: Option<String>,
    pub criado_em: i64,
    pub atualizado_em: i64,
}

/// Retorno do salvamento atômico de rascunho + item opcional na fila.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResultadoSalvarRascunho {
    pub rascunho: RascunhoLocal,
    pub item_fila: Option<ItemFilaSincronizacao>,
    pub fila_duplicada_ignorada: bool,
    pub resumo_fila: ResumoFilaSync,
}

/// Motivo detalhado da avaliação da política de desbloqueio offline.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum MotivoDesbloqueioOffline {
    Valido,
    SemAutorizacaoAnterior,
    Expirado,
    RelogioRetrocedido,
}

/// Resultado da verificação da política de desbloqueio offline (8h + anti-retrocesso).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResultadoDesbloqueioOffline {
    pub permitido: bool,
    pub motivo: MotivoDesbloqueioOffline,
    pub ultima_autorizacao_online_utc: Option<i64>,
    pub politica_offline_horas: i64,
    pub segundos_restantes: i64,
}

/// Metadados seguros retornados após criar backup consistente pré-migração.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResultadoBackupBanco {
    pub nome_arquivo: String,
    pub versao_esquema: i64,
    pub criado_em_utc: i64,
}

/// Informações retornadas ao abrir o banco local de uma conta.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InfoBancoAberto {
    pub ambiente: AmbienteDesktop,
    pub computador_compartilhado: bool,
    pub versao_esquema: i64,
    pub resumo_fila: ResumoFilaSync,
}

/// O que se sabe de um banco em disco sem abrir a conta: estados e chaves do KV são texto claro, o cofre não entra.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SituacaoBancoEmDisco {
    pub ultima_autorizacao_online_utc: Option<i64>,
    /// Itens da fila, rascunhos que o servidor ainda não tem e o chave-valor fora da cópia do Início (na dúvida conta).
    pub por_enviar: u64,
}

/// Nome do serviço no cofre nativo do SO para a chave de criptografia do banco local.
pub fn nome_servico_cofre_banco(ambiente: AmbienteDesktop) -> &'static str {
    match ambiente {
        AmbienteDesktop::Producao => "app.overtraining.desktop.db.producao",
        AmbienteDesktop::Piloto => "app.overtraining.desktop.db.piloto",
        AmbienteDesktop::Dev => "app.overtraining.desktop.db.dev",
    }
}

fn ambiente_como_str(ambiente: AmbienteDesktop) -> &'static str {
    match ambiente {
        AmbienteDesktop::Producao => "producao",
        AmbienteDesktop::Piloto => "piloto",
        AmbienteDesktop::Dev => "dev",
    }
}

/// Gera identificador SHA-256 opaco para o par `(ambiente, consultoria_id, usuario_id)`.
/// Não contém e-mail, nome da consultoria nem dados pessoais.
pub fn hash_opaco_conta(
    ambiente: AmbienteDesktop,
    consultoria_id: &str,
    usuario_id: &str,
) -> Result<String, ErroDesktop> {
    let consultoria = consultoria_id.trim();
    let usuario = usuario_id.trim();
    if consultoria.is_empty() || usuario.is_empty() {
        return Err(ErroDesktop::ConfiguracaoInvalida(
            "Identificadores da consultoria e do usuário são obrigatórios para abrir o banco local."
                .to_string(),
        ));
    }

    let mut hasher = Sha256::new();
    hasher.update(b"overtraining:banco:v1:");
    hasher.update(ambiente_como_str(ambiente).as_bytes());
    hasher.update(b":");
    hasher.update(consultoria.as_bytes());
    hasher.update(b":");
    hasher.update(usuario.as_bytes());
    let digest = hasher.finalize();

    let mut hex = String::with_capacity(digest.len() * 2);
    for byte in digest {
        use std::fmt::Write as _;
        let _ = write!(&mut hex, "{byte:02x}");
    }
    Ok(hex)
}

/// Constrói o AAD (Additional Authenticated Data) vinculando tabela e chave/id do registro.
pub fn construir_aad(tabela: &str, identificador: &str) -> Vec<u8> {
    format!("v1:{tabela}:{identificador}").into_bytes()
}

/// Cifra um payload arbitrário com AES-256-GCM, nonce aleatório de 12 bytes e AAD vinculado ao registro.
pub fn cifrar_payload(
    chave: &[u8; TAMANHO_CHAVE_BYTES],
    tabela: &str,
    identificador: &str,
    texto_claro: &[u8],
) -> Result<Vec<u8>, ErroDesktop> {
    let cipher = Aes256Gcm::new_from_slice(chave).map_err(|_| {
        ErroDesktop::Interno("Falha ao inicializar criptografia do banco local.".to_string())
    })?;

    let mut nonce_bytes = [0u8; TAMANHO_NONCE_BYTES];
    OsRng.fill_bytes(&mut nonce_bytes);
    let nonce = Nonce::from_slice(&nonce_bytes);
    let aad = construir_aad(tabela, identificador);

    let cifrado = cipher
        .encrypt(
            nonce,
            Payload {
                msg: texto_claro,
                aad: &aad,
            },
        )
        .map_err(|_| {
            ErroDesktop::Interno("Não foi possível proteger os dados locais.".to_string())
        })?;

    let mut envelope = Vec::with_capacity(1 + TAMANHO_NONCE_BYTES + cifrado.len());
    envelope.push(VERSAO_ENVELOPE_CIFRADO);
    envelope.extend_from_slice(&nonce_bytes);
    envelope.extend_from_slice(&cifrado);
    Ok(envelope)
}

/// Decifra um payload protegido por AES-256-GCM validando versão do envelope e AAD do registro.
pub fn decifrar_payload(
    chave: &[u8; TAMANHO_CHAVE_BYTES],
    tabela: &str,
    identificador: &str,
    envelope: &[u8],
) -> Result<Vec<u8>, ErroDesktop> {
    let tamanho_minimo = 1 + TAMANHO_NONCE_BYTES + TAMANHO_TAG_GCM_BYTES;
    if envelope.len() < tamanho_minimo || envelope[0] != VERSAO_ENVELOPE_CIFRADO {
        return Err(ErroDesktop::NaoAutorizado(
            "Os dados locais cifrados estão corrompidos ou incompatíveis.".to_string(),
        ));
    }

    let cipher = Aes256Gcm::new_from_slice(chave).map_err(|_| {
        ErroDesktop::Interno("Falha ao inicializar criptografia do banco local.".to_string())
    })?;

    let nonce = Nonce::from_slice(&envelope[1..1 + TAMANHO_NONCE_BYTES]);
    let ciphertext = &envelope[1 + TAMANHO_NONCE_BYTES..];
    let aad = construir_aad(tabela, identificador);

    cipher
        .decrypt(
            nonce,
            Payload {
                msg: ciphertext,
                aad: &aad,
            },
        )
        .map_err(|_| {
            ErroDesktop::NaoAutorizado(
                "Falha ao validar a integridade dos dados locais cifrados.".to_string(),
            )
        })
}

/// Contrato abstrato do provedor de chaves de criptografia do banco local.
/// Permite substituir o cofre nativo do SO por uma implementação em memória nos testes unitários.
pub trait ProvedorChaveBanco: Send + Sync {
    fn ler(
        &self,
        servico: &str,
        conta: &str,
    ) -> Result<Option<[u8; TAMANHO_CHAVE_BYTES]>, ErroDesktop>;
    fn salvar(
        &self,
        servico: &str,
        conta: &str,
        chave: &[u8; TAMANHO_CHAVE_BYTES],
    ) -> Result<(), ErroDesktop>;
    fn apagar(&self, servico: &str, conta: &str) -> Result<(), ErroDesktop>;

    fn obter_ou_criar(
        &self,
        servico: &str,
        conta: &str,
    ) -> Result<[u8; TAMANHO_CHAVE_BYTES], ErroDesktop> {
        if let Some(existente) = self.ler(servico, conta)? {
            return Ok(existente);
        }
        let mut nova_chave = [0u8; TAMANHO_CHAVE_BYTES];
        OsRng.fill_bytes(&mut nova_chave);
        self.salvar(servico, conta, &nova_chave)?;
        Ok(nova_chave)
    }
}

/// Implementação real apoiada no cofre nativo do sistema operacional (`keyring`).
#[derive(Debug, Default)]
pub struct ProvedorChaveSistema;

impl ProvedorChaveBanco for ProvedorChaveSistema {
    fn ler(
        &self,
        servico: &str,
        conta: &str,
    ) -> Result<Option<[u8; TAMANHO_CHAVE_BYTES]>, ErroDesktop> {
        let entrada = keyring::Entry::new(servico, conta).map_err(|_| {
            ErroDesktop::Interno(
                "Não foi possível acessar o cofre do sistema para a chave do banco local."
                    .to_string(),
            )
        })?;

        match entrada.get_password() {
            Ok(codificada) => {
                let bytes = BASE64_PADRAO.decode(codificada.trim()).map_err(|_| {
                    ErroDesktop::Interno(
                        "Chave do banco local armazenada em formato inválido no cofre do sistema."
                            .to_string(),
                    )
                })?;
                if bytes.len() != TAMANHO_CHAVE_BYTES {
                    return Err(ErroDesktop::Interno(
                        "Tamanho inválido da chave do banco local no cofre do sistema.".to_string(),
                    ));
                }
                let mut chave = [0u8; TAMANHO_CHAVE_BYTES];
                chave.copy_from_slice(&bytes);
                Ok(Some(chave))
            }
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(_) => Err(ErroDesktop::Interno(
                "Não foi possível ler a chave do banco local no cofre do sistema.".to_string(),
            )),
        }
    }

    fn salvar(
        &self,
        servico: &str,
        conta: &str,
        chave: &[u8; TAMANHO_CHAVE_BYTES],
    ) -> Result<(), ErroDesktop> {
        let entrada = keyring::Entry::new(servico, conta).map_err(|_| {
            ErroDesktop::Interno(
                "Não foi possível acessar o cofre do sistema para salvar a chave do banco local."
                    .to_string(),
            )
        })?;
        let codificada = BASE64_PADRAO.encode(chave);
        entrada.set_password(&codificada).map_err(|_| {
            ErroDesktop::Interno(
                "Não foi possível salvar a chave do banco local no cofre do sistema.".to_string(),
            )
        })
    }

    fn apagar(&self, servico: &str, conta: &str) -> Result<(), ErroDesktop> {
        let entrada = keyring::Entry::new(servico, conta).map_err(|_| {
            ErroDesktop::Interno(
                "Não foi possível acessar o cofre do sistema para remover a chave do banco local."
                    .to_string(),
            )
        })?;
        match entrada.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(_) => Err(ErroDesktop::Interno(
                "Não foi possível remover a chave do banco local do cofre do sistema.".to_string(),
            )),
        }
    }
}

struct LinhaRascunhoBruta {
    id: String,
    tipo: String,
    recurso_id: String,
    revisao_original: Option<String>,
    payload_cifrado: Vec<u8>,
    estado_str: String,
    atualizado_em: i64,
}

struct LinhaFilaBruta {
    id: String,
    chave_idempotencia: String,
    metodo: String,
    caminho_api: String,
    revisao_original: Option<String>,
    payload_cifrado: Vec<u8>,
    estado_str: String,
    tentativas: i64,
    erro_sanitizado: Option<String>,
    rascunho_id: Option<String>,
    criado_em: i64,
    atualizado_em: i64,
}

fn mapear_linha_rascunho(row: &rusqlite::Row<'_>) -> rusqlite::Result<LinhaRascunhoBruta> {
    Ok(LinhaRascunhoBruta {
        id: row.get(0)?,
        tipo: row.get(1)?,
        recurso_id: row.get(2)?,
        revisao_original: row.get(3)?,
        payload_cifrado: row.get(4)?,
        estado_str: row.get(5)?,
        atualizado_em: row.get(6)?,
    })
}

fn mapear_linha_fila(row: &rusqlite::Row<'_>) -> rusqlite::Result<LinhaFilaBruta> {
    Ok(LinhaFilaBruta {
        id: row.get(0)?,
        chave_idempotencia: row.get(1)?,
        metodo: row.get(2)?,
        caminho_api: row.get(3)?,
        revisao_original: row.get(4)?,
        payload_cifrado: row.get(5)?,
        estado_str: row.get(6)?,
        tentativas: row.get(7)?,
        erro_sanitizado: row.get(8)?,
        rascunho_id: row.get(9)?,
        criado_em: row.get(10)?,
        atualizado_em: row.get(11)?,
    })
}

fn decifrar_linha_fila(
    chave: &[u8; TAMANHO_CHAVE_BYTES],
    linha: LinhaFilaBruta,
) -> Result<ItemFilaSincronizacao, ErroDesktop> {
    let claro = decifrar_payload(chave, TABELA_FILA, &linha.id, &linha.payload_cifrado)?;
    let payload_json = String::from_utf8(claro).map_err(|_| {
        ErroDesktop::Interno("Conteúdo do item da fila não está em UTF-8 válido.".to_string())
    })?;
    Ok(ItemFilaSincronizacao {
        id: linha.id,
        chave_idempotencia: linha.chave_idempotencia,
        metodo: linha.metodo,
        caminho_api: linha.caminho_api,
        revisao_original: linha.revisao_original,
        payload_json,
        estado: EstadoItemFila::de_str(&linha.estado_str)?,
        tentativas: linha.tentativas,
        erro_sanitizado: linha.erro_sanitizado,
        rascunho_id: linha.rascunho_id,
        criado_em: linha.criado_em,
        atualizado_em: linha.atualizado_em,
    })
}

/// Instância ativa do banco local isolado de uma conta.
pub struct BancoConta {
    conexao: Connection,
    chave: [u8; TAMANHO_CHAVE_BYTES],
    ambiente: AmbienteDesktop,
    hash_conta: String,
    caminho_arquivo: Option<PathBuf>,
    diretorio_bancos: PathBuf,
    computador_compartilhado: bool,
    servico_cofre: &'static str,
}

impl BancoConta {
    /// Abre (ou cria) o banco isolado para `(ambiente, consultoria_id, usuario_id)`.
    /// Em `computador_compartilhado = true`, mantém tudo apenas em memória com chave efêmera.
    pub fn abrir(
        diretorio_bancos: &Path,
        ambiente: AmbienteDesktop,
        consultoria_id: &str,
        usuario_id: &str,
        computador_compartilhado: bool,
        provedor_chave: &dyn ProvedorChaveBanco,
    ) -> Result<Self, ErroDesktop> {
        let hash_conta = hash_opaco_conta(ambiente, consultoria_id, usuario_id)?;
        let servico_cofre = nome_servico_cofre_banco(ambiente);

        let (conexao, chave, caminho_arquivo) = if computador_compartilhado {
            let mut chave_efemera = [0u8; TAMANHO_CHAVE_BYTES];
            OsRng.fill_bytes(&mut chave_efemera);
            let conn = Connection::open_in_memory().map_err(|_| {
                ErroDesktop::Interno(
                    "Não foi possível inicializar o banco temporário em memória.".to_string(),
                )
            })?;
            configurar_pragmas(&conn, true)?;
            (conn, chave_efemera, None)
        } else {
            fs::create_dir_all(diretorio_bancos).map_err(|_| {
                ErroDesktop::Interno(
                    "Não foi possível preparar o diretório de dados locais.".to_string(),
                )
            })?;
            let caminho = diretorio_bancos.join(format!("{hash_conta}.sqlite3"));
            let chave = provedor_chave.obter_ou_criar(servico_cofre, &hash_conta)?;
            let existia = caminho.exists();
            let conn = Connection::open(&caminho).map_err(|_| {
                ErroDesktop::Interno(
                    "Não foi possível abrir o arquivo do banco de dados local.".to_string(),
                )
            })?;
            // Antes de qualquer pragma ou escrita: banco mais novo que o aplicativo é recusado intacto.
            let versao: i64 = conn
                .query_row("PRAGMA user_version", [], |linha| linha.get(0))
                .map_err(|_| {
                    ErroDesktop::Interno(
                        "Não foi possível ler a versão do banco de dados local.".to_string(),
                    )
                })?;
            if versao > VERSAO_ESQUEMA_ATUAL {
                return Err(ErroDesktop::BancoMaisNovo);
            }
            configurar_pragmas(&conn, false)?;
            // Primeira abertura depois de uma versão que muda o esquema: cópia antes de migrar.
            if existia && versao < VERSAO_ESQUEMA_ATUAL {
                copiar_banco(&conn, diretorio_bancos, &hash_conta, versao)?;
            }
            (conn, chave, Some(caminho))
        };

        inicializar_esquema(&conexao, ambiente)?;
        recuperar_itens_presos_sincronizando(&conexao)?;

        Ok(Self {
            conexao,
            chave,
            ambiente,
            hash_conta,
            caminho_arquivo,
            diretorio_bancos: diretorio_bancos.to_path_buf(),
            computador_compartilhado,
            servico_cofre,
        })
    }

    pub fn ambiente(&self) -> AmbienteDesktop {
        self.ambiente
    }

    pub fn hash_conta(&self) -> &str {
        &self.hash_conta
    }

    pub fn computador_compartilhado(&self) -> bool {
        self.computador_compartilhado
    }

    pub fn caminho_arquivo(&self) -> Option<&Path> {
        self.caminho_arquivo.as_deref()
    }

    pub fn info(&self) -> Result<InfoBancoAberto, ErroDesktop> {
        let resumo_fila = self.resumo_fila()?;
        Ok(InfoBancoAberto {
            ambiente: self.ambiente,
            computador_compartilhado: self.computador_compartilhado,
            versao_esquema: VERSAO_ESQUEMA_ATUAL,
            resumo_fila,
        })
    }

    // ---- KV protegido (AES-256-GCM) ----

    pub fn kv_ler(&self, chave: &str) -> Result<Option<String>, ErroDesktop> {
        let blob: Option<Vec<u8>> = self
            .conexao
            .query_row(
                "SELECT valor_cifrado FROM kv_registros WHERE chave = ?1",
                params![chave],
                |linha| linha.get(0),
            )
            .optional()
            .map_err(|_| {
                ErroDesktop::Interno("Falha ao consultar registro no banco local.".to_string())
            })?;

        match blob {
            None => Ok(None),
            Some(envelope) => {
                let claro = decifrar_payload(&self.chave, TABELA_KV, chave, &envelope)?;
                let texto = String::from_utf8(claro).map_err(|_| {
                    ErroDesktop::Interno(
                        "Conteúdo do registro local não está em UTF-8 válido.".to_string(),
                    )
                })?;
                Ok(Some(texto))
            }
        }
    }

    pub fn kv_gravar(&self, chave: &str, valor: &str) -> Result<(), ErroDesktop> {
        if chave.trim().is_empty() {
            return Err(ErroDesktop::ConfiguracaoInvalida(
                "A chave do registro local não pode ser vazia.".to_string(),
            ));
        }
        let cifrado = cifrar_payload(&self.chave, TABELA_KV, chave, valor.as_bytes())?;
        let agora = Utc::now().timestamp();
        self.conexao
            .execute(
                "INSERT INTO kv_registros (chave, valor_cifrado, atualizado_em)
                 VALUES (?1, ?2, ?3)
                 ON CONFLICT(chave) DO UPDATE SET
                   valor_cifrado = excluded.valor_cifrado,
                   atualizado_em = excluded.atualizado_em",
                params![chave, cifrado, agora],
            )
            .map_err(|_| {
                ErroDesktop::Interno("Falha ao gravar registro no banco local.".to_string())
            })?;
        Ok(())
    }

    pub fn kv_remover(&mut self, chaves: &[String]) -> Result<(), ErroDesktop> {
        if chaves.is_empty() {
            return Ok(());
        }
        let tx = self.conexao.transaction().map_err(|_| {
            ErroDesktop::Interno(
                "Falha ao iniciar transação de remoção no banco local.".to_string(),
            )
        })?;
        {
            let mut stmt = tx
                .prepare("DELETE FROM kv_registros WHERE chave = ?1")
                .map_err(|_| {
                    ErroDesktop::Interno(
                        "Falha ao preparar remoção de registros no banco local.".to_string(),
                    )
                })?;
            for chave in chaves {
                stmt.execute(params![chave]).map_err(|_| {
                    ErroDesktop::Interno("Falha ao remover registro do banco local.".to_string())
                })?;
            }
        }
        tx.commit().map_err(|_| {
            ErroDesktop::Interno("Falha ao confirmar remoção no banco local.".to_string())
        })
    }

    pub fn kv_listar_chaves(&self, prefixo: Option<&str>) -> Result<Vec<String>, ErroDesktop> {
        let mut chaves = Vec::new();
        match prefixo {
            Some(pref) if !pref.is_empty() => {
                let padrao = format!("{}%", escapar_like(pref));
                let mut stmt = self
                    .conexao
                    .prepare(
                        "SELECT chave FROM kv_registros WHERE chave LIKE ?1 ESCAPE '\\' ORDER BY chave ASC",
                    )
                    .map_err(|_| {
                        ErroDesktop::Interno(
                            "Falha ao listar chaves do banco local.".to_string(),
                        )
                    })?;
                let iter = stmt
                    .query_map(params![padrao], |linha| linha.get::<_, String>(0))
                    .map_err(|_| {
                        ErroDesktop::Interno(
                            "Falha ao consultar chaves do banco local.".to_string(),
                        )
                    })?;
                for item in iter {
                    chaves.push(item.map_err(|_| {
                        ErroDesktop::Interno("Falha ao ler chave do banco local.".to_string())
                    })?);
                }
            }
            _ => {
                let mut stmt = self
                    .conexao
                    .prepare("SELECT chave FROM kv_registros ORDER BY chave ASC")
                    .map_err(|_| {
                        ErroDesktop::Interno("Falha ao listar chaves do banco local.".to_string())
                    })?;
                let iter = stmt
                    .query_map([], |linha| linha.get::<_, String>(0))
                    .map_err(|_| {
                        ErroDesktop::Interno(
                            "Falha ao consultar chaves do banco local.".to_string(),
                        )
                    })?;
                for item in iter {
                    chaves.push(item.map_err(|_| {
                        ErroDesktop::Interno("Falha ao ler chave do banco local.".to_string())
                    })?);
                }
            }
        }
        Ok(chaves)
    }

    // ---- Rascunhos + Fila de sincronização (transação atômica) ----

    /// Salva um rascunho cifrado e, opcionalmente, enfileira a sincronização na mesma transação SQLite.
    /// Se `chave_idempotencia` já existir na fila, evita duplicação e devolve o item já registrado.
    pub fn salvar_rascunho_e_enfileirar(
        &mut self,
        entrada: EntradaSalvarRascunho,
    ) -> Result<ResultadoSalvarRascunho, ErroDesktop> {
        if entrada.id.trim().is_empty()
            || entrada.tipo.trim().is_empty()
            || entrada.recurso_id.trim().is_empty()
        {
            return Err(ErroDesktop::ConfiguracaoInvalida(
                "Identificador, tipo e recurso do rascunho são obrigatórios.".to_string(),
            ));
        }

        let estado_rascunho = entrada.estado.unwrap_or(EstadoRascunho::SalvoLocal);
        let agora = Utc::now().timestamp();
        let payload_rascunho_cifrado = cifrar_payload(
            &self.chave,
            TABELA_RASCUNHOS,
            &entrada.id,
            entrada.payload_json.as_bytes(),
        )?;

        let tx = self.conexao.transaction().map_err(|_| {
            ErroDesktop::Interno("Falha ao iniciar transação de rascunho local.".to_string())
        })?;

        tx.execute(
            "INSERT INTO rascunhos (id, tipo, recurso_id, revisao_original, payload_cifrado, estado, atualizado_em)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
             ON CONFLICT(id) DO UPDATE SET
               tipo = excluded.tipo,
               recurso_id = excluded.recurso_id,
               revisao_original = excluded.revisao_original,
               payload_cifrado = excluded.payload_cifrado,
               estado = excluded.estado,
               atualizado_em = excluded.atualizado_em",
            params![
                entrada.id,
                entrada.tipo,
                entrada.recurso_id,
                entrada.revisao_original,
                payload_rascunho_cifrado,
                estado_rascunho.como_str(),
                agora,
            ],
        )
        .map_err(|_| {
            ErroDesktop::Interno("Falha ao salvar rascunho no banco local.".to_string())
        })?;

        let mut item_fila_resultado: Option<ItemFilaSincronizacao> = None;
        let mut fila_duplicada_ignorada = false;

        if let Some(item) = entrada.enfileirar {
            if item.chave_idempotencia.trim().is_empty()
                || item.metodo.trim().is_empty()
                || item.caminho_api.trim().is_empty()
            {
                return Err(ErroDesktop::ConfiguracaoInvalida(
                    "Chave de idempotência, método e caminho da API são obrigatórios na fila."
                        .to_string(),
                ));
            }

            let existente_id: Option<String> = tx
                .query_row(
                    "SELECT id FROM fila_sincronizacao WHERE chave_idempotencia = ?1",
                    params![item.chave_idempotencia],
                    |linha| linha.get(0),
                )
                .optional()
                .map_err(|_| {
                    ErroDesktop::Interno(
                        "Falha ao verificar idempotência na fila de sincronização.".to_string(),
                    )
                })?;

            if let Some(id_existente) = existente_id {
                fila_duplicada_ignorada = true;
                item_fila_resultado = Some(ler_item_fila_por_id(&tx, &self.chave, &id_existente)?);
            } else {
                let item_id = item
                    .id
                    .filter(|v| !v.trim().is_empty())
                    .unwrap_or_else(|| Uuid::new_v4().to_string());
                let metodo_upper = item.metodo.trim().to_ascii_uppercase();
                let payload_fila_cifrado = cifrar_payload(
                    &self.chave,
                    TABELA_FILA,
                    &item_id,
                    item.payload_json.as_bytes(),
                )?;

                tx.execute(
                    "INSERT INTO fila_sincronizacao (
                        id, chave_idempotencia, metodo, caminho_api, revisao_original,
                        payload_cifrado, estado, tentativas, erro_sanitizado, rascunho_id,
                        criado_em, atualizado_em
                     ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 0, NULL, ?8, ?9, ?9)",
                    params![
                        item_id,
                        item.chave_idempotencia,
                        metodo_upper,
                        item.caminho_api,
                        item.revisao_original,
                        payload_fila_cifrado,
                        EstadoItemFila::Pendente.como_str(),
                        entrada.id,
                        agora,
                    ],
                )
                .map_err(|_| {
                    ErroDesktop::Interno(
                        "Falha ao enfileirar alteração no banco local.".to_string(),
                    )
                })?;

                item_fila_resultado = Some(ItemFilaSincronizacao {
                    id: item_id,
                    chave_idempotencia: item.chave_idempotencia,
                    metodo: metodo_upper,
                    caminho_api: item.caminho_api,
                    revisao_original: item.revisao_original,
                    payload_json: item.payload_json,
                    estado: EstadoItemFila::Pendente,
                    tentativas: 0,
                    erro_sanitizado: None,
                    rascunho_id: Some(entrada.id.clone()),
                    criado_em: agora,
                    atualizado_em: agora,
                });
            }
        }

        tx.commit().map_err(|_| {
            ErroDesktop::Interno("Falha ao confirmar transação de rascunho local.".to_string())
        })?;

        let rascunho = RascunhoLocal {
            id: entrada.id,
            tipo: entrada.tipo,
            recurso_id: entrada.recurso_id,
            revisao_original: entrada.revisao_original,
            payload_json: entrada.payload_json,
            estado: estado_rascunho,
            atualizado_em: agora,
        };
        let resumo_fila = self.resumo_fila()?;

        Ok(ResultadoSalvarRascunho {
            rascunho,
            item_fila: item_fila_resultado,
            fila_duplicada_ignorada,
            resumo_fila,
        })
    }

    pub fn rascunho_ler(&self, id: &str) -> Result<Option<RascunhoLocal>, ErroDesktop> {
        let linha = self
            .conexao
            .query_row(
                "SELECT id, tipo, recurso_id, revisao_original, payload_cifrado, estado, atualizado_em
                 FROM rascunhos WHERE id = ?1",
                params![id],
                |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, String>(2)?,
                        row.get::<_, Option<String>>(3)?,
                        row.get::<_, Vec<u8>>(4)?,
                        row.get::<_, String>(5)?,
                        row.get::<_, i64>(6)?,
                    ))
                },
            )
            .optional()
            .map_err(|_| {
                ErroDesktop::Interno("Falha ao ler rascunho no banco local.".to_string())
            })?;

        match linha {
            None => Ok(None),
            Some((
                id,
                tipo,
                recurso_id,
                revisao_original,
                payload_cifrado,
                estado_str,
                atualizado_em,
            )) => {
                let claro = decifrar_payload(&self.chave, TABELA_RASCUNHOS, &id, &payload_cifrado)?;
                let payload_json = String::from_utf8(claro).map_err(|_| {
                    ErroDesktop::Interno(
                        "Conteúdo do rascunho local não está em UTF-8 válido.".to_string(),
                    )
                })?;
                Ok(Some(RascunhoLocal {
                    id,
                    tipo,
                    recurso_id,
                    revisao_original,
                    payload_json,
                    estado: EstadoRascunho::de_str(&estado_str)?,
                    atualizado_em,
                }))
            }
        }
    }

    pub fn rascunho_listar(&self, tipo: Option<&str>) -> Result<Vec<RascunhoLocal>, ErroDesktop> {
        let mut rascunhos = Vec::new();
        let linhas: Vec<LinhaRascunhoBruta> = match tipo {
            Some(filtro_tipo) if !filtro_tipo.trim().is_empty() => {
                let mut stmt = self
                    .conexao
                    .prepare(
                        "SELECT id, tipo, recurso_id, revisao_original, payload_cifrado, estado, atualizado_em
                         FROM rascunhos WHERE tipo = ?1 ORDER BY atualizado_em DESC",
                    )
                    .map_err(|_| {
                        ErroDesktop::Interno(
                            "Falha ao listar rascunhos no banco local.".to_string(),
                        )
                    })?;
                let iter = stmt
                    .query_map(params![filtro_tipo], mapear_linha_rascunho)
                    .map_err(|_| {
                        ErroDesktop::Interno(
                            "Falha ao consultar rascunhos no banco local.".to_string(),
                        )
                    })?;
                iter.collect::<Result<Vec<_>, _>>().map_err(|_| {
                    ErroDesktop::Interno("Falha ao ler rascunhos do banco local.".to_string())
                })?
            }
            _ => {
                let mut stmt = self
                    .conexao
                    .prepare(
                        "SELECT id, tipo, recurso_id, revisao_original, payload_cifrado, estado, atualizado_em
                         FROM rascunhos ORDER BY atualizado_em DESC",
                    )
                    .map_err(|_| {
                        ErroDesktop::Interno(
                            "Falha ao listar rascunhos no banco local.".to_string(),
                        )
                    })?;
                let iter = stmt.query_map([], mapear_linha_rascunho).map_err(|_| {
                    ErroDesktop::Interno("Falha ao consultar rascunhos no banco local.".to_string())
                })?;
                iter.collect::<Result<Vec<_>, _>>().map_err(|_| {
                    ErroDesktop::Interno("Falha ao ler rascunhos do banco local.".to_string())
                })?
            }
        };

        for linha in linhas {
            let claro = decifrar_payload(
                &self.chave,
                TABELA_RASCUNHOS,
                &linha.id,
                &linha.payload_cifrado,
            )?;
            let payload_json = String::from_utf8(claro).map_err(|_| {
                ErroDesktop::Interno(
                    "Conteúdo do rascunho local não está em UTF-8 válido.".to_string(),
                )
            })?;
            rascunhos.push(RascunhoLocal {
                id: linha.id,
                tipo: linha.tipo,
                recurso_id: linha.recurso_id,
                revisao_original: linha.revisao_original,
                payload_json,
                estado: EstadoRascunho::de_str(&linha.estado_str)?,
                atualizado_em: linha.atualizado_em,
            });
        }
        Ok(rascunhos)
    }

    pub fn fila_listar(
        &self,
        estado: Option<EstadoItemFila>,
    ) -> Result<Vec<ItemFilaSincronizacao>, ErroDesktop> {
        let mut itens = Vec::new();
        let linhas: Vec<LinhaFilaBruta> = match estado {
            Some(filtro) => {
                let mut stmt = self
                    .conexao
                    .prepare(
                        "SELECT id, chave_idempotencia, metodo, caminho_api, revisao_original,
                                payload_cifrado, estado, tentativas, erro_sanitizado, rascunho_id,
                                criado_em, atualizado_em
                         FROM fila_sincronizacao
                         WHERE estado = ?1
                         ORDER BY criado_em ASC",
                    )
                    .map_err(|_| {
                        ErroDesktop::Interno("Falha ao listar fila de sincronização.".to_string())
                    })?;
                let iter = stmt
                    .query_map(params![filtro.como_str()], mapear_linha_fila)
                    .map_err(|_| {
                        ErroDesktop::Interno(
                            "Falha ao consultar fila de sincronização.".to_string(),
                        )
                    })?;
                iter.collect::<Result<Vec<_>, _>>().map_err(|_| {
                    ErroDesktop::Interno("Falha ao ler itens da fila de sincronização.".to_string())
                })?
            }
            None => {
                let mut stmt = self
                    .conexao
                    .prepare(
                        "SELECT id, chave_idempotencia, metodo, caminho_api, revisao_original,
                                payload_cifrado, estado, tentativas, erro_sanitizado, rascunho_id,
                                criado_em, atualizado_em
                         FROM fila_sincronizacao
                         ORDER BY criado_em ASC",
                    )
                    .map_err(|_| {
                        ErroDesktop::Interno("Falha ao listar fila de sincronização.".to_string())
                    })?;
                let iter = stmt.query_map([], mapear_linha_fila).map_err(|_| {
                    ErroDesktop::Interno("Falha ao consultar fila de sincronização.".to_string())
                })?;
                iter.collect::<Result<Vec<_>, _>>().map_err(|_| {
                    ErroDesktop::Interno("Falha ao ler itens da fila de sincronização.".to_string())
                })?
            }
        };

        for linha in linhas {
            itens.push(decifrar_linha_fila(&self.chave, linha)?);
        }
        Ok(itens)
    }

    /// Marca conflito de revisão em transação única: move item da fila para `conflito` e o
    /// rascunho correspondente para `precisa_revisao`, sem sobrescrever nenhum payload.
    pub fn marcar_conflito_revisao(
        &mut self,
        item_fila_id: &str,
        rascunho_id_explicito: Option<&str>,
        motivo: &str,
    ) -> Result<ResumoFilaSync, ErroDesktop> {
        let agora = Utc::now().timestamp();
        let erro_limpo = sanitizar_mensagem(motivo);

        let tx = self.conexao.transaction().map_err(|_| {
            ErroDesktop::Interno("Falha ao iniciar transação de conflito de revisão.".to_string())
        })?;

        let rascunho_vinculado: Option<String> = tx
            .query_row(
                "SELECT rascunho_id FROM fila_sincronizacao WHERE id = ?1",
                params![item_fila_id],
                |row| row.get(0),
            )
            .optional()
            .map_err(|_| {
                ErroDesktop::Interno(
                    "Falha ao localizar item na fila de sincronização.".to_string(),
                )
            })?
            .flatten();

        let atualizados = tx
            .execute(
                "UPDATE fila_sincronizacao
                 SET estado = ?1, erro_sanitizado = ?2, atualizado_em = ?3
                 WHERE id = ?4",
                params![
                    EstadoItemFila::Conflito.como_str(),
                    erro_limpo,
                    agora,
                    item_fila_id
                ],
            )
            .map_err(|_| {
                ErroDesktop::Interno(
                    "Falha ao marcar conflito na fila de sincronização.".to_string(),
                )
            })?;

        if atualizados == 0 {
            return Err(ErroDesktop::ConfiguracaoInvalida(
                "Item da fila de sincronização não encontrado.".to_string(),
            ));
        }

        let alvo_rascunho = rascunho_id_explicito
            .filter(|id| !id.trim().is_empty())
            .or(rascunho_vinculado.as_deref());

        if let Some(rascunho_id) = alvo_rascunho {
            tx.execute(
                "UPDATE rascunhos
                 SET estado = ?1, atualizado_em = ?2
                 WHERE id = ?3",
                params![
                    EstadoRascunho::PrecisaRevisao.como_str(),
                    agora,
                    rascunho_id
                ],
            )
            .map_err(|_| {
                ErroDesktop::Interno(
                    "Falha ao atualizar estado do rascunho em conflito.".to_string(),
                )
            })?;
        }

        tx.commit().map_err(|_| {
            ErroDesktop::Interno("Falha ao confirmar marcação de conflito.".to_string())
        })?;

        self.resumo_fila()
    }

    /// Atualiza o estado de um item da fila.
    /// - `Concluido`: remove o item sincronizado da fila e marca o rascunho vinculado como `sincronizado`.
    /// - `Descartado`: remove o item da fila e o rascunho local vinculado (descarte explícito pelo usuário).
    /// - `Conflito`: delega para `marcar_conflito_revisao` sem sobrescrever payloads.
    pub fn fila_atualizar_estado(
        &mut self,
        id: &str,
        estado: EstadoItemFila,
        erro_sanitizado: Option<&str>,
        incrementar_tentativas: bool,
        rascunho_id_explicito: Option<&str>,
    ) -> Result<ResumoFilaSync, ErroDesktop> {
        if estado == EstadoItemFila::Conflito {
            let motivo = erro_sanitizado
                .unwrap_or("O registro foi alterado no servidor e precisa de revisão manual.");
            return self.marcar_conflito_revisao(id, rascunho_id_explicito, motivo);
        }

        let agora = Utc::now().timestamp();

        if estado == EstadoItemFila::Concluido || estado == EstadoItemFila::Descartado {
            let tx = self.conexao.transaction().map_err(|_| {
                ErroDesktop::Interno("Falha ao iniciar finalização do item na fila.".to_string())
            })?;

            let rascunho_vinculado: Option<String> = tx
                .query_row(
                    "SELECT rascunho_id FROM fila_sincronizacao WHERE id = ?1",
                    params![id],
                    |row| row.get(0),
                )
                .optional()
                .map_err(|_| ErroDesktop::Interno("Falha ao localizar item na fila.".to_string()))?
                .flatten();

            let removidos = tx
                .execute("DELETE FROM fila_sincronizacao WHERE id = ?1", params![id])
                .map_err(|_| {
                    ErroDesktop::Interno(
                        "Falha ao remover item concluído da fila de sincronização.".to_string(),
                    )
                })?;

            if removidos == 0 {
                return Err(ErroDesktop::ConfiguracaoInvalida(
                    "Item da fila de sincronização não encontrado.".to_string(),
                ));
            }

            let alvo_rascunho = rascunho_id_explicito
                .filter(|v| !v.trim().is_empty())
                .or(rascunho_vinculado.as_deref());

            if let Some(rascunho_id) = alvo_rascunho {
                if estado == EstadoItemFila::Concluido {
                    tx.execute(
                        "UPDATE rascunhos SET estado = ?1, atualizado_em = ?2 WHERE id = ?3",
                        params![EstadoRascunho::Sincronizado.como_str(), agora, rascunho_id],
                    )
                    .map_err(|_| {
                        ErroDesktop::Interno(
                            "Falha ao marcar rascunho associado como sincronizado.".to_string(),
                        )
                    })?;
                } else {
                    tx.execute("DELETE FROM rascunhos WHERE id = ?1", params![rascunho_id])
                        .map_err(|_| {
                            ErroDesktop::Interno(
                                "Falha ao remover rascunho descartado do banco local.".to_string(),
                            )
                        })?;
                }
            }

            tx.commit().map_err(|_| {
                ErroDesktop::Interno("Falha ao confirmar finalização do item na fila.".to_string())
            })?;

            return self.resumo_fila();
        }

        let erro_limpo = erro_sanitizado.map(sanitizar_mensagem);
        let incremento: i64 = if incrementar_tentativas { 1 } else { 0 };

        let tx = self.conexao.transaction().map_err(|_| {
            ErroDesktop::Interno("Falha ao iniciar atualização na fila.".to_string())
        })?;

        let rascunho_vinculado: Option<String> = tx
            .query_row(
                "SELECT rascunho_id FROM fila_sincronizacao WHERE id = ?1",
                params![id],
                |row| row.get(0),
            )
            .optional()
            .map_err(|_| ErroDesktop::Interno("Falha ao localizar item na fila.".to_string()))?
            .flatten();

        let atualizados = tx
            .execute(
                "UPDATE fila_sincronizacao
                 SET estado = ?1,
                     tentativas = tentativas + ?2,
                     erro_sanitizado = ?3,
                     atualizado_em = ?4
                 WHERE id = ?5",
                params![estado.como_str(), incremento, erro_limpo, agora, id],
            )
            .map_err(|_| ErroDesktop::Interno("Falha ao atualizar item na fila.".to_string()))?;

        if atualizados == 0 {
            return Err(ErroDesktop::ConfiguracaoInvalida(
                "Item da fila de sincronização não encontrado.".to_string(),
            ));
        }

        let alvo_rascunho = rascunho_id_explicito
            .filter(|v| !v.trim().is_empty())
            .or(rascunho_vinculado.as_deref());

        if let Some(rascunho_id) = alvo_rascunho {
            let estado_rascunho = match estado {
                EstadoItemFila::Pendente | EstadoItemFila::Erro => EstadoRascunho::SalvoLocal,
                EstadoItemFila::Sincronizando => EstadoRascunho::Sincronizando,
                EstadoItemFila::Conflito => EstadoRascunho::PrecisaRevisao,
                EstadoItemFila::Concluido | EstadoItemFila::Descartado => {
                    EstadoRascunho::Sincronizado
                }
            };
            tx.execute(
                "UPDATE rascunhos SET estado = ?1, atualizado_em = ?2 WHERE id = ?3",
                params![estado_rascunho.como_str(), agora, rascunho_id],
            )
            .map_err(|_| {
                ErroDesktop::Interno("Falha ao atualizar estado do rascunho.".to_string())
            })?;
        }

        tx.commit().map_err(|_| {
            ErroDesktop::Interno("Falha ao confirmar atualização da fila.".to_string())
        })?;

        self.resumo_fila()
    }

    /// Calcula o resumo da fila de sincronização e o estado agregado da barra de status.
    pub fn resumo_fila(&self) -> Result<ResumoFilaSync, ErroDesktop> {
        let mut pendentes: u64 = 0;
        let mut sincronizando: u64 = 0;
        let mut conflitos: u64 = 0;
        let mut erros: u64 = 0;

        let mut stmt = self
            .conexao
            .prepare("SELECT estado, COUNT(*) FROM fila_sincronizacao GROUP BY estado")
            .map_err(|_| {
                ErroDesktop::Interno("Falha ao calcular resumo da fila local.".to_string())
            })?;

        let linhas = stmt
            .query_map([], |row| {
                Ok((row.get::<_, String>(0)?, row.get::<_, i64>(1)?))
            })
            .map_err(|_| {
                ErroDesktop::Interno("Falha ao consultar contadores da fila local.".to_string())
            })?;

        for linha in linhas {
            let (estado_str, total) = linha.map_err(|_| {
                ErroDesktop::Interno("Falha ao ler contador da fila local.".to_string())
            })?;
            let quantidade = u64::try_from(total).unwrap_or(0);
            match EstadoItemFila::de_str(&estado_str)? {
                EstadoItemFila::Pendente => pendentes = quantidade,
                EstadoItemFila::Sincronizando => sincronizando = quantidade,
                EstadoItemFila::Conflito => conflitos = quantidade,
                EstadoItemFila::Erro => erros = quantidade,
                EstadoItemFila::Concluido | EstadoItemFila::Descartado => {}
            }
        }

        let rascunhos_em_revisao: i64 = self
            .conexao
            .query_row(
                "SELECT COUNT(*) FROM rascunhos WHERE estado = 'precisa_revisao'",
                [],
                |row| row.get(0),
            )
            .map_err(|_| {
                ErroDesktop::Interno(
                    "Falha ao verificar rascunhos pendentes de revisão.".to_string(),
                )
            })?;

        let estado_geral = if conflitos > 0 || rascunhos_em_revisao > 0 {
            EstadoGeralSync::PrecisaRevisao
        } else if sincronizando > 0 {
            EstadoGeralSync::Sincronizando
        } else if pendentes > 0 || erros > 0 {
            EstadoGeralSync::SalvoLocalmente
        } else {
            EstadoGeralSync::Sincronizado
        };

        Ok(ResumoFilaSync {
            pendentes,
            sincronizando,
            conflitos,
            erros,
            estado_geral,
        })
    }

    // ---- Política de desbloqueio offline (8h + proteção contra relógio retrocedido) ----

    pub fn registrar_autorizacao_online(&self, agora_utc: i64) -> Result<(), ErroDesktop> {
        self.conexao
            .execute(
                "UPDATE metadados_sessao SET ultima_autorizacao_online_utc = ?1 WHERE id = 1",
                params![agora_utc],
            )
            .map_err(|_| {
                ErroDesktop::Interno(
                    "Falha ao registrar autorização online nos metadados locais.".to_string(),
                )
            })?;
        Ok(())
    }

    pub fn verificar_desbloqueio_offline(
        &self,
        agora_utc: i64,
    ) -> Result<ResultadoDesbloqueioOffline, ErroDesktop> {
        let (ultima_autorizacao, politica_horas): (Option<i64>, i64) = self
            .conexao
            .query_row(
                "SELECT ultima_autorizacao_online_utc, politica_offline_horas
                 FROM metadados_sessao WHERE id = 1",
                [],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .map_err(|_| {
                ErroDesktop::Interno("Falha ao ler metadados de desbloqueio offline.".to_string())
            })?;

        let Some(ultima) = ultima_autorizacao else {
            return Ok(ResultadoDesbloqueioOffline {
                permitido: false,
                motivo: MotivoDesbloqueioOffline::SemAutorizacaoAnterior,
                ultima_autorizacao_online_utc: None,
                politica_offline_horas: politica_horas,
                segundos_restantes: 0,
            });
        };

        if agora_utc < ultima - TOLERANCIA_RELOGIO_ATRASADO_SEGUNDOS {
            return Ok(ResultadoDesbloqueioOffline {
                permitido: false,
                motivo: MotivoDesbloqueioOffline::RelogioRetrocedido,
                ultima_autorizacao_online_utc: Some(ultima),
                politica_offline_horas: politica_horas,
                segundos_restantes: 0,
            });
        }

        let limite_segundos = politica_horas.saturating_mul(3600);
        let decorrido = agora_utc.saturating_sub(ultima);
        if decorrido > limite_segundos {
            return Ok(ResultadoDesbloqueioOffline {
                permitido: false,
                motivo: MotivoDesbloqueioOffline::Expirado,
                ultima_autorizacao_online_utc: Some(ultima),
                politica_offline_horas: politica_horas,
                segundos_restantes: 0,
            });
        }

        let restantes = if decorrido < 0 {
            limite_segundos
        } else {
            limite_segundos.saturating_sub(decorrido)
        };

        Ok(ResultadoDesbloqueioOffline {
            permitido: true,
            motivo: MotivoDesbloqueioOffline::Valido,
            ultima_autorizacao_online_utc: Some(ultima),
            politica_offline_horas: politica_horas,
            segundos_restantes: restantes,
        })
    }

    // ---- Backup consistente pré-migração ----

    /// Cria um backup SQLite consistente antes de aplicar migrações locais (D7).
    pub fn fazer_backup_seguro(&self) -> Result<ResultadoBackupBanco, ErroDesktop> {
        if self.computador_compartilhado || self.caminho_arquivo.is_none() {
            return Err(ErroDesktop::ConfiguracaoInvalida(
                "Backup em disco não está disponível no modo computador compartilhado.".to_string(),
            ));
        }

        let agora_utc = Utc::now().timestamp();
        let nome_arquivo = copiar_banco(
            &self.conexao,
            &self.diretorio_bancos,
            &self.hash_conta,
            VERSAO_ESQUEMA_ATUAL,
        )?;

        Ok(ResultadoBackupBanco {
            nome_arquivo,
            versao_esquema: VERSAO_ESQUEMA_ATUAL,
            criado_em_utc: agora_utc,
        })
    }

    /// Antes de instalar uma atualização: cópia consistente do banco em disco. No computador compartilhado não há disco,
    /// e `false` diz que há dado só na memória, que o reinício apagaria.
    pub fn preservar_para_atualizacao(&self) -> Result<bool, ErroDesktop> {
        if !self.computador_compartilhado {
            self.fazer_backup_seguro()?;
            return Ok(true);
        }
        let so_na_memoria = contar_por_enviar(&self.conexao).map_err(|_| {
            ErroDesktop::Interno("Falha ao conferir pendências do banco local.".to_string())
        })?;
        Ok(so_na_memoria == 0)
    }

    /// Fecha a conexão e destrói completamente o banco (arquivos SQLite + WAL + SHM + backups + chave do cofre).
    pub fn destruir_em_revogacao(
        mut self,
        provedor_chave: &dyn ProvedorChaveBanco,
    ) -> Result<(), ErroDesktop> {
        self.chave.fill(0);
        let caminho_arquivo = self.caminho_arquivo.take();
        let diretorio_bancos = self.diretorio_bancos.clone();
        let servico = self.servico_cofre;
        let hash_conta = self.hash_conta.clone();
        let compartilhado = self.computador_compartilhado;

        drop(self.conexao);

        if let Some(caminho) = caminho_arquivo {
            remover_arquivos_sqlite(&caminho)?;
        }

        remover_backups_conta(&diretorio_bancos, &hash_conta)?;

        if !compartilhado {
            provedor_chave.apagar(servico, &hash_conta)?;
        }

        Ok(())
    }
}

/// Itens da fila (em qualquer estado) e rascunhos que o servidor ainda não tem.
fn contar_por_enviar(conexao: &Connection) -> rusqlite::Result<i64> {
    conexao.query_row(
        "SELECT (SELECT COUNT(*) FROM fila_sincronizacao)
              + (SELECT COUNT(*) FROM rascunhos WHERE estado <> 'sincronizado')",
        [],
        |linha| linha.get(0),
    )
}

/// Lê o banco de uma conta sem abri-la para uso. `None` = não há arquivo. Qualquer dúvida é erro: quem chama não apaga.
fn ler_banco_em_disco(caminho: &Path) -> Result<Option<SituacaoBancoEmDisco>, ErroDesktop> {
    if !caminho.exists() {
        return Ok(None);
    }
    let falha = |_| ErroDesktop::Interno("Falha ao conferir o banco local em disco.".to_string());
    // Sem `CREATE`; escrita só porque o WAL que um fechamento abrupto deixa precisa ser lido.
    let conexao =
        Connection::open_with_flags(caminho, OpenFlags::SQLITE_OPEN_READ_WRITE).map_err(falha)?;
    let versao: i64 = conexao
        .query_row("PRAGMA user_version", [], |linha| linha.get(0))
        .map_err(falha)?;
    if versao > VERSAO_ESQUEMA_ATUAL {
        return Err(ErroDesktop::BancoMaisNovo);
    }
    let ultima_autorizacao_online_utc = conexao
        .query_row(
            "SELECT ultima_autorizacao_online_utc FROM metadados_sessao WHERE id = 1",
            [],
            |linha| linha.get(0),
        )
        .map_err(falha)?;
    let no_chave_valor: i64 = conexao
        .query_row(
            "SELECT COUNT(*) FROM kv_registros WHERE chave NOT LIKE 'copia-inicio:%'",
            [],
            |linha| linha.get(0),
        )
        .map_err(falha)?;
    let por_enviar = contar_por_enviar(&conexao).map_err(falha)? + no_chave_valor;
    Ok(Some(SituacaoBancoEmDisco {
        ultima_autorizacao_online_utc,
        por_enviar: u64::try_from(por_enviar).unwrap_or(u64::MAX),
    }))
}

/// Cópia consistente (`VACUUM INTO`) em `backups/`, com retenção por conta. Devolve o nome do arquivo.
fn copiar_banco(
    conexao: &Connection,
    diretorio_bancos: &Path,
    hash_conta: &str,
    versao: i64,
) -> Result<String, ErroDesktop> {
    let _ = conexao.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);");

    let dir_backups = diretorio_bancos.join("backups");
    fs::create_dir_all(&dir_backups).map_err(|_| {
        ErroDesktop::Interno("Não foi possível preparar o diretório de backups.".to_string())
    })?;

    let agora_ms = Utc::now().timestamp_millis();
    let sufixo_unico = &Uuid::new_v4().simple().to_string()[..6];
    let nome_arquivo = format!("{hash_conta}_v{versao}_{agora_ms:013}_{sufixo_unico}.sqlite3");
    let caminho_destino = dir_backups.join(&nome_arquivo);
    let caminho_destino_str = caminho_destino.to_str().ok_or_else(|| {
        ErroDesktop::Interno("Não foi possível resolver o destino do backup local.".to_string())
    })?;

    conexao
        .execute("VACUUM INTO ?1", params![caminho_destino_str])
        .map_err(|_| {
            ErroDesktop::Interno(
                "Falha ao concluir o backup consistente do banco local.".to_string(),
            )
        })?;

    if tirar_copia_do_inicio(&caminho_destino).is_err() {
        let _ = fs::remove_file(&caminho_destino);
        return Err(ErroDesktop::Interno(
            "Falha ao concluir o backup consistente do banco local.".to_string(),
        ));
    }

    aplicar_retencao_backups(&dir_backups, hash_conta, MAXIMO_BACKUPS_POR_CONTA)?;
    Ok(nome_arquivo)
}

/// A cópia do Início sai na sessão recusada e na troca de conta; a cópia de segurança não a leva.
fn tirar_copia_do_inicio(caminho: &Path) -> rusqlite::Result<()> {
    let copia = Connection::open(caminho)?;
    // Backup anterior à migração de um banco ainda sem tabelas.
    let tem_kv: bool = copia.query_row(
        "SELECT EXISTS (SELECT 1 FROM sqlite_master WHERE name = 'kv_registros')",
        [],
        |linha| linha.get(0),
    )?;
    if tem_kv {
        // `VACUUM`: a linha apagada não fica em página livre do arquivo.
        copia
            .execute_batch("DELETE FROM kv_registros WHERE chave LIKE 'copia-inicio:%'; VACUUM;")?;
    }
    Ok(())
}

/// Limpa arquivos SQLite (`.sqlite3`, `-wal`, `-shm`, `-journal`), backups pré-migração
/// e apaga a chave no cofre para uma conta específica mesmo quando o banco não está aberto em memória.
pub fn limpar_banco_conta(
    diretorio_bancos: &Path,
    ambiente: AmbienteDesktop,
    consultoria_id: &str,
    usuario_id: &str,
    provedor_chave: &dyn ProvedorChaveBanco,
) -> Result<(), ErroDesktop> {
    let hash_conta = hash_opaco_conta(ambiente, consultoria_id, usuario_id)?;
    let servico = nome_servico_cofre_banco(ambiente);
    let caminho = diretorio_bancos.join(format!("{hash_conta}.sqlite3"));
    // Backups antes: se falhar, o banco continua em disco e a próxima abertura tenta de novo.
    remover_backups_conta(diretorio_bancos, &hash_conta)?;
    remover_arquivos_sqlite(&caminho)?;
    provedor_chave.apagar(servico, &hash_conta)?;
    Ok(())
}

fn remover_backups_conta(diretorio_bancos: &Path, hash_conta: &str) -> Result<(), ErroDesktop> {
    let dir_backups = diretorio_bancos.join("backups");
    if !dir_backups.exists() {
        return Ok(());
    }

    let prefixo = format!("{hash_conta}_");
    let entradas = fs::read_dir(&dir_backups).map_err(|_| {
        ErroDesktop::Interno("Não foi possível listar backups locais para limpeza.".to_string())
    })?;

    for entrada in entradas.flatten() {
        let nome = entrada.file_name();
        if nome.to_string_lossy().starts_with(&prefixo) {
            let caminho = entrada.path();
            if caminho.is_file() {
                fs::remove_file(&caminho).map_err(|_| {
                    ErroDesktop::Interno(
                        "Não foi possível remover backup local da conta.".to_string(),
                    )
                })?;
            }
        }
    }
    Ok(())
}

fn aplicar_retencao_backups(
    dir_backups: &Path,
    hash_conta: &str,
    maximo: usize,
) -> Result<(), ErroDesktop> {
    if !dir_backups.exists() {
        return Ok(());
    }

    let prefixo = format!("{hash_conta}_");
    let entradas = fs::read_dir(dir_backups).map_err(|_| {
        ErroDesktop::Interno("Não foi possível listar backups locais para retenção.".to_string())
    })?;

    let mut arquivos: Vec<(String, PathBuf)> = entradas
        .flatten()
        .filter_map(|entrada| {
            let nome = entrada.file_name().to_string_lossy().into_owned();
            let caminho = entrada.path();
            if nome.starts_with(&prefixo) && caminho.is_file() {
                Some((nome, caminho))
            } else {
                None
            }
        })
        .collect();

    // Mais recentes primeiro pelo carimbo em ms do nome; a versão do esquema, que vem antes dele, não ordena.
    let carimbo = |nome: &str| nome.rsplit('_').nth(1).and_then(|c| c.parse::<i64>().ok());
    arquivos.sort_by_key(|(nome, _)| std::cmp::Reverse(carimbo(nome)));

    for (_, caminho_antigo) in arquivos.into_iter().skip(maximo) {
        let _ = fs::remove_file(caminho_antigo);
    }

    Ok(())
}

fn remover_arquivos_sqlite(caminho_principal: &Path) -> Result<(), ErroDesktop> {
    let base = caminho_principal.as_os_str();
    let mut sufixos = vec![caminho_principal.to_path_buf()];
    for extensao in ["-wal", "-shm", "-journal"] {
        let mut nome = base.to_os_string();
        nome.push(extensao);
        sufixos.push(PathBuf::from(nome));
    }

    for arquivo in sufixos {
        if arquivo.exists() {
            fs::remove_file(&arquivo).map_err(|_| {
                ErroDesktop::Interno(
                    "Não foi possível remover arquivos do banco de dados local.".to_string(),
                )
            })?;
        }
    }
    Ok(())
}

fn configurar_pragmas(conn: &Connection, em_memoria: bool) -> Result<(), ErroDesktop> {
    if em_memoria {
        conn.execute_batch("PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;")
            .map_err(|_| {
                ErroDesktop::Interno(
                    "Falha ao configurar parâmetros do banco temporário.".to_string(),
                )
            })?;
    } else {
        conn.execute_batch(
            "PRAGMA journal_mode = WAL;
             PRAGMA synchronous = FULL;
             PRAGMA foreign_keys = ON;
             PRAGMA busy_timeout = 5000;",
        )
        .map_err(|_| {
            ErroDesktop::Interno("Falha ao configurar parâmetros do banco local.".to_string())
        })?;
    }
    Ok(())
}

fn inicializar_esquema(conn: &Connection, ambiente: AmbienteDesktop) -> Result<(), ErroDesktop> {
    let falha = |_| {
        ErroDesktop::Interno("Falha ao inicializar esquema do banco de dados local.".to_string())
    };
    // Esquema e `user_version` juntos: queda no meio não deixa o banco com versão trocada.
    let transacao = conn.unchecked_transaction().map_err(falha)?;
    transacao.execute_batch(
        "CREATE TABLE IF NOT EXISTS metadados_sessao (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            ultima_autorizacao_online_utc INTEGER,
            versao_esquema INTEGER NOT NULL,
            ambiente TEXT NOT NULL,
            politica_offline_horas INTEGER NOT NULL DEFAULT 8
        );

        CREATE TABLE IF NOT EXISTS kv_registros (
            chave TEXT PRIMARY KEY,
            valor_cifrado BLOB NOT NULL,
            atualizado_em INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS rascunhos (
            id TEXT PRIMARY KEY,
            tipo TEXT NOT NULL,
            recurso_id TEXT NOT NULL,
            revisao_original TEXT,
            payload_cifrado BLOB NOT NULL,
            estado TEXT NOT NULL CHECK (estado IN ('salvo_local', 'sincronizando', 'sincronizado', 'precisa_revisao')),
            atualizado_em INTEGER NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_rascunhos_tipo_recurso
            ON rascunhos (tipo, recurso_id);

        CREATE TABLE IF NOT EXISTS fila_sincronizacao (
            id TEXT PRIMARY KEY,
            chave_idempotencia TEXT UNIQUE NOT NULL,
            metodo TEXT NOT NULL,
            caminho_api TEXT NOT NULL,
            revisao_original TEXT,
            payload_cifrado BLOB NOT NULL,
            estado TEXT NOT NULL CHECK (estado IN ('pendente', 'sincronizando', 'conflito', 'erro')),
            tentativas INTEGER NOT NULL DEFAULT 0,
            erro_sanitizado TEXT,
            rascunho_id TEXT REFERENCES rascunhos(id) ON DELETE SET NULL,
            criado_em INTEGER NOT NULL,
            atualizado_em INTEGER NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_fila_estado_criado
            ON fila_sincronizacao (estado, criado_em);",
    )
    .map_err(falha)?;

    transacao.execute(
        "INSERT INTO metadados_sessao (id, ultima_autorizacao_online_utc, versao_esquema, ambiente, politica_offline_horas)
         VALUES (1, NULL, ?1, ?2, ?3)
         ON CONFLICT(id) DO NOTHING",
        params![
            VERSAO_ESQUEMA_ATUAL,
            ambiente_como_str(ambiente),
            POLITICA_OFFLINE_HORAS_PADRAO
        ],
    )
    .map_err(|_| {
        ErroDesktop::Interno("Falha ao inicializar metadados do banco de dados local.".to_string())
    })?;

    transacao
        .pragma_update(None, "user_version", VERSAO_ESQUEMA_ATUAL)
        .map_err(falha)?;
    transacao.commit().map_err(falha)
}

fn recuperar_itens_presos_sincronizando(conn: &Connection) -> Result<(), ErroDesktop> {
    conn.execute(
        "UPDATE fila_sincronizacao SET estado = 'pendente' WHERE estado = 'sincronizando'",
        [],
    )
    .map_err(|_| {
        ErroDesktop::Interno(
            "Falha ao recuperar itens presos na fila de sincronização.".to_string(),
        )
    })?;

    conn.execute(
        "UPDATE rascunhos SET estado = 'salvo_local' WHERE estado = 'sincronizando'",
        [],
    )
    .map_err(|_| {
        ErroDesktop::Interno("Falha ao recuperar rascunhos presos em sincronização.".to_string())
    })?;

    Ok(())
}

/// Valida se a conta solicitada para abertura do banco confere com a sessão autenticada, quando disponível.
pub fn validar_conta_com_sessao(
    resumo_sessao: &ResumoEstadoSessao,
    consultoria_id: &str,
    usuario_id: &str,
) -> Result<(), ErroDesktop> {
    if !resumo_sessao.autenticado {
        return Ok(());
    }
    if let Some(ref usuario_sessao) = resumo_sessao.usuario_id
        && usuario_sessao.trim() != usuario_id.trim()
    {
        return Err(ErroDesktop::NaoAutorizado(
            "O usuário informado não corresponde à sessão autenticada.".to_string(),
        ));
    }
    if let Some(ref consultoria_sessao) = resumo_sessao.consultoria_id
        && consultoria_sessao.trim() != consultoria_id.trim()
    {
        return Err(ErroDesktop::NaoAutorizado(
            "A consultoria informada não corresponde à sessão autenticada.".to_string(),
        ));
    }
    Ok(())
}

fn ler_item_fila_por_id(
    conn: &Connection,
    chave: &[u8; TAMANHO_CHAVE_BYTES],
    id: &str,
) -> Result<ItemFilaSincronizacao, ErroDesktop> {
    let linha = conn
        .query_row(
            "SELECT id, chave_idempotencia, metodo, caminho_api, revisao_original,
                    payload_cifrado, estado, tentativas, erro_sanitizado, rascunho_id,
                    criado_em, atualizado_em
             FROM fila_sincronizacao WHERE id = ?1",
            params![id],
            mapear_linha_fila,
        )
        .map_err(|_| {
            ErroDesktop::Interno("Falha ao recuperar item na fila de sincronização.".to_string())
        })?;

    decifrar_linha_fila(chave, linha)
}

fn escapar_like(texto: &str) -> String {
    let mut saida = String::with_capacity(texto.len());
    for ch in texto.chars() {
        match ch {
            '\\' | '%' | '_' => {
                saida.push('\\');
                saida.push(ch);
            }
            _ => saida.push(ch),
        }
    }
    saida
}

/// Estado gerenciado pelo Tauri contendo a conexão ativa da conta logada.
pub struct EstadoBanco {
    ativo: Mutex<Option<BancoConta>>,
    provedor_chave: Arc<dyn ProvedorChaveBanco>,
}

impl Default for EstadoBanco {
    fn default() -> Self {
        Self::novo()
    }
}

impl EstadoBanco {
    pub fn novo() -> Self {
        Self {
            ativo: Mutex::new(None),
            provedor_chave: Arc::new(ProvedorChaveSistema),
        }
    }

    pub fn com_provedor(provedor_chave: Arc<dyn ProvedorChaveBanco>) -> Self {
        Self {
            ativo: Mutex::new(None),
            provedor_chave,
        }
    }

    /// Abre a conta e a torna a ativa. No computador compartilhado o banco é a própria memória: outra janela que pede a
    /// mesma conta recebe o que já está aberto, em vez de trocá-lo por um vazio. Tudo sob o mesmo lock.
    pub(crate) fn abrir_conta(
        &self,
        diretorio_bancos: &Path,
        ambiente: AmbienteDesktop,
        consultoria_id: &str,
        usuario_id: &str,
        computador_compartilhado: bool,
    ) -> Result<InfoBancoAberto, ErroDesktop> {
        let mut guarda = self.ativo.lock().map_err(|_| {
            ErroDesktop::Interno("Falha ao sincronizar acesso ao banco de dados local.".to_string())
        })?;
        let hash = hash_opaco_conta(ambiente, consultoria_id, usuario_id)?;
        if computador_compartilhado
            && let Some(atual) = guarda
                .as_ref()
                .filter(|b| b.computador_compartilhado && b.hash_conta == hash)
        {
            return atual.info();
        }
        // Outra conta sai antes de abrir: se a nova falhar (versão, chave), a anterior não fica ao alcance dela.
        if guarda.as_ref().is_some_and(|b| b.hash_conta != hash) {
            *guarda = None;
        }
        let novo_banco = BancoConta::abrir(
            diretorio_bancos,
            ambiente,
            consultoria_id,
            usuario_id,
            computador_compartilhado,
            self.provedor_chave.as_ref(),
        )?;
        let info = novo_banco.info()?;
        *guarda = Some(novo_banco);
        Ok(info)
    }

    /// A conta do banco aberto agora é esta?
    pub(crate) fn conta_aberta(&self, hash: &str) -> bool {
        self.ativo
            .lock()
            .is_ok_and(|guarda| guarda.as_ref().is_some_and(|b| b.hash_conta == hash))
    }

    /// Primeiro passo do abrir: pedir outra conta tira a aberta, mesmo que o pedido falhe depois (sessão, pasta, chave).
    fn fechar_outra_conta(
        &self,
        ambiente: AmbienteDesktop,
        consultoria_id: &str,
        usuario_id: &str,
    ) -> Result<bool, ErroDesktop> {
        let hash = hash_opaco_conta(ambiente, consultoria_id, usuario_id).ok();
        let mut guarda = self.ativo.lock().map_err(|_| {
            ErroDesktop::Interno("Falha ao sincronizar acesso ao banco de dados local.".to_string())
        })?;
        if guarda
            .as_ref()
            .is_some_and(|b| Some(&b.hash_conta) != hash.as_ref())
        {
            *guarda = None;
            return Ok(true);
        }
        Ok(false)
    }

    /// Apaga a conta pelo id, aberta ou não: na abertura do app nenhum banco está aberto, e no "Sair" outra janela
    /// pode já tê-lo fechado.
    pub(crate) fn apagar_conta(
        &self,
        diretorio_bancos: &Path,
        ambiente: AmbienteDesktop,
        consultoria_id: &str,
        usuario_id: &str,
    ) -> Result<(), ErroDesktop> {
        let hash = hash_opaco_conta(ambiente, consultoria_id, usuario_id)?;
        let mut guarda = self.ativo.lock().map_err(|_| {
            ErroDesktop::Interno("Falha ao sincronizar acesso ao banco de dados local.".to_string())
        })?;
        if guarda.as_ref().is_some_and(|b| b.hash_conta == hash) {
            *guarda = None;
        }
        limpar_banco_conta(
            diretorio_bancos,
            ambiente,
            consultoria_id,
            usuario_id,
            self.provedor_chave.as_ref(),
        )
    }

    /// `None` = a conta está aberta (em uso) ou não tem banco em disco. Não fecha nem abre o banco ativo.
    fn situacao_em_disco(
        &self,
        diretorio_bancos: &Path,
        ambiente: AmbienteDesktop,
        consultoria_id: &str,
        usuario_id: &str,
    ) -> Result<Option<SituacaoBancoEmDisco>, ErroDesktop> {
        let hash = hash_opaco_conta(ambiente, consultoria_id, usuario_id)?;
        let guarda = self.ativo.lock().map_err(|_| {
            ErroDesktop::Interno("Falha ao sincronizar acesso ao banco de dados local.".to_string())
        })?;
        if guarda.as_ref().is_some_and(|b| b.hash_conta == hash) {
            return Ok(None);
        }
        ler_banco_em_disco(&diretorio_bancos.join(format!("{hash}.sqlite3")))
    }

    /// Cópia sem uso: apaga só se a conta não estiver aberta e o banco, relido agora, não tiver nada por enviar. Tudo sob
    /// o mesmo lock, para ninguém abrir e gravar no meio.
    fn apagar_sem_pendencia(
        &self,
        diretorio_bancos: &Path,
        ambiente: AmbienteDesktop,
        consultoria_id: &str,
        usuario_id: &str,
    ) -> Result<bool, ErroDesktop> {
        let hash = hash_opaco_conta(ambiente, consultoria_id, usuario_id)?;
        let guarda = self.ativo.lock().map_err(|_| {
            ErroDesktop::Interno("Falha ao sincronizar acesso ao banco de dados local.".to_string())
        })?;
        if guarda.as_ref().is_some_and(|b| b.hash_conta == hash) {
            return Ok(false);
        }
        let caminho = diretorio_bancos.join(format!("{hash}.sqlite3"));
        if !ler_banco_em_disco(&caminho)?.is_some_and(|s| s.por_enviar == 0) {
            return Ok(false);
        }
        limpar_banco_conta(
            diretorio_bancos,
            ambiente,
            consultoria_id,
            usuario_id,
            self.provedor_chave.as_ref(),
        )?;
        Ok(true)
    }

    /// Do banco aberto agora (um só no processo), não do que cada janela pediu.
    fn so_na_memoria(&self) -> bool {
        self.ativo.lock().is_ok_and(|guarda| {
            guarda
                .as_ref()
                .is_some_and(BancoConta::computador_compartilhado)
        })
    }

    /// Sem conta aberta não há o que preservar. Ver [`BancoConta::preservar_para_atualizacao`].
    pub fn preservar_para_atualizacao(&self) -> Result<bool, ErroDesktop> {
        let guarda = self.ativo.lock().map_err(|_| {
            ErroDesktop::Interno("Falha ao sincronizar acesso ao banco de dados local.".to_string())
        })?;
        guarda
            .as_ref()
            .map_or(Ok(true), BancoConta::preservar_para_atualizacao)
    }

    fn com_banco_mut<T>(
        &self,
        op: impl FnOnce(&mut BancoConta) -> Result<T, ErroDesktop>,
    ) -> Result<T, ErroDesktop> {
        let mut guarda = self.ativo.lock().map_err(|_| {
            ErroDesktop::Interno("Falha ao sincronizar acesso ao banco de dados local.".to_string())
        })?;
        let banco = guarda.as_mut().ok_or_else(|| {
            ErroDesktop::NaoAutorizado(
                "Nenhuma conta está com o banco de dados local aberto.".to_string(),
            )
        })?;
        op(banco)
    }
}

fn emitir_sync_estado(app: &AppHandle, resumo: &ResumoFilaSync) {
    let _ = app.emit(EVENTO_SYNC_ESTADO, resumo);
}

pub(crate) fn resolver_diretorio_bancos(app: &AppHandle) -> Result<PathBuf, ErroDesktop> {
    let base = app.path().app_local_data_dir().map_err(|_| {
        ErroDesktop::Interno(
            "Não foi possível localizar o diretório de dados do aplicativo.".to_string(),
        )
    })?;
    Ok(base.join("bancos"))
}

// ---- Comandos Tauri ----

#[tauri::command]
pub fn banco_abrir_conta(
    app: AppHandle,
    estado: State<'_, EstadoBanco>,
    config: State<'_, ConfigDesktop>,
    ambiente: Option<AmbienteDesktop>,
    consultoria_id: String,
    usuario_id: String,
    computador_compartilhado: bool,
) -> Result<InfoBancoAberto, ErroDesktop> {
    if !crate::inicio::decidido(&app) {
        return Err(ErroDesktop::NaoAutorizado(
            "O aplicativo ainda está abrindo.".to_string(),
        ));
    }
    let _ = ambiente;
    let ambiente_efetivo = config.ambiente;
    // Entrou outra conta por cima, sem "Sair": o painel não pode seguir com o resumo da anterior.
    if estado.fechar_outra_conta(ambiente_efetivo, &consultoria_id, &usuario_id)? {
        crate::painel::limpar(&app);
    }
    relogio::fechar_se_outra(
        &app,
        &hash_opaco_conta(ambiente_efetivo, &consultoria_id, &usuario_id)?,
    );
    if let Some(estado_sessao) = app.try_state::<EstadoSessao>() {
        let resumo = estado_sessao.resumo_estado()?;
        validar_conta_com_sessao(&resumo, &consultoria_id, &usuario_id)?;
    }
    let diretorio_bancos = resolver_diretorio_bancos(&app)?;
    let info = estado.abrir_conta(
        &diretorio_bancos,
        ambiente_efetivo,
        &consultoria_id,
        &usuario_id,
        computador_compartilhado,
    )?;

    emitir_sync_estado(&app, &info.resumo_fila);
    Ok(info)
}

#[tauri::command]
pub async fn banco_apagar_conta(
    app: AppHandle,
    estado: State<'_, EstadoBanco>,
    config: State<'_, ConfigDesktop>,
    consultoria_id: String,
    usuario_id: String,
    // Foco e alarmes saem junto? No "Sair" não: só se calam até a mesma conta entrar.
    com_relogio: bool,
) -> Result<(), ErroDesktop> {
    crate::inicio::aguardar_decisao(&app).await;
    if let Some(estado_sessao) = app.try_state::<EstadoSessao>() {
        let resumo = estado_sessao.resumo_estado()?;
        validar_conta_com_sessao(&resumo, &consultoria_id, &usuario_id)?;
    }
    let diretorio_bancos = resolver_diretorio_bancos(&app)?;
    let relogio = relogio::sair(&app, &consultoria_id, &usuario_id, com_relogio);
    estado.apagar_conta(
        &diretorio_bancos,
        config.ambiente,
        &consultoria_id,
        &usuario_id,
    )?;
    emitir_sync_estado(&app, &ResumoFilaSync::vazio());
    crate::painel::limpar(&app);
    relogio
}

// Os dois abaixo servem à regra da cópia sem uso, que roda com outra conta (ou nenhuma) na sessão: por isso não há
// `validar_conta_com_sessao`. Não devolvem conteúdo e só apagam banco sem nada por enviar.
#[tauri::command]
pub async fn banco_situacao_em_disco(
    app: AppHandle,
    estado: State<'_, EstadoBanco>,
    config: State<'_, ConfigDesktop>,
    consultoria_id: String,
    usuario_id: String,
) -> Result<Option<SituacaoBancoEmDisco>, ErroDesktop> {
    crate::inicio::aguardar_decisao(&app).await;
    estado.situacao_em_disco(
        &resolver_diretorio_bancos(&app)?,
        config.ambiente,
        &consultoria_id,
        &usuario_id,
    )
}

#[tauri::command]
pub async fn banco_apagar_sem_pendencia(
    app: AppHandle,
    estado: State<'_, EstadoBanco>,
    config: State<'_, ConfigDesktop>,
    consultoria_id: String,
    usuario_id: String,
) -> Result<bool, ErroDesktop> {
    crate::inicio::aguardar_decisao(&app).await;
    estado.apagar_sem_pendencia(
        &resolver_diretorio_bancos(&app)?,
        config.ambiente,
        &consultoria_id,
        &usuario_id,
    )
}

#[tauri::command]
pub fn banco_so_na_memoria(estado: State<'_, EstadoBanco>) -> bool {
    estado.so_na_memoria()
}

#[tauri::command]
pub fn banco_fechar_conta(
    app: AppHandle,
    estado: State<'_, EstadoBanco>,
    limpar_arquivos: bool,
) -> Result<(), ErroDesktop> {
    let banco_removido = {
        let mut guarda = estado.ativo.lock().map_err(|_| {
            ErroDesktop::Interno("Falha ao sincronizar acesso ao banco de dados local.".to_string())
        })?;
        guarda.take()
    };
    // Com `limpar_arquivos` a pessoa continua na conta (ligou o computador compartilhado): o relógio já passou à memória.
    if !limpar_arquivos {
        relogio::fechar(&app);
        crate::painel::limpar(&app);
    }

    if let Some(banco) = banco_removido
        && limpar_arquivos
    {
        banco.destruir_em_revogacao(estado.provedor_chave.as_ref())?;
    }

    emitir_sync_estado(&app, &ResumoFilaSync::vazio());
    Ok(())
}

#[tauri::command]
pub fn banco_kv_ler(
    estado: State<'_, EstadoBanco>,
    chave: String,
) -> Result<Option<String>, ErroDesktop> {
    estado.com_banco_mut(|banco| banco.kv_ler(&chave))
}

#[tauri::command]
pub fn banco_kv_gravar(
    estado: State<'_, EstadoBanco>,
    chave: String,
    valor: String,
) -> Result<(), ErroDesktop> {
    estado.com_banco_mut(|banco| banco.kv_gravar(&chave, &valor))
}

#[tauri::command]
pub fn banco_kv_remover(
    estado: State<'_, EstadoBanco>,
    chaves: Vec<String>,
) -> Result<(), ErroDesktop> {
    estado.com_banco_mut(|banco| banco.kv_remover(&chaves))
}

#[tauri::command]
pub fn banco_kv_listar_chaves(
    estado: State<'_, EstadoBanco>,
    prefixo: Option<String>,
) -> Result<Vec<String>, ErroDesktop> {
    estado.com_banco_mut(|banco| banco.kv_listar_chaves(prefixo.as_deref()))
}

#[tauri::command]
pub fn banco_rascunho_salvar(
    app: AppHandle,
    estado: State<'_, EstadoBanco>,
    entrada: EntradaSalvarRascunho,
) -> Result<ResultadoSalvarRascunho, ErroDesktop> {
    let resultado = estado.com_banco_mut(|banco| banco.salvar_rascunho_e_enfileirar(entrada))?;
    emitir_sync_estado(&app, &resultado.resumo_fila);
    Ok(resultado)
}

#[tauri::command]
pub fn banco_rascunho_ler(
    estado: State<'_, EstadoBanco>,
    id: String,
) -> Result<Option<RascunhoLocal>, ErroDesktop> {
    estado.com_banco_mut(|banco| banco.rascunho_ler(&id))
}

#[tauri::command]
pub fn banco_rascunho_listar(
    estado: State<'_, EstadoBanco>,
    tipo: Option<String>,
) -> Result<Vec<RascunhoLocal>, ErroDesktop> {
    estado.com_banco_mut(|banco| banco.rascunho_listar(tipo.as_deref()))
}

#[tauri::command]
pub fn banco_fila_listar(
    estado: State<'_, EstadoBanco>,
    estado_filtro: Option<EstadoItemFila>,
) -> Result<Vec<ItemFilaSincronizacao>, ErroDesktop> {
    estado.com_banco_mut(|banco| banco.fila_listar(estado_filtro))
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub fn banco_fila_atualizar_estado(
    app: AppHandle,
    estado: State<'_, EstadoBanco>,
    id: String,
    novo_estado: EstadoItemFila,
    erro_sanitizado: Option<String>,
    incrementar_tentativas: Option<bool>,
    rascunho_id: Option<String>,
    remover_concluido: Option<bool>,
) -> Result<ResumoFilaSync, ErroDesktop> {
    let estado_efetivo =
        if remover_concluido.unwrap_or(false) && novo_estado != EstadoItemFila::Descartado {
            EstadoItemFila::Concluido
        } else {
            novo_estado
        };

    let resumo = estado.com_banco_mut(|banco| {
        banco.fila_atualizar_estado(
            &id,
            estado_efetivo,
            erro_sanitizado.as_deref(),
            incrementar_tentativas.unwrap_or(false),
            rascunho_id.as_deref(),
        )
    })?;
    emitir_sync_estado(&app, &resumo);
    Ok(resumo)
}

#[tauri::command]
pub fn banco_fila_resumo(estado: State<'_, EstadoBanco>) -> Result<ResumoFilaSync, ErroDesktop> {
    estado.com_banco_mut(|banco| banco.resumo_fila())
}

#[tauri::command]
pub fn banco_registrar_autorizacao_online(
    estado: State<'_, EstadoBanco>,
) -> Result<i64, ErroDesktop> {
    let agora = Utc::now().timestamp();
    estado.com_banco_mut(|banco| banco.registrar_autorizacao_online(agora))?;
    Ok(agora)
}

#[tauri::command]
pub fn banco_verificar_desbloqueio_offline(
    estado: State<'_, EstadoBanco>,
) -> Result<ResultadoDesbloqueioOffline, ErroDesktop> {
    let agora = Utc::now().timestamp();
    estado.com_banco_mut(|banco| banco.verificar_desbloqueio_offline(agora))
}

#[tauri::command]
pub fn banco_backup_pre_migracao(
    estado: State<'_, EstadoBanco>,
) -> Result<ResultadoBackupBanco, ErroDesktop> {
    estado.com_banco_mut(|banco| banco.fazer_backup_seguro())
}

#[cfg(test)]
pub(crate) mod tests {
    use std::collections::HashMap;
    use std::sync::Mutex;

    use super::*;

    #[derive(Default)]
    pub(crate) struct ProvedorChaveMemoria {
        chaves: Mutex<HashMap<(String, String), [u8; TAMANHO_CHAVE_BYTES]>>,
    }

    impl ProvedorChaveMemoria {
        fn contem(&self, servico: &str, conta: &str) -> bool {
            self.chaves
                .lock()
                .unwrap()
                .contains_key(&(servico.to_string(), conta.to_string()))
        }
    }

    impl ProvedorChaveBanco for ProvedorChaveMemoria {
        fn ler(
            &self,
            servico: &str,
            conta: &str,
        ) -> Result<Option<[u8; TAMANHO_CHAVE_BYTES]>, ErroDesktop> {
            Ok(self
                .chaves
                .lock()
                .unwrap()
                .get(&(servico.to_string(), conta.to_string()))
                .copied())
        }

        fn salvar(
            &self,
            servico: &str,
            conta: &str,
            chave: &[u8; TAMANHO_CHAVE_BYTES],
        ) -> Result<(), ErroDesktop> {
            self.chaves
                .lock()
                .unwrap()
                .insert((servico.to_string(), conta.to_string()), *chave);
            Ok(())
        }

        fn apagar(&self, servico: &str, conta: &str) -> Result<(), ErroDesktop> {
            self.chaves
                .lock()
                .unwrap()
                .remove(&(servico.to_string(), conta.to_string()));
            Ok(())
        }
    }

    pub(crate) fn diretorio_temporario_teste(nome: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "overtraining_banco_teste_{nome}_{}",
            Uuid::new_v4()
        ));
        fs::create_dir_all(&dir).expect("deve criar diretório temporário de teste");
        dir
    }

    #[test]
    fn cifra_decifra_aes_256_gcm_e_rejeita_adulteracao_de_ciphertext_ou_aad() {
        let mut chave = [0u8; TAMANHO_CHAVE_BYTES];
        OsRng.fill_bytes(&mut chave);

        let texto_claro = br#"{"treino":"A","observacao":"dado ficticio"}"#;
        let cifrado =
            cifrar_payload(&chave, TABELA_KV, "chave-1", texto_claro).expect("deve cifrar payload");
        let cifrado_2 = cifrar_payload(&chave, TABELA_KV, "chave-1", texto_claro)
            .expect("deve cifrar novamente com nonce distinto");

        assert_ne!(
            cifrado, cifrado_2,
            "nonce único deve gerar ciphertexts diferentes"
        );

        let decifrado = decifrar_payload(&chave, TABELA_KV, "chave-1", &cifrado)
            .expect("deve decifrar payload intacto");
        assert_eq!(decifrado, texto_claro);

        // Adulteração do ciphertext deve falhar
        let mut adulterado = cifrado.clone();
        let ultimo = adulterado.len() - 1;
        adulterado[ultimo] ^= 0xFF;
        assert!(decifrar_payload(&chave, TABELA_KV, "chave-1", &adulterado).is_err());

        // Troca de AAD (chave ou tabela diferente) deve falhar
        assert!(decifrar_payload(&chave, TABELA_KV, "chave-2", &cifrado).is_err());
        assert!(decifrar_payload(&chave, TABELA_RASCUNHOS, "chave-1", &cifrado).is_err());
    }

    #[test]
    fn copia_sem_uso_so_sai_sem_nada_por_enviar_e_sem_tocar_na_conta_aberta() {
        let dir = diretorio_temporario_teste("sem_uso");
        let provedor = Arc::new(ProvedorChaveMemoria::default());
        let estado = EstadoBanco::com_provedor(provedor.clone());
        let amb = AmbienteDesktop::Dev;
        let situacao = |consultoria: &str| {
            estado
                .situacao_em_disco(&dir, amb, consultoria, "usuario-1")
                .unwrap()
        };
        let apagar = |consultoria: &str| {
            estado
                .apagar_sem_pendencia(&dir, amb, consultoria, "usuario-1")
                .unwrap()
        };
        let arquivo = |consultoria: &str| {
            let hash = hash_opaco_conta(amb, consultoria, "usuario-1").unwrap();
            dir.join(format!("{hash}.sqlite3"))
        };
        // Cada consultoria com um tipo de sobra; a última, limpa.
        for (consultoria, sql) in [
            (
                "com-fila",
                "INSERT INTO fila_sincronizacao (id, chave_idempotencia, metodo, caminho_api, payload_cifrado, estado, criado_em, atualizado_em)
                 VALUES ('f1', 'k1', 'PUT', '/x', x'00', 'conflito', 1, 1)",
            ),
            (
                "com-rascunho",
                "INSERT INTO rascunhos (id, tipo, recurso_id, payload_cifrado, estado, atualizado_em)
                 VALUES ('r1', 'plano_treino', 'p1', x'00', 'salvo_local', 1)",
            ),
            (
                "com-chave-valor",
                "INSERT INTO kv_registros (chave, valor_cifrado, atualizado_em) VALUES ('treinos:usuario-1:registros', x'00', 1)",
            ),
            (
                "limpa",
                "INSERT INTO kv_registros (chave, valor_cifrado, atualizado_em) VALUES ('copia-inicio:painel:todos:7', x'00', 1);
                 INSERT INTO rascunhos (id, tipo, recurso_id, payload_cifrado, estado, atualizado_em)
                 VALUES ('r2', 'plano_treino', 'p2', x'00', 'sincronizado', 1)",
            ),
        ] {
            estado
                .abrir_conta(&dir, amb, consultoria, "usuario-1", false)
                .unwrap();
            estado
                .com_banco_mut(|banco| {
                    banco.registrar_autorizacao_online(1_000)?;
                    banco.conexao.execute_batch(sql).unwrap();
                    Ok(())
                })
                .unwrap();
        }

        // "limpa" é a aberta: nem a situação sai, nem o banco.
        assert_eq!(situacao("limpa"), None);
        assert!(!apagar("limpa"));

        assert_eq!(situacao("com-fila").unwrap().por_enviar, 1);
        assert_eq!(situacao("com-rascunho").unwrap().por_enviar, 1);
        assert_eq!(situacao("com-chave-valor").unwrap().por_enviar, 1);
        for consultoria in ["com-fila", "com-rascunho", "com-chave-valor"] {
            assert!(!apagar(consultoria));
            assert!(arquivo(consultoria).exists());
        }

        // Outra conta na tela: a limpa sai, e a consulta não fecha nem troca o banco ativo.
        estado
            .abrir_conta(&dir, amb, "com-fila", "usuario-1", false)
            .unwrap();
        let limpa = situacao("limpa").unwrap();
        assert_eq!(limpa.ultima_autorizacao_online_utc, Some(1_000));
        assert_eq!(limpa.por_enviar, 0);
        assert!(apagar("limpa"));
        assert!(!arquivo("limpa").exists());
        let hash = hash_opaco_conta(amb, "limpa", "usuario-1").unwrap();
        assert!(!provedor.contem(nome_servico_cofre_banco(amb), &hash));
        assert_eq!(
            estado.com_banco_mut(|b| b.resumo_fila()).unwrap().conflitos,
            1
        );

        // Sem arquivo não há o que dizer nem apagar; ilegível é erro, e o arquivo fica.
        assert_eq!(situacao("limpa"), None);
        assert!(!apagar("limpa"));
        fs::write(arquivo("limpa"), b"nao e um banco").unwrap();
        assert!(
            estado
                .apagar_sem_pendencia(&dir, amb, "limpa", "usuario-1")
                .is_err()
        );
        assert!(arquivo("limpa").exists());

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn falha_ao_apagar_backup_deixa_o_banco_para_a_proxima_tentativa() {
        let dir = diretorio_temporario_teste("backup_preso");
        let provedor = Arc::new(ProvedorChaveMemoria::default());
        let estado = EstadoBanco::com_provedor(provedor.clone());
        let amb = AmbienteDesktop::Dev;
        estado
            .abrir_conta(&dir, amb, "consultoria-1", "usuario-1", false)
            .unwrap();
        // Fecha a conexão: no Windows o arquivo aberto não sai.
        drop(estado);
        let hash = hash_opaco_conta(amb, "consultoria-1", "usuario-1").unwrap();
        let arquivo = dir.join(format!("{hash}.sqlite3"));
        // `backups` como arquivo: a listagem falha em qualquer sistema.
        let _ = fs::remove_dir_all(dir.join("backups"));
        fs::write(dir.join("backups"), b"").unwrap();
        let limpar =
            || limpar_banco_conta(&dir, amb, "consultoria-1", "usuario-1", provedor.as_ref());

        assert!(limpar().is_err());
        assert!(arquivo.exists());
        assert!(provedor.contem(nome_servico_cofre_banco(amb), &hash));

        fs::remove_file(dir.join("backups")).unwrap();
        limpar().unwrap();
        assert!(!arquivo.exists());

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn isolamento_fisico_e_criptografico_entre_contas_e_consultorias() {
        let dir = diretorio_temporario_teste("isolamento");
        let provedor = ProvedorChaveMemoria::default();

        let banco_a = BancoConta::abrir(
            &dir,
            AmbienteDesktop::Dev,
            "consultoria-alpha",
            "treinador-1",
            false,
            &provedor,
        )
        .expect("deve abrir conta A");
        banco_a
            .kv_gravar("plano:rascunho", "{\"nome\":\"Treino A\"}")
            .expect("deve gravar na conta A");

        let caminho_a = banco_a
            .caminho_arquivo()
            .expect("conta A deve ter arquivo em disco")
            .to_path_buf();
        let nome_arquivo_a = caminho_a.file_name().unwrap().to_string_lossy().to_string();
        assert!(!nome_arquivo_a.contains("consultoria-alpha"));
        assert!(!nome_arquivo_a.contains("treinador-1"));

        let banco_b = BancoConta::abrir(
            &dir,
            AmbienteDesktop::Dev,
            "consultoria-beta",
            "treinador-2",
            false,
            &provedor,
        )
        .expect("deve abrir conta B");

        assert_ne!(banco_a.caminho_arquivo(), banco_b.caminho_arquivo());
        assert_eq!(
            banco_b
                .kv_ler("plano:rascunho")
                .expect("leitura na conta B deve funcionar"),
            None
        );

        drop(banco_a);
        drop(banco_b);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn escrita_atomica_de_rascunho_e_fila_recupera_apos_reabrir_arquivo() {
        let dir = diretorio_temporario_teste("atomico");
        let provedor = ProvedorChaveMemoria::default();

        {
            let mut banco = BancoConta::abrir(
                &dir,
                AmbienteDesktop::Producao,
                "consultoria-1",
                "usuario-1",
                false,
                &provedor,
            )
            .expect("deve abrir banco");

            let resultado = banco
                .salvar_rascunho_e_enfileirar(EntradaSalvarRascunho {
                    id: "rasc-treino-1".to_string(),
                    tipo: "plano_treino".to_string(),
                    recurso_id: "plano-42".to_string(),
                    revisao_original: Some("rev-10".to_string()),
                    payload_json: "{\"sessoes\":[\"A\",\"B\"]}".to_string(),
                    estado: None,
                    enfileirar: Some(EntradaItemFila {
                        id: Some("fila-1".to_string()),
                        chave_idempotencia: "idem-plano-42-v1".to_string(),
                        metodo: "put".to_string(),
                        caminho_api: "/treinador/planos/plano-42".to_string(),
                        revisao_original: Some("rev-10".to_string()),
                        payload_json: "{\"sessoes\":[\"A\",\"B\"]}".to_string(),
                    }),
                })
                .expect("deve salvar rascunho e enfileirar atomicamente");

            assert!(!resultado.fila_duplicada_ignorada);
            assert_eq!(resultado.resumo_fila.pendentes, 1);
            assert_eq!(
                resultado.resumo_fila.estado_geral,
                EstadoGeralSync::SalvoLocalmente
            );
            // Simula encerramento abrupto soltando o handle do banco sem fechamento explícito
        }

        // Reabre o mesmo arquivo SQLite e valida recuperação integral
        let banco_reaberto = BancoConta::abrir(
            &dir,
            AmbienteDesktop::Producao,
            "consultoria-1",
            "usuario-1",
            false,
            &provedor,
        )
        .expect("deve reabrir banco");

        let rascunho = banco_reaberto
            .rascunho_ler("rasc-treino-1")
            .expect("deve ler rascunho")
            .expect("rascunho deve persistir após reabertura");
        assert_eq!(rascunho.payload_json, "{\"sessoes\":[\"A\",\"B\"]}");
        assert_eq!(rascunho.estado, EstadoRascunho::SalvoLocal);

        let fila = banco_reaberto
            .fila_listar(Some(EstadoItemFila::Pendente))
            .expect("deve listar fila");
        assert_eq!(fila.len(), 1);
        assert_eq!(fila[0].chave_idempotencia, "idem-plano-42-v1");
        assert_eq!(fila[0].metodo, "PUT");

        drop(banco_reaberto);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn chave_de_idempotencia_impede_duplicacao_na_fila() {
        let dir = diretorio_temporario_teste("idempotencia");
        let provedor = ProvedorChaveMemoria::default();
        let mut banco = BancoConta::abrir(
            &dir,
            AmbienteDesktop::Dev,
            "consultoria-1",
            "usuario-1",
            true,
            &provedor,
        )
        .expect("deve abrir banco em memória");

        let primeira = banco
            .salvar_rascunho_e_enfileirar(EntradaSalvarRascunho {
                id: "rasc-1".to_string(),
                tipo: "dieta".to_string(),
                recurso_id: "dieta-9".to_string(),
                revisao_original: Some("rev-1".to_string()),
                payload_json: "{\"refeicoes\":3}".to_string(),
                estado: None,
                enfileirar: Some(EntradaItemFila {
                    id: None,
                    chave_idempotencia: "idem-unica-999".to_string(),
                    metodo: "PATCH".to_string(),
                    caminho_api: "/treinador/dietas/dieta-9".to_string(),
                    revisao_original: Some("rev-1".to_string()),
                    payload_json: "{\"refeicoes\":3}".to_string(),
                }),
            })
            .expect("primeiro enfileiramento deve funcionar");
        assert!(!primeira.fila_duplicada_ignorada);

        let segunda = banco
            .salvar_rascunho_e_enfileirar(EntradaSalvarRascunho {
                id: "rasc-1".to_string(),
                tipo: "dieta".to_string(),
                recurso_id: "dieta-9".to_string(),
                revisao_original: Some("rev-1".to_string()),
                payload_json: "{\"refeicoes\":4}".to_string(),
                estado: None,
                enfileirar: Some(EntradaItemFila {
                    id: None,
                    chave_idempotencia: "idem-unica-999".to_string(),
                    metodo: "PATCH".to_string(),
                    caminho_api: "/treinador/dietas/dieta-9".to_string(),
                    revisao_original: Some("rev-1".to_string()),
                    payload_json: "{\"refeicoes\":4}".to_string(),
                }),
            })
            .expect("segundo envio com mesma chave deve ser idempotente");

        assert!(segunda.fila_duplicada_ignorada);
        assert_eq!(
            primeira.item_fila.as_ref().unwrap().id,
            segunda.item_fila.as_ref().unwrap().id
        );
        assert_eq!(banco.fila_listar(None).expect("deve listar fila").len(), 1);

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn conflito_de_revisao_marca_precisa_revisao_sem_sobrescrever() {
        let dir = diretorio_temporario_teste("conflito");
        let provedor = ProvedorChaveMemoria::default();
        let mut banco = BancoConta::abrir(
            &dir,
            AmbienteDesktop::Dev,
            "consultoria-1",
            "usuario-1",
            true,
            &provedor,
        )
        .expect("deve abrir banco");

        let payload_original = "{\"exercicio\":\"Agachamento\",\"series\":4}";
        let salvo = banco
            .salvar_rascunho_e_enfileirar(EntradaSalvarRascunho {
                id: "rasc-conflito".to_string(),
                tipo: "plano_treino".to_string(),
                recurso_id: "plano-7".to_string(),
                revisao_original: Some("rev-5".to_string()),
                payload_json: payload_original.to_string(),
                estado: None,
                enfileirar: Some(EntradaItemFila {
                    id: Some("fila-conflito".to_string()),
                    chave_idempotencia: "idem-conflito-7".to_string(),
                    metodo: "PUT".to_string(),
                    caminho_api: "/treinador/planos/plano-7".to_string(),
                    revisao_original: Some("rev-5".to_string()),
                    payload_json: payload_original.to_string(),
                }),
            })
            .expect("deve salvar rascunho");
        assert_eq!(salvo.resumo_fila.pendentes, 1);

        let resumo = banco
            .marcar_conflito_revisao(
                "fila-conflito",
                None,
                "Conflito 409 com revisão rev-6 no servidor",
            )
            .expect("deve marcar conflito");

        assert_eq!(resumo.conflitos, 1);
        assert_eq!(resumo.pendentes, 0);
        assert_eq!(resumo.estado_geral, EstadoGeralSync::PrecisaRevisao);

        let rascunho = banco
            .rascunho_ler("rasc-conflito")
            .expect("deve ler rascunho")
            .expect("rascunho deve existir");
        assert_eq!(rascunho.estado, EstadoRascunho::PrecisaRevisao);
        assert_eq!(rascunho.payload_json, payload_original);
        assert_eq!(rascunho.revisao_original.as_deref(), Some("rev-5"));

        let itens = banco
            .fila_listar(Some(EstadoItemFila::Conflito))
            .expect("deve listar conflitos");
        assert_eq!(itens.len(), 1);
        assert_eq!(itens[0].payload_json, payload_original);
        assert!(itens[0].erro_sanitizado.as_deref().unwrap().contains("409"));

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn politica_de_desbloqueio_offline_valida_8h_expiracao_e_relogio_retrocedido() {
        let dir = diretorio_temporario_teste("politica8h");
        let provedor = ProvedorChaveMemoria::default();
        let banco = BancoConta::abrir(
            &dir,
            AmbienteDesktop::Producao,
            "consultoria-1",
            "usuario-1",
            true,
            &provedor,
        )
        .expect("deve abrir banco");

        let t0 = 1_800_000_000i64;

        // Antes da primeira autorização online: bloqueado
        let sem_auth = banco
            .verificar_desbloqueio_offline(t0)
            .expect("deve verificar política");
        assert!(!sem_auth.permitido);
        assert_eq!(
            sem_auth.motivo,
            MotivoDesbloqueioOffline::SemAutorizacaoAnterior
        );

        // Registra autorização online em t0
        banco
            .registrar_autorizacao_online(t0)
            .expect("deve registrar autorização online");

        // Dentro de 8 horas (ex: +7h59m): permitido
        let dentro = banco
            .verificar_desbloqueio_offline(t0 + 7 * 3600 + 59 * 60)
            .expect("deve verificar dentro da janela");
        assert!(dentro.permitido);
        assert_eq!(dentro.motivo, MotivoDesbloqueioOffline::Valido);
        assert_eq!(dentro.segundos_restantes, 60);

        // Após 8 horas (+8h01s): expirado
        let expirado = banco
            .verificar_desbloqueio_offline(t0 + 8 * 3600 + 1)
            .expect("deve verificar expiração");
        assert!(!expirado.permitido);
        assert_eq!(expirado.motivo, MotivoDesbloqueioOffline::Expirado);

        // Relógio retrocedido além da tolerância de 5 minutos (-6 min): bloqueado
        let retrocedido = banco
            .verificar_desbloqueio_offline(t0 - 6 * 60)
            .expect("deve detectar relógio retrocedido");
        assert!(!retrocedido.permitido);
        assert_eq!(
            retrocedido.motivo,
            MotivoDesbloqueioOffline::RelogioRetrocedido
        );

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn limpeza_completa_em_revogacao_apaga_arquivos_e_chave_do_cofre() {
        let dir = diretorio_temporario_teste("revogacao");
        let provedor = ProvedorChaveMemoria::default();
        let banco = BancoConta::abrir(
            &dir,
            AmbienteDesktop::Piloto,
            "consultoria-revogada",
            "treinador-revogado",
            false,
            &provedor,
        )
        .expect("deve abrir banco");

        banco
            .kv_gravar("chave:sensivel", "conteudo ficticio")
            .expect("deve gravar");

        let caminho = banco
            .caminho_arquivo()
            .expect("deve possuir arquivo em disco")
            .to_path_buf();
        let hash = banco.hash_conta().to_string();
        let servico = nome_servico_cofre_banco(AmbienteDesktop::Piloto);

        assert!(caminho.exists());
        assert!(provedor.contem(servico, &hash));

        // Testa também backup consistente antes de destruir
        let backup = banco
            .fazer_backup_seguro()
            .expect("backup pré-migração deve funcionar");
        assert!(dir.join("backups").join(&backup.nome_arquivo).exists());

        banco
            .destruir_em_revogacao(&provedor)
            .expect("revogação deve limpar arquivos e chave");

        assert!(!caminho.exists());
        assert!(!PathBuf::from(format!("{}-wal", caminho.display())).exists());
        assert!(!PathBuf::from(format!("{}-shm", caminho.display())).exists());
        assert!(!dir.join("backups").join(&backup.nome_arquivo).exists());
        assert!(!provedor.contem(servico, &hash));

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn concluir_item_fila_remove_da_fila_e_marca_rascunho_sincronizado() {
        let dir = diretorio_temporario_teste("concluir_fila");
        let provedor = ProvedorChaveMemoria::default();
        let mut banco = BancoConta::abrir(
            &dir,
            AmbienteDesktop::Dev,
            "consultoria-1",
            "usuario-1",
            true,
            &provedor,
        )
        .expect("deve abrir banco");

        banco
            .salvar_rascunho_e_enfileirar(EntradaSalvarRascunho {
                id: "rasc-sync-1".to_string(),
                tipo: "plano_treino".to_string(),
                recurso_id: "plano-1".to_string(),
                revisao_original: Some("rev-1".to_string()),
                payload_json: "{\"nome\":\"Treino A\"}".to_string(),
                estado: None,
                enfileirar: Some(EntradaItemFila {
                    id: Some("fila-sync-1".to_string()),
                    chave_idempotencia: "idem-sync-1".to_string(),
                    metodo: "PUT".to_string(),
                    caminho_api: "/treinador/planos/plano-1".to_string(),
                    revisao_original: Some("rev-1".to_string()),
                    payload_json: "{\"nome\":\"Treino A\"}".to_string(),
                }),
            })
            .expect("deve enfileirar");

        let resumo_em_curso = banco
            .fila_atualizar_estado(
                "fila-sync-1",
                EstadoItemFila::Sincronizando,
                None,
                false,
                None,
            )
            .expect("deve marcar sincronizando");
        assert_eq!(resumo_em_curso.sincronizando, 1);
        assert_eq!(resumo_em_curso.estado_geral, EstadoGeralSync::Sincronizando);

        let resumo_final = banco
            .fila_atualizar_estado("fila-sync-1", EstadoItemFila::Concluido, None, false, None)
            .expect("deve concluir e remover item da fila");

        assert_eq!(resumo_final.pendentes, 0);
        assert_eq!(resumo_final.sincronizando, 0);
        assert_eq!(resumo_final.conflitos, 0);
        assert_eq!(resumo_final.erros, 0);
        assert_eq!(resumo_final.estado_geral, EstadoGeralSync::Sincronizado);
        assert!(banco.fila_listar(None).expect("deve listar").is_empty());

        let rascunho = banco
            .rascunho_ler("rasc-sync-1")
            .expect("deve ler rascunho")
            .expect("rascunho deve permanecer com estado sincronizado");
        assert_eq!(rascunho.estado, EstadoRascunho::Sincronizado);

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn descartar_item_fila_remove_item_e_rascunho_em_conflito() {
        let dir = diretorio_temporario_teste("descartar_fila");
        let provedor = ProvedorChaveMemoria::default();
        let mut banco = BancoConta::abrir(
            &dir,
            AmbienteDesktop::Dev,
            "consultoria-1",
            "usuario-1",
            true,
            &provedor,
        )
        .expect("deve abrir banco");

        banco
            .salvar_rascunho_e_enfileirar(EntradaSalvarRascunho {
                id: "rasc-desc-1".to_string(),
                tipo: "dieta".to_string(),
                recurso_id: "dieta-1".to_string(),
                revisao_original: Some("rev-2".to_string()),
                payload_json: "{\"refeicoes\":5}".to_string(),
                estado: None,
                enfileirar: Some(EntradaItemFila {
                    id: Some("fila-desc-1".to_string()),
                    chave_idempotencia: "idem-desc-1".to_string(),
                    metodo: "PUT".to_string(),
                    caminho_api: "/treinador/dietas/dieta-1".to_string(),
                    revisao_original: Some("rev-2".to_string()),
                    payload_json: "{\"refeicoes\":5}".to_string(),
                }),
            })
            .expect("deve enfileirar");

        let resumo_conflito = banco
            .marcar_conflito_revisao("fila-desc-1", None, "Conflito 409")
            .expect("deve marcar conflito");
        assert_eq!(
            resumo_conflito.estado_geral,
            EstadoGeralSync::PrecisaRevisao
        );

        let resumo_apos_descarte = banco
            .fila_atualizar_estado("fila-desc-1", EstadoItemFila::Descartado, None, false, None)
            .expect("deve descartar item e rascunho");

        assert_eq!(resumo_apos_descarte.conflitos, 0);
        assert_eq!(
            resumo_apos_descarte.estado_geral,
            EstadoGeralSync::Sincronizado
        );
        assert!(banco.fila_listar(None).expect("deve listar").is_empty());
        assert!(
            banco
                .rascunho_ler("rasc-desc-1")
                .expect("deve consultar")
                .is_none()
        );

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn erro_recuperavel_de_rede_mantem_estado_geral_salvo_localmente() {
        let dir = diretorio_temporario_teste("erro_recuperavel");
        let provedor = ProvedorChaveMemoria::default();
        let mut banco = BancoConta::abrir(
            &dir,
            AmbienteDesktop::Dev,
            "consultoria-1",
            "usuario-1",
            true,
            &provedor,
        )
        .expect("deve abrir banco");

        banco
            .salvar_rascunho_e_enfileirar(EntradaSalvarRascunho {
                id: "rasc-erro-1".to_string(),
                tipo: "plano_treino".to_string(),
                recurso_id: "plano-3".to_string(),
                revisao_original: None,
                payload_json: "{\"ok\":true}".to_string(),
                estado: None,
                enfileirar: Some(EntradaItemFila {
                    id: Some("fila-erro-1".to_string()),
                    chave_idempotencia: "idem-erro-1".to_string(),
                    metodo: "POST".to_string(),
                    caminho_api: "/treinador/planos/plano-3".to_string(),
                    revisao_original: None,
                    payload_json: "{\"ok\":true}".to_string(),
                }),
            })
            .expect("deve enfileirar");

        let resumo = banco
            .fila_atualizar_estado(
                "fila-erro-1",
                EstadoItemFila::Erro,
                Some("Sem conexão com o servidor."),
                true,
                None,
            )
            .expect("deve marcar erro recuperável");

        assert_eq!(resumo.erros, 1);
        assert_eq!(resumo.conflitos, 0);
        assert_eq!(resumo.estado_geral, EstadoGeralSync::SalvoLocalmente);

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn reabrir_banco_recupera_itens_e_rascunhos_presos_em_sincronizando() {
        let dir = diretorio_temporario_teste("recupera_sincronizando");
        let provedor = ProvedorChaveMemoria::default();

        {
            let mut banco = BancoConta::abrir(
                &dir,
                AmbienteDesktop::Dev,
                "consultoria-crash",
                "treinador-crash",
                false,
                &provedor,
            )
            .expect("deve abrir banco");

            banco
                .salvar_rascunho_e_enfileirar(EntradaSalvarRascunho {
                    id: "rasc-preso-1".to_string(),
                    tipo: "plano_treino".to_string(),
                    recurso_id: "plano-99".to_string(),
                    revisao_original: Some("rev-1".to_string()),
                    payload_json: "{\"nome\":\"Treino Preso\"}".to_string(),
                    estado: None,
                    enfileirar: Some(EntradaItemFila {
                        id: Some("fila-preso-1".to_string()),
                        chave_idempotencia: "idem-preso-1".to_string(),
                        metodo: "PUT".to_string(),
                        caminho_api: "/treinador/planos/plano-99".to_string(),
                        revisao_original: Some("rev-1".to_string()),
                        payload_json: "{\"nome\":\"Treino Preso\"}".to_string(),
                    }),
                })
                .expect("deve salvar e enfileirar");

            let resumo_em_curso = banco
                .fila_atualizar_estado(
                    "fila-preso-1",
                    EstadoItemFila::Sincronizando,
                    None,
                    false,
                    None,
                )
                .expect("deve marcar como sincronizando");
            assert_eq!(resumo_em_curso.sincronizando, 1);
            assert_eq!(
                banco.rascunho_ler("rasc-preso-1").unwrap().unwrap().estado,
                EstadoRascunho::Sincronizando
            );
            // Simula queda abrupta enquanto o item estava em 'sincronizando'.
        }

        let banco_reaberto = BancoConta::abrir(
            &dir,
            AmbienteDesktop::Dev,
            "consultoria-crash",
            "treinador-crash",
            false,
            &provedor,
        )
        .expect("deve reabrir banco após queda");

        let itens = banco_reaberto
            .fila_listar(Some(EstadoItemFila::Pendente))
            .expect("deve listar itens pendentes");
        assert_eq!(itens.len(), 1);
        assert_eq!(itens[0].id, "fila-preso-1");
        assert_eq!(itens[0].estado, EstadoItemFila::Pendente);

        let rascunho = banco_reaberto
            .rascunho_ler("rasc-preso-1")
            .expect("deve ler rascunho")
            .expect("rascunho deve existir");
        assert_eq!(rascunho.estado, EstadoRascunho::SalvoLocal);

        let resumo = banco_reaberto.resumo_fila().expect("deve resumir fila");
        assert_eq!(resumo.pendentes, 1);
        assert_eq!(resumo.sincronizando, 0);
        assert_eq!(resumo.estado_geral, EstadoGeralSync::SalvoLocalmente);

        drop(banco_reaberto);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn backup_aplica_retencao_maxima_de_dois_e_limpar_conta_remove_apenas_da_conta() {
        let dir = diretorio_temporario_teste("retencao_backups");
        let provedor = ProvedorChaveMemoria::default();

        let banco_a = BancoConta::abrir(
            &dir,
            AmbienteDesktop::Dev,
            "consultoria-a",
            "usuario-a",
            false,
            &provedor,
        )
        .expect("deve abrir conta A");

        let banco_b = BancoConta::abrir(
            &dir,
            AmbienteDesktop::Dev,
            "consultoria-b",
            "usuario-b",
            false,
            &provedor,
        )
        .expect("deve abrir conta B");

        let _ = banco_a.fazer_backup_seguro().expect("backup 1 A");
        std::thread::sleep(std::time::Duration::from_millis(5));
        let _ = banco_a.fazer_backup_seguro().expect("backup 2 A");
        std::thread::sleep(std::time::Duration::from_millis(5));
        let _ = banco_a.fazer_backup_seguro().expect("backup 3 A");

        let backup_b = banco_b.fazer_backup_seguro().expect("backup 1 B");

        let dir_backups = dir.join("backups");
        let prefixo_a = format!("{}_", banco_a.hash_conta());
        let backups_a: Vec<_> = fs::read_dir(&dir_backups)
            .unwrap()
            .flatten()
            .filter(|e| e.file_name().to_string_lossy().starts_with(&prefixo_a))
            .collect();
        assert_eq!(
            backups_a.len(),
            2,
            "deve manter no máximo 2 backups mais recentes por conta"
        );

        drop(banco_a);
        limpar_banco_conta(
            &dir,
            AmbienteDesktop::Dev,
            "consultoria-a",
            "usuario-a",
            &provedor,
        )
        .expect("limpeza da conta A deve remover arquivos e backups");

        let backups_a_pos: Vec<_> = fs::read_dir(&dir_backups)
            .unwrap()
            .flatten()
            .filter(|e| e.file_name().to_string_lossy().starts_with(&prefixo_a))
            .collect();
        assert!(backups_a_pos.is_empty());
        assert!(
            dir_backups.join(&backup_b.nome_arquivo).exists(),
            "backup da conta B não pode ser removido ao limpar conta A"
        );

        drop(banco_b);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn backup_nao_leva_a_copia_do_inicio() {
        let dir = diretorio_temporario_teste("backup_sem_copia");
        let banco = BancoConta::abrir(
            &dir,
            AmbienteDesktop::Dev,
            "consultoria-1",
            "usuario-1",
            false,
            &ProvedorChaveMemoria::default(),
        )
        .expect("deve abrir banco");
        banco.kv_gravar("copia-inicio:painel", "{}").unwrap();
        banco.kv_gravar("treinos:rascunho", "{}").unwrap();

        let nome = banco.fazer_backup_seguro().expect("backup").nome_arquivo;

        let chaves: String = Connection::open(dir.join("backups").join(nome))
            .unwrap()
            .query_row("SELECT group_concat(chave) FROM kv_registros", [], |l| {
                l.get(0)
            })
            .unwrap();
        assert_eq!(chaves, "treinos:rascunho");
        assert!(banco.kv_ler("copia-inicio:painel").unwrap().is_some());

        drop(banco);
        let _ = fs::remove_dir_all(&dir);
    }

    fn versao_do_arquivo(caminho: &Path) -> i64 {
        Connection::open(caminho)
            .unwrap()
            .query_row("PRAGMA user_version", [], |linha| linha.get(0))
            .unwrap()
    }

    #[test]
    fn banco_mais_novo_e_recusado_intacto_e_o_anterior_ganha_copia_antes_de_migrar() {
        let dir = diretorio_temporario_teste("versao_esquema");
        let provedor = ProvedorChaveMemoria::default();
        let abrir = || {
            BancoConta::abrir(
                &dir,
                AmbienteDesktop::Dev,
                "consultoria-1",
                "usuario-1",
                false,
                &provedor,
            )
        };

        let banco = abrir().expect("deve criar");
        let caminho = banco.caminho_arquivo().unwrap().to_path_buf();
        drop(banco);
        assert_eq!(versao_do_arquivo(&caminho), VERSAO_ESQUEMA_ATUAL);
        assert!(!dir.join("backups").exists(), "banco novo não pede cópia");

        // Banco de antes do `user_version`: copia e migra.
        Connection::open(&caminho)
            .unwrap()
            .execute_batch("PRAGMA user_version = 0;")
            .unwrap();
        drop(abrir().expect("deve migrar"));
        assert_eq!(versao_do_arquivo(&caminho), VERSAO_ESQUEMA_ATUAL);
        assert_eq!(fs::read_dir(dir.join("backups")).unwrap().count(), 1);

        Connection::open(&caminho)
            .unwrap()
            .execute_batch("PRAGMA user_version = 99;")
            .unwrap();
        let antes = fs::read(&caminho).unwrap();
        assert!(matches!(abrir(), Err(ErroDesktop::BancoMaisNovo)));
        assert_eq!(fs::read(&caminho).unwrap(), antes, "nada pode mudar");

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn computador_compartilhado_outra_janela_nao_troca_o_banco_em_memoria_da_mesma_conta() {
        let dir = diretorio_temporario_teste("memoria_janelas");
        let estado = EstadoBanco::com_provedor(Arc::new(ProvedorChaveMemoria::default()));
        let abrir = |usuario: &str| {
            estado
                .abrir_conta(&dir, AmbienteDesktop::Dev, "consultoria-1", usuario, true)
                .expect("deve abrir a conta")
        };
        abrir("usuario-1");
        estado
            .com_banco_mut(|banco| banco.kv_gravar("chave", "valor"))
            .expect("deve gravar");

        abrir("usuario-1");
        assert_eq!(
            estado
                .com_banco_mut(|banco| banco.kv_ler("chave"))
                .expect("deve ler"),
            Some("valor".to_string())
        );

        abrir("usuario-2");
        assert_eq!(
            estado
                .com_banco_mut(|banco| banco.kv_ler("chave"))
                .expect("deve ler"),
            None,
            "outra conta começa do zero"
        );
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn so_na_memoria_segue_o_banco_aberto_e_nao_o_pedido_da_janela() {
        let pasta = std::env::temp_dir().join(format!("overtraining_memoria_{}", Uuid::new_v4()));
        let estado = EstadoBanco::com_provedor(Arc::new(ProvedorChaveMemoria::default()));
        let abrir = |compartilhado: bool| {
            estado
                .abrir_conta(&pasta, AmbienteDesktop::Dev, "c1", "u1", compartilhado)
                .expect("deve abrir");
        };
        assert!(!estado.so_na_memoria());
        abrir(true);
        assert!(estado.so_na_memoria());
        // Outra janela pediu o banco em disco: é ele que vale para todas.
        abrir(false);
        assert!(!estado.so_na_memoria());
        let _ = fs::remove_dir_all(pasta);
    }

    #[test]
    fn computador_compartilhado_com_rascunho_nao_salvo_segura_a_atualizacao() {
        let dir = diretorio_temporario_teste("memoria");
        let mut banco = BancoConta::abrir(
            &dir,
            AmbienteDesktop::Dev,
            "consultoria-1",
            "usuario-1",
            true,
            &ProvedorChaveMemoria::default(),
        )
        .expect("deve abrir banco");
        assert!(banco.preservar_para_atualizacao().unwrap());

        banco
            .salvar_rascunho_e_enfileirar(EntradaSalvarRascunho {
                id: "rasc-1".to_string(),
                tipo: "dieta".to_string(),
                recurso_id: "dieta-1".to_string(),
                revisao_original: None,
                payload_json: "{}".to_string(),
                estado: None,
                enfileirar: None,
            })
            .expect("deve salvar");
        assert!(!banco.preservar_para_atualizacao().unwrap());

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn backup_que_falha_antes_da_atualizacao_e_erro_e_a_retencao_nao_apaga_o_recem_feito() {
        let dir = diretorio_temporario_teste("preservar");
        let estado = EstadoBanco::com_provedor(Arc::new(ProvedorChaveMemoria::default()));
        assert!(estado.preservar_para_atualizacao().unwrap(), "sem conta");

        let banco = BancoConta::abrir(
            &dir,
            AmbienteDesktop::Dev,
            "consultoria-1",
            "usuario-1",
            false,
            &ProvedorChaveMemoria::default(),
        )
        .expect("deve abrir banco");
        let hash = banco.hash_conta().to_string();
        *estado.ativo.lock().unwrap() = Some(banco);

        // Um arquivo no lugar da pasta: o backup não tem onde ficar.
        let backups = dir.join("backups");
        fs::write(&backups, b"x").unwrap();
        assert!(estado.preservar_para_atualizacao().is_err());
        fs::remove_file(&backups).unwrap();

        fs::create_dir_all(&backups).unwrap();
        for carimbo in ["0000000000001", "0000000000002"] {
            fs::write(backups.join(format!("{hash}_v9_{carimbo}_a.sqlite3")), b"x").unwrap();
        }
        assert!(estado.preservar_para_atualizacao().unwrap());
        let nomes: Vec<String> = fs::read_dir(&backups)
            .unwrap()
            .flatten()
            .map(|e| e.file_name().to_string_lossy().into_owned())
            .collect();
        assert_eq!(nomes.len(), 2);
        assert!(
            nomes.iter().any(|n| n.contains("_v1_")),
            "o novo ficou: {nomes:?}"
        );

        *estado.ativo.lock().unwrap() = None;
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn validar_conta_com_sessao_bloqueia_divergencia_quando_autenticado() {
        let sessao_nao_auth = ResumoEstadoSessao {
            autenticado: false,
            ambiente: AmbienteDesktop::Dev,
            usuario_id: Some("u-1".to_string()),
            consultoria_id: Some("c-1".to_string()),
            tem_refresh_no_cofre: false,
        };
        assert!(validar_conta_com_sessao(&sessao_nao_auth, "c-outra", "u-outro").is_ok());

        let sessao_auth = ResumoEstadoSessao {
            autenticado: true,
            ambiente: AmbienteDesktop::Producao,
            usuario_id: Some("u-1".to_string()),
            consultoria_id: Some("c-1".to_string()),
            tem_refresh_no_cofre: true,
        };
        assert!(validar_conta_com_sessao(&sessao_auth, "c-1", "u-1").is_ok());
        assert!(validar_conta_com_sessao(&sessao_auth, "c-1", "u-2").is_err());
        assert!(validar_conta_com_sessao(&sessao_auth, "c-2", "u-1").is_err());
    }

    #[test]
    fn outra_conta_nunca_ve_o_banco_guardado_e_ele_so_sai_quando_apagado() {
        let dir = diretorio_temporario_teste("guardado_e_apagado");
        let estado = EstadoBanco::com_provedor(Arc::new(ProvedorChaveMemoria::default()));
        let abrir = |usuario: &str| {
            estado
                .abrir_conta(&dir, AmbienteDesktop::Dev, "consultoria-1", usuario, false)
                .expect("deve abrir a conta")
        };
        let ler = || {
            estado
                .com_banco_mut(|banco| banco.kv_ler("chave"))
                .expect("deve ler")
        };
        let apagar = |usuario: &str| {
            estado
                .apagar_conta(&dir, AmbienteDesktop::Dev, "consultoria-1", usuario)
                .expect("deve apagar")
        };
        abrir("usuario-1");
        estado
            .com_banco_mut(|banco| banco.kv_gravar("chave", "fila"))
            .expect("deve gravar");

        abrir("usuario-2");
        assert_eq!(ler(), None, "outra conta não vê o banco guardado");
        apagar("usuario-2");
        assert!(estado.com_banco_mut(|banco| banco.kv_ler("chave")).is_err());

        abrir("usuario-1");
        assert_eq!(ler(), Some("fila".to_string()), "volta com a mesma pessoa");

        // O comando de abrir fecha a outra conta antes de validar: a mesma fica, outra sai mesmo sem abrir nada.
        let fechar_outra = |usuario: &str| {
            estado
                .fechar_outra_conta(AmbienteDesktop::Dev, "consultoria-1", usuario)
                .expect("deve fechar")
        };
        fechar_outra("usuario-1");
        assert_eq!(ler(), Some("fila".to_string()));
        fechar_outra("usuario-2");
        assert!(estado.com_banco_mut(|banco| banco.kv_ler("chave")).is_err());

        // Sem nenhum banco aberto (abertura do app, ou outra janela já fechou).
        abrir("usuario-2");
        apagar("usuario-1");
        abrir("usuario-1");
        assert_eq!(ler(), None);

        drop(estado);
        let _ = fs::remove_dir_all(&dir);
    }
}
