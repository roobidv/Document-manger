package com.roobidvir.docmanager

import android.view.LayoutInflater
import android.view.ViewGroup
import androidx.recyclerview.widget.RecyclerView
import com.roobidvir.docmanager.data.SavedDocument
import com.roobidvir.docmanager.databinding.ItemSavedDocumentBinding
import com.roobidvir.docmanager.pdf.DownloadPdfSaver
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class SavedDocumentsAdapter(
    private val onOpen: (SavedDocument) -> Unit,
    private val onDropbox: (SavedDocument) -> Unit,
    private val onShare: (SavedDocument) -> Unit,
    private val onDelete: (SavedDocument) -> Unit,
    private val onChangeCategory: (SavedDocument) -> Unit
) : RecyclerView.Adapter<SavedDocumentsAdapter.ViewHolder>() {

    private var items: List<SavedDocument> = emptyList()
    private val dateFormat = SimpleDateFormat("dd/MM/yyyy HH:mm", Locale.getDefault())

    fun submitList(docs: List<SavedDocument>) {
        items = docs
        notifyDataSetChanged()
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): ViewHolder {
        val binding = ItemSavedDocumentBinding.inflate(LayoutInflater.from(parent.context), parent, false)
        return ViewHolder(binding)
    }

    override fun onBindViewHolder(holder: ViewHolder, position: Int) {
        val doc = items[position]
        with(holder.binding) {
            tvDocTitle.text = doc.title
            val size = DownloadPdfSaver.formatSize(doc.fileSizeBytes)
            val pages = if (doc.pageCount == 1) "עמוד 1" else "${doc.pageCount} עמודים"
            val cloudBadge = if (doc.dropboxUploaded) " • ☁️ ב-Dropbox" else ""
            tvDocMeta.text = "${doc.sourceType.labelHe} • $pages • $size • ${dateFormat.format(Date(doc.createdAt))}$cloudBadge"
            tvDocCategory.text = doc.category
            tvDocCategory.setOnClickListener { onChangeCategory(doc) }

            root.setOnClickListener { onOpen(doc) }
            btnOpenDoc.setOnClickListener { onOpen(doc) }
            btnDropboxDoc.setOnClickListener { onDropbox(doc) }
            btnShareDoc.setOnClickListener { onShare(doc) }
            btnDeleteDoc.setOnClickListener { onDelete(doc) }
        }
    }

    override fun getItemCount(): Int = items.size

    class ViewHolder(val binding: ItemSavedDocumentBinding) : RecyclerView.ViewHolder(binding.root)
}
