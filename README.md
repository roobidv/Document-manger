# ניהול מסמכים (Document Manager)

**נכתב על ידי רובי דביר • `roobid@gmail.com`**

מערכת חכמה, קלה וידידותית לניהול ושמירת מסמכים ב-PDF נקי ומאורגן בעמודי A4 — ללא פרסומות, ללא ריבועים שחורים וללא קישורים מיותרים.

הפרויקט כולל שני מוצרים משלימים באותו מאגר:
1. **אפליקציית Android (`v1.3.0`)** — קלט מאתר אינטרנט, צילום דף וסריקת QR, ניקוי פרסומות, קטלוג חכם, שמירה ל-`Download`, פתיחה מיידית, תיוק ל-Dropbox, שיתוף בוואטסאפ ומדריך מובנה.
2. **תוסף דפדפן ל-Google Chrome ו-Brave (`v1.2.0`)** — שמירת כל דף אינטרנט בדפדפן למסמך PDF נקי מפרסומות בעימוד A4 בלחיצה אחת, כולל כפתור **"סלק מסומן"**, כפתור **"חותמת"** (עיצוב והצבת חותמות עד 4 שורות, צבע נפרד לכל שורה, פלטת צבעים מלאה ותמונה מקובץ), שורת מקור בתחתית עם קישור חי ופח אשפה להסתרה, ו-`Ctrl+Z` לביטול כל פעולה אחרונה. בשמירה, כותרת הכתבה מוצעת כשם הקובץ.

---

## קישורים ציבוריים

- **דף ההורדה הציבורי (APK + מדריך התקנה מאויר + תוסף Chrome/Brave):**  
  https://roobidv.github.io/Document-manger/
- **הורדה ישירה של אפליקציית האנדרואיד (APK v1.3):**  
  https://roobidv.github.io/Document-manger/NihulMismachim_v1.3.apk
- **הורדה ישירה של תוסף Chrome / Brave (ZIP v1.2):**  
  https://roobidv.github.io/Document-manger/NihulMismachim_Chrome_Brave_Extension_v1.2.zip

---

## חלק 1: אפליקציית האנדרואיד (`app/`)

### יכולות עיקריות
- **3 דרכי קלט:**
  - **קישור לאתר אינטרנט** — הדבקה ידנית או שיתוף ישיר מתוך Chrome / WhatsApp (`ACTION_SEND`).
  - **צילום דף (סורק מסמכים)** — צילום רב-עמודי מהמצלמה או מהגלריה, תיקון כיוון EXIF, שיפור חדות/שחור-לבן, חיתוך שוליים כהים וצמצום ל-A4 (כולל מצב **2 דפים בעמוד A4 אחד**).
  - **סריקת ברקוד / QR** — סריקת קודי QR של אתרים באמצעות CameraX + ML Kit Barcode Scanning (כולל פנס) והעברה ישירה לניקוי והמרה ל-PDF.
- **מנוע ניקוי חכם וחסימת פרסומות:**
  - חסימת דומיינים של פרסומות ומעקב (`AdBlocker.kt`: DoubleClick, Google Ads, Taboola, Outbrain, MGID ועוד).
  - הסרת סקריפטים, חלונות קופצים, באנרי עוגיות, ריבועים שחורים (נגני וידאו חסומים), תפריטים וקישורים מיותרים (`SmartArticleExtractor.kt` עם Jsoup).
  - 3 רמות צפיפות A4 (`צפוף`, `מאוזן`, `מרווח`) ותמיכה אופציונלית ב-**Gemini 2.0 Flash** (`GeminiAiCleaner.kt`) להוספת סיכום חכם בראש המאמר.
- **קטלוג חכם לפני שמירה (`SmartCategoryDetector.kt`):**
  - זיהוי אוטומטי לפי מקור ומילות מפתח: `מאמר`, `צילום`, `קבלה`, `עבודה`, `אישי`, `כללי`.
  - שורת תגיות לבחירה בלחיצה אחת לפני השמירה, ושינוי תגית גם לאחר השמירה מתוך רשימת המסמכים.
- **שמירה ופתיחה מיידית:**
  - שמירה ישירה לתיקיית `Download` הציבורית בטלפון (`DownloadPdfSaver.kt` דרך MediaStore Downloads).
  - צופה PDF מובנה (`PdfViewerActivity.kt`) + פתיחה באפליקציה חיצונית.
- **תיוק ב-Dropbox (`DropboxManager.kt`):**
  - פתיחה ישירה של אפליקציית Dropbox בטלפון לבחירת תיקייה, או דפדוף/יצירת תיקיות והעלאה ישירה באמצעות Dropbox API v2 (אופציונלי בהגדרות).
