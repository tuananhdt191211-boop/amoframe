const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
// Dùng chung luật ngày, tiền, âm lịch với web (src/lib/booking.ts, lunar.ts) để hai bên không lệch nhau
config.watchFolders = [...(config.watchFolders ?? []), path.resolve(__dirname, "../src/lib")];
module.exports = config;
