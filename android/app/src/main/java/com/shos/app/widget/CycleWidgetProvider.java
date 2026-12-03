package com.shos.app.widget;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;
import android.net.Uri;
import com.shos.app.R;

public class CycleWidgetProvider extends ResizingWidgetProvider {

    private static final String PREFS_NAME = "shos_widget_prefs";
    private static final String KEY_CYCLE_DAY = "cycle_day";
    private static final String KEY_CYCLE_PHASE = "cycle_phase";
    private static final String KEY_NEXT_PERIOD = "next_period";
    private static final String KEY_FLOW = "cycle_flow";

// CHANGED 5 Oct 2026 (t059 follow-on) - the pre-formatted one-line wording for a
// Redacted widget, decided in JS. Distinct per provider because all seven share
// ONE SharedPreferences file, so a shared key name would overwrite itself.
private static final String KEY_REDACTED_TEXT = "redacted_text_cycle";



    /**
     * The "no data available" RemoteViews. Contains no user data at all, so
     * pushing it can neither write to the plaintext sink nor disclose anything
     * to the launcher process. See res/layout/widget_unavailable.xml.
     */
    private static RemoteViews unavailableViews(Context context) {
        return new RemoteViews(context.getPackageName(), R.layout.widget_unavailable);
    }
    @Override
    protected void render(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        // Boot-blank latch (3 Dec 2026): a launcher re-render after boot must not
        // republish Full-tier data from prefs before the app pushes again.
        if (WidgetPrefs.isBootBlank(context)) {
            WidgetBootReceiver.blankWidget(context, getClass(), R.layout.cycle_widget);
            return;
        }
        SharedPreferences prefs = WidgetPrefs.get(context);
        // CHANGED 1 Oct 2026 (t046) - fail closed. WidgetPrefs.get() returns null
        // rather than falling back to a plaintext store; see its own comment for
        // why that fallback was wrong. Returning here leaves the widget showing
        // whatever Android last rendered and writes nothing new, which is the
        // correct trade: a stale widget is visible and fixable, a plaintext file
        // of sexual-health data is neither.
        if (prefs == null) {
            // Fail-closed, but never leave the host with nothing. See
            // R.layout.widget_unavailable: a provider that returns before
            // updateAppWidget() leaves the launcher showing its own
            // "Can't load widget", which is indistinguishable from a broken
            // widget. This pushes a layout containing NO user data, so the
            // privacy decision in WidgetPrefs is unchanged - nothing is written
            // in plaintext and nothing is disclosed to the launcher process.
            appWidgetManager.updateAppWidget(appWidgetId, unavailableViews(context));
            return;
        }
        int cycleDay = prefs.getInt(KEY_CYCLE_DAY, 0);
        String phase = prefs.getString(KEY_CYCLE_PHASE, "No cycle data");
        String nextPeriod = prefs.getString(KEY_NEXT_PERIOD, "—");
        String flow = prefs.getString(KEY_FLOW, "");

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.cycle_widget);

            // CHANGED 5 Oct 2026 (t059 follow-on) - honour the Redacted tier.
            //
            // sendWidgetUpdate filters the payload, but filtering protects the PAYLOAD
            // and only the provider decides what is RENDERED. The ids are named rather
            // than discovered because RemoteViews is an IPC serialization stub and
            // cannot iterate a view tree.
            // HOISTED 6 Oct 2026 - the root tap target is attached BEFORE the
        // Redacted branch, not after it. Every data provider attached it
        // below the Redacted early-return, so at a Redacted tier the widget
        // rendered but had NO tap target at all - and the owner had set every
        // widget to Redacted. It depends only on `context` and `appWidgetId`,
        // never on the data, so one copy here is correct for every tier.
        Intent intent = new Intent(context, com.shos.app.MainActivity.class);

        // ACTION_VIEW IS LOAD-BEARING, not decoration. Capacitor's own App

        // plugin drops any intent arriving through onNewIntent that is not an

        // ACTION_VIEW - AppPlugin.java:148 does `if (!Intent.ACTION_VIEW.equals

        // (action) || url == null) return;` - so a bare setData() intent never

        // emits appUrlOpen and the tap silently does nothing on a warm app.

        // Verified at source in node_modules/@capacitor/app, not inferred.

