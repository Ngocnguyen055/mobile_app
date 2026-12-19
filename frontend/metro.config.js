const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
// Expo inlines these values. Never reuse transformed modules across API targets.
config.cacheVersion = [
  config.cacheVersion,
  process.env.EXPO_PUBLIC_API_URL,
  process.env.EXPO_PUBLIC_DAYMATE_SETUP,
].join("|");
config.watchFolders = [...config.watchFolders, path.resolve(__dirname, "../shared")];

module.exports = config;
