// Packages the Vantage desktop app for macOS (Apple Silicon and Intel).
// Run `npm run package:mac` after `npx vite build`. Output: release/.
// Works on any OS; on a Mac you can sign it with `codesign --force --deep -s - <app>`,
// elsewhere scripts/sign-and-zip-mac.sh does the same with rcodesign.
const path = require('path');
const { packager } = require('@electron/packager');

const root = path.join(__dirname, '..');
const keep = [/^\/dist(\/|$)/, /^\/electron(\/|$)/, /^\/package\.json$/];

(async () => {
  const arches = (process.env.MAC_ARCH || 'arm64,x64').split(',');
  for (const arch of arches) {
    const paths = await packager({
      dir: root,
      out: path.join(root, 'release'),
      overwrite: true,
      platform: 'darwin',
      arch,
      name: 'Vantage',
      executableName: 'Vantage',
      appBundleId: 'app.vantage.studio',
      appCategoryType: 'public.app-category.graphics-design',
      appCopyright: 'Vantage',
      appVersion: require(path.join(root, 'package.json')).version,
      icon: path.join(root, 'build', 'icon.icns'),
      prune: false,
      asar: true,
      // Only the built app and the desktop shell go in; nothing else from the repo.
      ignore: (file) => file !== '' && !keep.some((re) => re.test(file)),
      darwinDarkModeSupport: true,
    });
    console.log('packaged', paths.join(', '));
  }
})().catch((e) => { console.error(e); process.exit(1); });
