const { withAppBuildGradle } = require("expo/config-plugins");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

const patch = readFileSync(join(__dirname, "react-native-android.gradle"), "utf8");
const usbDemo = readFileSync(join(__dirname, "demo", "usb.gradle"), "utf8");
const online = readFileSync(join(__dirname, "online", "release.gradle"), "utf8");

module.exports = function withReactNativeAndroidFix(config) {
  return withAppBuildGradle(config, (config) => {
    if (!config.modResults.contents.includes("class DynamicArrayPoolFix")) {
      config.modResults.contents += `\n${patch}\n`;
    }
    if (!config.modResults.contents.includes("daymateUsbDemo")) {
      config.modResults.contents += `\n${usbDemo}\n`;
    }
    if (!config.modResults.contents.includes("daymateOnline")) {
      config.modResults.contents += `\n${online}\n`;
    }
    if (!config.modResults.contents.includes("daymateApiOrigin")) {
      config.modResults.contents += `
tasks.matching { it.name == "createBundleReleaseJsAndAssets" }.configureEach {
    inputs.property("daymateApiOrigin", System.getenv("EXPO_PUBLIC_API_URL") ?: "")
    inputs.property("daymateSetup", System.getenv("EXPO_PUBLIC_DAYMATE_SETUP") ?: "")
}
`;
    }
    return config;
  });
};
