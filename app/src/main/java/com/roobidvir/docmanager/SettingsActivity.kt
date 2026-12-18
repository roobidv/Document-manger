package com.roobidvir.docmanager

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
}
