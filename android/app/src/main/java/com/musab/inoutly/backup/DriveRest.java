package com.musab.inoutly.backup;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Minimal Google Drive v3 REST client for the private appDataFolder. */
final class DriveRest {

    private static final String FILES = "https://www.googleapis.com/drive/v3/files";
    private static final String UPLOAD = "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id";

    private DriveRest() {}

    static void upload(String token, String name, String json) throws BackupException {
        String boundary = "inoutly" + UUID.randomUUID().toString().replace("-", "");
        String metadata;
        try {
            metadata = new JSONObject()
                .put("name", name)
                .put("mimeType", "application/json")
                .put("parents", new JSONArray().put("appDataFolder"))
                .toString();
        } catch (JSONException e) {
            throw new BackupException("Could not prepare the backup.", false);
        }
        String body = "--" + boundary + "\r\n"
            + "Content-Type: application/json; charset=UTF-8\r\n\r\n" + metadata + "\r\n"
            + "--" + boundary + "\r\n"
            + "Content-Type: application/json\r\n\r\n" + json + "\r\n"
            + "--" + boundary + "--";
        request("POST", UPLOAD, token, "multipart/related; boundary=" + boundary, body.getBytes(StandardCharsets.UTF_8));
    }

    /** Deletes the oldest backups so only the newest {@code keep} remain. */
    static void prune(String token, int keep) throws BackupException {
        String url = FILES + "?spaces=appDataFolder&orderBy=" + enc("createdTime desc") + "&pageSize=200&fields=" + enc("files(id,createdTime)");
        String res = request("GET", url, token, null, null);
        try {
            JSONArray files = new JSONObject(res).optJSONArray("files");
            if (files == null) return;
            for (int i = Math.max(keep, 1); i < files.length(); i++) {
                request("DELETE", FILES + "/" + enc(files.getJSONObject(i).getString("id")), token, null, null);
            }
        } catch (JSONException e) {
            // Pruning is best-effort; the backup itself already succeeded.
        }
    }

    private static String request(String method, String url, String token, String contentType, byte[] body) throws BackupException {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(url).openConnection();
            c.setRequestMethod(method);
            c.setConnectTimeout(20_000);
            c.setReadTimeout(60_000);
            c.setRequestProperty("Authorization", "Bearer " + token);
            if (body != null) {
                c.setDoOutput(true);
                c.setRequestProperty("Content-Type", contentType);
                c.setFixedLengthStreamingMode(body.length);
                try (OutputStream out = c.getOutputStream()) {
                    out.write(body);
                }
            }
            int code = c.getResponseCode();
            if (code == 401 || code == 403) {
                throw new BackupException("Google Drive access has expired. Open InOutly → Backup and tap “Back up now”.", false);
            }
            if (code >= 500 || code == 429) throw new BackupException("Google Drive is busy. Will try again.", true);
            if (code >= 300) throw new BackupException("Google Drive error (" + code + ").", false);
            if (code == 204) return "";
            try (InputStream in = c.getInputStream()) {
                return read(in);
            }
        } catch (IOException e) {
            throw new BackupException("No internet connection. Will try again.", true);
        } finally {
            if (c != null) c.disconnect();
        }
    }

    private static String read(InputStream in) throws IOException {
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        byte[] chunk = new byte[8192];
        int n;
        while ((n = in.read(chunk)) != -1) buf.write(chunk, 0, n);
        return buf.toString("UTF-8");
    }

    private static String enc(String s) {
        try {
            return URLEncoder.encode(s, "UTF-8").replace("+", "%20");
        } catch (Exception e) {
            return s;
        }
    }
}
