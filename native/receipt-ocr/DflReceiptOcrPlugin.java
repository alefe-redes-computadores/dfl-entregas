package com.dfl.entregas;

import android.app.Activity;
import android.content.Intent;
import android.graphics.BitmapFactory;
import android.net.Uri;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;
import java.io.InputStream;
import java.util.concurrent.atomic.AtomicBoolean;

/** Explicit user-selected document; no photo storage, upload, broad storage permission or cloud OCR. */
@CapacitorPlugin(name = "DflReceiptOcr")
public class DflReceiptOcrPlugin extends Plugin {
    private final AtomicBoolean busy = new AtomicBoolean(false);
    @PluginMethod
    public void readPhoto(PluginCall call) {
        if (!busy.compareAndSet(false, true)) { call.reject("Leitura já em andamento."); return; }
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.setType("image/*");
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try { startActivityForResult(call, intent, "onPhoto"); }
        catch (Exception error) { busy.set(false); call.reject("Não foi possível abrir a galeria."); }
    }
    @ActivityCallback
    private void onPhoto(PluginCall call, ActivityResult result) {
        if (call == null) { busy.set(false); return; }
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            busy.set(false); JSObject value = new JSObject(); value.put("cancelled", true); call.resolve(value); return;
        }
        Uri uri = result.getData().getData();
        if (uri == null || !"content".equals(uri.getScheme())) { busy.set(false); call.reject("Imagem indisponível."); return; }
        new Thread(() -> recognize(call, uri), "dfl-receipt-ocr").start();
    }
    private void recognize(PluginCall call, Uri uri) {
        TextRecognizer recognizer = null;
        try {
            BitmapFactory.Options bounds = new BitmapFactory.Options(); bounds.inJustDecodeBounds = true;
            try (InputStream stream = getContext().getContentResolver().openInputStream(uri)) {
                if (stream == null) throw new IllegalArgumentException();
                BitmapFactory.decodeStream(stream, null, bounds);
            }
            if (bounds.outWidth <= 0 || bounds.outHeight <= 0 || (long) bounds.outWidth * bounds.outHeight > 24000000L) {
                busy.set(false); call.reject("Imagem muito grande ou inválida. Recorte o cupom e tente novamente."); return;
            }
            InputImage image = InputImage.fromFilePath(getContext(), uri);
            recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
            final TextRecognizer client = recognizer;
            client.process(image).addOnSuccessListener(text -> {
                String value = text.getText();
                if (value.length() > 24000) call.reject("Texto muito longo. Recorte o cupom.");
                else { JSObject response = new JSObject(); response.put("text", value); call.resolve(response); }
            }).addOnFailureListener(error -> call.reject("Não foi possível reconhecer o texto."))
              .addOnCompleteListener(task -> { client.close(); busy.set(false); });
        } catch (Exception | OutOfMemoryError error) {
            if (recognizer != null) recognizer.close();
            busy.set(false); call.reject("Imagem não pôde ser lida. Tente uma foto menor e nítida.");
        }
    }
}
