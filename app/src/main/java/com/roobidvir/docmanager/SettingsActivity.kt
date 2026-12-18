package com.roobidvir.docmanager

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import com.roobidvir.docmanager.data.AppPreferences
import com.roobidvir.docmanager.databinding.ActivitySettingsBinding

class SettingsActivity : AppCompatActivity() {

    private lateinit var binding: ActivitySettingsBinding
    private lateinit var prefs: AppPreferences

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivitySettingsBinding.inflate(layoutInflater)
        setContentView(binding.root)

        prefs = AppPreferences(this)

        binding.etGeminiKey.setText(prefs.geminiApiKey)
        binding.etDropboxToken.setText(prefs.dropboxAccessToken)
        binding.cbDefaultStripLinks.isChecked = prefs.stripLinksByDefault
        binding.cbDefaultIncludeImages.isChecked = prefs.includeImagesByDefault
        binding.cbDefaultCopyright.isChecked = prefs.includeCopyrightInPdf

        binding.btnSettingsBack.setOnClickListener { finish() }

        binding.btnShareApp.setOnClickListener {
            shareAppViaWhatsApp()
        }

        binding.btnSaveSettings.setOnClickListener {
            prefs.geminiApiKey = binding.etGeminiKey.text?.toString().orEmpty()
            prefs.dropboxAccessToken = binding.etDropboxToken.text?.toString().orEmpty()
            prefs.stripLinksByDefault = binding.cbDefaultStripLinks.isChecked
            prefs.includeImagesByDefault = binding.cbDefaultIncludeImages.isChecked
            prefs.includeCopyrightInPdf = binding.cbDefaultCopyright.isChecked
            Toast.makeText(this, "ההגדרות נשמרו בהצלחה", Toast.LENGTH_SHORT).show()
            finish()
        }
    }

    private fun shareAppViaWhatsApp() {
        val downloadUrl = getString(R.string.app_download_url)
        val shareText = "הורד את אפליקציית \"ניהול מסמכים\" (נכתב על ידי רובי דביר):\n$downloadUrl"

        val clipboard = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        clipboard.setPrimaryClip(ClipData.newPlainText("קישור לאפליקציית ניהול מסמכים", downloadUrl))
        Toast.makeText(
            this,
            "הקישור הועתק ללוח — בחר איש קשר בוואטסאפ",
            Toast.LENGTH_LONG
        ).show()

        val whatsappPackages = listOf("com.whatsapp", "com.whatsapp.w4b")
        for (pkg in whatsappPackages) {
            val intent = Intent(Intent.ACTION_SEND).apply {
                type = "text/plain"
                putExtra(Intent.EXTRA_TEXT, shareText)
                setPackage(pkg)
            }
            if (intent.resolveActivity(packageManager) != null) {
                startActivity(intent)
                return
            }
        }

        val fallback = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_TEXT, shareText)
        }
        startActivity(Intent.createChooser(fallback, "שתף קישור לאפליקציה"))
    }
}
