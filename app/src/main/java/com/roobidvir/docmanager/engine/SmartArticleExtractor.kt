package com.roobidvir.docmanager.engine

import com.roobidvir.docmanager.data.CompactLevel
import okhttp3.OkHttpClient
import okhttp3.Request
import org.jsoup.Jsoup
import org.jsoup.nodes.Document
import org.jsoup.nodes.Element
import org.jsoup.nodes.Node
import org.jsoup.nodes.TextNode
import java.net.URI
import java.nio.charset.Charset
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.TimeUnit

data class CleaningStats(
    val adsAndScriptsRemoved: Int,
    val linksCleaned: Int,
    val blackBoxesRemoved: Int,
    val wordCount: Int,
    val estimatedA4Pages: Int
)

data class ExtractedArticle(
    val title: String,
    val subtitle: String,
    val author: String,
    val sourceDomain: String,
    val sourceUrl: String,
    val isRtl: Boolean,
    val cleanBodyHtml: String,
    val plainText: String,
    val stats: CleaningStats,
    val aiSummaryBullets: List<String> = emptyList()
)

object SmartArticleExtractor {

    private val httpClient = OkHttpClient.Builder()
        .connectTimeout(20, TimeUnit.SECONDS)
        .readTimeout(25, TimeUnit.SECONDS)
        .followRedirects(true)
        .followSslRedirects(true)
        .build()

