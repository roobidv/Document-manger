package com.roobidvir.docmanager.data

import android.content.Context
import android.content.SharedPreferences

enum class CompactLevel(val labelHe: String, val fontSizePt: Float, val lineHeight: Float, val marginMm: Int, val maxImgHeightPx: Int) {
    NORMAL("רגיל", 11.5f, 1.55f, 15, 360),
    COMPACT("קומפקטי (מומלץ)", 10.2f, 1.38f, 11, 260),
    ULTRA("חסכוני מקסימלי", 9.0f, 1.25f, 8, 190)
}

class AppPreferences(context: Context) {
    private val prefs: SharedPreferences =
        context.getSharedPreferences("docmanager_prefs", Context.MODE_PRIVATE)

    var geminiApiKey: String
        get() = prefs.getString("gemini_api_key", "") ?: ""
        set(value) = prefs.edit().putString("gemini_api_key", value.trim()).apply()

    var dropboxAccessToken: String
        get() = prefs.getString("dropbox_access_token", "") ?: ""
        set(value) = prefs.edit().putString("dropbox_access_token", value.trim()).apply()

    var defaultCompactLevel: CompactLevel
        get() {
            val name = prefs.getString("compact_level", CompactLevel.COMPACT.name) ?: CompactLevel.COMPACT.name
            return runCatching { CompactLevel.valueOf(name) }.getOrDefault(CompactLevel.COMPACT)
        }
        set(value) = prefs.edit().putString("compact_level", value.name).apply()

    var stripLinksByDefault: Boolean
        get() = prefs.getBoolean("strip_links", true)
        set(value) = prefs.edit().putBoolean("strip_links", value).apply()

    var includeImagesByDefault: Boolean
        get() = prefs.getBoolean("include_images", true)
        set(value) = prefs.edit().putBoolean("include_images", value).apply()

    var includeCopyrightInPdf: Boolean
        get() = prefs.getBoolean("include_copyright", true)
        set(value) = prefs.edit().putBoolean("include_copyright", value).apply()

    var lastDropboxFolder: String
        get() = prefs.getString("last_dropbox_folder", "") ?: ""
        set(value) = prefs.edit().putString("last_dropbox_folder", value).apply()
}
