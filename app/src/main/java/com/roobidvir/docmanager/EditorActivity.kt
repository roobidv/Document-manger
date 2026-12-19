package com.roobidvir.docmanager

import android.annotation.SuppressLint
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.print.PdfPrintHelper
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import com.roobidvir.docmanager.data.SourceType
import com.roobidvir.docmanager.dropbox.DropboxManager
import com.roobidvir.docmanager.engine.AdBlocker
import com.roobidvir.docmanager.pdf.DownloadPdfSaver
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.ByteArrayInputStream
import java.io.File

/**
 * Full article editor: hosts the Chrome/Brave add-on's preview.html (remove selected, bold/marker,
 * edit text, find & replace, stamps, undo, hide source) and saves the result as an A4 PDF.
 */
class EditorActivity : AppCompatActivity() {

    companion object {
        const val EXTRA_SOURCE_TYPE = "extra_source_type"
        const val EXTRA_SOURCE_URL = "extra_source_url"
        const val EXTRA_CATEGORY = "extra_category"

        private fun storeFile(context: Context, key: String): File {
            val dir = File(context.filesDir, "editor_store").apply { mkdirs() }
            return File(dir, key.replace(Regex("[^A-Za-z0-9_]"), "_") + ".json")
        }

        fun writeStore(context: Context, key: String, json: String) {
            storeFile(context, key).writeText(json)
        }
    }

    private lateinit var webView: WebView
    private var sourceType = SourceType.WEB
    private var sourceUrl = ""
    private var category = "מאמר"
    private var saving = false
    private var fileCallback: ValueCallback<Array<Uri>>? = null

    private val pickImage = registerForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        fileCallback?.onReceiveValue(uri?.let { arrayOf(it) })
        fileCallback = null
    }

    @SuppressLint("SetJavaScriptEnabled", "JavascriptInterface")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        sourceType = runCatching {
            SourceType.valueOf(intent.getStringExtra(EXTRA_SOURCE_TYPE) ?: SourceType.WEB.name)
        }.getOrDefault(SourceType.WEB)
        sourceUrl = intent.getStringExtra(EXTRA_SOURCE_URL).orEmpty()
        category = intent.getStringExtra(EXTRA_CATEGORY) ?: category

        webView = WebView(this)
        setContentView(webView)
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            useWideViewPort = true
            loadWithOverviewMode = true
            builtInZoomControls = true
            displayZoomControls = false
            allowFileAccess = false
        }
        webView.addJavascriptInterface(Bridge(), "AndroidBridge")
        webView.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest?): WebResourceResponse? {
                if (AdBlocker.isBlockedUrl(request?.url?.toString())) {
                    return WebResourceResponse("text/plain", "utf-8", ByteArrayInputStream(ByteArray(0)))
                }
                return super.shouldInterceptRequest(view, request)
            }

            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val target = request?.url ?: return true
                if (target.scheme == "http" || target.scheme == "https") {
                    runCatching { startActivity(Intent(Intent.ACTION_VIEW, target)) }
                }
                return true
            }
        }
        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                view: WebView?,
                callback: ValueCallback<Array<Uri>>?,
                params: FileChooserParams?
            ): Boolean {
                fileCallback?.onReceiveValue(null)
                fileCallback = callback
                pickImage.launch("image/*")
                return true
            }
        }

        val html = assets.open("preview.html").bufferedReader().use { it.readText() }
            .replace(
                Regex("<meta name=\"viewport\"[^>]*>"),
                "<meta name=\"viewport\" content=\"width=880, user-scalable=yes\" />"
            )
            .replace(
                "<script src=\"preview.js\"></script>",
                "<script src=\"editor/android-shim.js\"></script>\n<script src=\"preview.js\"></script>\n<script src=\"editor/android-after.js\"></script>"
            )
        webView.loadDataWithBaseURL("file:///android_asset/", html, "text/html", "UTF-8", null)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                AlertDialog.Builder(this@EditorActivity)
                    .setMessage("לצאת מהעורך? שינויים שלא נשמרו ל-PDF לא יישמרו בקובץ.")
                    .setPositiveButton("צא") { _, _ -> finish() }
                    .setNegativeButton("הישאר", null)
                    .show()
            }
        })
    }

    override fun onDestroy() {
        fileCallback?.onReceiveValue(null)
        fileCallback = null
        webView.destroy()
        super.onDestroy()
    }

    private fun savePdf(rawTitle: String) {
        if (saving) return
        saving = true
        val title = rawTitle.ifBlank { "מסמך" }
        Toast.makeText(this, "יוצר PDF בגודל A4...", Toast.LENGTH_SHORT).show()
        val tempPdf = File(File(cacheDir, "pdfs").apply { mkdirs() }, "edit_${System.currentTimeMillis()}.pdf")
        PdfPrintHelper.printWebViewToA4Pdf(webView, tempPdf, object : PdfPrintHelper.Callback {
            override fun onSuccess(outputFile: File) {
                lifecycleScope.launch {
                    val result = withContext(Dispatchers.IO) {
                        runCatching {
                            DownloadPdfSaver.saveToDownloads(
                                context = this@EditorActivity,
                                tempPdfFile = outputFile,
                                title = title,
                                sourceType = sourceType,
                                sourceUrl = sourceUrl,
                                category = category
                            )
                        }
                    }
                    afterPrint()
                    result.onSuccess { doc ->
                        AlertDialog.Builder(this@EditorActivity)
                            .setTitle("נשמר בתיקיית Download")
                            .setMessage("${doc.fileName}\n${doc.pageCount} עמודי A4")
                            .setPositiveButton("פתח") { _, _ ->
                                startActivity(Intent(this@EditorActivity, PdfViewerActivity::class.java).apply {
                                    putExtra(PdfViewerActivity.EXTRA_DOC_ID, doc.id)
                                })
                            }
                            .setNeutralButton("Dropbox") { _, _ ->
                                DropboxManager.fileToDropbox(this@EditorActivity, lifecycleScope, doc)
                            }
                            .setNegativeButton("המשך לערוך", null)
                            .show()
                    }.onFailure { err ->
                        Toast.makeText(this@EditorActivity, "שגיאה בשמירה: ${err.message}", Toast.LENGTH_LONG).show()
                    }
                }
            }

            override fun onFailure(errorMessage: String) {
                afterPrint()
                Toast.makeText(this@EditorActivity, errorMessage, Toast.LENGTH_LONG).show()
            }
        })
    }

    private fun afterPrint() {
        saving = false
        webView.evaluateJavascript("window.__androidAfterPrint && window.__androidAfterPrint()", null)
    }

    private inner class Bridge {
        @JavascriptInterface
        fun storageGet(key: String): String? =
            storeFile(this@EditorActivity, key).takeIf { it.exists() }?.readText()

        @JavascriptInterface
        fun storageSet(key: String, value: String): Boolean =
            runCatching { storeFile(this@EditorActivity, key).writeText(value) }.isSuccess

        @JavascriptInterface
        fun copyText(text: String) {
            runOnUiThread {
                val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                cm.setPrimaryClip(ClipData.newPlainText("ניהול מסמכים", text))
            }
        }

        @JavascriptInterface
        fun savePdf(title: String) {
            runOnUiThread { this@EditorActivity.savePdf(title) }
        }
    }
}
