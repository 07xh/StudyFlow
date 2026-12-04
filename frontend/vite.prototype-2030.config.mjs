import {defineConfig} from "vite";
import {resolve} from "node:path";
export default defineConfig({
  build:{outDir:"dist-prototype-2030",emptyOutDir:true,rollupOptions:{input:resolve(process.cwd(),"prototype-2030.html")}}
});