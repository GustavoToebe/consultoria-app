package expo.modules.notificacaodotreino

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Build
import android.os.SystemClock
import android.view.View
import android.widget.RemoteViews
import org.json.JSONException
import org.json.JSONObject

/**
 * Notificação fixa do treino em andamento: publica, atualiza e remove.
 * O JSON vem da regra pura do app (`notificacaoAoVivo`); nada dele vai a log (dado do aluno).
 */
internal object NotificacaoFixa {
  const val EXTRA_ACAO = "acaoDoTreino"
  const val EXTRA_JSON = "notificacaoDoTreino"

  private const val CANAL = "treino-em-andamento"
  private const val ID = 7301
  private const val COR_PADRAO = 0xFFE10600.toInt()
  private const val EXTRA_PROMOVIDA = "android.requestPromotedOngoing"

  /**
   * Live Update do Android 16 (D9 do plano): código pronto, mas DESLIGADO. `canPostPromotedNotifications()` só diz que o app
   * tem a permissão e que o aluno não desligou a promoção, não que o aparelho vai promover; num Android 16 que a ofereça a
   * fixa sairia simples (sem o cartão escuro e os três números). Ligar só depois de conferir num aparelho que promova.
   * shortcut: o literal do extra não consta do android.jar 36, não conferido em aparelho; trocar `false` por `true` ao conferir.
   */
  private const val PROMOVER_NO_ANDROID_16 = false

  // requestCodes distintos: cada PendingIntent é um só, atualizado no lugar.
  private const val RC_ALARME = 1
  private const val RC_ABRIR = 2
  private const val RC_CONCLUIR = 3
  private const val RC_MAIS_15 = 4
  private const val RC_PULAR = 5

  fun mostrar(contexto: Context, json: String) {
    cancelarAlarme(contexto)
    val nm = contexto.getSystemService(NotificationManager::class.java)
    if (!nm.areNotificationsEnabled()) return
    garantirCanal(nm)
    // A mensagem da JSONException repete a entrada (dado do aluno): não deixa chegar ao JS.
    val dados = try { JSONObject(json) } catch (e: JSONException) { throw IllegalArgumentException("JSON da notificação inválido") }
    val notificacao = try {
      promovida(contexto, nm, dados) ?: personalizada(contexto, dados)
    } catch (e: Exception) {
      base(contexto, dados).build()
    }
    nm.notify(ID, notificacao)
    agendarFimDoDescanso(contexto, dados)
  }

  fun remover(contexto: Context) {
    cancelarAlarme(contexto)
    contexto.getSystemService(NotificationManager::class.java).cancel(ID)
  }

  fun ativa(contexto: Context): Boolean =
    contexto.getSystemService(NotificationManager::class.java).activeNotifications
      .any { it.id == ID && it.tag == null }

