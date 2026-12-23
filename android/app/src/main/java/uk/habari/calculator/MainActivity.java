package uk.habari.calculator;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.*;
import android.widget.*;
import java.io.*;
import java.util.*;

public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String ROOT = "https://" + HOST + "/";
    private static final int EXPORT_IMAGE = 100;
    private static final int GREEN = Color.rgb(16,59,52);
    private WebView web;
    private byte[] pendingImage;
    private final Set<String> assets = new HashSet<>();

    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        try { assets.addAll(Arrays.asList(getAssets().list(""))); } catch (IOException ignored) {}
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(GREEN);
        if (android.os.Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
        if (android.os.Build.VERSION.SDK_INT >= 30) root.setOnApplyWindowInsetsListener((v,insets) -> {
            if (android.os.Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(bars.left,bars.top,bars.right,bars.bottom);
            } else {
                v.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());
            }
            return insets;
        });
        LinearLayout header = new LinearLayout(this);
        header.setGravity(android.view.Gravity.CENTER_VERTICAL);
        header.setPadding(dp(16),dp(8),dp(12),dp(8));
        ImageView logo = new ImageView(this); logo.setImageResource(uk.habari.calculator.R.drawable.ic_habari);
        header.addView(logo,new LinearLayout.LayoutParams(dp(34),dp(34)));
        TextView title = new TextView(this); title.setText("HABARI Calculators"); title.setTextColor(Color.WHITE);
        title.setTextSize(20); title.setTypeface(null,android.graphics.Typeface.BOLD); title.setPadding(dp(12),0,0,0);
        header.addView(title,new LinearLayout.LayoutParams(0,dp(42),1)); title.setGravity(android.view.Gravity.CENTER_VERTICAL);
        root.addView(header,new LinearLayout.LayoutParams(-1,-2));

        web = new WebView(this);
        web.setBackgroundColor(Color.WHITE);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        web.addJavascriptInterface(new LocalActions(),"HabariAndroid");
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onConsoleMessage(ConsoleMessage m) {
                if (m.messageLevel() == ConsoleMessage.MessageLevel.ERROR)
                    android.util.Log.w("HABARI_WEB", m.message() + " (" + m.sourceId() + ":" + m.lineNumber() + ")");
                return super.onConsoleMessage(m);
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String name = assetName(uri);
                if (name == null || !assets.contains(name)) return blocked();
                String type = name.endsWith(".html") ? "text/html" : name.endsWith(".css") ? "text/css"
                    : name.endsWith(".js") ? "application/javascript" : name.endsWith(".svg") ? "image/svg+xml"
                    : name.endsWith(".png") ? "image/png" : name.endsWith(".ico") ? "image/x-icon" : "application/octet-stream";
                try { return new WebResourceResponse(type,type.startsWith("text")||name.endsWith(".js")?"UTF-8":null,getAssets().open(name)); }
                catch (IOException e) { return blocked(); }
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (assetName(uri) != null && assets.contains(assetName(uri))) return false;
                if (request.isForMainFrame() && request.hasGesture() &&
                    ("https".equals(uri.getScheme()) || "mailto".equals(uri.getScheme()))) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW,uri)); }
                    catch (Exception e) { Toast.makeText(MainActivity.this,"No app can open this link.",Toast.LENGTH_SHORT).show(); }
                }
                return true;
            }
        });
        root.addView(web,new LinearLayout.LayoutParams(-1,0,1));
        LinearLayout nav = new LinearLayout(this); nav.setPadding(dp(4),dp(4),dp(4),dp(4));
        nav.addView(navButton("Home",()->open("index.html")));
        nav.addView(navButton("Categories",this::categories));
        nav.addView(navButton("Favorites",()->open("favorites.html")));
        nav.addView(navButton("Back",this::back));
        root.addView(nav,new LinearLayout.LayoutParams(-1,-2));
        setContentView(root);
        if (android.os.Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, () -> {
                    if(web.canGoBack()) web.goBack(); else finish();
                });
        }
        if (state == null || web.restoreState(state) == null) open("index.html");
    }
    private Button navButton(String label, Runnable action) {
        Button b = new Button(this); b.setText(label); b.setAllCaps(false); b.setTextSize(12);
        b.setTextColor(Color.WHITE); b.setBackgroundColor(GREEN); b.setMinHeight(dp(48));
        b.setPadding(dp(2),0,dp(2),0); b.setLayoutParams(new LinearLayout.LayoutParams(0,dp(52),1));
        b.setOnClickListener(v->action.run()); return b;
    }
    private void categories() {
        String[] labels={"Money","Business","Everyday","Saved calculations","About & privacy"};
        String[] pages={"index.html#money","index.html#business","index.html#everyday","index.html#personal-tools","privacy.html"};
        new AlertDialog.Builder(this).setTitle("Explore calculators").setItems(labels,(d,i)->open(pages[i])).show();
    }
    private void open(String page) { web.loadUrl(ROOT + page); }
    private void back() { if (web.canGoBack()) web.goBack(); else open("index.html"); }
    // Legacy callback is only needed on devices before Android 13; modern gestures use the dispatcher above.
    @android.annotation.SuppressLint("GestureBackNavigation")
    @Override public void onBackPressed() { if(web.canGoBack()) web.goBack(); else super.onBackPressed(); }
    @Override protected void onSaveInstanceState(Bundle state) { web.saveState(state); super.onSaveInstanceState(state); }
    @Override protected void onDestroy() { if(web!=null){web.removeJavascriptInterface("HabariAndroid"); web.destroy();} super.onDestroy(); }
    private String assetName(Uri uri) {
        if (!"https".equals(uri.getScheme()) || !HOST.equals(uri.getHost()) || uri.getPort()!=-1) return null;
        String path=uri.getPath();
        if (path==null || path.equals("/")) return "index.html";
        if (!path.matches("/[a-zA-Z0-9_.-]+") || path.contains("..")) return null;
        return path.substring(1);
    }
    private WebResourceResponse blocked() {
        return new WebResourceResponse("text/plain","UTF-8",404,"Not found",Collections.emptyMap(),
            new ByteArrayInputStream(new byte[0]));
    }
    public final class LocalActions {
        @JavascriptInterface public void copy(String text) { if(text==null||text.length()>50000)return;
            runOnUiThread(()->{ ClipboardManager cm=(ClipboardManager)getSystemService(CLIPBOARD_SERVICE);
                cm.setPrimaryClip(ClipData.newPlainText("HABARI results",text)); });
        }
        @JavascriptInterface public void share(String text) { if(text==null||text.length()>50000)return;
            runOnUiThread(()->startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND)
                .setType("text/plain").putExtra(Intent.EXTRA_TEXT,text),"Share results")));
        }
        @JavascriptInterface public void saveImage(String data) {
            if(data==null||data.length()>10000000||!data.startsWith("data:image/png;base64,"))return;
            try {
                byte[] bytes=Base64.decode(data.substring(22),Base64.DEFAULT);
                runOnUiThread(()->{
                    if(pendingImage!=null)return;
                    pendingImage=bytes;
                    Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("image/png")
                        .addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_TITLE,"habari-result.png");
                    try { startActivityForResult(intent,EXPORT_IMAGE); }
                    catch(Exception e){pendingImage=null; Toast.makeText(MainActivity.this,"Image export unavailable.",Toast.LENGTH_SHORT).show();}
                });
            } catch(IllegalArgumentException ignored){}
        }
    }
    @Override protected void onActivityResult(int request,int result,Intent data) {
        super.onActivityResult(request,result,data);
        if(request==EXPORT_IMAGE) {
            byte[] image=pendingImage; pendingImage=null;
            if(result==RESULT_OK && data!=null && data.getData()!=null && image!=null) {
                try(OutputStream out=getContentResolver().openOutputStream(data.getData())) {
                    if(out==null)throw new IOException("No output stream");
                    out.write(image); Toast.makeText(this,"Image saved.",Toast.LENGTH_SHORT).show();
                } catch(IOException e){Toast.makeText(this,"Image could not be saved.",Toast.LENGTH_SHORT).show();}
            }
        }
    }
}
