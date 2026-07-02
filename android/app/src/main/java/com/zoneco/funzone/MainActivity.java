package com.zoneco.funzone;

import android.os.Bundle;
import android.view.View;
import android.webkit.WebView;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

import com.getcapacitor.BridgeActivity;

import java.util.Locale;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(LocationServicesPlugin.class);
        super.onCreate(savedInstanceState);
        setupSafeAreaInsetVariables();
    }

    @Override
    public void onResume() {
        super.onResume();
        // Re-dispatch insets after the WebView has loaded its document, so the
        // CSS variables are guaranteed to be set even if the first dispatch on
        // cold start fired before the page existed (evaluateJavascript no-op).
        ViewCompat.requestApplyInsets(getWindow().getDecorView());
    }

    /**
     * Android System WebView (< 140) has a bug where the system-bar safe-area
     * insets are reported as 0 through the CSS env(safe-area-inset-*) variables,
     * so content (e.g. the bottom navigation) ends up behind the status bar and
     * the 3-button navigation bar in edge-to-edge mode.
     *
     * This reads the real insets from the window and injects them into the
     * WebView as --safe-area-inset-* CSS custom properties. The frontend consumes
     * them with `var(--safe-area-inset-*, env(...))`, falling back to the native
     * env() values on platforms/WebViews that report them correctly. The WebView
     * keeps drawing edge-to-edge (it is never resized); only opted-in CSS consumes
     * the values, so no global layout shift is introduced.
     */
    private void setupSafeAreaInsetVariables() {
        final WebView webView = getBridge().getWebView();
        if (webView == null) {
            return;
        }
        final View root = getWindow().getDecorView();

        ViewCompat.setOnApplyWindowInsetsListener(root, (view, windowInsets) -> {
            final Insets bars = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars());
            final Insets cutout = windowInsets.getInsets(WindowInsetsCompat.Type.displayCutout());
            final float density = view.getResources().getDisplayMetrics().density;

            // Top spacing should follow true safe-area cutouts only. On many
            // non-notch Android devices, bars.top reflects status-bar height,
            // which can over-space the web header when applied as safe-area.
            final float top = cutout.top / density;
            final float right = Math.max(bars.right, cutout.right) / density;
            final float bottom = Math.max(bars.bottom, cutout.bottom) / density;
            final float left = Math.max(bars.left, cutout.left) / density;

            injectSafeAreaInsets(webView, top, right, bottom, left);
            // Do not consume the insets: the WebView (and any native view) still sees them.
            return windowInsets;
        });
    }

    private void injectSafeAreaInsets(WebView webView, float top, float right, float bottom, float left) {
        final String script = String.format(
            Locale.US,
            "(function(){var s=document.documentElement.style;" +
                "s.setProperty('--safe-area-inset-top','%.2fpx');" +
                "s.setProperty('--safe-area-inset-right','%.2fpx');" +
                "s.setProperty('--safe-area-inset-bottom','%.2fpx');" +
                "s.setProperty('--safe-area-inset-left','%.2fpx');})();",
            top, right, bottom, left
        );
        webView.post(() -> webView.evaluateJavascript(script, null));
    }
}
