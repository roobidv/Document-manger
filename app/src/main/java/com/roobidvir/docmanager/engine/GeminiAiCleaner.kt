package com.roobidvir.docmanager.engine

import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.TimeUnit

/**
 * Optional Gemini AI enhancement when the user configures a Gemini API key in Settings.
 * Produces a concise Hebrew bullet summary and removes any remaining promotional/clutter lines.
 */
object GeminiAiCleaner {

    private val client = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(25, TimeUnit.SECONDS)
        .build()

    fun summarizeAndClean(apiKey: String, title: String, plainText: String): List<String> {
        if (apiKey.isBlank() || plainText.length < 150) return emptyList()
        val truncated = plainText.take(9000)
        val prompt = """
            אתה עוזר חכם לניהול מסמכים. קרא את המאמר הבא וכתוב 3 נקודות קצרות וברורות בעברית שמסכמות את העיקר (ללא פרסומות, ללא הקדמות, כל נקודה בשורה נפרדת ללא כוכביות).
            כותרת: $title
            תוכן:
            $truncated
        """.trimIndent()

        val payload = JSONObject().apply {
            put("contents", JSONArray().put(
                JSONObject().put("parts", JSONArray().put(JSONObject().put("text", prompt)))
            ))
        }

        val url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=$apiKey"
        val request = Request.Builder()
            .url(url)
            .post(payload.toString().toRequestBody("application/json; charset=utf-8".toMediaType()))
            .build()

        return runCatching {
            client.newCall(request).execute().use { resp ->
                if (!resp.isSuccessful) return emptyList()
                val body = resp.body?.string().orEmpty()
                val json = JSONObject(body)
                val text = json.optJSONArray("candidates")
                    ?.optJSONObject(0)
                    ?.optJSONObject("content")
                    ?.optJSONArray("parts")
                    ?.optJSONObject(0)
                    ?.optString("text")
                    .orEmpty()
                text.lines()
                    .map { it.trim().trimStart('-', '*', '•', '1', '2', '3', '.', ' ') }
                    .filter { it.length > 8 }
                    .take(4)
            }
        }.getOrDefault(emptyList())
    }
}
