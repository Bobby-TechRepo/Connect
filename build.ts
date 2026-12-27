import * as esbuild from "esbuild";
import { solidPlugin } from 'esbuild-plugin-solid';

// With a folder as argument, builds once into it, for a release. Without one, keeps public/js up to date.
const releaseFolder = process.argv[2];

const options: esbuild.BuildOptions = {
    entryPoints: [ "./src/pages/index.tsx", "./src/pages/signin.tsx" ],
    bundle: true,
    outdir: releaseFolder ?? "./public/js",
    sourcemap: !releaseFolder,
    minify: true,
    plugins: [solidPlugin()]
};

if(releaseFolder){
    await esbuild.build(options);
}else{
    esbuild.context(options).then((ctx)=>{
        ctx.watch().then(()=>{ 
            console.log("ESBuild is watching for changes"); 
        }).catch((error)=> console.error(error));
    }).catch((error)=> console.error(error));
}
