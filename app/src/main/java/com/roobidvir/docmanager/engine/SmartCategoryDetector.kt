package com.roobidvir.docmanager.engine

import com.roobidvir.docmanager.data.SourceType

/**
 * Automatically suggests the most relevant document category ("מאמר", "צילום", "קבלה", "עבודה", "אישי")
 * before saving, while allowing the user to change it in one tap.
 */
object SmartCategoryDetector {

    private val RECEIPT_KEYWORDS = listOf(
        "קבלה", "חשבונית", "חשבונית מס", "מע\"מ", "מעמ", "סה\"כ לתשלום", "אישור תשלום",
        "עוסק מורשה", "תעודת משלוח", "אשראי", "שולם", "receipt", "invoice", "tax invoice",
        "order confirmation", "payment", "total paid", "₪"
    )

    private val WORK_KEYWORDS = listOf(
        "הצעת מחיר", "מכרז", "חוזה", "הסכם", "דו\"ח", "דוח", "פרוטוקול", "מצגת", "טופס התקנה",
        "מפרט טכני", "proposal", "contract", "tender", "report", "specification"
    )

    fun suggestCategory(
        sourceType: SourceType,
        title: String = "",
        bodyText: String = "",
        url: String = ""
    ): String {
        val combined = "$title $url ${bodyText.take(1200)}".lowercase()
        if (RECEIPT_KEYWORDS.any { combined.contains(it.lowercase()) }) {
            return "קבלה"
        }
        if (WORK_KEYWORDS.any { combined.contains(it.lowercase()) }) {
            return "עבודה"
        }
        return when (sourceType) {
            SourceType.PHOTO -> "צילום"
            SourceType.WEB, SourceType.QR -> "מאמר"
        }
    }
}
