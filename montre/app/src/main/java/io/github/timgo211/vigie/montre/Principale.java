package io.github.timgo211.vigie.montre;

import android.Manifest;
import android.app.Activity;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.location.Location;
import android.location.LocationManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Locale;

/**
 * Vigie sur la montre : ce qui passe au-dessus de toi (25 km), mis à jour chaque minute
 * tant que l'écran est allumé. Les données viennent du site Vigie (/api/resume).
 */
public class Principale extends Activity {
    private static final String SITE = "https://vigie-nqs0.onrender.com";
    private static final long INTERVALLE_MS = 60_000;

    private TextView titre;
    private TextView liste;
    private TextView etat;
    private final Handler minuteur = new Handler(Looper.getMainLooper());
    private final Runnable rafraichir = new Runnable() {
        @Override public void run() {
            charger();
            minuteur.postDelayed(this, INTERVALLE_MS);
        }
    };

    @Override
    protected void onCreate(Bundle etatSauve) {
        super.onCreate(etatSauve);
        // Mise en page simple, faite en code (écran rond : marges larges et texte centré).
        LinearLayout colonne = new LinearLayout(this);
        colonne.setOrientation(LinearLayout.VERTICAL);
        colonne.setGravity(Gravity.CENTER_HORIZONTAL);
        int marge = (int) (getResources().getDisplayMetrics().widthPixels * 0.12);
        colonne.setPadding(marge, marge / 2, marge, marge);

        TextView nom = texte("Vigie", 13, Color.parseColor("#93C5FD"));
        titre = texte("…", 18, Color.WHITE);
        titre.setTypeface(Typeface.DEFAULT_BOLD);
        liste = texte("", 13, Color.parseColor("#E5E7EB"));
        liste.setGravity(Gravity.START);
        etat = texte("Recherche de ta position…", 11, Color.parseColor("#9CA3AF"));
        Button bouton = new Button(this);
        bouton.setText("Actualiser");
        bouton.setOnClickListener(v -> charger());

        colonne.addView(nom);
        colonne.addView(titre);
        colonne.addView(liste);
        colonne.addView(etat);
        colonne.addView(bouton);
        ScrollView defilement = new ScrollView(this);
        defilement.setBackgroundColor(Color.BLACK);
        defilement.addView(colonne);
        setContentView(defilement);

        // Montrer tout de suite le dernier résultat connu (en attendant le réseau).
        SharedPreferences p = getSharedPreferences("vigie", MODE_PRIVATE);
        String dernier = p.getString("dernier", null);
        if (dernier != null) afficher(dernier, true);
    }

    private TextView texte(String contenu, int taille, int couleur) {
        TextView t = new TextView(this);
        t.setText(contenu);
        t.setTextSize(taille);
        t.setTextColor(couleur);
        t.setGravity(Gravity.CENTER_HORIZONTAL);
        t.setPadding(0, 6, 0, 6);
        return t;
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION}, 1);
        }
        minuteur.post(rafraichir);
    }

    @Override
    protected void onPause() {
        super.onPause();
        // Écran éteint ou appli quittée : on arrête (batterie).
        minuteur.removeCallbacks(rafraichir);
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] permissions, int[] resultats) {
        super.onRequestPermissionsResult(code, permissions, resultats);
        charger();
    }

    /** La dernière position connue de la montre (ou du téléphone relié), sans allumer le GPS longtemps. */
    private Location position() {
        if (checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) != PackageManager.PERMISSION_GRANTED) return null;
        LocationManager lm = (LocationManager) getSystemService(LOCATION_SERVICE);
        Location meilleure = null;
        try {
            for (String fournisseur : lm.getProviders(true)) {
                Location l = lm.getLastKnownLocation(fournisseur);
                if (l != null && (meilleure == null || l.getTime() > meilleure.getTime())) meilleure = l;
            }
            // Rien en mémoire : demander une position une seule fois, on réessaiera à la prochaine minute.
            if (meilleure == null && !lm.getProviders(true).isEmpty()) {
                lm.getCurrentLocation(lm.getProviders(true).get(0), null, getMainExecutor(), l -> { if (l != null) charger(); });
            }
        } catch (SecurityException e) {
            return null;
        }
        return meilleure;
    }

    private void charger() {
        Location ici = position();
        if (ici == null) {
            etat.setText("Position inconnue : autorise la localisation (Paramètres → Applis → Vigie).");
            return;
        }
        etat.setText("Mise à jour…");
        final String adresse = String.format(Locale.US, "%s/api/resume?lat=%.4f&lon=%.4f", SITE, ici.getLatitude(), ici.getLongitude());
        new Thread(() -> {
            try {
                HttpURLConnection c = (HttpURLConnection) new URL(adresse).openConnection();
                // Le serveur gratuit peut mettre ~1 min à se réveiller.
                c.setConnectTimeout(20_000);
                c.setReadTimeout(60_000);
                StringBuilder sb = new StringBuilder();
                try (BufferedReader r = new BufferedReader(new InputStreamReader(c.getInputStream(), "UTF-8"))) {
                    String ligne;
                    while ((ligne = r.readLine()) != null) sb.append(ligne);
                }
                final String json = sb.toString();
                getSharedPreferences("vigie", MODE_PRIVATE).edit().putString("dernier", json).apply();
                runOnUiThread(() -> afficher(json, false));
            } catch (Exception e) {
                runOnUiThread(() -> etat.setText("Pas de réseau ou serveur endormi. Nouvel essai dans 1 min."));
            }
        }).start();
    }

    private void afficher(String json, boolean ancien) {
        try {
            JSONObject r = new JSONObject(json);
            titre.setText(r.optString("titre", "…"));
            JSONArray proches = r.optJSONArray("proches");
            StringBuilder sb = new StringBuilder();
            if (proches != null && proches.length() > 0) {
                for (int i = 0; i < proches.length(); i++) {
                    JSONObject a = proches.getJSONObject(i);
                    sb.append("✈ ").append(a.optString("nom"));
                    if (!a.isNull("type") && a.has("type")) sb.append(" (").append(a.optString("type")).append(")");
                    sb.append("\n   ").append(String.format(Locale.FRANCE, "%.1f km", a.optDouble("distanceKm")));
                    if (!a.isNull("altitudeM") && a.has("altitudeM")) sb.append(String.format(Locale.FRANCE, " · %,d m", a.optInt("altitudeM")));
                    sb.append("\n");
                }
            } else {
                sb.append(r.optString("detail", ""));
            }
            liste.setText(sb.toString().trim());
            etat.setText(ancien ? "Dernier résultat enregistré" : "Mis à jour à " + new java.text.SimpleDateFormat("HH:mm", Locale.FRANCE).format(new java.util.Date()));
        } catch (Exception e) {
            etat.setText("Réponse illisible.");
        }
    }
}