- **שיתוף ומדריך מובנה:**
  - כפתור **"מדריך"** בראש האפליקציה (`ReadmeActivity.kt` + `assets/readme.html`) כולל הסבר לכל כפתור ודוגמה חזותית של דף HTML לפני ואחרי הניקוי.
  - כפתור **"שתף אפליקציה"** בהגדרות (`SettingsActivity.kt`) — מעתיק את הקישור הציבורי ללוח ופותח ישירות את WhatsApp.
- **כותרת זכויות יוצרים קבועה:**
  - מופיעה בצהוב בולט (`#FFE033`) בכל מסכי האפליקציה ובסרגל העליון של כל PDF שנוצר: `נכתב על ידי רובי דביר • roobid@gmail.com`.

### מפרט טכני (Android)
| רכיב | פרטים |
|---|---|
| שפה | Kotlin + Java (`PdfPrintHelper`) |
| Android Gradle Plugin / Gradle | AGP 8.5.2 / Gradle 8.7 |
| SDK | `compileSdk = 34`, `targetSdk = 34`, `minSdk = 26` (Android 8.0+) |
| Package ID | `com.roobidvir.docmanager` |
| גרסה נוכחית | `versionCode = 4`, `versionName = "1.3.0"` |
| ספריות מרכזיות | AndroidX, Material 3, ViewBinding, OkHttp, Jsoup, CameraX, ML Kit Barcode Scanning |

### בנייה מקומית (Android)
```bash
ANDROID_HOME=/path/to/android-sdk gradle testDebugUnitTest assembleRelease --no-daemon
```
> **אבטחה:** מפתח החתימה (`keystore/roobi_docmanager.jks`) מוחרג מהמאגר הציבורי באמצעות `.gitignore` ונשמר בגיבוי הפרטי בלבד.

---

## חלק 2: תוסף הדפדפן ל-Google Chrome ו-Brave (`chrome-brave-extension/`)

תוסף Manifest V3 קל ומהיר (ללא תלות בשרתים חיצוניים) הממוקד אך ורק ביכולת של **ניקוי דף אינטרנט ושמירה ל-PDF מאורגן ב-A4 ללא פרסומות**.

### איך זה עובד?
1. לחיצה על סמל התוסף בסרגל הדפדפן פותחת חלונית בעברית (`popup.html`) עם בחירת צפיפות (`צפוף` / `מאוזן` / `מרווח`) ואפשרויות ניקוי (סילוק קישורים מיותרים, שמירת תמונות נקיות, כותרת זכויות יוצרים).
2. `cleaner.js` פועל על עותק של הדף הפתוח (עובד גם באתרים הדורשים התחברות!), מסיר פרסומות, Taboola/Outbrain, חלונות עוגיות, ריבועים שחורים וקישורים מסיחים, ומחלץ את תוכן המאמר המרכזי.
3. נפתחת לשונית תצוגה מקדימה נקייה (`preview.html`) בעימוד `@page { size: A4; }` עם כותרת זכויות היוצרים, כפתור **"חותמת"** (יצירה, שמירה והצבה של חותמות מעוצבות עד 4 שורות בכל מקום בדף), כפתור **"סלק מסומן"** (סימון טקסט או לחיצה על תמונה/חותמת לסילוק ועיצוב מחדש + טולטיפ `Ctrl+Z`), שורת מקור בתחתית הדף עם קישור חי וצללית פח אשפה להסתרה לפני השמירה, וכפתור **"שמור כ-PDF"** שמציע את כותרת הכתבה כשם הקובץ.

### התקנה ב-Google Chrome וב-Brave
1. הורד וחלץ את הקובץ `NihulMismachim_Chrome_Brave_Extension_v1.2.zip` לתיקייה במחשב (או השתמש בתיקייה `chrome-brave-extension/` מהמאגר).
2. פתח בדפדפן:
   - ב-**Google Chrome**: `chrome://extensions`
   - ב-**Brave**: `brave://extensions`
3. הפעל **מצב פיתוח (Developer mode)** בפינה העליונה.
4. לחץ **טען פריט לא ארוז (Load unpacked)** ובחר את התיקייה שחילצת.
5. הצמד את סמל התוסף לסרגל הדפדפן — ובלחיצה בכל אתר תקבל PDF נקי ומאורגן ב-A4.

---

## מבנה המאגר

