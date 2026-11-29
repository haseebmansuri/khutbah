// Extends app.json. When KHUTBAH_BASE_URL is set (only for the GitHub Pages
// build, see scripts/deploy-pages.mjs), the web export is built to live under
// that sub-path, e.g. https://<user>.github.io/khutbah/. Local development
// (`npx expo start`) is unaffected: baseUrl applies to exports only.
module.exports = ({ config }) => {
  const baseUrl = process.env.KHUTBAH_BASE_URL;
  if (!baseUrl) return config;
  return { ...config, experiments: { ...config.experiments, baseUrl } };
};
