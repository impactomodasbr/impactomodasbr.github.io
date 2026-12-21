package br.com.impactomodas.dados;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends Activity {
    private static final String APP_HOST = "appassets.androidplatform.net";
    private static final String PREFS = "session";
    private static final String TOKEN_KEY = "token";
    private static final String USER_AGENT = "ImpactoModasDados/1.0";

    private WebView webView;
    private SharedPreferences prefs;
    private final ExecutorService executor = Executors.newCachedThreadPool();
    private volatile int loginSession;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        webView = new WebView(this);
        webView.setLayoutParams(new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(webView);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);

        webView.addJavascriptInterface(new Bridge(), "Android");
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if ("https".equals(uri.getScheme()) && APP_HOST.equals(uri.getHost())) {
                    return serveAsset(uri);
                }
                return super.shouldInterceptRequest(view, request);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return true;
            }
        });
        webView.loadUrl("https://" + APP_HOST + "/assets/index.html");
    }

    private WebResourceResponse serveAsset(Uri uri) {
        String path = uri.getPath();
        if (path == null || !path.startsWith("/assets/")) return null;
        String name = path.substring("/assets/".length());
        if (name.isEmpty() || name.contains("..")) return null;
        String mime;
        if (name.endsWith(".html")) {
            mime = "text/html";
        } else if (name.endsWith(".js")) {
            mime = "text/javascript";
        } else if (name.endsWith(".css")) {
            mime = "text/css";
        } else {
            return null;
        }
        try {
            InputStream input = getAssets().open(name);
            return new WebResourceResponse(mime, "utf-8", input);
        } catch (IOException error) {
            return null;
        }
    }

    private class Bridge {
        @JavascriptInterface
        public String getClientId() {
            return BuildConfig.OAUTH_CLIENT_ID;
        }

        @JavascriptInterface
        public String getToken() {
            return prefs.getString(TOKEN_KEY, "");
        }

        @JavascriptInterface
        public void clearToken() {
            prefs.edit().remove(TOKEN_KEY).apply();
        }

        @JavascriptInterface
        public void openUrl(String url) {
            if (url == null) return;
            if (!url.startsWith("https://") && !url.startsWith("http://")) return;
            runOnUiThread(() -> startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))));
        }

        @JavascriptInterface
        public void copyText(String text) {
            runOnUiThread(() -> {
                ClipboardManager clipboard = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                clipboard.setPrimaryClip(ClipData.newPlainText("code", text == null ? "" : text));
                Toast.makeText(MainActivity.this, "Código copiado", Toast.LENGTH_SHORT).show();
            });
        }

        @JavascriptInterface
        public void startLogin() {
            beginDeviceLogin();
        }

        @JavascriptInterface
        public void cancelLogin() {
            loginSession += 1;
        }

        @JavascriptInterface
        public void http(String callbackId, String method, String url, String headersJson, String bodyBase64) {
            executor.execute(() -> {
                JSONObject result = new JSONObject();
                try {
                    URL target = new URL(url);
                    if (!"https".equals(target.getProtocol()) || !"api.github.com".equals(target.getHost())) {
                        throw new IOException("URL não permitida");
                    }
                    HttpURLConnection connection = (HttpURLConnection) target.openConnection();
                    connection.setRequestMethod(method);
                    connection.setConnectTimeout(15000);
                    connection.setReadTimeout(25000);
                    connection.setUseCaches(false);
                    connection.setRequestProperty("User-Agent", USER_AGENT);
                    JSONObject headers = new JSONObject(headersJson == null || headersJson.isEmpty() ? "{}" : headersJson);
                    Iterator<String> names = headers.keys();
                    while (names.hasNext()) {
                        String name = names.next();
                        connection.setRequestProperty(name, headers.getString(name));
                    }
                    if (bodyBase64 != null && !bodyBase64.isEmpty()) {
                        byte[] payload = Base64.decode(bodyBase64, Base64.DEFAULT);
                        connection.setDoOutput(true);
                        connection.setFixedLengthStreamingMode(payload.length);
                        try (OutputStream output = connection.getOutputStream()) {
                            output.write(payload);
                        }
                    }
                    int status = connection.getResponseCode();
                    InputStream stream = status >= 400 ? connection.getErrorStream() : connection.getInputStream();
                    byte[] body = stream == null ? new byte[0] : readAll(stream);
                    result.put("status", status);
                    result.put("body", Base64.encodeToString(body, Base64.NO_WRAP));
                    connection.disconnect();
                } catch (Exception error) {
                    try {
                        result.put("error", String.valueOf(error.getMessage()));
                    } catch (Exception ignored) {
                        result = new JSONObject();
                    }
                }
                deliverResponse(callbackId, result);
            });
        }
    }

    private void beginDeviceLogin() {
        final int session = loginSession + 1;
        loginSession = session;
        final String clientId = BuildConfig.OAUTH_CLIENT_ID == null ? "" : BuildConfig.OAUTH_CLIENT_ID.trim();
        executor.execute(() -> {
            if (session != loginSession) return;
            if (clientId.isEmpty()) {
                notifyJs("onDeviceError", "O aplicativo está sem o Client ID do GitHub.");
                return;
            }
            try {
                JSONObject request = new JSONObject();
                request.put("client_id", clientId);
                request.put("scope", "public_repo");
                JSONObject response = postJson("https://github.com/login/device/code", encodeForm(request));
                if (session != loginSession) return;
                if (response.has("error")) {
                    notifyJs("onDeviceError", deviceError(response));
                    return;
                }
                String deviceCode = response.optString("device_code");
                String userCode = response.optString("user_code");
                String verificationUri = response.optString("verification_uri", "https://github.com/login/device");
                int expiresIn = response.optInt("expires_in", 900);
                long intervalMs = Math.max(response.optInt("interval", 5), 5) * 1000L;
                if (deviceCode.isEmpty() || userCode.isEmpty()) {
                    notifyJs("onDeviceError", "Não consegui iniciar o login com o GitHub.");
                    return;
                }
                JSONObject codePayload = new JSONObject();
                codePayload.put("user_code", userCode);
                codePayload.put("verification_uri", verificationUri);
                codePayload.put("expires_in", expiresIn);
                notifyJs("onDeviceCode", codePayload.toString());
                long deadline = System.currentTimeMillis() + expiresIn * 1000L;
                while (session == loginSession && System.currentTimeMillis() < deadline) {
                    try {
                        Thread.sleep(intervalMs);
                    } catch (InterruptedException interrupted) {
                        Thread.currentThread().interrupt();
                        return;
                    }
                    if (session != loginSession) return;
                    JSONObject poll = new JSONObject();
                    poll.put("client_id", clientId);
                    poll.put("device_code", deviceCode);
                    poll.put("grant_type", "urn:ietf:params:oauth:grant-type:device_code");
                    JSONObject tokenResponse = postJson("https://github.com/login/oauth/access_token", encodeForm(poll));
                    if (session != loginSession) return;
                    String accessToken = tokenResponse.optString("access_token");
                    if (!accessToken.isEmpty()) {
                        prefs.edit().putString(TOKEN_KEY, accessToken).apply();
                        notifyJs("onDeviceToken", "{}");
                        return;
                    }
                    String error = tokenResponse.optString("error");
                    if ("authorization_pending".equals(error)) continue;
                    if ("slow_down".equals(error)) {
                        intervalMs += 5000;
                        continue;
                    }
                    notifyJs("onDeviceError", deviceError(tokenResponse));
                    return;
                }
                if (session == loginSession) {
                    notifyJs("onDeviceError", "O código expirou. Toque em Entrar com GitHub para gerar outro.");
                }
            } catch (Exception error) {
                if (session == loginSession) {
                    notifyJs("onDeviceError", "Sem conexão com o GitHub. Confira a internet e tente de novo.");
                }
            }
        });
    }

    private JSONObject postJson(String url, String body) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
        connection.setRequestMethod("POST");
        connection.setConnectTimeout(15000);
        connection.setReadTimeout(20000);
        connection.setUseCaches(false);
        connection.setDoOutput(true);
        connection.setRequestProperty("Accept", "application/json");
        connection.setRequestProperty("Content-Type", "application/x-www-form-urlencoded");
        connection.setRequestProperty("User-Agent", USER_AGENT);
        byte[] payload = body.getBytes(StandardCharsets.UTF_8);
        connection.setFixedLengthStreamingMode(payload.length);
        try (OutputStream output = connection.getOutputStream()) {
            output.write(payload);
        }
        int status = connection.getResponseCode();
        InputStream stream = status >= 400 ? connection.getErrorStream() : connection.getInputStream();
        byte[] responseBytes = stream == null ? new byte[0] : readAll(stream);
        connection.disconnect();
        String text = new String(responseBytes, StandardCharsets.UTF_8);
        JSONObject json;
        try {
            json = new JSONObject(text);
        } catch (Exception parseError) {
            throw new IOException("Resposta inválida do GitHub");
        }
        if (status >= 400 && !json.has("error")) {
            json.put("error", "http_" + status);
            json.put("error_description", json.optString("message", ""));
        }
        return json;
    }

    private String encodeForm(JSONObject data) throws Exception {
        StringBuilder builder = new StringBuilder();
        Iterator<String> keys = data.keys();
        while (keys.hasNext()) {
            String key = keys.next();
            if (builder.length() > 0) builder.append('&');
            builder.append(Uri.encode(key)).append('=').append(Uri.encode(data.getString(key)));
        }
        return builder.toString();
    }

    private String deviceError(JSONObject response) {
        String error = response.optString("error");
        String description = response.optString("error_description");
        if ("access_denied".equals(error)) return "Login cancelado no GitHub.";
        if ("expired_token".equals(error)) return "O código expirou. Toque em Entrar com GitHub para gerar outro.";
        if ("device_flow_disabled".equals(error)) return "O login por código não está ativado no aplicativo do GitHub.";
        if ("unauthorized_client".equals(error) || "incorrect_client_credentials".equals(error)) {
            return "O Client ID do aplicativo não foi aceito pelo GitHub.";
        }
        if (!description.isEmpty()) return "O GitHub recusou o login: " + description;
        return "Não foi possível entrar com o GitHub.";
    }

    private byte[] readAll(InputStream input) throws IOException {
        ByteArrayOutputStream buffer = new ByteArrayOutputStream();
        byte[] chunk = new byte[8192];
        int count;
        try (InputStream stream = input) {
            while ((count = stream.read(chunk)) != -1) {
                buffer.write(chunk, 0, count);
            }
        }
        return buffer.toByteArray();
    }

    private void deliverResponse(String callbackId, JSONObject result) {
        String script = "window.__nativeResponse(" + JSONObject.quote(callbackId) + "," + JSONObject.quote(result.toString()) + ")";
        evaluate(script);
    }

    private void notifyJs(String callback, String payload) {
        String script = "window." + callback + "(" + JSONObject.quote(payload) + ")";
        evaluate(script);
    }

    private void evaluate(String script) {
        runOnUiThread(() -> {
            if (!isDestroyed() && webView != null) {
                webView.evaluateJavascript(script, null);
            }
        });
    }

    @Override
    protected void onDestroy() {
        loginSession += 1;
        executor.shutdownNow();
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
