import sharp from 'sharp';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

// Android icon sizes by density
// Adaptive icons need 432x432 base size (108dp x 4 scale factors)
const iconSizes = {
  mdpi: 48,      // 1x
  hdpi: 72,      // 1.5x
  xhdpi: 96,     // 2x
  xxhdpi: 144,   // 3x
  xxxhdpi: 192,  // 4x
};

// Adaptive icon foreground sizes (safe zone is 66% of 432dp)
const adaptiveIconSizes = {
  mdpi: 108,     // 432dp / 4
  hdpi: 162,     // 432dp * 1.5 / 4
  xhdpi: 216,    // 432dp * 2 / 4
  xxhdpi: 324,   // 432dp * 3 / 4
  xxxhdpi: 432,  // 432dp * 4 / 4
};

// Splash screen sizes (portrait and landscape for each density)
const splashSizes = {
  mdpi: { port: { width: 320, height: 480 }, land: { width: 480, height: 320 } },
  hdpi: { port: { width: 480, height: 800 }, land: { width: 800, height: 480 } },
  xhdpi: { port: { width: 720, height: 1280 }, land: { width: 1280, height: 720 } },
  xxhdpi: { port: { width: 1080, height: 1920 }, land: { width: 1920, height: 1080 } },
  xxxhdpi: { port: { width: 1440, height: 2560 }, land: { width: 2560, height: 1440 } },
};

// Background color for icons (dark green from the image description)
const iconBackgroundColor = '#1a4d3a'; // Dark green background
const splashBackgroundColor = '#1a4d3a'; // Same dark green for splash

async function generateIcons(sourceImagePath) {
  console.log('🎨 Generating Android icons...');
  
  const sourceImage = sharp(sourceImagePath);
  const metadata = await sourceImage.metadata();
  
  // Generate icons for each density
  for (const [density, size] of Object.entries(iconSizes)) {
    const mipmapDir = path.join(projectRoot, 'android', 'app', 'src', 'main', 'res', `mipmap-${density}`);
    
    // Ensure directory exists
    if (!fs.existsSync(mipmapDir)) {
      fs.mkdirSync(mipmapDir, { recursive: true });
    }
    
    // Generate ic_launcher.png (standard icon)
    await sourceImage
      .clone()
      .resize(size, size, { fit: 'contain', background: { r: 26, g: 77, b: 58, alpha: 1 } })
      .toFile(path.join(mipmapDir, 'ic_launcher.png'));
    
    // Generate ic_launcher_round.png (round icon - same as standard for now)
    await sourceImage
      .clone()
      .resize(size, size, { fit: 'contain', background: { r: 26, g: 77, b: 58, alpha: 1 } })
      .toFile(path.join(mipmapDir, 'ic_launcher_round.png'));
  }
  
  // Generate adaptive icon foregrounds (larger, centered, with padding)
  // Adaptive icons use a 432dp base size, and the foreground should fit in the safe zone (66% of canvas)
  for (const [density, size] of Object.entries(adaptiveIconSizes)) {
    const mipmapDir = path.join(projectRoot, 'android', 'app', 'src', 'main', 'res', `mipmap-${density}`);
    
    // For adaptive icons, we create a foreground image that will be placed on a background
    // The safe zone is 66% of the canvas, so we'll resize the image to fit within that area
    const safeZoneSize = Math.floor(size * 0.66); // 66% safe zone for adaptive icons
    
    // Create a transparent canvas and composite the resized image in the center
    const padding = Math.floor((size - safeZoneSize) / 2);
    
    // Resize the source image to fit in the safe zone
    const resizedImage = await sourceImage
      .clone()
      .resize(safeZoneSize, safeZoneSize, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .toBuffer();
    
    // Create transparent canvas and composite
    await sharp({
      create: {
        width: size,
        height: size,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 } // Transparent background
      }
    })
      .composite([{
        input: resizedImage,
        left: padding,
        top: padding
      }])
      .png()
      .toFile(path.join(mipmapDir, 'ic_launcher_foreground.png'));
  }
  
  console.log('✅ Icons generated successfully!');
}