  private fun garantirCanal(nm: NotificationManager) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || nm.getNotificationChannel(CANAL) != null) return
    val canal = NotificationChannel(CANAL, "Treino em andamento", NotificationManager.IMPORTANCE_LOW)
    canal.setSound(null, null)
    canal.enableVibration(false)
    nm.createNotificationChannel(canal)
  }

  /** Título, texto (o que o leitor de tela e o relógio leem), toque no corpo e botões. */
  @Suppress("DEPRECATION")
  private fun base(contexto: Context, d: JSONObject): Notification.Builder {
    val b = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Notification.Builder(contexto, CANAL) else Notification.Builder(contexto)
    b.setSmallIcon(R.drawable.notif_treino_icone)
      .setContentTitle(d.optString("titulo"))
      .setContentText(d.optString("descricao"))
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setShowWhen(false)
      .setColor(cor(d))
      .setContentIntent(abrir(contexto, "abrir", RC_ABRIR))
    val botoes = d.optJSONObject("botoes")
    if (botoes?.optBoolean("concluirSerie") == true) {
      abrir(contexto, "concluir-serie", RC_CONCLUIR)?.let { b.addAction(0, "Concluir série", it) }
    }
    if (botoes?.optBoolean("ajustarDescanso") == true) {
      b.addAction(0, "+15 s", difundir(contexto, "mais-15", RC_MAIS_15))
      b.addAction(0, "Pular descanso", difundir(contexto, "pular", RC_PULAR))
    }
    return b
  }

  /** Cartão escuro próprio com os cronômetros contando no SystemUI. */
  private fun personalizada(contexto: Context, d: JSONObject): Notification {
    val destaque = cor(d)
    val modo = d.optString("modo")
    val agora = System.currentTimeMillis()
    val relogio = SystemClock.elapsedRealtime()
    // Chronometer conta em elapsedRealtime; o JS manda relógio de parede.
    val baseTempo = longOuNulo(d, "inicioDoTreinoMs")?.let { minOf(relogio, relogio - (agora - it)) }
    val baseDescanso = longOuNulo(d, "descansoTerminaEmMs")?.let { relogio + (it - agora) }
    val emDescanso = modo == "DESCANSO" && baseDescanso != null

    val recolhida = RemoteViews(contexto.packageName, R.layout.notif_treino_recolhida)
    val expandida = RemoteViews(contexto.packageName, R.layout.notif_treino_expandida)
    for (v in listOf(recolhida, expandida)) {
      v.setTextViewText(R.id.notif_treino_titulo, d.optString("titulo"))
      v.setTextViewText(R.id.notif_treino_selo, d.optString("selo"))
      v.setContentDescription(R.id.notif_treino_cartao, d.optString("descricao"))
    }

    recolhida.setTextViewText(R.id.notif_treino_rotulo, if (emDescanso) "Descanso" else "Tempo")
    if (emDescanso) {
      valor(recolhida, R.id.notif_treino_numero, R.id.notif_treino_numero_texto, baseDescanso, true, "—", destaque)
    } else {
      valor(recolhida, R.id.notif_treino_numero, R.id.notif_treino_numero_texto, baseTempo, false, "—", null)
    }

    expandida.setTextViewText(R.id.notif_treino_exercicio, d.optString("exercicio"))
    valor(expandida, R.id.notif_treino_tempo, R.id.notif_treino_tempo_texto, baseTempo, false, "—", null)
    when {
      emDescanso -> valor(expandida, R.id.notif_treino_descanso, R.id.notif_treino_descanso_texto, baseDescanso, true, "—", destaque)
      modo == "HORA_DA_SERIE" -> valor(expandida, R.id.notif_treino_descanso, R.id.notif_treino_descanso_texto, null, false, "Pronto", destaque)
      else -> valor(expandida, R.id.notif_treino_descanso, R.id.notif_treino_descanso_texto, null, false, "—", null)
    }
    val volume = textoOuNulo(d, "volume")
    if (volume == null) {
      expandida.setViewVisibility(R.id.notif_treino_coluna_volume, View.GONE)
    } else {
      expandida.setTextViewText(R.id.notif_treino_volume, volume)
    }

    return base(contexto, d)
      .setStyle(Notification.DecoratedCustomViewStyle())
      .setCustomContentView(recolhida)
      .setCustomBigContentView(expandida)
      .build()
  }

  /** Mostra o cronômetro (com base) ou o texto alternativo, nunca os dois. */
  private fun valor(v: RemoteViews, crono: Int, texto: Int, base: Long?, regressivo: Boolean, alternativo: String, cor: Int?) {
    if (base != null) {
      v.setChronometer(crono, base, null, true)
      v.setChronometerCountDown(crono, regressivo)
      cor?.let { v.setTextColor(crono, it) }
      v.setViewVisibility(texto, View.GONE)
      v.setViewVisibility(crono, View.VISIBLE)
    } else {
      v.setTextViewText(texto, alternativo)
      cor?.let { v.setTextColor(texto, it) }
      v.setViewVisibility(crono, View.GONE)
      v.setViewVisibility(texto, View.VISIBLE)
    }
  }

  /**
   * Android 16 (Live Updates, D9): promovida não aceita RemoteViews nem DecoratedCustomViewStyle.
   * shortcut: não conferido em aparelho (a Samsung só promove com a opção de desenvolvedor); conferir num Android 16 que promova.
   */
  private fun promovida(contexto: Context, nm: NotificationManager, d: JSONObject): Notification? {
    if (!PROMOVER_NO_ANDROID_16 || Build.VERSION.SDK_INT < Build.VERSION_CODES.BAKLAVA || !nm.canPostPromotedNotifications()) return null
    return try {
      val emDescanso = d.optString("modo") == "DESCANSO" && !d.isNull("descansoTerminaEmMs")
      val quando = if (emDescanso) d.optLong("descansoTerminaEmMs") else longOuNulo(d, "inicioDoTreinoMs") ?: System.currentTimeMillis()
      val b = base(contexto, d)
        .setContentText(d.optString("exercicio"))
        .setUsesChronometer(true)
        .setChronometerCountDown(emDescanso)
        .setWhen(quando)
        .setShowWhen(true)
        .setShortCriticalText(d.optString(if (emDescanso) "selo" else "titulo"))
      // Não há Builder.setRequestPromotedOngoing no android.jar 36: o pedido é este extra.
      b.extras.putBoolean(EXTRA_PROMOVIDA, true)
      b.build()
    } catch (e: Exception) {
      null
    }
  }

  private fun agendarFimDoDescanso(contexto: Context, d: JSONObject) {
    if (d.optString("modo") != "DESCANSO" || d.isNull("aoTerminar")) return
    val fim = longOuNulo(d, "descansoTerminaEmMs") ?: return
    val proxima = d.optJSONObject("aoTerminar") ?: return
    // Inexato de propósito (D1): exato exigiria SCHEDULE_EXACT_ALARM e declaração na Play.
    contexto.getSystemService(AlarmManager::class.java)
      .setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, fim, alarme(contexto, proxima.toString()))
  }

  private fun cancelarAlarme(contexto: Context) {
    contexto.getSystemService(AlarmManager::class.java).cancel(alarme(contexto, null))
  }

  private fun alarme(contexto: Context, json: String?): PendingIntent {
    val intent = Intent(contexto, FimDoDescansoReceiver::class.java).putExtra(EXTRA_JSON, json)
    return PendingIntent.getBroadcast(contexto, RC_ALARME, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  /** Abre o app (activity singleTask: com o app aberto o extra chega pelo onNewIntent). */
  private fun abrir(contexto: Context, acao: String, requestCode: Int): PendingIntent? {
    val intent = contexto.packageManager.getLaunchIntentForPackage(contexto.packageName) ?: return null
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    intent.putExtra(EXTRA_ACAO, acao)
    return PendingIntent.getActivity(contexto, requestCode, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  private fun difundir(contexto: Context, acao: String, requestCode: Int): PendingIntent {
    val intent = Intent(contexto, AcaoDoDescansoReceiver::class.java).putExtra(EXTRA_ACAO, acao)
    return PendingIntent.getBroadcast(contexto, requestCode, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  private val HEX = Regex("^#[0-9A-Fa-f]{6}$")

  private fun cor(d: JSONObject): Int {
    val hex = textoOuNulo(d, "corDeDestaque")
    return if (hex != null && HEX.matches(hex)) Color.parseColor(hex) else COR_PADRAO
  }

  // optString devolve "null" para JSON null: os campos anuláveis passam por isNull antes.
  private fun textoOuNulo(d: JSONObject, campo: String): String? = if (d.isNull(campo)) null else d.optString(campo)

  private fun longOuNulo(d: JSONObject, campo: String): Long? = if (d.isNull(campo)) null else d.optLong(campo)
}
