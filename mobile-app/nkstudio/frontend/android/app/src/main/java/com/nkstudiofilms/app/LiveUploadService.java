package com.nkstudiofilms.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.database.Cursor;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkRequest;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.provider.DocumentsContract;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLConnection;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Live Upload: watches the folder Canon Camera Connect saves into and uploads every NEW photo
 * to one event's gallery (presigned R2 upload → confirm), using the event's Live Upload token.
 *
 * Runs as a foreground service so it keeps working with the screen off. Photos already in the
 * folder when the session starts are skipped; uploaded ones are remembered across restarts.
 */
public class LiveUploadService extends Service {
    static final String PREFS = "live_upload";
    static final String ACTION_START = "com.nkstudiofilms.app.LIVE_START";
    static final String ACTION_STOP = "com.nkstudiofilms.app.LIVE_STOP";
    /** true when the user pressed Start (a new session): existing photos become the baseline */
    static final String EXTRA_FRESH = "fresh";

    private static final String TAG = "LiveUpload";
    private static final String CHANNEL = "live_upload";
    private static final int NOTIFICATION_ID = 7301;
    private static final long SCAN_EVERY_MS = 3000;
    /** Only real server/file errors count toward giving up — "no internet" is retried forever. */
    private static final int MAX_TRIES = 8;
    private static final int MAX_DEPTH = 3;

    /* Live status, read by LiveUploadActivity (same process). */
    static volatile boolean running = false;
    static volatile int uploaded = 0;
    static volatile int failed = 0;
    static volatile int waiting = 0;
    static volatile String message = "";
    /** When the folder was last checked (ms) — shows the service is alive in the background. */
    static volatile long lastScanAt = 0;
    /** false while no network with internet is available (e.g. only the camera's Wi-Fi). */
    static volatile boolean online = true;

    private Thread worker;
    private PowerManager.WakeLock wakeLock;
    private final Map<String, Long> lastSize = new HashMap<>();
    private final Map<String, Integer> tries = new HashMap<>();
    private Set<String> seen = new HashSet<>();

    /** Mobile data, kept connected while Live Upload runs (the camera's Wi-Fi has no internet). */
    private volatile Network cellular;
    private ConnectivityManager.NetworkCallback cellCallback;

    /** Thrown when the token is expired / for another event — uploading can't continue. */
    private static class AuthException extends IOException {
        AuthException(String msg) {
            super(msg);
        }
    }

    /** The server or storage answered with an error (not a network problem) — counts toward MAX_TRIES. */
    private static class ServerException extends IOException {
        ServerException(String msg) {
            super(msg);
        }
    }

    private static class Doc {
        String id;
        String name;
        String mime;
        long size;
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            message = "Stopped";
            stopEverything();
            return START_NOT_STICKY;
        }

        startInForeground();
        requestCellular();

