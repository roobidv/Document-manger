package com.roobidvir.docmanager.pdf

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.pdf.PdfDocument
import android.net.Uri
import androidx.exifinterface.media.ExifInterface
import java.io.File
import java.io.FileOutputStream

enum class ScanFilterMode(val labelHe: String) {
    SMART_DOC("מסמך חכם (מומלץ)"),
    BLACK_WHITE("שחור-לבן חד"),
    ORIGINAL("צבע מקורי")
}

object DocumentImageEnhancer {

    // A4 at 150 DPI (sharp, fast, compact PDF file size)
    private const val A4_WIDTH = 1240
    private const val A4_HEIGHT = 1754
    private const val MARGIN = 52f
    private const val HEADER_HEIGHT = 38f

    fun loadAndEnhanceBitmap(
        context: Context,
        uri: Uri,
        mode: ScanFilterMode
    ): Bitmap? {
        val raw = decodeSampledBitmap(context, uri, 1800, 2400) ?: return null
        val upright = applyExifRotation(context, uri, raw)
        val trimmed = trimDarkBorders(upright)
        if (trimmed !== upright && upright !== raw) upright.recycle()
        val enhanced = when (mode) {
            ScanFilterMode.ORIGINAL -> trimmed
            ScanFilterMode.SMART_DOC -> enhanceSmartDocument(trimmed)
            ScanFilterMode.BLACK_WHITE -> enhanceBlackAndWhite(trimmed)
        }
        if (enhanced !== trimmed) trimmed.recycle()
        if (raw !== upright && raw !== trimmed && raw !== enhanced) raw.recycle()
        return enhanced
    }

