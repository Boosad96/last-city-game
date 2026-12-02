import { copyFile, mkdir, readFile } from 'node:fs/promises';
import { build } from 'esbuild';

await mkdir('dist/client',{recursive:true});
await mkdir('dist/server',{recursive:true});
await Promise.all([
  ...['index.html','splash.html','style.css'].map(name=>copyFile('src/client/'+name,'dist/client/'+name)),
  build({entryPoints:['src/client/main.mjs','src/client/splash.mjs'],outdir:'dist/client',bundle:true,format:'esm',
    outExtension:{'.js':'.mjs'},minify:true,target:'es2022',
    plugins:[{name:'reddit-bridge',setup(compiler){compiler.onLoad({filter:/bridge-local\.mjs$/},async()=>({
      contents:await readFile('src/client/bridge-devvit.mjs','utf8'),loader:'js',resolveDir:process.cwd(),
    }));}}]}),
  build({entryPoints:['src/server/devvit.mjs'],outfile:'dist/server/index.cjs',bundle:true,
    platform:'node',format:'cjs',target:'node22',minify:true}),
]);
