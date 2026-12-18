package com.roobidvir.docmanager

import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.os.Bundle
import android.os.ParcelFileDescriptor
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import com.roobidvir.docmanager.data.DocumentStore
import com.roobidvir.docmanager.data.SavedDocument
import com.roobidvir.docmanager.databinding.ActivityPdfViewerBinding
import com.roobidvir.docmanager.dropbox.DropboxManager
import com.roobidvir.docmanager.pdf.DownloadPdfSaver
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File

class PdfViewerActivity : AppCompatActivity() {

    companion object {
        const val EXTRA_DOC_ID = "extra_doc_id"
    }

    private lateinit var binding: ActivityPdfViewerBinding
    private var doc: SavedDocument? = null
    private var pdfFile: File? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityPdfViewerBinding.inflate(layoutInflater)
        setContentView(binding.root)

        val docId = intent.getStringExtra(EXTRA_DOC_ID).orEmpty()
        val found = DocumentStore(this).getAll().find { it.id == docId }
        if (found == null) {
            Toast.makeText(this, "המסמך לא נמצא", Toast.LENGTH_SHORT).show()
            finish()
            return
        }
        doc = found
        val file = File(found.localCopyPath)
        if (!file.exists()) {
            Toast.makeText(this, "קובץ ה-PDF לא נמצא", Toast.LENGTH_SHORT).show()
            finish()
            return
        }
        pdfFile = file

        binding.tvViewerTitle.text = found.title
        binding.tvViewerPageInfo.text = "${found.pageCount} עמודים • ${DownloadPdfSaver.formatSize(found.fileSizeBytes)}"

        binding.btnViewerBack.setOnClickListener { finish() }
        binding.btnViewerDropbox.setOnClickListener {
            DropboxManager.fileToDropbox(this, lifecycleScope, found)
        }
        binding.btnViewerExternal.setOnClickListener {
            if (!DownloadPdfSaver.openExternalPdf(this, file)) {
                Toast.makeText(this, "לא נמצאה אפליקציית PDF חיצונית — מוצג בצופה המובנה", Toast.LENGTH_SHORT).show()
            }
        }
        binding.btnViewerShare.setOnClickListener {
            DownloadPdfSaver.sharePdf(this, file, found.title)
        }

        renderPdfPages(file)
    }

    private fun renderPdfPages(file: File) {
        val screenWidth = resources.displayMetrics.widthPixels - 40
        lifecycleScope.launch {
            val pages = withContext(Dispatchers.IO) {
                val rendered = mutableListOf<Bitmap>()
                runCatching {
                    ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY).use { pfd ->
                        PdfRenderer(pfd).use { renderer ->
                            val maxPages = minOf(renderer.pageCount, 30)
                            for (i in 0 until maxPages) {
                                renderer.openPage(i).use { page ->
                                    val w = maxOf(800, screenWidth)
                                    val h = (w.toFloat() * page.height / page.width).toInt()
                                    val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
                                    bmp.eraseColor(Color.WHITE)
                                    page.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                                    rendered.add(bmp)
                                }
                            }
                        }
                    }
                }
                rendered
            }

            binding.containerPdfPages.removeAllViews()
            pages.forEachIndexed { idx, bmp ->
                val label = TextView(this@PdfViewerActivity).apply {
                    text = "עמוד ${idx + 1} מתוך ${pages.size}"
                    textSize = 12f
                    setTextColor(Color.parseColor("#4B5563"))
                    setPadding(4, 10, 4, 4)
                }
                val iv = ImageView(this@PdfViewerActivity).apply {
                    layoutParams = LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.MATCH_PARENT,
                        LinearLayout.LayoutParams.WRAP_CONTENT
                    ).apply { bottomMargin = 16 }
                    adjustViewBounds = true
                    setBackgroundColor(Color.WHITE)
                    elevation = 4f
                    setImageBitmap(bmp)
                }
                binding.containerPdfPages.addView(label)
                binding.containerPdfPages.addView(iv)
            }
        }
    }
}
