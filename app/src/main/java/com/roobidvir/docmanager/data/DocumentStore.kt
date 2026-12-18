package com.roobidvir.docmanager.data

import android.content.Context
import org.json.JSONArray
import java.io.File

class DocumentStore(context: Context) {
    private val prefs = context.getSharedPreferences("docmanager_docs", Context.MODE_PRIVATE)

    fun getAll(): List<SavedDocument> {
        val raw = prefs.getString("documents_json", "[]") ?: "[]"
        val list = mutableListOf<SavedDocument>()
        runCatching {
            val arr = JSONArray(raw)
            for (i in 0 until arr.length()) {
                val doc = SavedDocument.fromJson(arr.getJSONObject(i))
                list.add(doc)
            }
        }
        return list.sortedByDescending { it.createdAt }
    }

    fun add(doc: SavedDocument) {
        val current = getAll().filterNot { it.id == doc.id }.toMutableList()
        current.add(0, doc)
        saveAll(current)
    }

    fun markDropboxUploaded(docId: String) {
        val updated = getAll().map {
            if (it.id == docId) it.copy(dropboxUploaded = true) else it
        }
        saveAll(updated)
    }

    fun updateCategory(docId: String, newCategory: String) {
        val updated = getAll().map {
            if (it.id == docId) it.copy(category = newCategory) else it
        }
        saveAll(updated)
    }

    fun delete(doc: SavedDocument) {
        runCatching {
            if (doc.localCopyPath.isNotBlank()) {
                File(doc.localCopyPath).delete()
            }
        }
        val remaining = getAll().filterNot { it.id == doc.id }
        saveAll(remaining)
    }

    private fun saveAll(docs: List<SavedDocument>) {
        val arr = JSONArray()
        docs.forEach { arr.put(it.toJson()) }
        prefs.edit().putString("documents_json", arr.toString()).apply()
    }
}
