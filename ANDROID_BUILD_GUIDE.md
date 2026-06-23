# Android APK Build Guide for FunZone

This guide explains how to build an APK for the FunZone Android app using Capacitor.

## Prerequisites

1. **Android Studio** - Latest version installed
2. **Java Development Kit (JDK)** - JDK 17 or higher
3. **Android SDK** - API Level 35 (Android 15) installed via Android Studio SDK Manager
4. **Node.js** - Version 18 or higher
5. **npm** - Comes with Node.js

## Project Configuration

- **App ID**: `com.zoneco.funzone`
- **App Name**: FunZone
- **Target SDK**: API 35 (Android 15)
- **Min SDK**: API 24 (Android 7.0)
- **Backend API**: `https://api.beta.zoneco.org/api`

## Building the APK

### Method 1: Using Android Studio (Recommended)

1. **Build the web assets:**
   ```bash
   npm run build
   ```

2. **Sync Capacitor:**
   ```bash
   npm run cap:sync
   ```

3. **Open in Android Studio:**
   ```bash
   npm run cap:open
   ```
   Or manually open: `File > Open` and select the `android` folder

4. **In Android Studio:**
   - Wait for Gradle sync to complete
   - Go to `Build > Generate Signed Bundle / APK`
   - Select **APK**
   - Create or select a keystore (for release builds)
   - Select **release** build variant
   - Click **Finish**
   - The APK will be generated at: `android/app/build/outputs/apk/release/app-release.apk`

### Method 2: Using Command Line (Debug APK)

1. **Build and sync:**
   ```bash
   npm run android:build:debug
   ```

2. **The debug APK will be at:**
   ```
   android/app/build/outputs/apk/debug/app-debug.apk
   ```

### Method 3: Using Gradle Directly

1. **Navigate to android directory:**
   ```bash
   cd android
   ```

2. **Build debug APK:**
   ```bash
   ./gradlew assembleDebug
   ```

3. **Build release APK (requires signing):**
   ```bash
   ./gradlew assembleRelease
   ```

## Available NPM Scripts

- `npm run build` - Build the web app for production
- `npm run cap:sync` - Build web app and sync with Capacitor
- `npm run cap:copy` - Copy web assets to native projects
- `npm run cap:update` - Update Capacitor dependencies
- `npm run cap:open` - Open Android project in Android Studio
- `npm run android:build` - Build release APK (requires signing)
- `npm run android:build:debug` - Build debug APK

## Signing the APK (For Release)

### Create a Keystore (First Time Only)

```bash
keytool -genkey -v -keystore funzone-release-key.jks -keyalg RSA -keysize 2048 -validity 10000 -alias funzone
```

### Configure Signing in Android Studio

1. Open `android/app/build.gradle`
2. Add signing configuration:
   ```gradle
   android {
       signingConfigs {
           release {
               storeFile file('path/to/your/keystore.jks')
               storePassword 'your-store-password'
               keyAlias 'funzone'
               keyPassword 'your-key-password'
           }
       }
       buildTypes {
           release {
               signingConfig signingConfigs.release
               minifyEnabled false
               proguardFiles getDefaultProguardFile('proguard-android.txt'), 'proguard-rules.pro'
           }
       }
   }
   ```

## Network Configuration

The app is configured to connect to:
- **Backend API**: `https://api.beta.zoneco.org/api`
- Network security is configured in `android/app/src/main/res/xml/network_security_config.xml`
- HTTPS is enforced (cleartext traffic is disabled)

## Troubleshooting

### Gradle Sync Failed
- Ensure Android SDK is properly installed
- Check that API Level 35 is installed in SDK Manager
- Verify JDK version (should be 17+)

### Build Errors
- Clean the project: `cd android && ./gradlew clean`
- Invalidate caches in Android Studio: `File > Invalidate Caches / Restart`
- Re-sync: `npm run cap:sync`

### API Connection Issues
- Verify network security config allows the API domain
- Check that `https://api.beta.zoneco.org` is accessible
- Ensure INTERNET permission is in AndroidManifest.xml

### APK Not Installing
- Ensure the device/emulator has sufficient storage
- Check that the device supports the minimum SDK (API 24)
- For release APKs, ensure proper signing

## Project Structure

```
android/
├── app/
│   ├── build.gradle          # App-level build configuration
│   └── src/main/
│       ├── AndroidManifest.xml
│       ├── java/com/zoneco/funzone/MainActivity.java
│       └── res/
│           ├── xml/
│           │   ├── network_security_config.xml
│           │   └── file_paths.xml
│           └── values/
│               └── strings.xml
├── build.gradle              # Project-level build configuration
├── variables.gradle          # SDK versions and dependencies
└── settings.gradle           # Project settings
```

## Next Steps

1. Test the debug APK on a device or emulator
2. Set up proper signing for release builds
3. Configure app icons and splash screens if needed
4. Test API connectivity with the backend
5. Build and distribute the release APK

## Notes

- The app uses Capacitor 8.x
- Target SDK is API 35 (Android 15) as requested
- The backend URL is hardcoded in the API configuration
- Network security is properly configured for HTTPS connections