        boolean fresh = intent != null && intent.getBooleanExtra(EXTRA_FRESH, false);
        if (worker == null || !worker.isAlive()) {
            running = true;
            final boolean baseline = fresh;
            worker = new Thread(() -> loop(baseline), "live-upload");
            worker.start();
        }
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        running = false;
        if (worker != null) worker.interrupt();
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        releaseCellular();
        super.onDestroy();
    }

    /** Android 15+: data-sync services get ~6 h per day. */
    @Override
    public void onTimeout(int startId, int fgsType) {
        message = "Android paused Live Upload after 6 hours — open the app and press Start again";
        stopEverything();
    }

    private void stopEverything() {
        running = false;
        if (worker != null) worker.interrupt();
        releaseCellular();
        if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_REMOVE);
        else stopForeground(true);
        stopSelf();
    }

    /* ---------------- Foreground notification ---------------- */

    private void startInForeground() {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Live Upload", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("Shows while camera photos are being uploaded to an event gallery");
            nm.createNotificationChannel(ch);
        }
        Notification n = buildNotification();
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(NOTIFICATION_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
        } else {
            startForeground(NOTIFICATION_ID, n);
        }
        if (wakeLock == null) {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "nkstudio:live-upload");
            wakeLock.setReferenceCounted(false);
        }
        wakeLock.acquire(12 * 60 * 60 * 1000L);
    }

    private Notification buildNotification() {
        String event = prefs().getString("eventName", "Event");
        String text = uploaded + " uploaded" + (waiting > 0 ? " · " + waiting + " waiting" : "") + (failed > 0 ? " · " + failed + " failed" : "")
                + (online ? "" : " · waiting for internet");
        Intent open = new Intent(this, LiveUploadActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CHANNEL) : new Notification.Builder(this);
        return b.setSmallIcon(android.R.drawable.stat_sys_upload)
                .setContentTitle("Live Upload · " + event)
                .setContentText(text)
                .setContentIntent(pi)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .build();
    }

    private void refreshNotification() {
        if (!running) return;
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        nm.notify(NOTIFICATION_ID, buildNotification());
    }

    /* ---------------- Main loop ---------------- */

    private SharedPreferences prefs() {
        return getSharedPreferences(PREFS, MODE_PRIVATE);
    }

    private void loop(boolean freshSession) {
        SharedPreferences p = prefs();
        String treeStr = p.getString("treeUri", null);
        String token = p.getString("token", null);
        String api = p.getString("api", null);
        String eventId = p.getString("eventId", null);
        if (treeStr == null || token == null || api == null || eventId == null) {
            message = "Open the Live Upload link again and choose the camera folder";
            stopEverything();
            return;
        }
        Uri tree = Uri.parse(treeStr);
        seen = new HashSet<>(p.getStringSet("seen", new HashSet<>()));

        try {
            if (freshSession) {
                uploaded = 0;
                failed = 0;
                seen.clear();
                for (Doc d : listPhotos(tree)) seen.add(d.id);
                saveSeen();
                message = "Watching folder — " + seen.size() + " existing photos skipped. Take a picture!";
            } else {
                message = "Watching folder…";
            }
            refreshNotification();

            while (running && !Thread.currentThread().isInterrupted()) {
                lastScanAt = System.currentTimeMillis();
                List<Doc> ready = new ArrayList<>();
                for (Doc d : listPhotos(tree)) {
                    if (seen.contains(d.id)) continue;
                    // Wait until Camera Connect has finished writing the file (same size twice in a row).
                    Long prev = lastSize.put(d.id, d.size);
                    if (d.size <= 0 || prev == null || prev != d.size) continue;
                    ready.add(d);
                }
                int prevWaiting = waiting;
                waiting = ready.size();
                if (waiting != prevWaiting) refreshNotification();

                boolean wasOnline = online;
                online = networkForUpload() != null;
                if (!online) {
                    // Only the camera's Wi-Fi (or nothing) — keep the photos queued, never give up.
                    if (!ready.isEmpty()) message = "Waiting for internet — " + ready.size() + " photo(s) queued. Turn on mobile data.";
                    if (wasOnline) refreshNotification();
                    Thread.sleep(SCAN_EVERY_MS);
                    continue;
                }
                if (!wasOnline) refreshNotification();

                for (Doc d : ready) {
                    if (!running) break;
                    try {
                        message = "Uploading " + d.name + "…";
                        upload(tree, d, api, token, eventId);
                        seen.add(d.id);
                        saveSeen();
                        tries.remove(d.id);
                        uploaded++;
                        message = "Uploaded " + d.name;
                    } catch (AuthException e) {
                        message = e.getMessage();
                        stopEverything();
                        return;
                    } catch (IOException e) {
                        if (!(e instanceof ServerException)) {
                            // Network dropped / timed out: keep it queued and retry on the next scan.
                            Log.w(TAG, "network error, will retry: " + d.name, e);
                            message = "Connection problem — retrying " + d.name + " shortly";
                            break;
                        }
                        giveUpOrRetry(d, e);
                    } catch (Exception e) {
                        giveUpOrRetry(d, e);
                    }
                    waiting = Math.max(0, waiting - 1);
                    refreshNotification();
                }
                Thread.sleep(SCAN_EVERY_MS);
            }
        } catch (InterruptedException ignored) {
            // stopped
        } catch (SecurityException e) {
            message = "Folder access was lost — choose the camera folder again";
            stopEverything();
        } catch (Exception e) {
            Log.e(TAG, "live upload crashed", e);
            message = "Stopped: " + e.getMessage();
            stopEverything();
        }
    }

    private void giveUpOrRetry(Doc d, Exception e) {
        Log.w(TAG, "upload failed: " + d.name, e);
        int n = tries.containsKey(d.id) ? tries.get(d.id) + 1 : 1;
        tries.put(d.id, n);
        if (n >= MAX_TRIES) {
            seen.add(d.id);
            saveSeen();
            tries.remove(d.id);
            failed++;
            message = "Gave up on " + d.name + ": " + e.getMessage();
        } else {
            message = "Retrying " + d.name + " (" + e.getMessage() + ")";
        }
    }

    private void saveSeen() {
        prefs().edit().putStringSet("seen", new HashSet<>(seen)).apply();
    }

    /* ---------------- Folder scanning (Storage Access Framework, no storage permission) ---------------- */

    private List<Doc> listPhotos(Uri tree) {
        List<Doc> out = new ArrayList<>();
        collect(tree, DocumentsContract.getTreeDocumentId(tree), 0, out);
        return out;
    }

    private void collect(Uri tree, String parentId, int depth, List<Doc> out) {
        Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, parentId);
        String[] cols = {
                DocumentsContract.Document.COLUMN_DOCUMENT_ID,
                DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                DocumentsContract.Document.COLUMN_MIME_TYPE,
                DocumentsContract.Document.COLUMN_SIZE,
        };
        List<String> subDirs = new ArrayList<>();
        try (Cursor c = getContentResolver().query(children, cols, null, null, null)) {
            if (c == null) return;
            while (c.moveToNext()) {
                Doc d = new Doc();
                d.id = c.getString(0);
                d.name = c.getString(1);
                d.mime = c.getString(2);
                d.size = c.isNull(3) ? 0 : c.getLong(3);
                if (DocumentsContract.Document.MIME_TYPE_DIR.equals(d.mime)) {
                    if (depth < MAX_DEPTH) subDirs.add(d.id);
                } else if (d.name != null && contentTypeFor(d) != null) {
                    out.add(d);
                }
            }
        }
        for (String dir : subDirs) collect(tree, dir, depth + 1, out);
    }

    /** JPEG / HEIC / PNG only — RAW files are too slow over the camera's Wi-Fi and can't be shown in browsers. */
    private static String contentTypeFor(Doc d) {
        String name = d.name.toLowerCase(Locale.ROOT);
        if (name.startsWith(".")) return null; // hidden / temp files
        if (name.endsWith(".jpg") || name.endsWith(".jpeg")) return "image/jpeg";
        if (name.endsWith(".heic")) return "image/heic";
        if (name.endsWith(".heif")) return "image/heif";
        if (name.endsWith(".png")) return "image/png";
        return null;
    }

    /* ---------------- Upload: presign → PUT to R2 → confirm ---------------- */

    private void upload(Uri tree, Doc d, String api, String token, String eventId) throws Exception {
        String type = contentTypeFor(d);

        JSONObject file = new JSONObject().put("fileName", d.name).put("contentType", type).put("size", d.size);
        JSONObject presignBody = new JSONObject().put("eventId", eventId).put("files", new JSONArray().put(file));
        JSONObject presigned = postJson(api + "/api/upload/presigned", token, presignBody);
        JSONObject up = presigned.getJSONArray("uploads").getJSONObject(0);
        String key = up.getString("key");
        String uploadUrl = up.getString("uploadUrl");
        String signedType = up.optJSONObject("headers") != null ? up.getJSONObject("headers").optString("Content-Type", type) : type;

        HttpURLConnection put = (HttpURLConnection) open(new URL(uploadUrl));
        put.setRequestMethod("PUT");
        put.setDoOutput(true);
        put.setConnectTimeout(20000);
        put.setReadTimeout(120000);
        put.setRequestProperty("Content-Type", signedType);
        put.setFixedLengthStreamingMode(d.size);
        Uri docUri = DocumentsContract.buildDocumentUriUsingTree(tree, d.id);
        try (InputStream in = getContentResolver().openInputStream(docUri); OutputStream out = put.getOutputStream()) {
            if (in == null) throw new ServerException("Can't read " + d.name);
            byte[] buf = new byte[64 * 1024];
            int r;
            while ((r = in.read(buf)) != -1) out.write(buf, 0, r);
        }
        int code = put.getResponseCode();
        put.disconnect();
        if (code < 200 || code >= 300) throw new ServerException("Storage upload failed (" + code + ")");

        JSONObject confirm = new JSONObject().put("eventId", eventId)
                .put("files", new JSONArray().put(new JSONObject().put("key", key).put("fileName", d.name)));
        postJson(api + "/api/photos/confirm", token, confirm);
    }

    private JSONObject postJson(String url, String token, JSONObject body) throws Exception {
        HttpURLConnection c = (HttpURLConnection) open(new URL(url));
        c.setRequestMethod("POST");
        c.setDoOutput(true);
        c.setConnectTimeout(20000);
        c.setReadTimeout(60000);
        c.setRequestProperty("Content-Type", "application/json");
        c.setRequestProperty("Authorization", "Bearer " + token);
        byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
        c.setFixedLengthStreamingMode(bytes.length);
        try (OutputStream out = c.getOutputStream()) {
            out.write(bytes);
        }
        int code = c.getResponseCode();
        InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
        String text = in == null ? "" : readAll(in);
        c.disconnect();
        JSONObject json;
        try {
            json = text.isEmpty() ? new JSONObject() : new JSONObject(text);
        } catch (Exception notJson) {
            // e.g. an HTML error page from a proxy / captive portal
            throw new ServerException("Unexpected reply from server (" + code + ")");
        }
        if (code == 401 || code == 403) throw new AuthException(json.optString("error", "Live Upload link is no longer valid"));
        if (code >= 400) throw new ServerException(json.optString("error", "Server error " + code));
        return json;
    }

    private static String readAll(InputStream in) throws IOException {
        try (InputStream s = in; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            int r;
            while ((r = s.read(buf)) != -1) out.write(buf, 0, r);
            return out.toString("UTF-8");
        }
    }

    /**
     * The phone is usually on the camera's Wi-Fi (no internet) for Camera Connect, so send uploads
     * over whichever network actually has working internet (normally mobile data).
     */
    private URLConnection open(URL url) throws IOException {
        Network n = networkForUpload();
        return n != null ? n.openConnection(url) : url.openConnection();
    }

    /** Best network with working internet: the active one, else mobile data, else any validated one. */
    private Network networkForUpload() {
        ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
        if (cm == null) return null;
        Network active = cm.getActiveNetwork();
        if (hasInternet(cm, active)) return active;
        Network cell = cellular;
        if (cell != null && cm.getNetworkCapabilities(cell) != null) return cell;
        for (Network n : cm.getAllNetworks()) {
            if (hasInternet(cm, n)) return n;
        }
        return null;
    }

    /**
     * Asks Android to keep mobile data connected even while the phone is joined to the camera's
     * Wi-Fi. Without this many phones switch mobile data off as soon as any Wi-Fi is connected.
     */
    private void requestCellular() {
        if (cellCallback != null) return;
        ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
        if (cm == null) return;
        NetworkRequest req = new NetworkRequest.Builder()
                .addTransportType(NetworkCapabilities.TRANSPORT_CELLULAR)
                .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                .build();
        ConnectivityManager.NetworkCallback cb = new ConnectivityManager.NetworkCallback() {
            @Override
            public void onAvailable(Network network) {
                cellular = network;
            }

            @Override
            public void onLost(Network network) {
                if (network.equals(cellular)) cellular = null;
            }
        };
        try {
            cm.requestNetwork(req, cb);
            cellCallback = cb;
        } catch (Exception e) {
            Log.w(TAG, "couldn't request mobile data", e);
        }
    }

    private void releaseCellular() {
        if (cellCallback == null) return;
        ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
        try {
            if (cm != null) cm.unregisterNetworkCallback(cellCallback);
        } catch (Exception ignored) {
            // already unregistered
        }
        cellCallback = null;
        cellular = null;
    }

    private static boolean hasInternet(ConnectivityManager cm, Network n) {
        if (n == null) return false;
        NetworkCapabilities caps = cm.getNetworkCapabilities(n);
        return caps != null
                && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
    }
}
