package com.roobidvir.docmanager.engine

import com.roobidvir.docmanager.data.CompactLevel
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SmartArticleExtractorTest {

    @Test
    fun blocksAdDomainsAndTracksCleanUrls() {
        assertTrue(AdBlocker.isBlockedUrl("https://cdn.taboola.com/libtrc/feed.js"))
        assertTrue(AdBlocker.isBlockedUrl("https://googleads.g.doubleclick.net/pagead/ads"))
        assertTrue(AdBlocker.isBlockedUrl("https://example.com/ads/banner.png"))
        assertFalse(AdBlocker.isBlockedUrl("https://www.ynet.co.il/articles/0,7340,L-12345,00.html"))
    }

    @Test
    fun extractsCleanHebrewArticleAndRemovesAdsLinksAndBlackBoxes() {
        val sampleHtml = """
            <!DOCTYPE html>
            <html lang="he" dir="rtl">
            <head>
                <title>מהפכת הבינה המלאכותית בניהול מסמכים | אתר חדשות</title>
                <meta property="og:description" content="איך מסדרים מאמרים בעמודי A4 נקיים ללא פרסומות" />
            </head>
            <body>
                <nav class="navbar"><ul><li><a href="/">בית</a></li><li><a href="/sport">ספורט</a></li></ul></nav>
                <div class="ad-banner">פרסומת ענקית כאן</div>
                <div style="background-color: #000000; width: 300px; height: 250px;"></div>
                <article class="article-body">
                    <h1>מהפכת הבינה המלאכותית בניהול מסמכים</h1>
                    <p>ניהול מסמכים חכם מאפשר לשמור כתבות ארוכות מהאינטרנט בתור קובץ PDF מסודר ונוח לקריאה בכל זמן, גם ללא חיבור לרשת.</p>
                    <p>המערכת מסירה אוטומטית <a href="https://example.com/promo">קישורים מיותרים</a> וכן פרסומות קופצות ומסגרות שחורות ריקות שפוגעות בחוויית הקריאה.</p>
                    <p><a href="https://example.com/more">קראו עוד</a></p>
                    <div class="taboola-widget">כתבות נוספות שאולי יעניינו אתכם</div>
                    <img src="https://cdn.doubleclick.net/ad.jpg" />
                    <img data-src="https://example.com/images/clean-diagram.jpg" alt="תרשים" />
                </article>
                <aside class="sidebar">הירשמו לניוזלטר</aside>
                <script>alert('tracker');</script>
            </body>
            </html>
        """.trimIndent()

        val extracted = SmartArticleExtractor.extractFromHtml(
            html = sampleHtml,
            baseUrl = "https://example.com/tech/ai-docs",
            stripLinks = true,
            includeImages = true
        )

        assertEquals("מהפכת הבינה המלאכותית בניהול מסמכים", extracted.title)
        assertTrue(extracted.isRtl)
        assertTrue(extracted.plainText.contains("ניהול מסמכים חכם"))
        assertTrue(extracted.plainText.contains("קישורים מיותרים"))
        assertFalse(extracted.cleanBodyHtml.contains("<a "))
        assertFalse(extracted.cleanBodyHtml.contains("פרסומת ענקית"))
        assertFalse(extracted.cleanBodyHtml.contains("taboola"))
        assertFalse(extracted.cleanBodyHtml.contains("doubleclick"))
        assertTrue(extracted.cleanBodyHtml.contains("https://example.com/images/clean-diagram.jpg"))
        assertTrue(extracted.stats.adsAndScriptsRemoved >= 3)
        assertTrue(extracted.stats.blackBoxesRemoved >= 1)

        val a4Html = SmartArticleExtractor.buildA4Html(extracted, compact = CompactLevel.COMPACT)
        assertTrue(a4Html.contains("dir=\"rtl\""))
        assertTrue(a4Html.contains("size: A4;"))
        assertTrue(a4Html.contains("נכתב על ידי רובי דביר"))
        assertTrue(a4Html.contains("roobid@gmail.com"))
    }

    @Test
    fun normalizesBareDomainsAndExtractsUrlFromSharedText() {
        assertEquals("https://www.globes.co.il", SmartArticleExtractor.normalizeUrl("www.globes.co.il"))
        assertEquals(
            "https://ynet.co.il/news/article/123",
            SmartArticleExtractor.normalizeUrl("תראה את הכתבה הזו: https://ynet.co.il/news/article/123.")
        )
    }

    @Test
    fun detectsSmartCategoriesForArticlePhotoAndReceipt() {
        assertEquals(
            "קבלה",
            SmartCategoryDetector.suggestCategory(
                com.roobidvir.docmanager.data.SourceType.WEB,
                title = "חשבונית מס קבלה #4421",
                bodyText = "סה\"כ לתשלום 249 ₪ כולל מע\"מ"
            )
        )
        assertEquals(
            "צילום",
            SmartCategoryDetector.suggestCategory(
                com.roobidvir.docmanager.data.SourceType.PHOTO,
                title = "סריקה_18-12-2026"
            )
        )
        assertEquals(
            "מאמר",
            SmartCategoryDetector.suggestCategory(
                com.roobidvir.docmanager.data.SourceType.WEB,
                title = "מדריך לניהול זמן חכם",
                bodyText = "איך לייעל את יום העבודה"
            )
        )
    }
}
