use std::collections::HashMap;
use std::fs::{self, File};
use std::io::{Cursor, Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};

use base64::Engine;
use base64::engine::general_purpose::STANDARD as BASE64_PADRAO;
use image::codecs::jpeg::JpegEncoder;
use image::codecs::png::PngEncoder;
use image::imageops::FilterType;
use image::{ColorType, GenericImageView, ImageEncoder, ImageFormat};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, State};
use tauri_plugin_dialog::{DialogExt, FilePath};
use tauri_plugin_opener::OpenerExt;
use uuid::Uuid;

use crate::erro::ErroDesktop;

/// Tamanho padrão de leitura em blocos: 256 KB.
pub const TAMANHO_BLOCO_PADRAO_BYTES: usize = 256 * 1024;
const TAMANHO_BLOCO_MAXIMO_BYTES: usize = 4 * 1024 * 1024;
const TAMANHO_MAXIMO_IMAGEM_BYTES: usize = 25 * 1024 * 1024;
pub const TAMANHO_MAXIMO_SALVAR_BYTES: usize = 50 * 1024 * 1024;
const TAMANHO_MAXIMO_SALVAR_BASE64: usize = TAMANHO_MAXIMO_SALVAR_BYTES.div_ceil(3) * 4;
const LIMITE_ENTRADAS_ESTADO_ARQUIVOS: usize = 256;
const LARGURA_MAXIMA_IMAGEM_PADRAO: u32 = 1600;

const NOMES_RESERVADOS_WINDOWS: [&str; 22] = [
    "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8",
    "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
];

/// Filtro de extensões aceito no seletor nativo de arquivos.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FiltroArquivoEntrada {
    pub nome: String,
    pub extensoes: Vec<String>,
}

/// Metadados seguros de um arquivo selecionado pelo usuário.
/// O caminho real em disco permanece exclusivamente no backend Rust sob `arquivo_id`.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ArquivoSelecionado {
    pub arquivo_id: String,
    pub id: String,
    pub nome: String,
    pub tamanho_bytes: u64,
    pub extensao: Option<String>,
}

/// Resultado da seleção nativa de arquivos.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ResultadoSelecionarArquivos {
    pub cancelado: bool,
    pub arquivos: Vec<ArquivoSelecionado>,
}

/// Bloco de leitura incremental de um arquivo selecionado.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ResultadoBlocoArquivo {
    pub dados_base64: String,
    pub bytes_lidos: usize,
    pub fim_do_arquivo: bool,
    pub proximo_deslocamento: u64,
    pub operacao_id: String,
    pub lido_bytes: u64,
    pub total_bytes: u64,
    pub concluido: bool,
}

/// Resultado do diálogo nativo "Salvar como".
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ResultadoSalvarComo {
    pub salvo: bool,
    pub cancelado: bool,
    pub caminho_id: Option<String>,
}

/// Resultado interno da otimização de imagem em memória.
#[derive(Debug, Clone)]
pub struct ImagemOtimizada {
    pub bytes: Vec<u8>,
    pub largura: u32,
    pub altura: u32,
    pub mime_type: String,
}

/// Resultado retornado ao frontend após otimizar uma imagem.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ResultadoOtimizarImagem {
    pub conteudo_base64: String,
    pub largura: u32,
    pub altura: u32,
    pub mime_type: String,
    pub bytes_originais: usize,
    pub bytes_otimizados: usize,
    pub economia_bytes: usize,
}

/// Estado gerenciado de arquivos com identificadores opacos e flags de cancelamento.
/// Garante que a WebView nunca envie nem receba caminhos arbitrários do disco.
#[derive(Default)]
pub struct EstadoArquivos {
    arquivos_selecionados: Mutex<HashMap<String, (u64, PathBuf)>>,
    caminhos_salvos: Mutex<HashMap<String, (u64, PathBuf)>>,
    cancelamentos: Mutex<HashMap<String, (u64, Arc<AtomicBool>)>>,
    sequencia: AtomicU64,
}

impl EstadoArquivos {
    pub fn novo() -> Self {
        Self::default()
    }

    fn proximo_seq(&self) -> u64 {
        self.sequencia.fetch_add(1, Ordering::Relaxed)
    }

