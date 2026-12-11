package com.folioshelf.library;

import android.Manifest;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.pdf.PdfRenderer;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.ParcelFileDescriptor;
import android.provider.Settings;
import android.util.Base64;
import android.webkit.MimeTypeMap;

import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(
    name = "DeviceBooks",
    permissions = {
        @Permission(
            alias = "storage",
            strings = { Manifest.permission.READ_EXTERNAL_STORAGE }
        )
    }
)
public class DeviceBooksPlugin extends Plugin {

    private static final Set<String> BOOK_EXTENSIONS = new HashSet<>(Arrays.asList(
        "pdf", "epub", "docx", "doc", "md", "markdown", "txt", "rtf", "odt", "html", "htm"
    ));

    private static final Set<String> SKIP_TOP_DIRS = new HashSet<>(Arrays.asList(
        "dcim", "pictures", "movies", "music", "ringtones", "notifications",
        "alarms", "podcasts", "recordings", "lost.dir"
    ));

    private final ExecutorService executor = Executors.newFixedThreadPool(2);

    private boolean hasStorageAccess() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            return Environment.isExternalStorageManager();
        }
        return ContextCompat.checkSelfPermission(
            getContext(),
            Manifest.permission.READ_EXTERNAL_STORAGE
        ) == PackageManager.PERMISSION_GRANTED;
    }

    @PluginMethod
    public void checkPermission(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("granted", hasStorageAccess());
        ret.put("androidVersion", Build.VERSION.SDK_INT);
        call.resolve(ret);
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        if (hasStorageAccess()) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            ret.put("openedSettings", false);
            call.resolve(ret);
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            try {
                Intent intent = new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION);
                intent.setData(Uri.parse("package:" + getContext().getPackageName()));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);
            } catch (Exception e) {
                Intent fallback = new Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION);
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(fallback);
            }
            JSObject ret = new JSObject();
            ret.put("granted", false);
            ret.put("openedSettings", true);
            call.resolve(ret);
        } else {
            requestPermissionForAlias("storage", call, "storagePermissionCallback");
        }
    }

    @PermissionCallback
    private void storagePermissionCallback(PluginCall call) {
        boolean granted = getPermissionState("storage") == PermissionState.GRANTED || hasStorageAccess();
        JSObject ret = new JSObject();
        ret.put("granted", granted);
        ret.put("openedSettings", false);
        call.resolve(ret);
    }

    @PluginMethod
    public void scanBooks(PluginCall call) {
        if (!hasStorageAccess()) {
            call.reject("Storage permission not granted");
            return;
        }

        executor.execute(() -> {
            try {
                File root = Environment.getExternalStorageDirectory();
                List<File> found = new ArrayList<>();
                Set<String> seenCanonical = new HashSet<>();

                if (root != null && root.exists() && root.canRead()) {
                    walkDirectory(root, root, 0, found, seenCanonical);
                }

                // Sort newest modified first
                Collections.sort(found, (a, b) -> Long.compare(b.lastModified(), a.lastModified()));

                JSArray booksArr = new JSArray();
                for (File f : found) {
                    String name = f.getName();
                    int dot = name.lastIndexOf('.');
                    String ext = dot >= 0 ? name.substring(dot + 1).toLowerCase(Locale.ROOT) : "";
                    File parent = f.getParentFile();
                    String folderName = (parent != null && !parent.equals(root))
                        ? parent.getName()
                        : "Internal Storage";

                    JSObject item = new JSObject();
                    item.put("path", f.getAbsolutePath());
                    item.put("fileName", name);
                    item.put("folderName", folderName);
                    item.put("size", f.length());
                    item.put("modifiedAt", f.lastModified());
                    item.put("extension", ext);
                    booksArr.put(item);
                }

                JSObject result = new JSObject();
                result.put("books", booksArr);
                result.put("scannedCount", found.size());
                call.resolve(result);
            } catch (Exception e) {
                call.reject("Failed to scan device storage: " + e.getMessage(), e);
            }
        });
    }

    private void walkDirectory(
        File dir,
        File root,
        int depth,
        List<File> out,
        Set<String> seenCanonical
    ) {
        if (depth > 8 || out.size() >= 2500) return;

        File[] children = dir.listFiles();
        if (children == null) return;

        for (File child : children) {
            String name = child.getName();
            if (name.startsWith(".") || name.startsWith("~$")) continue;

            if (child.isDirectory()) {
                String lower = name.toLowerCase(Locale.ROOT);
                // Skip media-only top folders for fast scanning
                if (depth == 0 && SKIP_TOP_DIRS.contains(lower)) {
                    continue;
                }
                // Inside Android/, only scan Android/media (where WhatsApp/Telegram docs live), skip data & obb
                if (depth == 0 && lower.equals("android")) {
                    File mediaDir = new File(child, "media");
                    if (mediaDir.exists() && mediaDir.isDirectory()) {
                        walkDirectory(mediaDir, root, depth + 2, out, seenCanonical);
                    }
                    continue;
                }
                if (lower.equals("cache") || lower.equals("temp") || lower.equals("thumbnails") || lower.equals("node_modules")) {
                    continue;
                }
                walkDirectory(child, root, depth + 1, out, seenCanonical);
            } else if (child.isFile() && child.length() > 0 && child.canRead()) {
                int dot = name.lastIndexOf('.');
                if (dot <= 0 || dot == name.length() - 1) continue;
                String ext = name.substring(dot + 1).toLowerCase(Locale.ROOT);
                if (!BOOK_EXTENSIONS.contains(ext)) continue;

                try {
                    String key = child.getCanonicalPath();
                    if (seenCanonical.add(key)) {
                        out.add(child);
                    }
                } catch (Exception ignored) {
                    if (seenCanonical.add(child.getAbsolutePath())) {
                        out.add(child);
                    }
                }
            }
        }
    }

    @PluginMethod
    public void renderPdfThumbnail(PluginCall call) {
        String path = call.getString("path");
        int maxWidth = call.getInt("maxWidth", 300);
        if (path == null || path.isEmpty()) {
            call.reject("Missing path");
            return;
        }

        executor.execute(() -> {
            ParcelFileDescriptor pfd = null;
            PdfRenderer renderer = null;
            PdfRenderer.Page page = null;
            try {
                File file = new File(path);
                if (!file.exists() || !file.canRead()) {
                    call.resolve(new JSObject());
                    return;
                }

                pfd = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
                renderer = new PdfRenderer(pfd);
                int pageCount = renderer.getPageCount();
                if (pageCount <= 0) {
                    call.resolve(new JSObject());
                    return;
                }

                page = renderer.openPage(0);
                int srcW = Math.max(1, page.getWidth());
                int srcH = Math.max(1, page.getHeight());
                float scale = Math.min(2.0f, (float) maxWidth / (float) srcW);
                int dstW = Math.max(1, Math.round(srcW * scale));
                int dstH = Math.max(1, Math.round(srcH * scale));

                Bitmap bitmap = Bitmap.createBitmap(dstW, dstH, Bitmap.Config.ARGB_8888);
                Canvas canvas = new Canvas(bitmap);
                canvas.drawColor(Color.WHITE);
                page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);

                ByteArrayOutputStream baos = new ByteArrayOutputStream();
                bitmap.compress(Bitmap.CompressFormat.JPEG, 78, baos);
                bitmap.recycle();

                String b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
                JSObject ret = new JSObject();
                ret.put("coverDataUrl", "data:image/jpeg;base64," + b64);
                ret.put("pageCount", pageCount);
                call.resolve(ret);
            } catch (Exception e) {
                // Encrypted or malformed PDF: return empty so app falls back to cloth cover
                call.resolve(new JSObject());
            } finally {
                try { if (page != null) page.close(); } catch (Exception ignored) {}
                try { if (renderer != null) renderer.close(); } catch (Exception ignored) {}
                try { if (pfd != null) pfd.close(); } catch (Exception ignored) {}
            }
        });
    }

    @PluginMethod
    public void readFileBase64(PluginCall call) {
        String path = call.getString("path");
        if (path == null || path.isEmpty()) {
            call.reject("Missing path");
            return;
        }

        executor.execute(() -> {
            try {
                File file = new File(path);
                if (!file.exists() || !file.canRead()) {
                    call.reject("File not found or unreadable");
                    return;
                }
                byte[] buffer = new byte[(int) file.length()];
                try (FileInputStream fis = new FileInputStream(file)) {
                    int offset = 0;
                    int read;
                    while (offset < buffer.length && (read = fis.read(buffer, offset, buffer.length - offset)) != -1) {
                        offset += read;
                    }
                }
                String ext = MimeTypeMap.getFileExtensionFromUrl(Uri.fromFile(file).toString());
                String mime = ext != null ? MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext.toLowerCase(Locale.ROOT)) : null;

                JSObject ret = new JSObject();
                ret.put("data", Base64.encodeToString(buffer, Base64.NO_WRAP));
                ret.put("mimeType", mime != null ? mime : "application/octet-stream");
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Failed to read file: " + e.getMessage(), e);
            }
        });
    }

    @PluginMethod
    public void openWithSystemApp(PluginCall call) {
        String path = call.getString("path");
        String mimeType = call.getString("mimeType");
        if (path == null || path.isEmpty()) {
            call.reject("Missing path");
            return;
        }
        try {
            Context ctx = getContext();
            File file = new File(path);
            Uri uri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", file);
            if (mimeType == null || mimeType.isEmpty()) {
                String ext = MimeTypeMap.getFileExtensionFromUrl(Uri.fromFile(file).toString());
                mimeType = ext != null ? MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext.toLowerCase(Locale.ROOT)) : "*/*";
            }
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(uri, mimeType != null ? mimeType : "*/*");
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(Intent.createChooser(intent, "Open document with"));

            JSObject ret = new JSObject();
            ret.put("opened", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Could not open with external app: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void shareFile(PluginCall call) {
        String path = call.getString("path");
        String base64Data = call.getString("base64Data");
        String fileName = call.getString("fileName", "document");
        String title = call.getString("title", fileName);
        String mimeType = call.getString("mimeType");

        executor.execute(() -> {
            try {
                Context ctx = getContext();
                File targetFile = null;

                if (path != null && !path.isEmpty()) {
                    File direct = new File(path);
                    if (direct.exists() && direct.canRead()) {
                        targetFile = direct;
                    }
                }

                if (targetFile == null && base64Data != null && !base64Data.isEmpty()) {
                    File cacheDir = new File(ctx.getCacheDir(), "shared_books");
                    if (!cacheDir.exists()) {
                        //noinspection ResultOfMethodCallIgnored
                        cacheDir.mkdirs();
                    }
                    String safeName = fileName.replaceAll("[\\\\/:*?\"<>|]", "_");
                    if (safeName.isEmpty()) safeName = "document";
                    targetFile = new File(cacheDir, safeName);
                    byte[] bytes = Base64.decode(base64Data, Base64.DEFAULT);
                    try (FileOutputStream fos = new FileOutputStream(targetFile)) {
                        fos.write(bytes);
                    }
                }

                if (targetFile == null || !targetFile.exists()) {
                    call.reject("File not available to share");
                    return;
                }

                String resolvedMime = mimeType;
                if (resolvedMime == null || resolvedMime.isEmpty() || resolvedMime.equals("application/octet-stream")) {
                    String ext = MimeTypeMap.getFileExtensionFromUrl(Uri.fromFile(targetFile).toString());
                    if (ext != null && !ext.isEmpty()) {
                        String guessed = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext.toLowerCase(Locale.ROOT));
                        if (guessed != null && !guessed.isEmpty()) {
                            resolvedMime = guessed;
                        }
                    }
                }
                if (resolvedMime == null || resolvedMime.isEmpty()) {
                    resolvedMime = "*/*";
                }

                Uri uri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", targetFile);
                Intent shareIntent = new Intent(Intent.ACTION_SEND);
                shareIntent.setType(resolvedMime);
                shareIntent.putExtra(Intent.EXTRA_STREAM, uri);
                shareIntent.putExtra(Intent.EXTRA_SUBJECT, title);
                shareIntent.putExtra(Intent.EXTRA_TEXT, title);
                shareIntent.setClipData(ClipData.newRawUri(title, uri));
                shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

                Intent chooser = Intent.createChooser(shareIntent, "Share \"" + title + "\" via");
                chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                ctx.startActivity(chooser);

                JSObject ret = new JSObject();
                ret.put("shared", true);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Could not share document: " + e.getMessage(), e);
            }
        });
    }
}
