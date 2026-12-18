package com.roobidvir.docmanager.pdf

import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.ParcelFileDescriptor
import android.provider.MediaStore
import androidx.core.content.FileProvider
import com.roobidvir.docmanager.data.DocumentStore
import com.roobidvir.docmanager.data.SavedDocument
import com.roobidvir.docmanager.data.SourceType
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID

object DownloadPdfSaver {

    fun sanitizeFileName(rawTitle: String): String {
        val cleaned = rawTitle
            .replace(Regex("[\\\\/:*?\"<>|\\r\\n]"), " ")
            .replace(Regex("\\s+"), " ")
            .trim()
            .take(65)
        val base = cleaned.ifBlank {
            "מסמך_" + SimpleDateFormat("yyyyMMdd_HHmm", Locale.getDefault()).format(Date())
        }
        return if (base.endsWith(".pdf", ignoreCase = true)) base else "$base.pdf"
    }

    fun saveToDownloads(
        context: Context,
        tempPdfFile: File,
        title: String,
        sourceType: SourceType,
        sourceUrl: String = "",
        category: String = "מאמרים"
    ): SavedDocument {
        val fileName = sanitizeFileName(title)
        val id = UUID.randomUUID().toString()

        // 1. Keep reliable internal copy for instant opening / viewer / Dropbox filing
        val internalDir = File(context.filesDir, "pdfs").apply { mkdirs() }
        val internalFile = File(internalDir, "${id}_$fileName")
        tempPdfFile.copyTo(internalFile, overwrite = true)

        // 2. Save directly to the phone's public Download folder
        val downloadUriString = writeToPublicDownloads(context, internalFile, fileName)

        // 3. Count actual PDF pages
        val pageCount = countPdfPages(internalFile)
        val sizeBytes = internalFile.length()

        val savedDoc = SavedDocument(
            id = id,
            title = title.ifBlank { fileName.removeSuffix(".pdf") },
            fileName = fileName,
            localCopyPath = internalFile.absolutePath,
            downloadUriString = downloadUriString,
            sourceType = sourceType,
            sourceUrl = sourceUrl,
            category = category,
            pageCount = pageCount,
            fileSizeBytes = sizeBytes,
            createdAt = System.currentTimeMillis()
        )
        DocumentStore(context).add(savedDoc)
        return savedDoc
    }

    private fun writeToPublicDownloads(context: Context, sourceFile: File, fileName: String): String {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val values = ContentValues().apply {
                put(MediaStore.Downloads.DISPLAY_NAME, fileName)
                put(MediaStore.Downloads.MIME_TYPE, "application/pdf")
                put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
                put(MediaStore.Downloads.IS_PENDING, 1)
            }
            val resolver = context.contentResolver
            val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
            if (uri != null) {
                resolver.openOutputStream(uri)?.use { out ->
                    sourceFile.inputStream().use { inp -> inp.copyTo(out) }
                }
                values.clear()
                values.put(MediaStore.Downloads.IS_PENDING, 0)
                resolver.update(uri, values, null, null)
                return uri.toString()
            }
        } else {
            val downloadsDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
            downloadsDir.mkdirs()
            var target = File(downloadsDir, fileName)
            if (target.exists()) {
                val stamp = SimpleDateFormat("HHmmss", Locale.getDefault()).format(Date())
                target = File(downloadsDir, fileName.removeSuffix(".pdf") + "_$stamp.pdf")
            }
            sourceFile.copyTo(target, overwrite = true)
            return Uri.fromFile(target).toString()
        }
        return ""
    }

    fun countPdfPages(pdfFile: File): Int {
        return runCatching {
            ParcelFileDescriptor.open(pdfFile, ParcelFileDescriptor.MODE_READ_ONLY).use { pfd ->
                PdfRenderer(pfd).use { renderer -> renderer.pageCount }
            }
        }.getOrDefault(1)
    }

    fun getShareableUri(context: Context, file: File): Uri {
        return FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
    }

    fun openExternalPdf(context: Context, file: File): Boolean {
        return runCatching {
            val uri = getShareableUri(context, file)
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/pdf")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            context.startActivity(Intent.createChooser(intent, "פתח מסמך PDF"))
            true
        }.getOrDefault(false)
    }

    fun sharePdf(context: Context, file: File, title: String) {
        val uri = getShareableUri(context, file)
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = "application/pdf"
            putExtra(Intent.EXTRA_STREAM, uri)
            putExtra(Intent.EXTRA_SUBJECT, title)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        context.startActivity(Intent.createChooser(intent, "שתף מסמך PDF"))
    }

    fun formatSize(bytes: Long): String {
        if (bytes < 1024) return "$bytes B"
        val kb = bytes / 1024.0
        if (kb < 1024) return String.format(Locale.US, "%.0f KB", kb)
        return String.format(Locale.US, "%.1f MB", kb / 1024.0)
    }
}
