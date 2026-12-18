package android.print;

import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.webkit.WebView;

import java.io.File;

/**
 * Generates an exact ISO A4 vector PDF directly from a rendered Android WebView
 * using Chromium's built-in Skia PDF engine (full Hebrew RTL/BiDi, CSS @page, images, tables).
 */
public class PdfPrintHelper {

    public interface Callback {
        void onSuccess(File outputFile);
        void onFailure(String errorMessage);
    }

    public static void printWebViewToA4Pdf(WebView webView, File outputFile, Callback callback) {
        try {
            PrintAttributes attributes = new PrintAttributes.Builder()
                    .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                    .setResolution(new PrintAttributes.Resolution("pdf", "pdf", 300, 300))
                    .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                    .setColorMode(PrintAttributes.COLOR_MODE_COLOR)
                    .build();

            PrintDocumentAdapter adapter = webView.createPrintDocumentAdapter("DocumentManager_A4");
            adapter.onLayout(null, attributes, null, new PrintDocumentAdapter.LayoutResultCallback() {
                @Override
                public void onLayoutFinished(PrintDocumentInfo info, boolean changed) {
                    try {
                        if (outputFile.getParentFile() != null) {
                            outputFile.getParentFile().mkdirs();
                        }
                        if (outputFile.exists()) {
                            outputFile.delete();
                        }
                        outputFile.createNewFile();
                        ParcelFileDescriptor pfd = ParcelFileDescriptor.open(
                                outputFile,
                                ParcelFileDescriptor.MODE_TRUNCATE | ParcelFileDescriptor.MODE_READ_WRITE
                        );
                        adapter.onWrite(
                                new PageRange[]{PageRange.ALL_PAGES},
                                pfd,
                                new CancellationSignal(),
                                new PrintDocumentAdapter.WriteResultCallback() {
                                    @Override
                                    public void onWriteFinished(PageRange[] pages) {
                                        try {
                                            pfd.close();
                                        } catch (Exception ignored) {
                                        }
                                        callback.onSuccess(outputFile);
                                    }

                                    @Override
                                    public void onWriteFailed(CharSequence error) {
                                        try {
                                            pfd.close();
                                        } catch (Exception ignored) {
                                        }
                                        callback.onFailure(error != null ? error.toString() : "שגיאה בכתיבת PDF");
                                    }
                                }
                        );
                    } catch (Exception e) {
                        callback.onFailure("שגיאה ביצירת קובץ PDF: " + e.getMessage());
                    }
                }

                @Override
                public void onLayoutFailed(CharSequence error) {
                    callback.onFailure(error != null ? error.toString() : "שגיאה בעימוד A4");
                }
            }, null);
        } catch (Exception e) {
            callback.onFailure("שגיאה בהמרה ל-PDF: " + e.getMessage());
        }
    }
}