    fn podar_se_exceder<T>(mapa: &mut HashMap<String, (u64, T)>, limite: usize) {
        while mapa.len() >= limite {
            if let Some(chave_mais_antiga) = mapa
                .iter()
                .min_by_key(|(_, (seq, _))| *seq)
                .map(|(k, _)| k.clone())
            {
                mapa.remove(&chave_mais_antiga);
            } else {
                break;
            }
        }
    }

    pub fn registrar_arquivo_selecionado(&self, caminho: PathBuf) -> Result<String, ErroDesktop> {
        let id = Uuid::new_v4().to_string();
        let seq = self.proximo_seq();
        let mut guarda = self.arquivos_selecionados.lock().map_err(|_| {
            ErroDesktop::Interno("Falha ao registrar arquivo selecionado.".to_string())
        })?;
        Self::podar_se_exceder(&mut guarda, LIMITE_ENTRADAS_ESTADO_ARQUIVOS);
        guarda.insert(id.clone(), (seq, caminho));
        Ok(id)
    }

    pub fn obter_arquivo_selecionado(&self, arquivo_id: &str) -> Result<PathBuf, ErroDesktop> {
        let guarda = self.arquivos_selecionados.lock().map_err(|_| {
            ErroDesktop::Interno("Falha ao consultar arquivo selecionado.".to_string())
        })?;
        guarda
            .get(arquivo_id)
            .map(|(_, caminho)| caminho.clone())
            .ok_or_else(|| {
                ErroDesktop::NaoAutorizado(
                    "Identificador de arquivo inválido ou expirado.".to_string(),
                )
            })
    }

    pub fn registrar_caminho_salvo(&self, caminho: PathBuf) -> Result<String, ErroDesktop> {
        let id = Uuid::new_v4().to_string();
        let seq = self.proximo_seq();
        let mut guarda = self
            .caminhos_salvos
            .lock()
            .map_err(|_| ErroDesktop::Interno("Falha ao registrar destino salvo.".to_string()))?;
        Self::podar_se_exceder(&mut guarda, LIMITE_ENTRADAS_ESTADO_ARQUIVOS);
        guarda.insert(id.clone(), (seq, caminho));
        Ok(id)
    }

    pub fn obter_caminho_salvo(&self, caminho_id: &str) -> Result<PathBuf, ErroDesktop> {
        let guarda = self
            .caminhos_salvos
            .lock()
            .map_err(|_| ErroDesktop::Interno("Falha ao consultar destino salvo.".to_string()))?;
        guarda
            .get(caminho_id)
            .map(|(_, caminho)| caminho.clone())
            .ok_or_else(|| {
                ErroDesktop::NaoAutorizado("Identificador de arquivo salvo inválido.".to_string())
            })
    }

    pub fn obter_ou_criar_flag_cancelamento(
        &self,
        operacao_id: &str,
    ) -> Result<Arc<AtomicBool>, ErroDesktop> {
        let mut guarda = self.cancelamentos.lock().map_err(|_| {
            ErroDesktop::Interno("Falha ao gerenciar estado de cancelamento.".to_string())
        })?;
        if let Some((_, flag)) = guarda.get(operacao_id) {
            return Ok(Arc::clone(flag));
        }
        Self::podar_se_exceder(&mut guarda, LIMITE_ENTRADAS_ESTADO_ARQUIVOS);
        let seq = self.proximo_seq();
        let flag = Arc::new(AtomicBool::new(false));
        guarda.insert(operacao_id.to_string(), (seq, Arc::clone(&flag)));
        Ok(flag)
    }

    pub fn sinalizar_cancelamento(&self, operacao_id: &str) -> Result<(), ErroDesktop> {
        let flag = self.obter_ou_criar_flag_cancelamento(operacao_id)?;
        flag.store(true, Ordering::SeqCst);
        Ok(())
    }

    pub fn limpar_cancelamento(&self, operacao_id: &str) {
        if let Ok(mut guarda) = self.cancelamentos.lock() {
            guarda.remove(operacao_id);
        }
    }

    /// Limpa todos os identificadores e flags de cancelamento em memória (usado no logout).
    pub fn limpar_tudo(&self) {
        if let Ok(mut guarda) = self.arquivos_selecionados.lock() {
            guarda.clear();
        }
        if let Ok(mut guarda) = self.caminhos_salvos.lock() {
            guarda.clear();
        }
        if let Ok(mut guarda) = self.cancelamentos.lock() {
            for (_, flag) in guarda.values() {
                flag.store(true, Ordering::SeqCst);
            }
            guarda.clear();
        }
    }
}

