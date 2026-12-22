const { withAppBuildGradle, withGradleProperties } = require('expo/config-plugins');

/**
 * Week 24 Store Requirement Plugin (`withAndroid16KbAlignment`):
 * Ensures uncompressed 16 KB page-aligned native `.so` packaging in APK/AAB
 * (`useLegacyPackaging = false`) and `arm64-v8a` architecture targeting for
 * Android 15+ (API 35+). (`llama.rn` and `whisper.rn` already pass
 * `-DANDROID_SUPPORT_FLEXIBLE_PAGE_SIZES=ON` in their own CMake configs.)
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
    packagingOptions {
        jniLibs {
            useLegacyPackaging = false
        }
    }
}
`;
      mod.modResults.contents = `${contents}\n${block}`;
    }
    return mod;
  });

  return config;
}

module.exports = withAndroid16KbAlignment;
