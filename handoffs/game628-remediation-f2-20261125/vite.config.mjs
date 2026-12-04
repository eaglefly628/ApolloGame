import { mergeConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import integrated from '../game628-bakery-weather-integrated-20261125/vite.config.mjs';
import { game628PlayerSoleContact } from './sole-contact-plugin.mjs';

export default mergeConfig(integrated, {
  plugins: [game628PlayerSoleContact()],
  build: { outDir: fileURLToPath(new URL('./build', import.meta.url)), emptyOutDir: true },
});
