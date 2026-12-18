package com.roobidvir.docmanager

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.ArrayAdapter
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.lifecycle.lifecycleScope
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import com.google.android.material.chip.Chip
import com.roobidvir.docmanager.data.AppPreferences
import com.roobidvir.docmanager.data.SavedDocument
import com.roobidvir.docmanager.data.SourceType
import com.roobidvir.docmanager.databinding.ActivityPhotoScannerBinding
import com.roobidvir.docmanager.databinding.ItemScannedPageBinding
import com.roobidvir.docmanager.dropbox.DropboxManager
import com.roobidvir.docmanager.pdf.DocumentImageEnhancer
import com.roobidvir.docmanager.pdf.DownloadPdfSaver
import com.roobidvir.docmanager.pdf.ScanFilterMode
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class PhotoScannerActivity : AppCompatActivity() {

    companion object {
        const val EXTRA_INITIAL_IMAGE_URI = "extra_initial_image_uri"
    }

    private lateinit var binding: ActivityPhotoScannerBinding
    private lateinit var prefs: AppPreferences

    private val pageUris = mutableListOf<Uri>()
    private var pendingCameraUri: Uri? = null
    private var savedDoc: SavedDocument? = null
    private var selectedCategory: String = "צילום"
    private lateinit var pageAdapter: ScannedPagesAdapter

    private val cameraPermLauncher = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) launchCameraCapture()
        else Toast.makeText(this, "נדרשת הרשאת מצלמה לצילום דף", Toast.LENGTH_SHORT).show()
    }

    private val takePictureLauncher = registerForActivityResult(ActivityResultContracts.TakePicture()) { success ->
        if (success) {
            pendingCameraUri?.let { uri ->
                pageUris.add(uri)
                refreshPagesList()
            }
        }
    }

    private val pickGalleryLauncher = registerForActivityResult(ActivityResultContracts.GetMultipleContents()) { uris ->
        if (!uris.isNullOrEmpty()) {
            pageUris.addAll(uris)
            refreshPagesList()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityPhotoScannerBinding.inflate(layoutInflater)
        setContentView(binding.root)

        prefs = AppPreferences(this)
        setupUi()

        val defaultName = "סריקה_" + SimpleDateFormat("dd-MM-yyyy_HHmm", Locale.getDefault()).format(Date())
        binding.etScanTitle.setText(defaultName)

        intent.getStringExtra(EXTRA_INITIAL_IMAGE_URI)?.let { raw ->
            runCatching { Uri.parse(raw) }.getOrNull()?.let {
                pageUris.add(it)
                refreshPagesList()
            }
        }
    }

    private fun setupUi() {
        binding.btnBack.setOnClickListener { finish() }

        val modes = ScanFilterMode.values()
        binding.spinnerScanFilter.adapter = ArrayAdapter(
            this,
            android.R.layout.simple_spinner_dropdown_item,
            modes.map { it.labelHe }
        )

        // One-tap pre-save category chips (צילום / קבלה / מאמר / עבודה / אישי / כללי)
        SavedDocument.CATEGORIES.forEach { cat ->
            val chip = Chip(this).apply {
                text = cat
                isCheckable = true
                isChecked = cat == selectedCategory
                textSize = 12f
                setEnsureMinTouchTargetSize(false)
                setOnClickListener { selectedCategory = cat }
            }
            binding.chipGroupScanCategory.addView(chip)
        }

        pageAdapter = ScannedPagesAdapter(pageUris) { index ->
            if (index in pageUris.indices) {
                pageUris.removeAt(index)
                refreshPagesList()
            }
        }
        binding.rvScannedPages.layoutManager = LinearLayoutManager(this)
        binding.rvScannedPages.adapter = pageAdapter

        binding.btnTakePhoto.setOnClickListener {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                launchCameraCapture()
            } else {
                cameraPermLauncher.launch(Manifest.permission.CAMERA)
            }
        }

        binding.btnPickGallery.setOnClickListener {
            pickGalleryLauncher.launch("image/*")
        }

        binding.btnCreateScanPdf.setOnClickListener { generatePdf() }

        binding.btnOpenScanNow.setOnClickListener {
            val doc = savedDoc ?: return@setOnClickListener
            val intent = Intent(this, PdfViewerActivity::class.java).apply {
                putExtra(PdfViewerActivity.EXTRA_DOC_ID, doc.id)
            }
            startActivity(intent)
        }

        binding.btnDropboxScanNow.setOnClickListener {
            val doc = savedDoc ?: return@setOnClickListener
            DropboxManager.fileToDropbox(this, lifecycleScope, doc)
        }
    }

    private fun launchCameraCapture() {
        val dir = File(cacheDir, "camera").apply { mkdirs() }
        val photoFile = File(dir, "scan_${System.currentTimeMillis()}.jpg")
        val uri = FileProvider.getUriForFile(this, "${packageName}.fileprovider", photoFile)
        pendingCameraUri = uri
        takePictureLauncher.launch(uri)
    }

    private fun refreshPagesList() {
        pageAdapter.notifyDataSetChanged()
        binding.tvEmptyScan.visibility = if (pageUris.isEmpty()) View.VISIBLE else View.GONE
        binding.btnCreateScanPdf.isEnabled = pageUris.isNotEmpty()
    }

    private fun generatePdf() {
        if (pageUris.isEmpty()) return
        val title = binding.etScanTitle.text?.toString()?.trim().orEmpty().ifBlank { "מסמך סרוק" }
        val mode = ScanFilterMode.values().getOrElse(binding.spinnerScanFilter.selectedItemPosition) {
            ScanFilterMode.SMART_DOC
        }
        val twoPerPage = binding.cbTwoPerPage.isChecked

        binding.btnCreateScanPdf.isEnabled = false
        binding.btnCreateScanPdf.text = "מעבד עמודים ומכין PDF A4..."

        lifecycleScope.launch {
            val result = withContext(Dispatchers.IO) {
                runCatching {
                    val tempFile = File(
                        File(cacheDir, "pdfs").apply { mkdirs() },
                        "scan_${System.currentTimeMillis()}.pdf"
                    )
                    DocumentImageEnhancer.generateA4PdfFromImages(
                        context = this@PhotoScannerActivity,
                        imageUris = pageUris.toList(),
                        mode = mode,
                        twoPagesPerSheet = twoPerPage,
                        includeCopyright = prefs.includeCopyrightInPdf,
                        outputFile = tempFile
                    )
                    DownloadPdfSaver.saveToDownloads(
                        context = this@PhotoScannerActivity,
                        tempPdfFile = tempFile,
                        title = title,
                        sourceType = SourceType.PHOTO,
                        category = selectedCategory
                    )
                }
            }

            result.onSuccess { doc ->
                savedDoc = doc
                binding.btnCreateScanPdf.isEnabled = true
                binding.btnCreateScanPdf.text = "נשמר בתיקיית Download (${doc.pageCount} עמודי A4)"
                binding.layoutScanPostSave.visibility = View.VISIBLE
                Toast.makeText(
                    this@PhotoScannerActivity,
                    "המסמך הסרוק נשמר בתיקיית Download: ${doc.fileName}",
                    Toast.LENGTH_LONG
                ).show()
            }.onFailure { err ->
                binding.btnCreateScanPdf.isEnabled = true
                binding.btnCreateScanPdf.text = getString(R.string.btn_save_pdf)
                Toast.makeText(this@PhotoScannerActivity, "שגיאה: ${err.message}", Toast.LENGTH_LONG).show()
            }
        }
    }

    private class ScannedPagesAdapter(
        private val uris: List<Uri>,
        private val onRemove: (Int) -> Unit
    ) : RecyclerView.Adapter<ScannedPagesAdapter.VH>() {

        override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): VH {
            val b = ItemScannedPageBinding.inflate(LayoutInflater.from(parent.context), parent, false)
            return VH(b)
        }

        override fun onBindViewHolder(holder: VH, position: Int) {
            holder.binding.ivPageThumb.setImageURI(uris[position])
            holder.binding.tvPageLabel.text = "עמוד ${position + 1}"
            holder.binding.btnRemovePage.setOnClickListener { onRemove(holder.bindingAdapterPosition) }
        }

        override fun getItemCount(): Int = uris.size

        class VH(val binding: ItemScannedPageBinding) : RecyclerView.ViewHolder(binding.root)
    }
}
