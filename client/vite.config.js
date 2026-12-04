import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {rollupOptions:{output:{assetFileNames(asset){
    if(asset.names?.includes('eng.traineddata.gz'))return 'ocr/eng.traineddata.gz';
    return 'assets/[name]-[hash][extname]';
  }}}}
})
