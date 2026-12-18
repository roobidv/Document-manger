package com.roobidvir.docmanager.dropbox

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.widget.EditText
import android.widget.Toast
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.roobidvir.docmanager.SettingsActivity
import com.roobidvir.docmanager.data.AppPreferences
import com.roobidvir.docmanager.data.DocumentStore
import com.roobidvir.docmanager.data.SavedDocument
import com.roobidvir.docmanager.pdf.DownloadPdfSaver
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.asRequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.io.File
import java.util.concurrent.TimeUnit

data class DropboxFolder(val name: String, val pathLower: String, val pathDisplay: String)

object DropboxManager {

    private const val DROPBOX_PACKAGE = "com.dropbox.android"

    private val client = OkHttpClient.Builder()
        .connectTimeout(20, TimeUnit.SECONDS)
        .readTimeout(40, TimeUnit.SECONDS)
        .writeTimeout(60, TimeUnit.SECONDS)
        .build()

    fun isDropboxAppInstalled(context: Context): Boolean {
        return runCatching {
            context.packageManager.getPackageInfo(DROPBOX_PACKAGE, 0)
            true
        }.getOrDefault(false)
    }

    /**
     * One-tap Dropbox filing with folder selection:
     * 1. If a Dropbox API token is configured in Settings -> opens an in-app folder browser + direct upload!
     * 2. Otherwise, if the Dropbox Android app is installed -> opens Dropbox's native "Add to Dropbox / Pick Folder" screen!
     * 3. Otherwise -> offers Settings or System Share Sheet.
     */
    fun fileToDropbox(
        activity: Activity,
        scope: CoroutineScope,
        doc: SavedDocument,
        onUploaded: () -> Unit = {}
    ) {
        val file = File(doc.localCopyPath)
        if (!file.exists()) {
            Toast.makeText(activity, "הקובץ לא נמצא במכשיר", Toast.LENGTH_SHORT).show()
            return
        }

        val prefs = AppPreferences(activity)
        val token = prefs.dropboxAccessToken

        if (token.isNotBlank()) {
            openApiFolderPicker(activity, scope, token, currentPath = "", doc = doc, file = file, onUploaded = onUploaded)
            return
        }

        if (isDropboxAppInstalled(activity)) {
            launchDropboxAppPicker(activity, file, doc.fileName)
            DocumentStore(activity).markDropboxUploaded(doc.id)
            onUploaded()
        } else {
            MaterialAlertDialogBuilder(activity)
                .setTitle("תיוק ב-Dropbox")
                .setMessage(
                    "אפשר לתייק ב-Dropbox בשתי דרכים:\n\n" +
                        "1. התקנת אפליקציית Dropbox בטלפון (נפתח ישר מסך בחירת תיקייה).\n" +
                        "2. הזנת Dropbox Access Token במסך ההגדרות (לבחירת תיקייה והעלאה ישירה מתוך האפליקציה)."
                )
                .setPositiveButton("פתח הגדרות") { _, _ ->
                    activity.startActivity(Intent(activity, SettingsActivity::class.java))
                }
                .setNeutralButton("שתף לאפליקציה אחרת") { _, _ ->
                    DownloadPdfSaver.sharePdf(activity, file, doc.title)
                }
                .setNegativeButton("ביטול", null)
                .show()
        }
    }

    private fun launchDropboxAppPicker(activity: Activity, file: File, fileName: String) {
        val uri = DownloadPdfSaver.getShareableUri(activity, file)
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = "application/pdf"
            setPackage(DROPBOX_PACKAGE)
            putExtra(Intent.EXTRA_STREAM, uri)
            putExtra(Intent.EXTRA_SUBJECT, fileName)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        runCatching {
            activity.startActivity(intent)
        }.onFailure {
            DownloadPdfSaver.sharePdf(activity, file, fileName)
        }
    }

    private fun openApiFolderPicker(
        activity: Activity,
        scope: CoroutineScope,
        token: String,
        currentPath: String,
        doc: SavedDocument,
        file: File,
        onUploaded: () -> Unit
    ) {
        Toast.makeText(activity, "טוען תיקיות מ-Dropbox...", Toast.LENGTH_SHORT).show()
        scope.launch {
            val foldersResult = withContext(Dispatchers.IO) { listFolders(token, currentPath) }
            foldersResult.onFailure { err ->
                MaterialAlertDialogBuilder(activity)
                    .setTitle("שגיאה בחיבור ל-Dropbox")
                    .setMessage("לא ניתן לטעון תיקיות (${err.message}).\nבדוק את ה-Token בהגדרות או שלח דרך אפליקציית Dropbox.")
                    .setPositiveButton("שלח דרך אפליקציית Dropbox") { _, _ ->
                        if (isDropboxAppInstalled(activity)) {
                            launchDropboxAppPicker(activity, file, doc.fileName)
                        } else {
                            DownloadPdfSaver.sharePdf(activity, file, doc.title)
                        }
                    }
                    .setNegativeButton("סגור", null)
                    .show()
                return@launch
            }

            val folders = foldersResult.getOrDefault(emptyList())
            val displayPath = if (currentPath.isEmpty()) "תיקייה ראשית (/)" else currentPath
            val items = mutableListOf<String>()
            items.add("⬆️ שמור כאן ($displayPath)")
            items.add("➕ צור תיקייה חדשה כאן")
            if (currentPath.isNotEmpty()) {
                items.add("↩️ חזור לתיקייה הקודמת")
            }
            folders.forEach { items.add("📁 ${it.name}") }

            MaterialAlertDialogBuilder(activity)
                .setTitle("בחר תיקייה ב-Dropbox")
                .setItems(items.toTypedArray()) { _, which ->
                    val hasBack = currentPath.isNotEmpty()
                    when {
                        which == 0 -> uploadToFolder(activity, scope, token, currentPath, doc, file, onUploaded)
                        which == 1 -> promptNewFolder(activity, scope, token, currentPath, doc, file, onUploaded)
                        hasBack && which == 2 -> {
                            val parent = currentPath.substringBeforeLast("/", "")
                            openApiFolderPicker(activity, scope, token, parent, doc, file, onUploaded)
                        }
                        else -> {
                            val folderIndex = which - (if (hasBack) 3 else 2)
                            val chosen = folders.getOrNull(folderIndex) ?: return@setItems
                            openApiFolderPicker(activity, scope, token, chosen.pathDisplay, doc, file, onUploaded)
                        }
                    }
                }
                .setNegativeButton("ביטול", null)
                .show()
        }
    }

