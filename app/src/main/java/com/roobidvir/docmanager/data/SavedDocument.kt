package com.roobidvir.docmanager.data

import org.json.JSONObject

enum class SourceType(val labelHe: String) {
    WEB("מאמר מהאינטרנט"),
    PHOTO("צילום דף"),
    QR("סריקת ברקוד")
}

data class SavedDocument(
    val id: String,
    val title: String,
    val fileName: String,
    val localCopyPath: String,
    val downloadUriString: String,
    val sourceType: SourceType,
    val sourceUrl: String = "",
    val category: String = "מאמר",
    val pageCount: Int = 1,
    val fileSizeBytes: Long = 0L,
    val createdAt: Long = System.currentTimeMillis(),
    val dropboxUploaded: Boolean = false
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("id", id)
        put("title", title)
        put("fileName", fileName)
        put("localCopyPath", localCopyPath)
        put("downloadUriString", downloadUriString)
        put("sourceType", sourceType.name)
        put("sourceUrl", sourceUrl)
        put("category", category)
        put("pageCount", pageCount)
        put("fileSizeBytes", fileSizeBytes)
        put("createdAt", createdAt)
        put("dropboxUploaded", dropboxUploaded)
    }

    companion object {
        val CATEGORIES = listOf("מאמר", "צילום", "קבלה", "עבודה", "אישי", "כללי")

        fun fromJson(obj: JSONObject): SavedDocument = SavedDocument(
            id = obj.optString("id"),
            title = obj.optString("title"),
            fileName = obj.optString("fileName"),
            localCopyPath = obj.optString("localCopyPath"),
            downloadUriString = obj.optString("downloadUriString"),
            sourceType = runCatching { SourceType.valueOf(obj.optString("sourceType", "WEB")) }
                .getOrDefault(SourceType.WEB),
            sourceUrl = obj.optString("sourceUrl", ""),
            category = obj.optString("category", "מאמר").let {
                when (it) {
                    "מאמרים" -> "מאמר"
                    "סריקות" -> "צילום"
                    "קבלות" -> "קבלה"
                    else -> it
                }
            },
            pageCount = obj.optInt("pageCount", 1),
            fileSizeBytes = obj.optLong("fileSizeBytes", 0L),
            createdAt = obj.optLong("createdAt", System.currentTimeMillis()),
            dropboxUploaded = obj.optBoolean("dropboxUploaded", false)
        )
    }
}
