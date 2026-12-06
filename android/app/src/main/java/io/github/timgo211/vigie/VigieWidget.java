package io.github.timgo211.vigie;

import android.Manifest;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationManager;
import android.widget.RemoteViews;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.concurrent.Executors;

/**
 * Le widget de l'écran d'accueil : ce qui passe dans les 25 km autour du téléphone.
 *
 * Toutes les 30 minutes (le minimum autorisé par Android), ou quand on touche
 * « ↻ », il prend la dernière position connue du téléphone, demande un résumé
 * au site (/api/resume) et l'affiche. Toucher le reste du widget ouvre Vigie.
 */
public class VigieWidget extends AppWidgetProvider {

    private static final String SITE = "https://vigie-nqs0.onrender.com";
    private static final String ACTION_ACTUALISER = "io.github.timgo211.vigie.ACTUALISER_WIDGET";

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        actualiser(context, manager, ids);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (ACTION_ACTUALISER.equals(intent.getAction())) {
            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            int[] ids = manager.getAppWidgetIds(new ComponentName(context, VigieWidget.class));
            actualiser(context, manager, ids);
        }
    }

    /** Lance la mise à jour en arrière-plan (Android interdit le réseau sur le fil principal). */
    private void actualiser(Context context, AppWidgetManager manager, int[] ids) {
        final PendingResult resultat = goAsync();
        afficher(context, manager, ids, null, "Mise à jour…");
        Executors.newSingleThreadExecutor().execute(() -> {
            try {
                Location position = dernierePosition(context);
                if (position == null) {
                    afficher(context, manager, ids, "Vigie", "Ouvre Vigie et autorise la position pour voir ce qui passe autour de toi.");
                    return;
                }
                String adresse = String.format(Locale.US, "%s/api/resume?lat=%.3f&lon=%.3f", SITE, position.getLatitude(), position.getLongitude());
                JSONObject resume = new JSONObject(lire(adresse));
                String heure = new SimpleDateFormat("HH:mm", Locale.FRANCE).format(new Date());
                afficher(context, manager, ids, resume.optString("titre", "Vigie"), resume.optString("detail", "") + " · " + heure);
            } catch (Exception e) {
                afficher(context, manager, ids, "Vigie", "Pas de réseau pour l'instant. Touche ↻ pour réessayer.");
            } finally {
                resultat.finish();
            }
        });
    }

    /** La dernière position connue du téléphone (sans allumer le GPS), ou null. */
    private static Location dernierePosition(Context context) {
        boolean fine = context.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        boolean approx = context.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        if (!fine && !approx) return null;
        LocationManager lm = (LocationManager) context.getSystemService(Context.LOCATION_SERVICE);
        Location meilleure = null;
        for (String fournisseur : lm.getProviders(true)) {
            try {
                Location l = lm.getLastKnownLocation(fournisseur);
                if (l != null && (meilleure == null || l.getTime() > meilleure.getTime())) meilleure = l;
            } catch (SecurityException ignore) {
                // Permission retirée entre-temps.
            }
        }
        return meilleure;
    }

    private static String lire(String adresse) throws Exception {
        HttpURLConnection connexion = (HttpURLConnection) new URL(adresse).openConnection();
        connexion.setConnectTimeout(10_000);
        connexion.setReadTimeout(15_000);
        try (BufferedReader lecteur = new BufferedReader(new InputStreamReader(connexion.getInputStream(), "UTF-8"))) {
            StringBuilder texte = new StringBuilder();
            String ligne;
            while ((ligne = lecteur.readLine()) != null) texte.append(ligne);
            return texte.toString();
        } finally {
            connexion.disconnect();
        }
    }

    private static void afficher(Context context, AppWidgetManager manager, int[] ids, String titre, String detail) {
        RemoteViews vue = new RemoteViews(context.getPackageName(), R.layout.widget_vigie);
        if (titre != null) vue.setTextViewText(R.id.widget_titre, titre);
        vue.setTextViewText(R.id.widget_detail, detail);

        // Toucher le widget : ouvrir Vigie.
        Intent ouvrir = new Intent(context, MainActivity.class);
        vue.setOnClickPendingIntent(R.id.widget_fond,
            PendingIntent.getActivity(context, 0, ouvrir, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        // Toucher ↻ : mettre à jour tout de suite.
        Intent maj = new Intent(context, VigieWidget.class).setAction(ACTION_ACTUALISER);
        vue.setOnClickPendingIntent(R.id.widget_actualiser,
            PendingIntent.getBroadcast(context, 1, maj, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));

        for (int id : ids) manager.updateAppWidget(id, vue);
    }
}
