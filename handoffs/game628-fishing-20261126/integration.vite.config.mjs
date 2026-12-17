import { defineConfig } from 'vite';
import base from './vite.config.mjs';
export default defineConfig({ ...base, server: { ...base.server, port: 18992 }, build: { ...base.build, outDir: 'dist-integration-20261128' } });
