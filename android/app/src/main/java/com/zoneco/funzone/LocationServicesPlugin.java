package com.zoneco.funzone;

import android.content.Context;
import android.content.Intent;
import android.location.LocationManager;
import android.provider.Settings;

import androidx.core.location.LocationManagerCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Bridges the device location-services (GPS) state and the system Location
 * Settings screen to the web layer. The standard @capacitor/geolocation plugin
 * only reports runtime permission, not whether location services are switched
 * on, so this plugin fills that gap.
 */
@CapacitorPlugin(name = "LocationServices")
public class LocationServicesPlugin extends Plugin {

    /**
     * Reports whether device location services (GPS / network providers) are
     * currently enabled. This is independent of the app's runtime permission.
     */
    @PluginMethod
    public void isEnabled(PluginCall call) {
        Context context = getContext();
        LocationManager locationManager =
                (LocationManager) context.getSystemService(Context.LOCATION_SERVICE);

        boolean enabled =
                locationManager != null && LocationManagerCompat.isLocationEnabled(locationManager);

        JSObject result = new JSObject();
        result.put("enabled", enabled);
        call.resolve(result);
    }

    /**
     * Opens the system Location Settings screen so the user can turn location
     * services on. The caller is responsible for re-checking the state once the
     * user returns to the app.
     */
    @PluginMethod
    public void openSettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception exception) {
            call.reject("Unable to open location settings", exception);
        }
    }
}