    fun generateA4PdfFromImages(
        context: Context,
        imageUris: List<Uri>,
        mode: ScanFilterMode,
        twoPagesPerSheet: Boolean,
        includeCopyright: Boolean,
        outputFile: File
    ): File {
        val document = PdfDocument()
        val headerBgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#1B3A6B")
        }
        val headerPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#FFE033")
            textSize = 21f
            isFakeBoldText = true
            textAlign = Paint.Align.CENTER
        }
        val bgPaint = Paint().apply { color = Color.WHITE }

        try {
            if (!twoPagesPerSheet) {
                imageUris.forEachIndexed { index, uri ->
                    val bmp = loadAndEnhanceBitmap(context, uri, mode) ?: return@forEachIndexed
                    val pageInfo = PdfDocument.PageInfo.Builder(A4_WIDTH, A4_HEIGHT, index + 1).create()
                    val page = document.startPage(pageInfo)
                    val canvas = page.canvas
                    canvas.drawRect(0f, 0f, A4_WIDTH.toFloat(), A4_HEIGHT.toFloat(), bgPaint)

                    val topOffset = if (includeCopyright) {
                        canvas.drawRoundRect(
                            RectF(MARGIN, MARGIN - 12f, A4_WIDTH - MARGIN, MARGIN + 26f),
                            8f, 8f, headerBgPaint
                        )
                        canvas.drawText(
                            "נכתב על ידי רובי דביר  •  roobid@gmail.com",
                            A4_WIDTH / 2f,
                            MARGIN + 14f,
                            headerPaint
                        )
                        MARGIN + HEADER_HEIGHT
                    } else MARGIN

                    val availW = A4_WIDTH - 2 * MARGIN
                    val availH = A4_HEIGHT - topOffset - MARGIN
                    drawBitmapFitCentered(canvas, bmp, MARGIN, topOffset, availW, availH)
                    bmp.recycle()
                    document.finishPage(page)
                }
            } else {
                // Compact 2-up packing: 2 scanned pages neatly arranged per A4 sheet
                val chunks = imageUris.chunked(2)
                chunks.forEachIndexed { pageIdx, pair ->
                    val pageInfo = PdfDocument.PageInfo.Builder(A4_WIDTH, A4_HEIGHT, pageIdx + 1).create()
                    val page = document.startPage(pageInfo)
                    val canvas = page.canvas
                    canvas.drawRect(0f, 0f, A4_WIDTH.toFloat(), A4_HEIGHT.toFloat(), bgPaint)

                    val topOffset = if (includeCopyright) {
                        canvas.drawRoundRect(
                            RectF(MARGIN, MARGIN - 12f, A4_WIDTH - MARGIN, MARGIN + 26f),
                            8f, 8f, headerBgPaint
                        )
                        canvas.drawText(
                            "נכתב על ידי רובי דביר  •  roobid@gmail.com",
                            A4_WIDTH / 2f,
                            MARGIN + 14f,
                            headerPaint
                        )
                        MARGIN + HEADER_HEIGHT
                    } else MARGIN

                    val gap = 28f
                    val availW = A4_WIDTH - 2 * MARGIN
                    val slotH = (A4_HEIGHT - topOffset - MARGIN - gap) / 2f

                    for ((slotIdx, uri) in pair.withIndex()) {
                        val bmp = loadAndEnhanceBitmap(context, uri, mode) ?: continue
                        val slotTop = topOffset + slotIdx * (slotH + gap)
                        drawBitmapFitCentered(canvas, bmp, MARGIN, slotTop, availW, slotH)
                        bmp.recycle()
                    }
                    document.finishPage(page)
                }
            }

            outputFile.parentFile?.mkdirs()
            FileOutputStream(outputFile).use { out ->
                document.writeTo(out)
            }
        } finally {
            document.close()
        }
        return outputFile
    }

    private fun drawBitmapFitCentered(
        canvas: Canvas,
        bmp: Bitmap,
        left: Float,
        top: Float,
        availW: Float,
        availH: Float
    ) {
        val scale = minOf(availW / bmp.width.toFloat(), availH / bmp.height.toFloat())
        val drawW = bmp.width * scale
        val drawH = bmp.height * scale
        val dx = left + (availW - drawW) / 2f
        val dy = top + (availH - drawH) / 2f
        val dest = RectF(dx, dy, dx + drawW, dy + drawH)
        canvas.drawBitmap(bmp, null, dest, Paint(Paint.FILTER_BITMAP_FLAG))
    }

    private fun decodeSampledBitmap(context: Context, uri: Uri, reqW: Int, reqH: Int): Bitmap? {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        context.contentResolver.openInputStream(uri)?.use {
            BitmapFactory.decodeStream(it, null, bounds)
        }
        var inSampleSize = 1
        while ((bounds.outHeight / inSampleSize) > reqH || (bounds.outWidth / inSampleSize) > reqW) {
            inSampleSize *= 2
        }
        val opts = BitmapFactory.Options().apply {
            this.inSampleSize = inSampleSize
            inPreferredConfig = Bitmap.Config.ARGB_8888
        }
        return context.contentResolver.openInputStream(uri)?.use {
            BitmapFactory.decodeStream(it, null, opts)
        }
    }

    private fun applyExifRotation(context: Context, uri: Uri, bitmap: Bitmap): Bitmap {
        val rotation = runCatching {
            context.contentResolver.openInputStream(uri)?.use { stream ->
                val exif = ExifInterface(stream)
                when (exif.getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)) {
                    ExifInterface.ORIENTATION_ROTATE_90 -> 90f
                    ExifInterface.ORIENTATION_ROTATE_180 -> 180f
                    ExifInterface.ORIENTATION_ROTATE_270 -> 270f
                    else -> 0f
                }
            } ?: 0f
        }.getOrDefault(0f)

        if (rotation == 0f) return bitmap
        val matrix = Matrix().apply { postRotate(rotation) }
        return Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, matrix, true)
    }

    /**
     * Trims dark borders/edges (e.g., dark desk around a photographed white page) safely up to 12%.
     */
    private fun trimDarkBorders(src: Bitmap): Bitmap {
        val w = src.width
        val h = src.height
        if (w < 200 || h < 200) return src
        val maxCropX = (w * 0.12f).toInt()
        val maxCropY = (h * 0.12f).toInt()

        fun rowBrightness(y: Int): Int {
            var sum = 0
            var count = 0
            val step = maxOf(1, w / 40)
            var x = maxCropX
            while (x < w - maxCropX) {
                val p = src.getPixel(x, y)
                sum += (Color.red(p) + Color.green(p) + Color.blue(p)) / 3
                count++
                x += step
            }
            return if (count == 0) 255 else sum / count
        }

        fun colBrightness(x: Int): Int {
            var sum = 0
            var count = 0
            val step = maxOf(1, h / 40)
            var y = maxCropY
            while (y < h - maxCropY) {
                val p = src.getPixel(x, y)
                sum += (Color.red(p) + Color.green(p) + Color.blue(p)) / 3
                count++
                y += step
            }
            return if (count == 0) 255 else sum / count
        }

        var top = 0
        while (top < maxCropY && rowBrightness(top) < 55) top += 4
        var bottom = h - 1
        while (bottom > h - maxCropY && rowBrightness(bottom) < 55) bottom -= 4
        var left = 0
        while (left < maxCropX && colBrightness(left) < 55) left += 4
        var right = w - 1
        while (right > w - maxCropX && colBrightness(right) < 55) right -= 4

        val newW = right - left + 1
        val newH = bottom - top + 1
        if (newW < w * 0.7 || newH < h * 0.7 || (top == 0 && left == 0 && right == w - 1 && bottom == h - 1)) {
            return src
        }
        return Bitmap.createBitmap(src, left, top, newW, newH)
    }

    private fun enhanceSmartDocument(src: Bitmap): Bitmap {
        val out = Bitmap.createBitmap(src.width, src.height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(out)
        val contrast = 1.32f
        val brightness = 16f
        val translate = (-0.5f * contrast + 0.5f) * 255f + brightness
        val cm = ColorMatrix(
            floatArrayOf(
                contrast, 0f, 0f, 0f, translate,
                0f, contrast, 0f, 0f, translate,
                0f, 0f, contrast, 0f, translate,
                0f, 0f, 0f, 1f, 0f
            )
        )
        val paint = Paint().apply { colorFilter = ColorMatrixColorFilter(cm) }
        canvas.drawBitmap(src, 0f, 0f, paint)
        return out
    }

    private fun enhanceBlackAndWhite(src: Bitmap): Bitmap {
        val out = Bitmap.createBitmap(src.width, src.height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(out)
        val gray = ColorMatrix().apply { setSaturation(0f) }
        val contrast = 1.75f
        val translate = (-0.5f * contrast + 0.5f) * 255f + 24f
        val highContrast = ColorMatrix(
            floatArrayOf(
                contrast, 0f, 0f, 0f, translate,
                0f, contrast, 0f, 0f, translate,
                0f, 0f, contrast, 0f, translate,
                0f, 0f, 0f, 1f, 0f
            )
        )
        gray.postConcat(highContrast)
        val paint = Paint().apply { colorFilter = ColorMatrixColorFilter(gray) }
        canvas.drawBitmap(src, 0f, 0f, paint)
        return out
    }
}
