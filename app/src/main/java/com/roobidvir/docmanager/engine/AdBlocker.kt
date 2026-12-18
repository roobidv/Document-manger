package com.roobidvir.docmanager.engine

import java.net.URI

/**
 * On-device Ad-Blocking DNS + Cosmetic Filter list.
 * Blocks ad networks, trackers, Taboola/Outbrain widgets, popups, cookie banners,
 * and black/empty ad placeholder boxes before rendering to A4 PDF.
 */
object AdBlocker {

    private val BLOCKED_DOMAINS = setOf(
        "doubleclick.net",
        "googlesyndication.com",
        "googleadservices.com",
        "googletagmanager.com",
        "google-analytics.com",
        "adservice.google.com",
        "pagead2.googlesyndication.com",
        "taboola.com",
        "outbrain.com",
        "criteo.com",
        "criteo.net",
        "adnxs.com",
        "rubiconproject.com",
        "pubmatic.com",
        "openx.net",
        "casalemedia.com",
        "amazon-adsystem.com",
        "moatads.com",
        "scorecardresearch.com",
        "quantserve.com",
        "adsafeprotected.com",
        "serving-sys.com",
        "zedo.com",
        "adform.net",
        "bidswitch.net",
        "sharethrough.com",
        "triplelift.com",
        "smartadserver.com",
        "yieldmo.com",
        "teads.tv",
        "mgid.com",
        "revcontent.com",
        "zemanta.com",
        "spot.im",
        "openweb.com",
        "facebook.net",
        "connect.facebook.net",
        "pixel.facebook.com",
        "analytics.twitter.com",
        "ads-twitter.com",
        "bat.bing.com",
        "hotjar.com",
        "clarity.ms",
        "fullstory.com",
        "segment.io",
        "mixpanel.com",
        "amplitude.com",
        "chartbeat.com",
        "newrelic.com",
        "sentry.io",
        "onesignal.com",
        "pushwoosh.com",
        "totalmedia.co.il",
        "total-media.co.il",
        "adskeeper.co.uk",
        "walla.co.il/ads",
        "ynet.co.il/ads"
    )

    val AD_CLASS_ID_REGEX = Regex(
        pattern = "(^|[-_\\s])(" +
            "ad|ads|adv|advert|advertisement|adunit|adslot|ad-container|ad-wrapper|ad-box|ad-banner|" +
            "banner|promo|promoted|sponsored|sponsor|dfp|gpt|google-ad|adsense|taboola|outbrain|" +
            "recommended|related-articles|related-posts|more-articles|read-more|also-read|teads|" +
            "newsletter|subscribe|subscription|paywall|cookie|consent|gdpr|popup|modal|overlay|" +
            "sidebar|side-bar|widget|social|share|sharing|comments|comment-section|disqus|talkback|" +
            "breadcrumb|breadcrumbs|menu|navbar|nav-bar|header-nav|footer|site-footer|top-bar|" +
            "ticker|breaking-bar|floating|sticky-bar|sticky-ad|player-placeholder|video-placeholder|" +
            "commercial|marketing|affiliate|partner-content|native-ad|outstream" +
            ")($|[-_\\s0-9])",
        option = RegexOption.IGNORE_CASE
    )

    val PROMO_PHRASES_HE_EN = listOf(
        "קראו עוד",
        "לכתבה המלאה",
        "לחצו כאן",
        "הצטרפו לערוץ הטלגרם",
        "הצטרפו לקבוצת הוואטסאפ",
        "עקבו אחרינו",
        "תוכן שיווקי",
        "תוכן מקודם",
        "בשיתוף",
        "הכתבה בשיתוף",
        "פרסומת",
        "מודעה",
        "הירשמו לניוזלטר",
        "אהבתם את הכתבה",
        "שתפו את הכתבה",
        "תגובות לכתבה",
        "אולי יעניין אתכם גם",
        "כתבות נוספות",
        "עוד בנושא",
        "Sponsored Content",
        "Advertisement",
        "Sign up for our newsletter",
        "Subscribe now",
        "Follow us on",
        "Share this article",
        "Related Articles",
        "Recommended for you",
        "Accept all cookies",
        "We use cookies"
    )

    fun isBlockedUrl(url: String?): Boolean {
        if (url.isNullOrBlank()) return false
        val lower = url.lowercase()
        if (lower.startsWith("javascript:") || lower.startsWith("data:image/gif;base64,R0lGOD")) {
            return true
        }
        val host = runCatching { URI(url).host?.lowercase() }.getOrNull() ?: return false
        if (BLOCKED_DOMAINS.any { blocked -> host == blocked || host.endsWith(".$blocked") }) {
            return true
        }
        val path = runCatching { URI(url).path?.lowercase() }.getOrNull().orEmpty()
        if (path.contains("/ads/") || path.contains("/adserver") || path.contains("/doubleclick") ||
            path.contains("pixel.gif") || path.contains("spacer.gif") || path.contains("1x1")
        ) {
            return true
        }
        return false
    }

    fun matchesAdSelector(classOrId: String?): Boolean {
        if (classOrId.isNullOrBlank()) return false
        return AD_CLASS_ID_REGEX.containsMatchIn(classOrId)
    }

    fun isPromoBoilerplateText(text: String): Boolean {
        val trimmed = text.trim()
        if (trimmed.isEmpty()) return true
        if (trimmed.length <= 90) {
            return PROMO_PHRASES_HE_EN.any { phrase ->
                trimmed.contains(phrase, ignoreCase = true)
            }
        }
        return false
    }
}