async function generateSplashScreens(sourceImagePath) {
  console.log('🖼️  Generating Android splash screens...');
  
  const sourceImage = sharp(sourceImagePath);
  const metadata = await sourceImage.metadata();
  
  // Generate default splash screen (used as fallback)
  const defaultSplashPath = path.join(projectRoot, 'android', 'app', 'src', 'main', 'res', 'drawable', 'splash.png');
  await sourceImage
    .clone()
    .resize(720, 1280, { fit: 'contain', background: { r: 26, g: 77, b: 58, alpha: 1 } })
    .toFile(defaultSplashPath);
  
  // Generate splash screens for each density and orientation
  for (const [density, sizes] of Object.entries(splashSizes)) {
    // Portrait splash screens
    const portDir = path.join(projectRoot, 'android', 'app', 'src', 'main', 'res', `drawable-port-${density}`);
    if (!fs.existsSync(portDir)) {
      fs.mkdirSync(portDir, { recursive: true });
    }
    
    await sourceImage
      .clone()
      .resize(sizes.port.width, sizes.port.height, { 
        fit: 'contain', 
        background: { r: 26, g: 77, b: 58, alpha: 1 } 
      })
      .toFile(path.join(portDir, 'splash.png'));
    
    // Landscape splash screens
    const landDir = path.join(projectRoot, 'android', 'app', 'src', 'main', 'res', `drawable-land-${density}`);
    if (!fs.existsSync(landDir)) {
      fs.mkdirSync(landDir, { recursive: true });
    }
    
    await sourceImage
      .clone()
      .resize(sizes.land.width, sizes.land.height, { 
        fit: 'contain', 
        background: { r: 26, g: 77, b: 58, alpha: 1 } 
      })
      .toFile(path.join(landDir, 'splash.png'));
  }
  
  console.log('✅ Splash screens generated successfully!');
}

async function updateIconBackgroundColor() {
  console.log('🎨 Updating icon background color...');
  
  // Update the background color XML
  const backgroundColorPath = path.join(projectRoot, 'android', 'app', 'src', 'main', 'res', 'values', 'ic_launcher_background.xml');
  const backgroundColorXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">${iconBackgroundColor}</color>
</resources>`;
  
  fs.writeFileSync(backgroundColorPath, backgroundColorXml);
  console.log('✅ Icon background color updated!');
}

async function updateCapacitorConfig() {
  console.log('⚙️  Updating Capacitor configuration...');
  
  const configPath = path.join(projectRoot, 'capacitor.config.json');
  const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
  
  // Update splash screen background color
  if (!config.plugins) {
    config.plugins = {};
  }
  if (!config.plugins.SplashScreen) {
    config.plugins.SplashScreen = {};
  }
  config.plugins.SplashScreen.backgroundColor = splashBackgroundColor;
  config.plugins.SplashScreen.launchShowDuration = 2000;
  
  fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
  console.log('✅ Capacitor configuration updated!');
}

// Main function
async function main() {
  const sourceImagePath = process.argv[2];
  
  if (!sourceImagePath) {
    console.error('❌ Error: Please provide the path to the source PNG image');
    console.log('Usage: node scripts/generate-android-assets.js <path-to-image.png>');
    process.exit(1);
  }
  
  if (!fs.existsSync(sourceImagePath)) {
    console.error(`❌ Error: Source image not found at ${sourceImagePath}`);
    process.exit(1);
  }
  
  try {
    await generateIcons(sourceImagePath);
    await generateSplashScreens(sourceImagePath);
    await updateIconBackgroundColor();
    await updateCapacitorConfig();
    
    console.log('\n🎉 All Android assets generated successfully!');
    console.log('\nNext steps:');
    console.log('1. Review the generated icons in android/app/src/main/res/mipmap-*/');
    console.log('2. Review the generated splash screens in android/app/src/main/res/drawable*/');
    console.log('3. Run: npm run cap:sync');
    console.log('4. Build your APK: npm run android:build');
  } catch (error) {
    console.error('❌ Error generating assets:', error);
    process.exit(1);
  }
}

main();

