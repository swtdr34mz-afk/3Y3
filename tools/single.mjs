// the whole app as one HTML file to try from disk (needs: npm i esbuild). node tools/single.mjs out.html
import { build } from 'esbuild';
import { readFileSync as read, writeFileSync } from 'node:fs';
const js = (await build({ entryPoints: ['web/js/app.js'], bundle: true, format: 'esm', write: false, minify: true, charset: 'utf8' })).outputFiles[0].text.replaceAll('</script', '<\\/script');
const css = read('web/css/app.css', 'utf8').replace(/url\('\.\.\/(fonts\/[^']+)'\)/g, (_, f) => `url(data:font/ttf;base64,${read('web/' + f).toString('base64')})`);
writeFileSync(process.argv[2], read('web/index.html', 'utf8').replace('<link rel="stylesheet" href="css/app.css">', () => `<style>${css}</style>`).replace('<script type="module" src="js/app.js"></script>', () => `<script type="module">${js}</script>`));
