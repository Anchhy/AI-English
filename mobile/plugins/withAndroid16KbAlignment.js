const { withAppBuildGradle, withGradleProperties } = require('expo/config-plugins');

/**
 * Week 24 Store Requirement Plugin (`withAndroid16KbAlignment`):
 * Configures Android Gradle packaging and NDK linker flags so native `.so` libraries
 * (`libllama.so`, `libwhisper.so`, `libsqlite3.so`) align ELF LOAD segments to 16 KB
 * (`16384` bytes) and ship uncompressed in APK/AAB as mandated by Google Play for
 * Android 15+ (API 35+) 16 KB page-size devices.
 */
function withAndroid16KbAlignment(config) {
  config = withGradleProperties(config, (mod) => {
    const props = mod.modResults;
    const upsert = (key, value) => {
      const idx = props.findIndex((p) => p.type === 'property' && p.key === key);
      if (idx >= 0) {
        props[idx].value = value;
      } else {
        props.push({ type: 'property', key, value });
      }
    };
    upsert('reactNativeArchitectures', 'arm64-v8a');
    return mod;
  });

  config = withAppBuildGradle(config, (mod) => {
    let contents = mod.modResults.contents;
    const marker = '// [PocketEnglishTutor 16KB Page Alignment]';
    if (!contents.includes(marker)) {
      const block = `
${marker}
android {
    packaging {
        jniLibs {
            useLegacyPackaging = false
        }
    }
    defaultConfig {
        externalNativeBuild {
            cmake {
                arguments "-DANDROID_SUPPORT_FLEXIBLE_PAGE_SIZES=ON"
                cFlags "-Wl,-z,max-page-size=16384"
                cppFlags "-Wl,-z,max-page-size=16384"
            }
        }
    }
}
`;
      contents = `${contents}\n${block}`;
      mod.modResults.contents = contents;
    }
    return mod;
  });

  return config;
}

module.exports = withAndroid16KbAlignment;