```text
Document-manger/
├── README.md                                       # תיעוד מלא של הפרויקט
├── index.html                                      # דף הורדה ציבורי (GitHub Pages) עם חלון אבטחה מאויר
├── NihulMismachim_v1.3.apk                         # קובץ התקנה חתום לאנדרואיד (v1.3.0)
├── NihulMismachim_Chrome_Brave_Extension_v1.2.zip  # חבילת התוסף ל-Chrome ול-Brave
├── chrome-brave-extension/                         # קוד המקור של תוסף הדפדפן (Manifest V3)
│   ├── manifest.json
│   ├── popup.html / popup.js
│   ├── cleaner.js
│   ├── preview.html / preview.js
│   └── icons/ (icon16.png, icon48.png, icon128.png)
├── app/                                            # קוד המקור של אפליקציית האנדרואיד (Kotlin)
│   ├── build.gradle.kts
│   └── src/
│       ├── main/
│       │   ├── AndroidManifest.xml
│       │   ├── assets/readme.html                  # מדריך מובנה + דוגמת HTML לפני/אחרי
│       │   ├── java/com/roobidvir/docmanager/
│       │   │   ├── MainActivity.kt
│       │   │   ├── ArticlePreviewActivity.kt
│       │   │   ├── PhotoScannerActivity.kt
│       │   │   ├── QrScannerActivity.kt
│       │   │   ├── PdfViewerActivity.kt
│       │   │   ├── SettingsActivity.kt
│       │   │   ├── ReadmeActivity.kt
│       │   │   ├── SavedDocumentsAdapter.kt
│       │   │   ├── data/ (SavedDocument, DocumentStore, AppPreferences)
│       │   │   ├── engine/ (AdBlocker, SmartArticleExtractor, SmartCategoryDetector, GeminiAiCleaner)
│       │   │   ├── pdf/ (DocumentImageEnhancer, DownloadPdfSaver)
│       │   │   └── dropbox/ (DropboxManager)
│       │   └── res/ (layouts, drawables, values, xml)
│       └── test/
│           └── java/com/roobidvir/docmanager/engine/SmartArticleExtractorTest.kt
├── build.gradle.kts
├── settings.gradle.kts
└── gradle.properties
```

---

## היסטוריית גרסאות

- **v1.0.0 (Android):** גרסה ראשונה — קישור אתר, צילום דף, סריקת QR, ניקוי פרסומות, עימוד A4, שמירה ל-Download, פתיחה מיידית ו-Dropbox.
- **v1.1.0 (Android):** התאמת פונטים אוטומטית והרחבת כפתורים למניעת חיתוך טקסט, הדגשת זכויות יוצרים בצהוב (`#FFE033`), קטלוג חכם לפני ואחרי שמירה, ודף הורדה ציבורי עם מדריך התקנה מאויר.
- **v1.2.0 (Android):** שינוי כפתור ראשי ל-"סדר וצור PDF" והוספת כפתור "שתף אפליקציה" בהגדרות (העתקה ללוח + פתיחת WhatsApp).
- **v1.3.0 (Android):** הוספת כפתור ומסך "מדריך" (README) מובנה באפליקציה עם הסבר לכל כפתור ודוגמה חזותית של דף HTML לפני ואחרי הניקוי.
- **Extension v1.0.0 (Chrome & Brave):** תוסף דפדפן Manifest V3 לשמירת דפי אינטרנט כ-PDF נקי מפרסומות בעימוד A4 + תיעוד מלא של הפרויקט.
- **Extension v1.1.0 (Chrome & Brave):** הוספת כפתור **"סלק מסומן"** בתצוגה המקדימה (בין "מרווח" ל-"שמור כ-PDF") לסילוק טקסט, תמונות או רכיבים מיותרים ועיצוב מחדש של עמוד ה-A4 לפני השמירה ל-PDF (כולל ביטול ב-`Ctrl+Z`).
- **Extension v1.2.0 (Chrome & Brave):** הוספת כפתור **"חותמת"** (עד 4 שורות עם אפשרויות עיצוב, שמירת מספר חותמות והצבה/גרירה בכל מקום בדף), שורת מקור בתחתית הדף עם קישור חי וצללית פח אשפה להסתרה לפני השמירה, ו-`Ctrl+Z` אוניברסלי (כולל מקלדת עברית) + טולטיפ במחיקה. כפתור **"חיפוש"**: מחפש מילה או ביטוי בדף (אפשר "מילה שלמה"), מסמן את כל המופעים, ומחיל על המופע הנוכחי או על כל המופעים הדגשה, מרקר או החלפת טקסט (למשל "דלהי" ← "ניו דלהי"); Ctrl+Z מבטל. כפתור **"ערוך טקסט"**: מצב עריכה שבו מסמנים טקסט בדף ומקלידים במקומו או מוסיפים טקסט חדש ("סיים עריכה" לחזרה; Ctrl+Z מבטל). עיצוב טקסט מסומן לפני השמירה: **B** (מודגש/רגיל) ו-4 צבעי מרקר (צהוב, ירוק, ורוד, תכלת) + "ללא" להסרת מרקר; Ctrl+Z מבטל. בשמירה ל-PDF כותרת הכתבה מוצעת כברירת מחדל לשם הקובץ (ניתן לשנות). בחותמת: העלאת תמונה מקובץ עם טקסט מתחתיה או עליה, פלטת צבעים מורחבת + בורר צבע חופשי, וצבע, הדגשה (B) וגודל גופן (A−/A+) נפרדים לכל אחת מ-4 השורות, עם בחירה על מה הצבע חל (הכול / מסגרת / שורה).