/// Sanitiza um nome de arquivo contra travessia de diretório, caracteres proibidos no Windows
/// (`<>:"/\|?*`) e nomes reservados (`CON`, `PRN`, `AUX`, `NUL`, `COM1`..`COM9`, `LPT1`..`LPT9`).
pub fn sanitizar_nome_arquivo(nome: &str) -> String {
    // Isola apenas o último segmento após separadores e remove sequências de travessia.
    let sem_caminho = nome
        .rsplit(['/', '\\'])
        .next()
        .unwrap_or("")
        .replace("..", "");

    let mut limpo = String::with_capacity(sem_caminho.len());
    for ch in sem_caminho.chars() {
        let proibido =
            matches!(ch, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*') || ch.is_control();
        if proibido {
            limpo.push('_');
        } else {
            limpo.push(ch);
        }
    }

    let aparado = limpo
        .trim_matches(|c: char| c.is_whitespace() || c == '.')
        .to_string();

    if aparado.is_empty() {
        return "arquivo".to_string();
    }

    let (base, extensao) = match aparado.rfind('.') {
        Some(idx) if idx > 0 && idx + 1 < aparado.len() => {
            (&aparado[..idx], Some(&aparado[idx + 1..]))
        }
        _ => (aparado.as_str(), None),
    };

    let base_limpa = base
        .trim_matches(|c: char| c.is_whitespace() || c == '.')
        .chars()
        .take(96)
        .collect::<String>();

    let primeira_parte = base_limpa
        .split('.')
        .next()
        .unwrap_or("")
        .to_ascii_uppercase();

    let base_segura =
        if base_limpa.is_empty() || NOMES_RESERVADOS_WINDOWS.contains(&primeira_parte.as_str()) {
            "arquivo".to_string()
        } else {
            base_limpa
        };

    if let Some(ext) = extensao {
        let ext_segura: String = ext
            .chars()
            .filter(|c| c.is_ascii_alphanumeric())
            .take(12)
            .collect();
        if !ext_segura.is_empty() {
            return format!("{base_segura}.{ext_segura}");
        }
    }

    base_segura
}

/// Valida se os bytes informados começam com a assinatura padrão de um documento PDF (`%PDF-`).
pub fn validar_cabecalho_pdf(bytes: &[u8]) -> bool {
    bytes.starts_with(b"%PDF-")
}

/// Decodifica o conteúdo base64 para salvamento, aplicando limite máximo de 50 MiB antes e depois do decode.
pub fn decodificar_conteudo_salvar(conteudo_base64: &str) -> Result<Vec<u8>, ErroDesktop> {
    let limpo = conteudo_base64.trim();
    if limpo.len() > TAMANHO_MAXIMO_SALVAR_BASE64 {
        return Err(ErroDesktop::ConfiguracaoInvalida(
            "O conteúdo do arquivo excede o limite máximo de 50 MB.".to_string(),
        ));
    }

    let bytes = BASE64_PADRAO.decode(limpo).map_err(|_| {
        ErroDesktop::ConfiguracaoInvalida("Conteúdo do arquivo em base64 inválido.".to_string())
    })?;

    if bytes.len() > TAMANHO_MAXIMO_SALVAR_BYTES {
        return Err(ErroDesktop::ConfiguracaoInvalida(
            "O conteúdo do arquivo excede o limite máximo de 50 MB.".to_string(),
        ));
    }

    Ok(bytes)
}

/// Escreve um arquivo de forma atômica no mesmo diretório do destino:
/// rejeita destino symlink, grava em `.ovt.tmp`, executa `sync_all()` e renomeia atomicamente.
pub fn escrever_arquivo_atomico(destino: &Path, bytes: &[u8]) -> Result<(), ErroDesktop> {
    match fs::symlink_metadata(destino) {
        Ok(meta) => {
            if meta.file_type().is_symlink() {
                return Err(ErroDesktop::NaoAutorizado(
                    "Não é permitido sobrescrever links simbólicos.".to_string(),
                ));
            }
        }
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => {}
        Err(_) => {
            return Err(ErroDesktop::NaoAutorizado(
                "Não foi possível validar o destino de gravação.".to_string(),
            ));
        }
    }

    let pasta_pai = destino.parent().ok_or_else(|| {
        ErroDesktop::ConfiguracaoInvalida("Destino de gravação inválido.".to_string())
    })?;

    if !pasta_pai.exists() {
        return Err(ErroDesktop::ConfiguracaoInvalida(
            "A pasta de destino não existe.".to_string(),
        ));
    }

    let nome_base = destino
        .file_name()
        .and_then(|n| n.to_str())
        .map(sanitizar_nome_arquivo)
        .unwrap_or_else(|| "arquivo".to_string());

    let temporario = pasta_pai.join(format!(".{nome_base}.{}.ovt.tmp", Uuid::new_v4()));

    let resultado_escrita = (|| -> std::io::Result<()> {
        let mut arquivo = File::create(&temporario)?;
        arquivo.write_all(bytes)?;
        arquivo.sync_all()?;
        Ok(())
    })();

    if resultado_escrita.is_err() {
        let _ = fs::remove_file(&temporario);
        return Err(ErroDesktop::Interno(
            "Não foi possível gravar o arquivo temporário com segurança.".to_string(),
        ));
    }

    if fs::rename(&temporario, destino).is_err() {
        // No Windows, rename pode falhar se o destino já existir; substitui de forma controlada.
        if destino.exists() {
            let _ = fs::remove_file(destino);
            if fs::rename(&temporario, destino).is_ok() {
                return Ok(());
            }
        }
        let _ = fs::remove_file(&temporario);
        return Err(ErroDesktop::Interno(
            "Não foi possível finalizar a gravação atômica do arquivo.".to_string(),
        ));
    }

    Ok(())
}

/// Redimensiona proporcionalmente uma imagem se exceder `largura_maxima` e re-codifica
/// em JPEG ou PNG limpo (sem metadados EXIF).
pub fn otimizar_imagem_bytes(
    bytes: &[u8],
    largura_maxima: u32,
) -> Result<ImagemOtimizada, ErroDesktop> {
    if bytes.is_empty() {
        return Err(ErroDesktop::ConfiguracaoInvalida(
            "Imagem vazia não pode ser otimizada.".to_string(),
        ));
    }
    if bytes.len() > TAMANHO_MAXIMO_IMAGEM_BYTES {
        return Err(ErroDesktop::ConfiguracaoInvalida(
            "A imagem excede o limite máximo de 25 MB para otimização.".to_string(),
        ));
    }

    let formato_original = image::guess_format(bytes).map_err(|_| {
        ErroDesktop::ConfiguracaoInvalida(
            "Formato de imagem não suportado. Use PNG, JPEG ou WebP.".to_string(),
        )
    })?;

    let mut imagem = image::load_from_memory(bytes).map_err(|_| {
        ErroDesktop::ConfiguracaoInvalida("Não foi possível decodificar a imagem.".to_string())
    })?;

    let limite = if largura_maxima == 0 {
        LARGURA_MAXIMA_IMAGEM_PADRAO
    } else {
        largura_maxima.min(4096)
    };

    if imagem.width() > limite {
        imagem = imagem.resize(limite, u32::MAX, FilterType::Lanczos3);
    }

    let (largura, altura) = imagem.dimensions();
    let preservar_png = formato_original == ImageFormat::Png && imagem_tem_transparencia(&imagem);

    let mut saida = Vec::new();
    let mime_type = if preservar_png {
        let rgba = imagem.to_rgba8();
        let encoder = PngEncoder::new(&mut saida);
        encoder
            .write_image(&rgba, largura, altura, ColorType::Rgba8.into())
            .map_err(|_| {
                ErroDesktop::Interno("Não foi possível codificar a imagem PNG.".to_string())
            })?;
        "image/png".to_string()
    } else {
        let rgb = imagem.to_rgb8();
        let mut cursor = Cursor::new(&mut saida);
        let mut encoder = JpegEncoder::new_with_quality(&mut cursor, 82);
        encoder
            .encode(&rgb, largura, altura, ColorType::Rgb8.into())
            .map_err(|_| {
                ErroDesktop::Interno("Não foi possível codificar a imagem JPEG.".to_string())
            })?;
        "image/jpeg".to_string()
    };

    Ok(ImagemOtimizada {
        bytes: saida,
        largura,
        altura,
        mime_type,
    })
}

fn imagem_tem_transparencia(imagem: &image::DynamicImage) -> bool {
    match imagem.color() {
        ColorType::Rgba8 | ColorType::Rgba16 | ColorType::La8 | ColorType::La16 => {
            imagem.to_rgba8().pixels().any(|p| p[3] < 255)
        }
        _ => false,
    }
}

fn validar_caminho_sem_symlink(caminho: &Path) -> Result<fs::Metadata, ErroDesktop> {
    let meta = fs::symlink_metadata(caminho).map_err(|_| {
        ErroDesktop::NaoAutorizado("Não foi possível validar o arquivo selecionado.".to_string())
    })?;

    if meta.file_type().is_symlink() || !meta.is_file() {
        return Err(ErroDesktop::NaoAutorizado(
            "Links simbólicos e diretórios não são permitidos nesta operação.".to_string(),
        ));
    }

    Ok(meta)
}

fn extrair_caminho_do_dialogo(file_path: FilePath) -> Result<PathBuf, ErroDesktop> {
    file_path.into_path().map_err(|_| {
        ErroDesktop::ConfiguracaoInvalida(
            "O caminho selecionado não é um arquivo local.".to_string(),
        )
    })
}

// ---- Comandos Tauri ----

#[tauri::command]
pub async fn arquivos_selecionar(
    app: AppHandle,
    estado: State<'_, EstadoArquivos>,
    multiplos: Option<bool>,
    filtros: Option<Vec<FiltroArquivoEntrada>>,
) -> Result<ResultadoSelecionarArquivos, ErroDesktop> {
    let permitir_multiplos = multiplos.unwrap_or(false);
    let lista_filtros = filtros.unwrap_or_default();

    let selecionados: Vec<PathBuf> = tokio::task::spawn_blocking(move || {
        let mut dialogo = app.dialog().file();
        for filtro in &lista_filtros {
            let exts: Vec<&str> = filtro.extensoes.iter().map(String::as_str).collect();
            if !exts.is_empty() {
                dialogo = dialogo.add_filter(&filtro.nome, &exts);
            }
        }

        if permitir_multiplos {
            match dialogo.blocking_pick_files() {
                Some(lista) => lista
                    .into_iter()
                    .filter_map(|p| extrair_caminho_do_dialogo(p).ok())
                    .collect(),
                None => Vec::new(),
            }
        } else {
            match dialogo.blocking_pick_file() {
                Some(unico) => extrair_caminho_do_dialogo(unico).into_iter().collect(),
                None => Vec::new(),
            }
        }
    })
    .await
    .map_err(|_| ErroDesktop::Interno("Falha ao aguardar o seletor de arquivos.".to_string()))?;

    if selecionados.is_empty() {
        return Ok(ResultadoSelecionarArquivos {
            cancelado: true,
            arquivos: Vec::new(),
        });
    }

    let mut arquivos = Vec::with_capacity(selecionados.len());
    for caminho in selecionados {
        let meta = validar_caminho_sem_symlink(&caminho)?;
        let nome = caminho
            .file_name()
            .and_then(|n| n.to_str())
            .map(sanitizar_nome_arquivo)
            .unwrap_or_else(|| "arquivo".to_string());
        let extensao = caminho
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.to_ascii_lowercase());
        let id = estado.registrar_arquivo_selecionado(caminho)?;
        arquivos.push(ArquivoSelecionado {
            arquivo_id: id.clone(),
            id,
            nome,
            tamanho_bytes: meta.len(),
            extensao,
        });
    }

    Ok(ResultadoSelecionarArquivos {
        cancelado: false,
        arquivos,
    })
}