    private fun promptNewFolder(
        activity: Activity,
        scope: CoroutineScope,
        token: String,
        parentPath: String,
        doc: SavedDocument,
        file: File,
        onUploaded: () -> Unit
    ) {
        val input = EditText(activity).apply { hint = "שם התיקייה החדשה" }
        MaterialAlertDialogBuilder(activity)
            .setTitle("תיקייה חדשה ב-Dropbox")
            .setView(input)
            .setPositiveButton("צור והיכנס") { _, _ ->
                val name = input.text.toString().trim()
                if (name.isBlank()) return@setPositiveButton
                val newPath = "$parentPath/$name"
                scope.launch {
                    val created = withContext(Dispatchers.IO) { createFolder(token, newPath) }
                    if (created.isSuccess) {
                        openApiFolderPicker(activity, scope, token, newPath, doc, file, onUploaded)
                    } else {
                        Toast.makeText(activity, "שגיאה ביצירת תיקייה", Toast.LENGTH_LONG).show()
                    }
                }
            }
            .setNegativeButton("ביטול", null)
            .show()
    }

    private fun uploadToFolder(
        activity: Activity,
        scope: CoroutineScope,
        token: String,
        folderPath: String,
        doc: SavedDocument,
        file: File,
        onUploaded: () -> Unit
    ) {
        val targetPath = "$folderPath/${doc.fileName}"
        Toast.makeText(activity, "מעלה ל-Dropbox...", Toast.LENGTH_SHORT).show()
        scope.launch {
            val result = withContext(Dispatchers.IO) { uploadFile(token, targetPath, file) }
            if (result.isSuccess) {
                AppPreferences(activity).lastDropboxFolder = folderPath
                DocumentStore(activity).markDropboxUploaded(doc.id)
                Toast.makeText(activity, "תויק בהצלחה ב-Dropbox: $targetPath", Toast.LENGTH_LONG).show()
                onUploaded()
            } else {
                Toast.makeText(activity, "שגיאה בהעלאה: ${result.exceptionOrNull()?.message}", Toast.LENGTH_LONG).show()
            }
        }
    }

    private fun listFolders(token: String, path: String): Result<List<DropboxFolder>> = runCatching {
        val bodyJson = JSONObject().apply {
            put("path", path)
            put("recursive", false)
            put("include_deleted", false)
        }.toString()

        val request = Request.Builder()
            .url("https://api.dropboxapi.com/2/files/list_folder")
            .header("Authorization", "Bearer $token")
            .post(bodyJson.toRequestBody("application/json; charset=utf-8".toMediaType()))
            .build()

        client.newCall(request).execute().use { resp ->
            val raw = resp.body?.string().orEmpty()
            if (!resp.isSuccessful) error("HTTP ${resp.code}")
            val entries = JSONObject(raw).optJSONArray("entries") ?: return@use emptyList()
            val folders = mutableListOf<DropboxFolder>()
            for (i in 0 until entries.length()) {
                val obj = entries.getJSONObject(i)
                if (obj.optString(".tag") == "folder") {
                    folders.add(
                        DropboxFolder(
                            name = obj.optString("name"),
                            pathLower = obj.optString("path_lower"),
                            pathDisplay = obj.optString("path_display")
                        )
                    )
                }
            }
            folders.sortedBy { it.name.lowercase() }
        }
    }

    private fun createFolder(token: String, path: String): Result<Unit> = runCatching {
        val bodyJson = JSONObject().apply {
            put("path", path)
            put("autorename", false)
        }.toString()

        val request = Request.Builder()
            .url("https://api.dropboxapi.com/2/files/create_folder_v2")
            .header("Authorization", "Bearer $token")
            .post(bodyJson.toRequestBody("application/json; charset=utf-8".toMediaType()))
            .build()

        client.newCall(request).execute().use { resp ->
            if (!resp.isSuccessful) error("HTTP ${resp.code}")
        }
    }

    private fun uploadFile(token: String, targetPath: String, file: File): Result<Unit> = runCatching {
        val apiArg = JSONObject().apply {
            put("path", targetPath)
            put("mode", "add")
            put("autorename", true)
            put("mute", false)
        }.toString()

        val request = Request.Builder()
            .url("https://content.dropboxapi.com/2/files/upload")
            .header("Authorization", "Bearer $token")
            .header("Dropbox-API-Arg", asciiSafeJson(apiArg))
            .post(file.asRequestBody("application/octet-stream".toMediaType()))
            .build()

        client.newCall(request).execute().use { resp ->
            if (!resp.isSuccessful) error("HTTP ${resp.code}")
        }
    }

    // Dropbox API requires non-ASCII characters in Dropbox-API-Arg header to be \uXXXX escaped
    private fun asciiSafeJson(json: String): String {
        val sb = StringBuilder(json.length)
        for (ch in json) {
            if (ch.code > 127) {
                sb.append(String.format("\\u%04x", ch.code))
            } else {
                sb.append(ch)
            }
        }
        return sb.toString()
    }
}
