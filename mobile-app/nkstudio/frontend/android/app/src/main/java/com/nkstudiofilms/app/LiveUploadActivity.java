package com.nkstudiofilms.app;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.DocumentsContract;
import android.provider.Settings;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import java.util.HashSet;

/**
 * "Live Upload" screen, opened from the dashboard's link: nkstudiolive://start?t=…&event=…&name=…&api=…
 * Lets the studio pick the Camera Connect folder and start/stop LiveUploadService.
 * Plain native UI so it works without the website bundle or a studio login.
 */
public class LiveUploadActivity extends Activity {
    private static final int PICK_FOLDER = 41;
    private static final int GOLD = Color.parseColor("#E8C766");
    private static final int BG = Color.parseColor("#0A0A0A");
    private static final int MUTED = Color.parseColor("#A8A49A");

    private final Handler ui = new Handler(Looper.getMainLooper());
    private TextView eventText, folderText, statusText, countText, bgText;
    private Button folderBtn, startBtn, bgBtn;

    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            render();
            ui.postDelayed(this, 1000);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(BG);
        buildUi();
        handleLink(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleLink(intent);
    }

    @Override
    protected void onResume() {
        super.onResume();
        ui.post(tick);
    }

    @Override
    protected void onPause() {
        ui.removeCallbacks(tick);
        super.onPause();
    }

    private SharedPreferences prefs() {
        return getSharedPreferences(LiveUploadService.PREFS, MODE_PRIVATE);
    }

    /** Saves the event + token from the deep link. A different event resets the upload history. */
    private void handleLink(Intent intent) {
        Uri data = intent == null ? null : intent.getData();
        if (data == null || !"nkstudiolive".equals(data.getScheme())) {
            render();
            return;
        }
        String token = data.getQueryParameter("t");
        String eventId = data.getQueryParameter("event");
        String name = data.getQueryParameter("name");
        String api = data.getQueryParameter("api");
        if (token == null || eventId == null || api == null || !api.startsWith("https://")) {
            Toast.makeText(this, "This Live Upload link is incomplete — create a new one from the dashboard", Toast.LENGTH_LONG).show();
            render();
            return;
        }
        SharedPreferences p = prefs();
        boolean otherEvent = !eventId.equals(p.getString("eventId", null));
        if (otherEvent && LiveUploadService.running) stopLive();
        SharedPreferences.Editor e = p.edit()
                .putString("token", token)
                .putString("eventId", eventId)
                .putString("eventName", name == null ? "Event" : name)
                .putString("api", api.replaceAll("/+$", ""));
        if (otherEvent) e.putStringSet("seen", new HashSet<>());
        e.apply();
        render();
    }

    /* ---------------- UI ---------------- */