#[tauri::command]
pub fn arquivos_ler_bloco(
    estado: State<'_, EstadoArquivos>,
    arquivo_id: String,
    deslocamento: Option<u64>,
    tamanho_bloco: Option<usize>,
    operacao_id: Option<String>,
) -> Result<ResultadoBlocoArquivo, ErroDesktop> {
    let op_id = operacao_id
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| Uuid::new_v4().to_string());
    let flag_cancelamento = estado.obter_ou_criar_flag_cancelamento(&op_id)?;

    if flag_cancelamento.load(Ordering::SeqCst) {
        estado.limpar_cancelamento(&op_id);
        return Err(ErroDesktop::ConfiguracaoInvalida(
            "Leitura de arquivo cancelada pelo usuário.".to_string(),
        ));
    }

    let caminho = estado.obter_arquivo_selecionado(arquivo_id.trim())?;
    let meta = validar_caminho_sem_symlink(&caminho)?;
    let total_bytes = meta.len();
    let offset = deslocamento.unwrap_or(0).min(total_bytes);
    let tamanho = tamanho_bloco
        .unwrap_or(TAMANHO_BLOCO_PADRAO_BYTES)
        .clamp(1024, TAMANHO_BLOCO_MAXIMO_BYTES);

    let mut arquivo = File::open(&caminho).map_err(|_| {
        ErroDesktop::Interno("Não foi possível abrir o arquivo selecionado.".to_string())
    })?;
    arquivo.seek(SeekFrom::Start(offset)).map_err(|_| {
        ErroDesktop::Interno("Não foi possível posicionar a leitura do arquivo.".to_string())
    })?;

    let mut buffer = vec![0u8; tamanho];
    let bytes_lidos = arquivo.read(&mut buffer).map_err(|_| {
        ErroDesktop::Interno("Falha ao ler bloco do arquivo selecionado.".to_string())
    })?;

    if flag_cancelamento.load(Ordering::SeqCst) {
        estado.limpar_cancelamento(&op_id);
        return Err(ErroDesktop::ConfiguracaoInvalida(
            "Leitura de arquivo cancelada pelo usuário.".to_string(),
        ));
    }

    buffer.truncate(bytes_lidos);
    let proximo_deslocamento = offset.saturating_add(bytes_lidos as u64);
    let concluido = bytes_lidos == 0 || proximo_deslocamento >= total_bytes;

    if concluido {
        estado.limpar_cancelamento(&op_id);
    }

    Ok(ResultadoBlocoArquivo {
        dados_base64: BASE64_PADRAO.encode(&buffer),
        bytes_lidos,
        fim_do_arquivo: concluido,
        proximo_deslocamento,
        operacao_id: op_id,
        lido_bytes: proximo_deslocamento,
        total_bytes,
        concluido,
    })
}

