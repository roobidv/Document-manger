package com.roobidvir.docmanager

import android.content.Intent
import android.text.TextUtils
import android.os.Bundle
import android.print.PdfPrintHelper
import android.view.View
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.AdapterView
import android.widget.ArrayAdapter
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import com.google.android.material.chip.Chip
import com.roobidvir.docmanager.data.AppPreferences
import com.roobidvir.docmanager.data.CompactLevel
import com.roobidvir.docmanager.data.SavedDocument
import com.roobidvir.docmanager.data.SourceType
import com.roobidvir.docmanager.databinding.ActivityArticlePreviewBinding
import com.roobidvir.docmanager.dropbox.DropboxManager
import com.roobidvir.docmanager.engine.AdBlocker
import com.roobidvir.docmanager.engine.ExtractedArticle
import com.roobidvir.docmanager.engine.GeminiAiCleaner
import com.roobidvir.docmanager.engine.SmartArticleExtractor
import com.roobidvir.docmanager.engine.SmartCategoryDetector
import com.roobidvir.docmanager.pdf.DownloadPdfSaver
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.ByteArrayInputStream
import org.json.JSONObject
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class ArticlePreviewActivity : AppCompatActivity() {

    companion object {
        const val EXTRA_URL = "extra_url"
        const val EXTRA_SOURCE_TYPE = "extra_source_type"
    }

    private lateinit var binding: ActivityArticlePreviewBinding
    private lateinit var prefs: AppPreferences

    private var url: String = ""
    private var sourceType: SourceType = SourceType.WEB
    private var currentArticle: ExtractedArticle? = null
    private var savedDoc: SavedDocument? = null
    private var currentCompact: CompactLevel = CompactLevel.COMPACT
    private var selectedCategory: String = "מאמר"
    private val categoryChips = mutableMapOf<String, Chip>()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityArticlePreviewBinding.inflate(layoutInflater)
        setContentView(binding.root)

        prefs = AppPreferences(this)
        url = intent.getStringExtra(EXTRA_URL).orEmpty()
        sourceType = runCatching {
            SourceType.valueOf(intent.getStringExtra(EXTRA_SOURCE_TYPE) ?: SourceType.WEB.name)
        }.getOrDefault(SourceType.WEB)
        currentCompact = prefs.defaultCompactLevel

        setupControls()
        setupWebView()
        loadAndCleanArticle()
    }

    private fun setupControls() {
        binding.btnBack.setOnClickListener { finish() }

        binding.cbStripLinks.isChecked = prefs.stripLinksByDefault
        binding.cbIncludeImages.isChecked = prefs.includeImagesByDefault

        // Compactness spinner
        val compactLevels = CompactLevel.values()
        binding.spinnerCompact.adapter = ArrayAdapter(
            this,
            android.R.layout.simple_spinner_dropdown_item,
            compactLevels.map { "צפיפות A4: ${it.labelHe}" }
        )
        binding.spinnerCompact.setSelection(compactLevels.indexOf(currentCompact).coerceAtLeast(0))
        binding.spinnerCompact.onItemSelectedListener = object : AdapterView.OnItemSelectedListener {
            override fun onItemSelected(parent: AdapterView<*>?, view: View?, pos: Int, id: Long) {
                currentCompact = compactLevels[pos]
                renderPreviewHtml()
            }
            override fun onNothingSelected(parent: AdapterView<*>?) = Unit
        }

        // One-tap pre-save category chips (מאמר / צילום / קבלה / עבודה / אישי / כללי)
        SavedDocument.CATEGORIES.forEach { cat ->
            val chip = Chip(this).apply {
                text = cat
                isCheckable = true
                isChecked = cat == selectedCategory
                textSize = 12f
                setEnsureMinTouchTargetSize(false)
                setOnClickListener { selectedCategory = cat }
            }
            categoryChips[cat] = chip
            binding.chipGroupPreSaveCategory.addView(chip)
        }

        binding.cbStripLinks.setOnCheckedChangeListener { _, _ -> loadAndCleanArticle() }
        binding.cbIncludeImages.setOnCheckedChangeListener { _, _ -> loadAndCleanArticle() }

        binding.btnSavePdf.setOnClickListener { saveCurrentPreviewToPdf() }
        binding.btnOpenEditor.setOnClickListener { openEditor() }

        binding.btnOpenSavedNow.setOnClickListener {
            val doc = savedDoc ?: return@setOnClickListener
            val intent = Intent(this, PdfViewerActivity::class.java).apply {
                putExtra(PdfViewerActivity.EXTRA_DOC_ID, doc.id)
            }
            startActivity(intent)
        }

        binding.btnDropboxSavedNow.setOnClickListener {
            val doc = savedDoc ?: return@setOnClickListener
            DropboxManager.fileToDropbox(this, lifecycleScope, doc)
        }
    }

    private fun setupWebView() {
        binding.webViewPreview.settings.apply {
            javaScriptEnabled = false // Security & zero ads/popups
            loadWithOverviewMode = true
            useWideViewPort = true
            builtInZoomControls = true
            displayZoomControls = false
        }
        // Network-level ad-blocking inside WebView for any remaining image requests
        binding.webViewPreview.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView?,
                request: WebResourceRequest?
            ): WebResourceResponse? {
                val reqUrl = request?.url?.toString()
                if (AdBlocker.isBlockedUrl(reqUrl)) {
                    return WebResourceResponse("text/plain", "utf-8", ByteArrayInputStream(ByteArray(0)))
                }
                return super.shouldInterceptRequest(view, request)
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                binding.btnSavePdf.isEnabled = currentArticle != null
                binding.btnOpenEditor.isEnabled = currentArticle != null
            }
        }
    }

    private fun loadAndCleanArticle() {
        if (url.isBlank()) {
            Toast.makeText(this, "כתובת אתר לא תקינה", Toast.LENGTH_LONG).show()
            finish()
            return
        }

        binding.layoutLoading.visibility = View.VISIBLE
        binding.btnSavePdf.isEnabled = false
        binding.btnOpenEditor.isEnabled = false
        binding.tvLoadingMessage.text = "טוען ומנקה פרסומות, קישורים מיותרים וריבועים שחורים..."

        val stripLinks = binding.cbStripLinks.isChecked
        val includeImages = binding.cbIncludeImages.isChecked

        lifecycleScope.launch {
            val result = withContext(Dispatchers.IO) {
                runCatching {
                    val base = SmartArticleExtractor.fetchAndExtract(
                        rawUrl = url,
                        stripLinks = stripLinks,
                        includeImages = includeImages
                    )
                    val geminiKey = prefs.geminiApiKey
                    if (geminiKey.isNotBlank()) {
                        val bullets = GeminiAiCleaner.summarizeAndClean(geminiKey, base.title, base.plainText)
                        base.copy(aiSummaryBullets = bullets)
                    } else {
                        base
                    }
                }
            }

            result.onSuccess { article ->
                currentArticle = article
                if (binding.etDocTitle.text.isNullOrBlank()) {
                    binding.etDocTitle.setText(article.title)
                }
                // Smart auto-categorization before save (מאמר / קבלה / עבודה...)
                val suggested = SmartCategoryDetector.suggestCategory(
                    sourceType = sourceType,
                    title = article.title,
                    bodyText = article.plainText,
                    url = article.sourceUrl
                )
                selectedCategory = suggested
                categoryChips[suggested]?.isChecked = true

                val s = article.stats
                val aiTag = if (article.aiSummaryBullets.isNotEmpty()) " • כולל סיכום Gemini AI" else ""
                binding.tvCleaningStats.text =
                    "ניקוי חכם הושלם: הוסרו ${s.adsAndScriptsRemoved} פרסומות/סקריפטים, ${s.linksCleaned} קישורים ו-${s.blackBoxesRemoved} תיבות ריקות (~${s.estimatedA4Pages} עמודי A4)$aiTag"
                binding.tvCleaningStats.visibility = View.VISIBLE
                binding.layoutLoading.visibility = View.GONE
                renderPreviewHtml()
            }.onFailure { err ->
                binding.layoutLoading.visibility = View.GONE
                Toast.makeText(
                    this@ArticlePreviewActivity,
                    "לא ניתן לטעון את הדף: ${err.message}",
                    Toast.LENGTH_LONG
                ).show()
            }
        }
    }

    private fun renderPreviewHtml() {
        val article = currentArticle ?: return
        val customTitle = binding.etDocTitle.text?.toString()?.trim().takeUnless { it.isNullOrBlank() }
            ?: article.title
        val html = SmartArticleExtractor.buildA4Html(
            article = article,
            customTitle = customTitle,
            compact = currentCompact,
            includeCopyright = prefs.includeCopyrightInPdf
        )
        binding.webViewPreview.loadDataWithBaseURL(article.sourceUrl, html, "text/html", "UTF-8", null)
    }

    private fun saveCurrentPreviewToPdf() {
        val article = currentArticle ?: return
        val title = binding.etDocTitle.text?.toString()?.trim().takeUnless { it.isNullOrBlank() }
            ?: article.title
        val category = selectedCategory

        binding.btnSavePdf.isEnabled = false
        binding.btnSavePdf.text = "יוצר PDF מסודר ל-A4..."

        // Refresh title in WebView if user edited it, then print to A4 PDF
        val tempPdf = File(File(cacheDir, "pdfs").apply { mkdirs() }, "temp_${System.currentTimeMillis()}.pdf")

        PdfPrintHelper.printWebViewToA4Pdf(
            binding.webViewPreview,
            tempPdf,
            object : PdfPrintHelper.Callback {
                override fun onSuccess(outputFile: File) {
                    lifecycleScope.launch {
                        val doc = withContext(Dispatchers.IO) {
                            DownloadPdfSaver.saveToDownloads(
                                context = this@ArticlePreviewActivity,
                                tempPdfFile = outputFile,
                                title = title,
                                sourceType = sourceType,
                                sourceUrl = article.sourceUrl,
                                category = category
                            )
                        }
                        savedDoc = doc
                        binding.btnSavePdf.isEnabled = true
                        binding.btnSavePdf.text = "נשמר בתיקיית Download (${doc.pageCount} עמודי A4)"
                        binding.layoutPostSaveActions.visibility = View.VISIBLE
                        Toast.makeText(
                            this@ArticlePreviewActivity,
                            "המסמך נשמר בתיקיית Download: ${doc.fileName}",
                            Toast.LENGTH_LONG
                        ).show()
                    }
                }

                override fun onFailure(errorMessage: String) {
                    binding.btnSavePdf.isEnabled = true
                    binding.btnSavePdf.text = getString(R.string.btn_save_pdf)
                    Toast.makeText(this@ArticlePreviewActivity, errorMessage, Toast.LENGTH_LONG).show()
                }
            }
        )
    }

    /** Opens the full editor (same tools as the Chrome/Brave add-on) on the cleaned article. */
    private fun openEditor() {
        val article = currentArticle ?: return
        val title = binding.etDocTitle.text?.toString()?.trim().takeUnless { it.isNullOrBlank() }
            ?: article.title
        val summary = if (article.aiSummaryBullets.isNotEmpty()) {
            "<p><strong>סיכום חכם (AI)</strong></p><ul>" +
                article.aiSummaryBullets.joinToString("") { "<li>${TextUtils.htmlEncode(it)}</li>" } + "</ul>"
        } else ""
        val density = when (currentCompact) {
            CompactLevel.NORMAL -> "comfortable"
            CompactLevel.COMPACT -> "balanced"
            CompactLevel.ULTRA -> "compact"
        }
        val doc = JSONObject().apply {
            put("title", title)
            put("sourceUrl", article.sourceUrl)
            put("domain", article.sourceDomain)
            put("dir", if (article.isRtl) "rtl" else "ltr")
            put("cleanedHtml", summary + article.cleanBodyHtml)
            put("removedCount", article.stats.adsAndScriptsRemoved)
            put("wordCount", article.stats.wordCount)
            put("dateStr", SimpleDateFormat("dd/MM/yyyy HH:mm", Locale.getDefault()).format(Date()))
            put("options", JSONObject().put("density", density).put("includeCopyright", prefs.includeCopyrightInPdf))
        }
        EditorActivity.writeStore(this, "lastCleanedDoc", doc.toString())
        startActivity(Intent(this, EditorActivity::class.java).apply {
            putExtra(EditorActivity.EXTRA_SOURCE_TYPE, sourceType.name)
            putExtra(EditorActivity.EXTRA_SOURCE_URL, article.sourceUrl)
            putExtra(EditorActivity.EXTRA_CATEGORY, selectedCategory)
        })
    }
}
