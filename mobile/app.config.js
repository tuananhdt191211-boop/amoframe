// Phần chung nằm ở app.json. Bản cài từ web (npm run build:web-app) chạy dưới /studio-app của trang chính;
// bản iOS / Android và lúc chạy thử không dùng đường dẫn này.
module.exports = ({ config }) => (process.env.STUDIO_WEB_BASE ? { ...config, experiments: { ...config.experiments, baseUrl: process.env.STUDIO_WEB_BASE } } : config);