#[tauri::command]
pub fn arquivos_cancelar(
    estado: State<'_, EstadoArquivos>,
    operacao_id: String,
) -> Result<(), ErroDesktop> {
    let limpo = operacao_id.trim();
    if limpo.is_empty() {
        return Ok(());
    }
    estado.sinalizar_cancelamento(limpo)
}

#[tauri::command]
pub async fn arquivos_salvar_como(
    app: AppHandle,
    estado: State<'_, EstadoArquivos>,
    nome_padrao: String,
    extensao: String,
    conteudo_base64: String,
) -> Result<ResultadoSalvarComo, ErroDesktop> {
    let bytes = decodificar_conteudo_salvar(&conteudo_base64)?;

    let ext_limpa: String = extensao
        .trim()
        .trim_start_matches('.')
        .chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .map(|c| c.to_ascii_lowercase())
        .take(10)
        .collect();

    if ext_limpa == "pdf" && !validar_cabecalho_pdf(&bytes) {
        return Err(ErroDesktop::ConfiguracaoInvalida(
            "O conteúdo informado não possui cabeçalho PDF válido.".to_string(),
        ));
    }

    let nome_seguro = sanitizar_nome_arquivo(&nome_padrao);
    let nome_final = if !ext_limpa.is_empty()
        && !nome_seguro
            .to_ascii_lowercase()
            .ends_with(&format!(".{ext_limpa}"))
    {
        format!("{nome_seguro}.{ext_limpa}")
    } else {
        nome_seguro
    };

    let ext_dialogo = ext_limpa.clone();
    let destino_escolhido: Option<PathBuf> = tokio::task::spawn_blocking(move || {
        let mut dialogo = app.dialog().file().set_file_name(&nome_final);
        if !ext_dialogo.is_empty() {
            let rotulo = format!("Arquivo {}", ext_dialogo.to_ascii_uppercase());
            dialogo = dialogo.add_filter(&rotulo, &[ext_dialogo.as_str()]);
        }
        dialogo
            .blocking_save_file()
            .and_then(|p| extrair_caminho_do_dialogo(p).ok())
    })
    .await
    .map_err(|_| ErroDesktop::Interno("Falha ao abrir o diálogo Salvar como.".to_string()))?;

    let Some(destino) = destino_escolhido else {
        return Ok(ResultadoSalvarComo {
            salvo: false,
            cancelado: true,
            caminho_id: None,
        });
    };

    escrever_arquivo_atomico(&destino, &bytes)?;
    let caminho_id = estado.registrar_caminho_salvo(destino)?;

    Ok(ResultadoSalvarComo {
        salvo: true,
        cancelado: false,
        caminho_id: Some(caminho_id),
    })
}