    fun normalizeUrl(raw: String): String {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) return ""
        val urlRegex = Regex("https?://\\S+", RegexOption.IGNORE_CASE)
        urlRegex.find(trimmed)?.let { return it.value.trimEnd('.', ',', ')', ']', '"', '\'') }
        return if (trimmed.startsWith("http://", true) || trimmed.startsWith("https://", true)) {
            trimmed
        } else {
            "https://$trimmed"
        }
    }

    fun fetchAndExtract(
        rawUrl: String,
        stripLinks: Boolean = true,
        includeImages: Boolean = true
    ): ExtractedArticle {
        val url = normalizeUrl(rawUrl)
        require(url.isNotBlank()) { "כתובת האתר ריקה" }

        val request = Request.Builder()
            .url(url)
            .header(
                "User-Agent",
                "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36"
            )
            .header("Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8")
            .header("Accept-Language", "he-IL,he;q=0.9,en-US;q=0.8,en;q=0.7")
            .build()

        httpClient.newCall(request).execute().use { response ->
            if (!response.isSuccessful) {
                throw IllegalStateException("שגיאה בטעינת הדף (קוד ${response.code})")
            }
            val finalUrl = response.request.url.toString()
            val bodyBytes = response.body?.bytes() ?: ByteArray(0)
            val contentType = response.header("Content-Type") ?: ""
            val html = decodeHtmlBytes(bodyBytes, contentType)
            return extractFromHtml(
                html = html,
                baseUrl = finalUrl,
                stripLinks = stripLinks,
                includeImages = includeImages
            )
        }
    }

    private fun decodeHtmlBytes(bytes: ByteArray, contentType: String): String {
        val headerCharset = Regex("charset=([a-zA-Z0-9_\\-]+)", RegexOption.IGNORE_CASE)
            .find(contentType)?.groupValues?.getOrNull(1)
        if (!headerCharset.isNullOrBlank()) {
            runCatching { return String(bytes, Charset.forName(headerCharset)) }
        }
        val asciiPeek = String(bytes, 0, minOf(bytes.size, 4096), Charsets.ISO_8859_1)
        val metaCharset = Regex("charset=[\"']?([a-zA-Z0-9_\\-]+)", RegexOption.IGNORE_CASE)
            .find(asciiPeek)?.groupValues?.getOrNull(1)
        if (!metaCharset.isNullOrBlank()) {
            runCatching { return String(bytes, Charset.forName(metaCharset)) }
        }
        return String(bytes, Charsets.UTF_8)
    }

    fun extractFromHtml(
        html: String,
        baseUrl: String,
        stripLinks: Boolean = true,
        includeImages: Boolean = true
    ): ExtractedArticle {
        val doc: Document = Jsoup.parse(html, baseUrl)
        var adsRemoved = 0
        var linksCleaned = 0
        var blackBoxesRemoved = 0

        val title = extractTitle(doc)
        val subtitle = doc.selectFirst("meta[property=og:description], meta[name=description]")
            ?.attr("content")?.trim().orEmpty()
        val author = doc.selectFirst("meta[name=author], meta[property=article:author], [rel=author], .author, .byline")
            ?.let { if (it.tagName() == "meta") it.attr("content") else it.text() }
            ?.trim()?.take(80).orEmpty()
        val sourceDomain = runCatching { URI(baseUrl).host?.removePrefix("www.") }.getOrNull().orEmpty()

        // 1. Strip scripts, styles, iframes, forms, navs, asides, footers, video/audio placeholders
        val hardRemoveTags = "script, style, noscript, iframe, frame, frameset, object, embed, " +
            "form, input, button, select, textarea, nav, aside, footer, svg, canvas, video, audio, source, track, template, dialog"
        val hardElements = doc.select(hardRemoveTags)
        adsRemoved += hardElements.size
        hardElements.remove()

        // 2. Strip ad/tracker/popup/cookie/related containers by class/id/role/aria
        val allElements = doc.body().allElements.toList()
        for (el in allElements) {
            if (el.parent() == null || el.tagName() == "body" || el.tagName() == "html") continue
            val classId = "${el.id()} ${el.className()} ${el.attr("role")} ${el.attr("data-testid")}"
            val style = el.attr("style").lowercase()

            // Remove hidden elements
            if (style.contains("display:none") || style.contains("display: none") ||
                style.contains("visibility:hidden") || style.contains("visibility: hidden") ||
                el.hasAttr("hidden") || el.attr("aria-hidden") == "true"
            ) {
                el.remove()
                adsRemoved++
                continue
            }

            // Remove black/dark placeholder boxes ("ריבועים שחורים")
            if (isDarkOrEmptyPlaceholder(el, style)) {
                el.remove()
                blackBoxesRemoved++
                continue
            }

            // Remove ad / popup / newsletter / sidebar / related-article containers
            if (AdBlocker.matchesAdSelector(classId) && el.text().length < 2200) {
                el.remove()
                adsRemoved++
                continue
            }
        }

        // 3. Pick the best main article container via Readability-style scoring
        val mainContainer = findBestContentContainer(doc)

        // 4. Clean images inside the chosen container
        val imgs = mainContainer.select("img").toList()
        for (img in imgs) {
            if (!includeImages) {
                img.remove()
                continue
            }
            val resolvedSrc = resolveImageSrc(img)
            if (resolvedSrc.isBlank() || AdBlocker.isBlockedUrl(resolvedSrc) || isTinyOrIconImage(img, resolvedSrc)) {
                img.remove()
                blackBoxesRemoved++
                continue
            }
            img.attr("src", resolvedSrc)
            img.removeAttr("srcset")
            img.removeAttr("style")
            img.removeAttr("width")
            img.removeAttr("height")
            img.removeAttr("loading")
        }

        // 5. Clean superfluous links & promotional paragraphs
        val anchors = mainContainer.select("a").toList()
        for (a in anchors) {
            val href = a.absUrl("href").ifBlank { a.attr("href") }
            val text = a.text().trim()
            if (AdBlocker.isBlockedUrl(href) || AdBlocker.isPromoBoilerplateText(text)) {
                a.remove()
                linksCleaned++
                continue
            }
            if (stripLinks) {
                if (text.isEmpty() && a.select("img").isEmpty()) {
                    a.remove()
                } else {
                    a.unwrap()
                }
                linksCleaned++
            }
        }

        // Remove boilerplate promotional paragraphs / empty blocks
        val blocks = mainContainer.select("p, div, li, span, section, figure").toList()
        for (block in blocks) {
            if (block.parent() == null) continue
            val text = block.text().trim()
            val hasMedia = block.select("img, table").isNotEmpty()
            if (!hasMedia && text.isEmpty()) {
                block.remove()
                continue
            }
            if (!hasMedia && block.children().size <= 1 && AdBlocker.isPromoBoilerplateText(text)) {
                block.remove()
                adsRemoved++
            }
        }

        // Strip inline dark background styles / fixed widths that break A4 layout
        for (el in mainContainer.allElements) {
            el.removeAttr("style")
            el.removeAttr("bgcolor")
            el.removeAttr("width")
            el.removeAttr("height")
            el.removeAttr("onclick")
            el.removeAttr("onload")
        }

        // Avoid duplicate H1 if it matches title
        mainContainer.selectFirst("h1")?.let { h1 ->
            if (h1.text().trim().equals(title.trim(), ignoreCase = true)) {
                h1.remove()
            }
        }

        val cleanBodyHtml = mainContainer.html().trim()
        val plainText = mainContainer.text().trim()
        val isRtl = detectRtl("$title $plainText")
        val wordCount = plainText.split(Regex("\\s+")).count { it.isNotBlank() }
        val estimatedPages = maxOf(1, (wordCount / 380) + 1)

        return ExtractedArticle(
            title = title.ifBlank { sourceDomain.ifBlank { "מסמך מהאינטרנט" } },
            subtitle = if (subtitle.equals(title, ignoreCase = true)) "" else subtitle,
            author = author,
            sourceDomain = sourceDomain,
            sourceUrl = baseUrl,
            isRtl = isRtl,
            cleanBodyHtml = cleanBodyHtml.ifBlank { "<p>${Jsoup.parse(plainText).text()}</p>" },
            plainText = plainText,
            stats = CleaningStats(
                adsAndScriptsRemoved = adsRemoved,
                linksCleaned = linksCleaned,
                blackBoxesRemoved = blackBoxesRemoved,
                wordCount = wordCount,
                estimatedA4Pages = estimatedPages
            )
        )
    }

    private fun extractTitle(doc: Document): String {
        val ogTitle = doc.selectFirst("meta[property=og:title]")?.attr("content")?.trim()
        val h1 = doc.selectFirst("article h1, main h1, h1")?.text()?.trim()
        val docTitle = doc.title().trim()
        val raw = when {
            !h1.isNullOrBlank() && h1.length in 6..160 -> h1
            !ogTitle.isNullOrBlank() && ogTitle.length in 6..160 -> ogTitle
            else -> docTitle
        }
        return raw.replace(Regex("\\s*[|\\-–—]\\s*[^|\\-–—]{2,35}$"), "").trim().ifBlank { raw }
    }

    private fun isDarkOrEmptyPlaceholder(el: Element, styleLower: String): Boolean {
        val textLen = el.text().trim().length
        val hasImg = el.select("img").isNotEmpty()
        val hasDarkBg = styleLower.contains("background:#000") ||
            styleLower.contains("background: #000") ||
            styleLower.contains("background-color:#000") ||
            styleLower.contains("background-color: #000") ||
            styleLower.contains("background-color: black") ||
            styleLower.contains("background: black") ||
            styleLower.contains("rgb(0, 0, 0)") ||
            styleLower.contains("rgb(0,0,0)")
        if (hasDarkBg && textLen < 40 && !hasImg) return true
        val bgAttr = el.attr("bgcolor").lowercase()
        if ((bgAttr == "#000000" || bgAttr == "#000" || bgAttr == "black") && textLen < 40 && !hasImg) {
            return true
        }
        return false
    }

    private fun findBestContentContainer(doc: Document): Element {
        val body = doc.body() ?: return doc
        val candidates = mutableListOf<Pair<Element, Double>>()

        val preferred = body.select("article, main, [role=main], .article-body, .article-content, .entry-content, .post-content, .story-body, #article-body")
        val pool = if (preferred.isNotEmpty()) preferred + body.select("section, div") else body.select("section, div")

        for (el in pool) {
            val text = el.text().trim()
            if (text.length < 120) continue
            val pCount = el.select("p").count { it.text().trim().length > 25 }
            val linkTextLen = el.select("a").sumOf { it.text().length }
            val linkDensity = linkTextLen.toDouble() / maxOf(1, text.length)
            if (linkDensity > 0.55) continue

            var score = text.length.toDouble() * (1.0 - linkDensity)
            score += pCount * 90.0
            when (el.tagName().lowercase()) {
                "article" -> score *= 1.45
                "main" -> score *= 1.30
            }
            val classId = "${el.id()} ${el.className()}".lowercase()
            if (classId.contains("article") || classId.contains("content") || classId.contains("post") || classId.contains("story")) {
                score *= 1.25
            }
            candidates.add(el to score)
        }

        val best = candidates.maxByOrNull { it.second }?.first ?: body
        return best.clone()
    }

    private fun resolveImageSrc(img: Element): String {
        val candidates = listOf(
            img.absUrl("data-src"),
            img.absUrl("data-lazy-src"),
            img.absUrl("data-original"),
            img.absUrl("src"),
            img.attr("data-src"),
            img.attr("src")
        )
        for (c in candidates) {
            val trimmed = c.trim()
            if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
                return trimmed
            }
        }
        val srcset = img.attr("srcset").trim()
        if (srcset.isNotBlank()) {
            val first = srcset.split(",").lastOrNull()?.trim()?.split(" ")?.firstOrNull().orEmpty()
            if (first.startsWith("http://") || first.startsWith("https://")) return first
        }
        return ""
    }

    private fun isTinyOrIconImage(img: Element, src: String): Boolean {
        val lower = src.lowercase()
        if (lower.contains("logo") || lower.contains("icon") || lower.contains("avatar") ||
            lower.contains("sprite") || lower.contains("pixel") || lower.contains("badge") ||
            lower.endsWith(".svg")
        ) {
            return true
        }
        val w = img.attr("width").filter { it.isDigit() }.toIntOrNull()
        val h = img.attr("height").filter { it.isDigit() }.toIntOrNull()
        if ((w != null && w in 1..48) || (h != null && h in 1..48)) return true
        return false
    }

    fun detectRtl(text: String): Boolean {
        var rtlCount = 0
        var letterCount = 0
        for (ch in text) {
            if (ch.isLetter()) {
                letterCount++
                val code = ch.code
                if (code in 0x0590..0x05FF || code in 0x0600..0x06FF) {
                    rtlCount++
                }
            }
        }
        if (letterCount == 0) return true
        return (rtlCount.toDouble() / letterCount) >= 0.15
    }

    fun buildA4Html(
        article: ExtractedArticle,
        customTitle: String = article.title,
        compact: CompactLevel = CompactLevel.COMPACT,
        includeCopyright: Boolean = true
    ): String {
        val dir = if (article.isRtl) "rtl" else "ltr"
        val align = if (article.isRtl) "right" else "left"
        val dateStr = SimpleDateFormat("dd/MM/yyyy HH:mm", Locale.getDefault()).format(Date())

        val summaryBlock = if (article.aiSummaryBullets.isNotEmpty()) {
            val items = article.aiSummaryBullets.joinToString("") { "<li>${escapeHtml(it)}</li>" }
            """
            <div class="ai-summary">
                <div class="ai-summary-title">סיכום חכם (AI)</div>
                <ul>$items</ul>
            </div>
            """.trimIndent()
        } else ""

        val metaParts = buildList {
            if (article.sourceDomain.isNotBlank()) add("מקור: ${escapeHtml(article.sourceDomain)}")
            if (article.author.isNotBlank()) add("מאת: ${escapeHtml(article.author)}")
            add("תאריך שמירה: $dateStr")
        }.joinToString(" &nbsp;•&nbsp; ")

        val copyrightHeader = if (includeCopyright) {
            """<div class="copyright-bar">נכתב על ידי רובי דביר &nbsp;•&nbsp; roobid@gmail.com</div>"""
        } else ""

        return """
            <!DOCTYPE html>
            <html lang="${if (article.isRtl) "he" else "en"}" dir="$dir">
            <head>
                <meta charset="UTF-8" />
                <meta name="viewport" content="width=device-width, initial-scale=1.0" />
                <style>
                    @page {
                        size: A4;
                        margin: ${compact.marginMm}mm;
                    }
                    * {
                        box-sizing: border-box;
                    }
                    body {
                        font-family: 'Heebo', 'Rubik', 'Arial', 'Roboto', sans-serif;
                        font-size: ${compact.fontSizePt}pt;
                        line-height: ${compact.lineHeight};
                        color: #111827;
                        background: #FFFFFF;
                        margin: 0;
                        padding: 12px 14px;
                        direction: $dir;
                        text-align: $align;
                        word-wrap: break-word;
                    }
                    .copyright-bar {
                        font-size: 9pt;
                        color: #FFE033;
                        background: #1B3A6B;
                        border: 1px solid #102547;
                        border-radius: 6px;
                        padding: 6px 10px;
                        margin-bottom: 10px;
                        text-align: center;
                        font-weight: 700;
                    }
                    .doc-header {
                        border-bottom: 2px solid #1B3A6B;
                        padding-bottom: 8px;
                        margin-bottom: 12px;
                    }
                    .doc-title {
                        font-size: ${compact.fontSizePt + 5.5f}pt;
                        font-weight: 800;
                        color: #102547;
                        margin: 0 0 6px 0;
                        line-height: 1.25;
                    }
                    .doc-subtitle {
                        font-size: ${compact.fontSizePt + 0.5f}pt;
                        color: #374151;
                        margin: 0 0 6px 0;
                        line-height: 1.35;
                    }
                    .doc-meta {
                        font-size: 8.5pt;
                        color: #6B7280;
                    }
                    .ai-summary {
                        background: #F0FDFA;
                        border: 1px solid #99F6E4;
                        border-${if (article.isRtl) "right" else "left"}: 4px solid #0D9488;
                        border-radius: 6px;
                        padding: 8px 12px;
                        margin: 0 0 12px 0;
                        page-break-inside: avoid;
                    }
                    .ai-summary-title {
                        font-weight: 700;
                        color: #0F766E;
                        margin-bottom: 4px;
                    }
                    .ai-summary ul {
                        margin: 0;
                        padding-${if (article.isRtl) "right" else "left"}: 18px;
                    }
                    .article-body p {
                        margin: 0 0 7px 0;
                    }
                    .article-body h1, .article-body h2, .article-body h3, .article-body h4 {
                        color: #1B3A6B;
                        margin: 12px 0 5px 0;
                        page-break-after: avoid;
                        break-after: avoid;
                    }
                    .article-body img {
                        display: block;
                        max-width: 100%;
                        max-height: ${compact.maxImgHeightPx}px;
                        width: auto;
                        height: auto;
                        margin: 8px auto;
                        border-radius: 6px;
                        page-break-inside: avoid;
                        break-inside: avoid;
                    }
                    .article-body table {
                        width: 100%;
                        border-collapse: collapse;
                        margin: 8px 0;
                        font-size: ${compact.fontSizePt - 1f}pt;
                        page-break-inside: avoid;
                    }
                    .article-body th, .article-body td {
                        border: 1px solid #D1D5DB;
                        padding: 5px 7px;
                    }
                    .article-body th {
                        background: #F3F4F6;
                        font-weight: 700;
                    }
                    .article-body blockquote {
                        margin: 8px 0;
                        padding: 6px 12px;
                        background: #F9FAFB;
                        border-${if (article.isRtl) "right" else "left"}: 3px solid #1B3A6B;
                        color: #374151;
                    }
                    .article-body a {
                        color: #1B3A6B;
                        text-decoration: none;
                    }
                    .doc-footer {
                        margin-top: 16px;
                        padding-top: 8px;
                        border-top: 1px solid #E5E7EB;
                        font-size: 8pt;
                        color: #6B7280;
                        text-align: center;
                    }
                </style>
            </head>
            <body>
                $copyrightHeader
                <div class="doc-header">
                    <h1 class="doc-title">${escapeHtml(customTitle)}</h1>
                    ${if (article.subtitle.isNotBlank()) "<div class=\"doc-subtitle\">${escapeHtml(article.subtitle)}</div>" else ""}
                    <div class="doc-meta">$metaParts</div>
                </div>
                $summaryBlock
                <div class="article-body">
                    ${article.cleanBodyHtml}
                </div>
                <div class="doc-footer">
                    נשמר באמצעות אפליקציית ניהול מסמכים • נכתב על ידי רובי דביר (roobid@gmail.com)
                </div>
            </body>
            </html>
        """.trimIndent()
    }

    private fun escapeHtml(s: String): String = s
        .replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace("\"", "&quot;")
}
