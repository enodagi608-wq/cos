import { createRequire } from 'node:module';

const appRequire = createRequire(import.meta.url);
let tailwindPostcss = '@tailwindcss/postcss';
try {
  tailwindPostcss = appRequire.resolve('@tailwindcss/postcss');
} catch {
  const webRequire = createRequire(new URL('../web/package.json', import.meta.url));
  tailwindPostcss = webRequire.resolve('@tailwindcss/postcss');
}

export default {
  plugins: {
    [tailwindPostcss]: {},
    autoprefixer: {},
  },
};