    private int dp(int v) {
        return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()));
    }

    private TextView text(float sp, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        t.setTextColor(color);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(8);
        t.setLayoutParams(lp);
        return t;
    }

    private Button button(String label, boolean primary) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        b.setTextColor(primary ? Color.parseColor("#111111") : GOLD);
        GradientDrawable bg = new GradientDrawable();
        bg.setCornerRadius(dp(28));
        if (primary) bg.setColor(GOLD);
        else bg.setStroke(dp(1), GOLD);
        b.setBackground(bg);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(54));
        lp.topMargin = dp(16);
        b.setLayoutParams(lp);
        return b;
    }

    private void buildUi() {
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(dp(24), dp(40), dp(24), dp(32));

        TextView eyebrow = text(12, GOLD, true);
        eyebrow.setText("NK STUDIO · LIVE UPLOAD");
        eyebrow.setLetterSpacing(0.18f);
        col.addView(eyebrow);

        eventText = text(24, Color.WHITE, true);
        col.addView(eventText);

        countText = text(40, GOLD, true);
        countText.setGravity(Gravity.START);
        col.addView(countText);

        statusText = text(14, MUTED, false);
        col.addView(statusText);

        folderText = text(14, MUTED, false);
        ((LinearLayout.LayoutParams) folderText.getLayoutParams()).topMargin = dp(24);
        col.addView(folderText);

        folderBtn = button("Choose camera folder", false);
        folderBtn.setOnClickListener(v -> pickFolder());
        col.addView(folderBtn);

        startBtn = button("Start Live Upload", true);
        startBtn.setOnClickListener(v -> toggle());
        col.addView(startBtn);

        bgText = text(13, MUTED, false);
        ((LinearLayout.LayoutParams) bgText.getLayoutParams()).topMargin = dp(24);
        col.addView(bgText);

        bgBtn = button("Background settings", false);
        bgBtn.setOnClickListener(v -> openAppSettings());
        col.addView(bgBtn);

        TextView help = text(13, MUTED, false);
        ((LinearLayout.LayoutParams) help.getLayoutParams()).topMargin = dp(28);
        help.setText("How it works\n"
                + "1. In Canon Camera Connect, pair the camera and turn on “Send to smartphone after shot”.\n"
                + "2. Choose the folder Camera Connect saves into (e.g. Pictures › Canon EOS RP).\n"
                + "3. Press Start, then go back to Camera Connect. Every NEW JPEG is uploaded to the event's QR gallery — "
                + "this app does NOT need to stay open, and the screen can be off.\n"
                + "Keep mobile data ON: the camera's Wi-Fi has no internet, so uploads go over mobile data.\n\n"
                + "If uploads only happen when this screen is open, your phone is blocking background work. "
                + "Tap “Background settings” → Battery → choose “Unrestricted” / “No restrictions”. "
                + "On Vivo / Oppo / Realme / Xiaomi / Infinix also turn on “Allow background activity” and “Autostart”.");
        help.setLineSpacing(dp(3), 1f);
        col.addView(help);

        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(BG);
        scroll.setFillViewport(true);
        scroll.addView(col);
        setContentView(scroll);
    }

    private void render() {
        SharedPreferences p = prefs();
        boolean hasLink = p.getString("token", null) != null;
        String tree = p.getString("treeUri", null);
        boolean running = LiveUploadService.running;

        eventText.setText(hasLink ? p.getString("eventName", "Event") : "No event linked yet");
        countText.setText(LiveUploadService.uploaded + " uploaded");
        countText.setVisibility(running || LiveUploadService.uploaded > 0 ? View.VISIBLE : View.GONE);

        String status;
        if (!hasLink) status = "Open the dashboard → Live QR & Raw Uploader → Start Live Upload, then scan the QR with this phone.";
        else if (running) {
            status = "● LIVE — " + LiveUploadService.message;
            if (LiveUploadService.waiting > 0) status += "\n" + LiveUploadService.waiting + " waiting";
            if (LiveUploadService.failed > 0) status += "\n" + LiveUploadService.failed + " failed";
            if (!LiveUploadService.online) status += "\nNo internet — turn on mobile data";
            long last = LiveUploadService.lastScanAt;
            if (last > 0) status += "\nLast check: " + Math.max(0, (System.currentTimeMillis() - last) / 1000) + "s ago";
        } else status = LiveUploadService.message.isEmpty() ? "Not running" : LiveUploadService.message;
        statusText.setText(status);
        statusText.setTextColor(!running ? MUTED : LiveUploadService.online ? Color.parseColor("#6FD89A") : Color.parseColor("#F0B35A"));

        boolean free = backgroundAllowed();
        bgText.setText(free
                ? "Background: allowed ✓ (uploads continue when the app is closed)"
                : "Background: RESTRICTED — uploads may stop when you leave this screen. Tap below → Battery → Unrestricted.");
        bgText.setTextColor(free ? Color.parseColor("#6FD89A") : Color.parseColor("#F0B35A"));

        folderText.setText(tree == null ? "Camera folder: not chosen" : "Camera folder: " + folderLabel(Uri.parse(tree)));
        folderBtn.setEnabled(!running);
        folderBtn.setAlpha(running ? 0.4f : 1f);
        startBtn.setText(running ? "Stop Live Upload" : "Start Live Upload");
        startBtn.setEnabled(hasLink);
        startBtn.setAlpha(hasLink ? 1f : 0.4f);
    }

    private static String folderLabel(Uri tree) {
        try {
            String id = DocumentsContract.getTreeDocumentId(tree); // e.g. "primary:DCIM/EOS RP"
            int colon = id.indexOf(':');
            String path = colon >= 0 ? id.substring(colon + 1) : id;
            return path.isEmpty() ? "Phone storage" : path;
        } catch (Exception e) {
            return tree.getLastPathSegment();
        }
    }

    /* ---------------- Actions ---------------- */

    private void pickFolder() {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        try {
            startActivityForResult(i, PICK_FOLDER);
        } catch (Exception e) {
            Toast.makeText(this, "This phone has no folder picker", Toast.LENGTH_LONG).show();
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != PICK_FOLDER || resultCode != RESULT_OK || data == null || data.getData() == null) return;
        Uri tree = data.getData();
        try {
            getContentResolver().takePersistableUriPermission(tree, Intent.FLAG_GRANT_READ_URI_PERMISSION);
        } catch (SecurityException e) {
            Toast.makeText(this, "Couldn't keep access to that folder — please choose it again", Toast.LENGTH_LONG).show();
            return;
        }
        prefs().edit().putString("treeUri", tree.toString()).putStringSet("seen", new HashSet<>()).apply();
        render();
    }

    private void toggle() {
        if (LiveUploadService.running) {
            stopLive();
            return;
        }
        if (prefs().getString("treeUri", null) == null) {
            Toast.makeText(this, "Choose the camera folder first", Toast.LENGTH_SHORT).show();
            pickFolder();
            return;
        }
        boolean askNotify = Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED;
        if (askNotify) requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 42);
        LiveUploadService.message = "Starting…";
        LiveUploadService.lastScanAt = 0;
        Intent i = new Intent(this, LiveUploadService.class).setAction(LiveUploadService.ACTION_START).putExtra(LiveUploadService.EXTRA_FRESH, true);
        if (Build.VERSION.SDK_INT >= 26) startForegroundService(i);
        else startService(i);
        render();
        // One system dialog at a time: the battery prompt follows the notification prompt
        if (!askNotify) askToRunInBackground();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == 42) askToRunInBackground();
    }

    /* ---------------- Background running (battery optimisation) ---------------- */

    private boolean backgroundAllowed() {
        PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
        return pm == null || pm.isIgnoringBatteryOptimizations(getPackageName());
    }

    /** Shows Android's "Let app always run in background?" dialog once per Start, until allowed. */
    private void askToRunInBackground() {
        if (backgroundAllowed()) return;
        try {
            startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName())));
        } catch (Exception e) {
            openAppSettings();
        }
    }

    private void openAppSettings() {
        try {
            startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())));
        } catch (Exception e) {
            Toast.makeText(this, "Open Settings → Apps → NK Studio → Battery → Unrestricted", Toast.LENGTH_LONG).show();
        }
    }

    private void stopLive() {
        startService(new Intent(this, LiveUploadService.class).setAction(LiveUploadService.ACTION_STOP));
        LiveUploadService.running = false;
        render();
    }
}
