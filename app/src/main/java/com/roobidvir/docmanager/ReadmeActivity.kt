package com.roobidvir.docmanager

import android.os.Bundle
import androidx.appcompat.app.AppCompatActivity
import com.roobidvir.docmanager.databinding.ActivityReadmeBinding

class ReadmeActivity : AppCompatActivity() {

    private lateinit var binding: ActivityReadmeBinding

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityReadmeBinding.inflate(layoutInflater)
        setContentView(binding.root)

        binding.btnReadmeBack.setOnClickListener { finish() }

        binding.webViewReadme.settings.apply {
            javaScriptEnabled = false
            loadWithOverviewMode = true
            useWideViewPort = true
            builtInZoomControls = true
            displayZoomControls = false
        }
        binding.webViewReadme.loadUrl("file:///android_asset/readme.html")
    }
}
