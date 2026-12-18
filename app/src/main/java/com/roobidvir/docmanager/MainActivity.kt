package com.roobidvir.docmanager

import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.text.Editable
import android.text.TextWatcher
import android.view.View
import android.view.inputmethod.EditorInfo
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import androidx.recyclerview.widget.LinearLayoutManager
import com.google.android.material.chip.Chip
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.roobidvir.docmanager.data.DocumentStore
import com.roobidvir.docmanager.data.SavedDocument
import com.roobidvir.docmanager.data.SourceType
import com.roobidvir.docmanager.databinding.ActivityMainBinding
import com.roobidvir.docmanager.dropbox.DropboxManager
import com.roobidvir.docmanager.engine.SmartArticleExtractor
import com.roobidvir.docmanager.pdf.DownloadPdfSaver
import java.io.File

class MainActivity : AppCompatActivity() {

    private lateinit var binding: ActivityMainBinding
    private lateinit var documentStore: DocumentStore
    private lateinit var adapter: SavedDocumentsAdapter

    private var selectedCategory: String = "הכל"
    private var searchQuery: String = ""

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)

        documentStore = DocumentStore(this)
        setupUi()
        handleIncomingShareIntent(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleIncomingShareIntent(intent)
    }

    override fun onResume() {
        super.onResume()
        refreshDocuments()
    }

    private fun setupUi() {
        binding.btnReadme.setOnClickListener {
            startActivity(Intent(this, ReadmeActivity::class.java))
        }

        binding.btnSettings.setOnClickListener {
            startActivity(Intent(this, SettingsActivity::class.java))
        }

        binding.btnPaste.setOnClickListener {
            val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            val clipText = cm.primaryClip?.getItemAt(0)?.coerceToText(this)?.toString().orEmpty()
            if (clipText.isBlank()) {
                Toast.makeText(this, "הלוח ריק", Toast.LENGTH_SHORT).show()
            } else {
                val url = SmartArticleExtractor.normalizeUrl(clipText)
                binding.etUrl.setText(url)
            }
        }

        binding.btnCleanUrl.setOnClickListener { launchArticleCleaner() }
        binding.etUrl.setOnEditorActionListener { _, actionId, _ ->
            if (actionId == EditorInfo.IME_ACTION_GO) {
                launchArticleCleaner()
                true
            } else false
        }

        binding.cardPhotoScan.setOnClickListener {
            startActivity(Intent(this, PhotoScannerActivity::class.java))
        }

        binding.cardQrScan.setOnClickListener {
            startActivity(Intent(this, QrScannerActivity::class.java))
        }

        // Category filter chips
        val categories = listOf("הכל") + SavedDocument.CATEGORIES
        categories.forEachIndexed { idx, cat ->
            val chip = Chip(this).apply {
                text = cat
                isCheckable = true
                isChecked = idx == 0
                setOnClickListener {
                    selectedCategory = cat
                    refreshDocuments()
                }
            }
            binding.chipGroupCategories.addView(chip)
        }

        binding.etSearchDocs.addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) = Unit
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {
                searchQuery = s?.toString().orEmpty().trim()
                refreshDocuments()
            }
            override fun afterTextChanged(s: Editable?) = Unit
        })

        adapter = SavedDocumentsAdapter(
            onOpen = { doc -> openDocument(doc) },
            onDropbox = { doc ->
                DropboxManager.fileToDropbox(this, lifecycleScope, doc) {
                    refreshDocuments()
                }
            },
            onShare = { doc ->
                val f = File(doc.localCopyPath)
                if (f.exists()) DownloadPdfSaver.sharePdf(this, f, doc.title)
                else Toast.makeText(this, "הקובץ לא נמצא", Toast.LENGTH_SHORT).show()
            },
            onDelete = { doc ->
                MaterialAlertDialogBuilder(this)
                    .setTitle("מחיקת מסמך")
                    .setMessage("למחוק את \"${doc.title}\" מרשימת המסמכים?")
                    .setPositiveButton("מחק") { _, _ ->
                        documentStore.delete(doc)
                        refreshDocuments()
                    }
                    .setNegativeButton("ביטול", null)
                    .show()
            },
            onChangeCategory = { doc ->
                val cats = SavedDocument.CATEGORIES.toTypedArray()
                MaterialAlertDialogBuilder(this)
                    .setTitle("שנה קטגוריה עבור \"${doc.title}\"")
                    .setItems(cats) { _, idx ->
                        documentStore.updateCategory(doc.id, cats[idx])
                        refreshDocuments()
                    }
                    .setNegativeButton("ביטול", null)
                    .show()
            }
        )

        binding.rvDocuments.layoutManager = LinearLayoutManager(this)
        binding.rvDocuments.adapter = adapter
    }

    private fun launchArticleCleaner() {
        val raw = binding.etUrl.text?.toString().orEmpty().trim()
        if (raw.isBlank()) {
            Toast.makeText(this, "אנא הזן או הדבק קישור לאתר", Toast.LENGTH_SHORT).show()
            return
        }
        val url = SmartArticleExtractor.normalizeUrl(raw)
        val intent = Intent(this, ArticlePreviewActivity::class.java).apply {
            putExtra(ArticlePreviewActivity.EXTRA_URL, url)
            putExtra(ArticlePreviewActivity.EXTRA_SOURCE_TYPE, SourceType.WEB.name)
        }
        startActivity(intent)
    }

    private fun openDocument(doc: SavedDocument) {
        val file = File(doc.localCopyPath)
        if (!file.exists()) {
            Toast.makeText(this, "הקובץ לא נמצא במכשיר", Toast.LENGTH_SHORT).show()
            return
        }
        val intent = Intent(this, PdfViewerActivity::class.java).apply {
            putExtra(PdfViewerActivity.EXTRA_DOC_ID, doc.id)
        }
        startActivity(intent)
    }

    private fun refreshDocuments() {
        val all = documentStore.getAll()
        val filtered = all.filter { doc ->
            val catOk = selectedCategory == "הכל" || doc.category == selectedCategory
            val qOk = searchQuery.isBlank() ||
                doc.title.contains(searchQuery, ignoreCase = true) ||
                doc.fileName.contains(searchQuery, ignoreCase = true) ||
                doc.sourceUrl.contains(searchQuery, ignoreCase = true)
            catOk && qOk
        }
        binding.tvDocCount.text = "${filtered.size} מסמכים"
        binding.tvEmptyDocs.visibility = if (filtered.isEmpty()) View.VISIBLE else View.GONE
        adapter.submitList(filtered)
    }

    private fun handleIncomingShareIntent(intent: Intent?) {
        if (intent?.action != Intent.ACTION_SEND) return
        val type = intent.type ?: return
        if (type == "text/plain") {
            val sharedText = intent.getStringExtra(Intent.EXTRA_TEXT).orEmpty()
            val url = SmartArticleExtractor.normalizeUrl(sharedText)
            if (url.startsWith("http://") || url.startsWith("https://")) {
                binding.etUrl.setText(url)
                val previewIntent = Intent(this, ArticlePreviewActivity::class.java).apply {
                    putExtra(ArticlePreviewActivity.EXTRA_URL, url)
                    putExtra(ArticlePreviewActivity.EXTRA_SOURCE_TYPE, SourceType.WEB.name)
                }
                startActivity(previewIntent)
            }
        } else if (type.startsWith("image/")) {
            val imgUri: Uri? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
            } else {
                @Suppress("DEPRECATION")
                intent.getParcelableExtra(Intent.EXTRA_STREAM)
            }
            if (imgUri != null) {
                val scanIntent = Intent(this, PhotoScannerActivity::class.java).apply {
                    putExtra(PhotoScannerActivity.EXTRA_INITIAL_IMAGE_URI, imgUri.toString())
                }
                startActivity(scanIntent)
            }
        }
    }
}
