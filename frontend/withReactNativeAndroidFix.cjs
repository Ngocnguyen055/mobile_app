const { withAppBuildGradle } = require("expo/config-plugins");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

const patch = readFileSync(join(__dirname, "react-native-android.gradle"), "utf8");
const usbDemo = readFileSync(join(__dirname, "demo", "usb.gradle"), "utf8");

module.exports = function withReactNativeAndroidFix(config) {
  return withAppBuildGradle(config, (config) => {
    if (!config.modResults.contents.includes("class DynamicArrayPoolFix")) {
      config.modResults.contents += `\n${patch}\n`;
    }
    if (!config.modResults.contents.includes("daymateUsbDemo")) {
      config.modResults.contents += `\n${usbDemo}\n`;
    }
    return config;
  });
};