#[tauri::command]
pub fn arquivos_mostrar_na_pasta(
    app: AppHandle,
    estado: State<'_, EstadoArquivos>,
    caminho_id: String,
) -> Result<(), ErroDesktop> {
    let caminho = estado.obter_caminho_salvo(caminho_id.trim())?;
    if !caminho.exists() {
        return Err(ErroDesktop::ConfiguracaoInvalida(
            "O arquivo salvo não foi encontrado na pasta.".to_string(),
        ));
    }

    app.opener()
        .reveal_item_in_dir(&caminho)
        .map_err(|_| ErroDesktop::Interno("Não foi possível abrir a pasta do arquivo.".to_string()))
}

#[tauri::command]
pub fn arquivos_otimizar_imagem(
    conteudo_base64: String,
    largura_maxima: Option<u32>,
) -> Result<ResultadoOtimizarImagem, ErroDesktop> {
    let bytes_originais = BASE64_PADRAO
        .decode(conteudo_base64.trim())
        .map_err(|_| ErroDesktop::ConfiguracaoInvalida("Imagem em base64 inválida.".to_string()))?;

    let tamanho_original = bytes_originais.len();
    let limite = largura_maxima.unwrap_or(LARGURA_MAXIMA_IMAGEM_PADRAO);
    let otimizada = otimizar_imagem_bytes(&bytes_originais, limite)?;
    let tamanho_otimizado = otimizada.bytes.len();
    let economia_bytes = tamanho_original.saturating_sub(tamanho_otimizado);

    Ok(ResultadoOtimizarImagem {
        conteudo_base64: BASE64_PADRAO.encode(&otimizada.bytes),
        largura: otimizada.largura,
        altura: otimizada.altura,
        mime_type: otimizada.mime_type,
        bytes_originais: tamanho_original,
        bytes_otimizados: tamanho_otimizado,
        economia_bytes,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{ImageBuffer, Rgb};

    #[test]
    fn sanitiza_nomes_de_arquivo_incluindo_reservados_windows_e_travessia() {
        assert_eq!(sanitizar_nome_arquivo("CON.pdf"), "arquivo.pdf");
        assert_eq!(sanitizar_nome_arquivo("nul.txt"), "arquivo.txt");
        assert_eq!(sanitizar_nome_arquivo("LPT1"), "arquivo");
        assert_eq!(
            sanitizar_nome_arquivo("../../../segredo.pdf"),
            "segredo.pdf"
        );
        assert_eq!(
            sanitizar_nome_arquivo("relatorio<2026>:final?.pdf"),
            "relatorio_2026__final_.pdf"
        );
        assert_eq!(sanitizar_nome_arquivo("   ...   "), "arquivo");
        assert_eq!(
            sanitizar_nome_arquivo("Avaliação Física.pdf"),
            "Avaliação Física.pdf"
        );
    }

    #[test]
    fn valida_cabecalho_pdf() {
        assert!(validar_cabecalho_pdf(b"%PDF-1.7\n1 0 obj"));
        assert!(!validar_cabecalho_pdf(b"<html>nao e pdf</html>"));
        assert!(!validar_cabecalho_pdf(b"%PD"));
    }

    #[test]
    fn escreve_arquivo_atomicamente_em_diretorio_temporario() {
        let dir = std::env::temp_dir().join(format!("ovt-teste-atomico-{}", Uuid::new_v4()));
        fs::create_dir_all(&dir).expect("deve criar diretório temporário");

        let destino = dir.join("treino.pdf");
        let conteudo = b"%PDF-1.4\nconteudo de teste";
        escrever_arquivo_atomico(&destino, conteudo).expect("gravação atômica deve funcionar");

        let lido = fs::read(&destino).expect("deve ler arquivo salvo");
        assert_eq!(lido, conteudo);

        // Garante que não sobrou nenhum arquivo temporário `.ovt.tmp`.
        let sobras: Vec<_> = fs::read_dir(&dir)
            .unwrap()
            .filter_map(Result::ok)
            .filter(|e| e.file_name().to_string_lossy().contains(".ovt.tmp"))
            .collect();
        assert!(sobras.is_empty());

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn otimiza_imagem_em_memoria_reduzindo_dimensao_com_proporcao() {
        let img: ImageBuffer<Rgb<u8>, Vec<u8>> = ImageBuffer::from_fn(800, 400, |x, y| {
            Rgb([(x % 255) as u8, (y % 255) as u8, 128])
        });

        let mut png_original = Vec::new();
        PngEncoder::new(&mut png_original)
            .write_image(&img, 800, 400, ColorType::Rgb8.into())
            .expect("deve gerar PNG de teste");

        let otimizada =
            otimizar_imagem_bytes(&png_original, 400).expect("otimização deve funcionar");

        assert_eq!(otimizada.largura, 400);
        assert_eq!(otimizada.altura, 200);
        assert_eq!(otimizada.mime_type, "image/jpeg");
        assert!(!otimizada.bytes.is_empty());
    }

    #[test]
    fn estado_arquivos_respeita_limite_maximo_e_limpa_tudo_no_logout() {
        let estado = EstadoArquivos::novo();
        let mut primeiro_id = String::new();
        let mut ultimo_id = String::new();

        for idx in 0..260 {
            let id = estado
                .registrar_arquivo_selecionado(PathBuf::from(format!("arq-{idx}.pdf")))
                .expect("registro deve funcionar");
            if idx == 0 {
                primeiro_id = id.clone();
            }
            ultimo_id = id;
        }

        // O mais antigo deve ter sido removido ao ultrapassar o limite de 256 entradas.
        assert!(estado.obter_arquivo_selecionado(&primeiro_id).is_err());
        assert!(estado.obter_arquivo_selecionado(&ultimo_id).is_ok());

        let salvo_id = estado
            .registrar_caminho_salvo(PathBuf::from("saida.pdf"))
            .expect("deve registrar caminho salvo");
        let flag = estado
            .obter_ou_criar_flag_cancelamento("op-1")
            .expect("deve criar flag");

        estado.limpar_tudo();

        assert!(estado.obter_arquivo_selecionado(&ultimo_id).is_err());
        assert!(estado.obter_caminho_salvo(&salvo_id).is_err());
        assert!(flag.load(Ordering::SeqCst));
    }

    #[test]
    fn decodificar_conteudo_salvar_rejeita_acima_de_50_mib() {
        let pequeno = BASE64_PADRAO.encode(b"%PDF-1.4\nok");
        assert_eq!(
            decodificar_conteudo_salvar(&pequeno).unwrap(),
            b"%PDF-1.4\nok"
        );

        let grande_demais = "A".repeat(TAMANHO_MAXIMO_SALVAR_BASE64 + 4);
        assert!(decodificar_conteudo_salvar(&grande_demais).is_err());
    }

    #[test]
    fn escrever_arquivo_atomico_rejeita_destino_symlink() {
        let dir = std::env::temp_dir().join(format!("ovt-teste-symlink-{}", Uuid::new_v4()));
        fs::create_dir_all(&dir).expect("deve criar diretório temporário");

        let alvo = dir.join("alvo.txt");
        fs::write(&alvo, b"original").expect("deve criar arquivo alvo");
        let link = dir.join("atalho.txt");

        #[cfg(windows)]
        let resultado_link = std::os::windows::fs::symlink_file(&alvo, &link);
        #[cfg(unix)]
        let resultado_link = std::os::unix::fs::symlink(&alvo, &link);

        if resultado_link.is_ok() {
            let err = escrever_arquivo_atomico(&link, b"sobrescrito").unwrap_err();
            assert_eq!(err.codigo(), "NAO_AUTORIZADO");
            assert_eq!(fs::read(&alvo).unwrap(), b"original");
        }

        let _ = fs::remove_dir_all(&dir);
    }
}