        intent.setAction(Intent.ACTION_VIEW);
        intent.setData(Uri.parse("com.shos.app://healthcare?subTab=menstrualHealth"));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        android.app.PendingIntent pendingIntent = android.app.PendingIntent.getActivity(
        context,
        appWidgetId, intent, android.app.PendingIntent.FLAG_UPDATE_CURRENT | android.app.PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(R.id.widget_root, pendingIntent);
String redactedText = prefs.getString(KEY_REDACTED_TEXT, "");
        int wDp = WidgetTextFit.widthDp(context, appWidgetManager, appWidgetId);
        if (redactedText != null && !redactedText.isEmpty()) {
                views.setTextViewText(R.id.widget_cycle_title, redactedText);
            views.setViewVisibility(R.id.widget_cycle_phase, android.view.View.GONE);
views.setViewVisibility(R.id.widget_next_period, android.view.View.GONE);
views.setViewVisibility(R.id.widget_cycle_flow, android.view.View.GONE);
                WidgetTextFit.fit(views, context, R.id.widget_cycle_title, redactedText, wDp, 16f, 2);
                appWidgetManager.updateAppWidget(appWidgetId, views);
                return;
            }

        if (cycleDay > 0) {
            // ADDED 18 Oct 2026 - restores visibility for the two fields the
            // Redacted branch above set GONE. RemoteViews recycles the view when
            // the layout id matches and applies only the new RemoteViews' actions,
            // so a view hidden there stays hidden until something sets it VISIBLE.
            // This branch and the no-data branch below each need their own: a
            // branch that renders values without restoring visibility reproduces
            // the defect just as completely as one that renders nothing.
            views.setViewVisibility(R.id.widget_cycle_phase, android.view.View.VISIBLE);
            views.setViewVisibility(R.id.widget_next_period, android.view.View.VISIBLE);
            views.setTextViewText(R.id.widget_cycle_title, "Cycle Day " + cycleDay);
            views.setTextViewText(R.id.widget_cycle_phase, phase);
            views.setTextViewText(R.id.widget_next_period, "Next period: " + nextPeriod);
            if (flow != null && !flow.isEmpty()) {
                views.setTextViewText(R.id.widget_cycle_flow, "Flow: " + flow);
                views.setViewVisibility(R.id.widget_cycle_flow, android.view.View.VISIBLE);
            } else {
                views.setViewVisibility(R.id.widget_cycle_flow, android.view.View.GONE);
            }
            WidgetTextFit.fit(views, context, R.id.widget_cycle_phase, phase, wDp, 18f, 2);
            WidgetTextFit.fit(views, context, R.id.widget_next_period, "Next period: " + nextPeriod, wDp, 12f, 2);
        } else {
            views.setViewVisibility(R.id.widget_cycle_phase, android.view.View.VISIBLE);
            views.setViewVisibility(R.id.widget_next_period, android.view.View.VISIBLE);
            views.setTextViewText(R.id.widget_cycle_title, "Menstrual Cycle");
            // CHANGED 3 Dec 2026 (owner decision, widget design audit). The old
            // "Tracking off or no data" made the empty tile sound like a fault.
            // This is truthful whether tracking is off or on with nothing
            // recorded, and it matches the provider's own no-data default.
            views.setTextViewText(R.id.widget_cycle_phase, "No cycle data");
            views.setTextViewText(R.id.widget_next_period, "");
            views.setViewVisibility(R.id.widget_cycle_flow, android.view.View.GONE);
        }

        // Click opens Healthcare > Menstrual tab

        appWidgetManager.updateAppWidget(appWidgetId, views);
    }

    public static void updateCycle(Context context, int day, String phase, String nextPeriod,
                                  String flow, String redactedText) {
        SharedPreferences prefs = WidgetPrefs.get(context);
        // CHANGED 1 Oct 2026 (t046) - fail closed. WidgetPrefs.get() returns null
        // rather than falling back to a plaintext store; see its own comment for
        // why that fallback was wrong. Returning here leaves the widget showing
        // whatever Android last rendered and writes nothing new, which is the
        // correct trade: a stale widget is visible and fixable, a plaintext file
        // of sexual-health data is neither.
        if (prefs == null) return; // no instance in scope here; the per-instance
            // updateAppWidget() above is what pushes the fallback
        prefs.edit()
            .putInt(KEY_CYCLE_DAY, day)
            .putString(KEY_CYCLE_PHASE, phase)
            .putString(KEY_NEXT_PERIOD, nextPeriod)
            .putString(KEY_FLOW, flow == null ? "" : flow)
            .putString(KEY_REDACTED_TEXT, redactedText == null ? "" : redactedText)
            .apply();

        AppWidgetManager appWidgetManager = AppWidgetManager.getInstance(context);
        int[] ids = appWidgetManager.getAppWidgetIds(
            new android.content.ComponentName(context, CycleWidgetProvider.class));
        for (int id : ids) {
            new CycleWidgetProvider().render(context, appWidgetManager, id);
        }
    }
}
