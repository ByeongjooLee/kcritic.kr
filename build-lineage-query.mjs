// Rebuild with node build-lineage-query.mjs after npm ci.
import { build } from 'esbuild';
await build({
  stdin: { resolveDir: process.cwd(), contents: `
    import {QueryEngine} from '@comunica/query-sparql-rdfjs';
    import {Parser, Store} from 'n3';
    const engine=new QueryEngine();
    const stores=new Map();
    async function load(url) {
      if (stores.has(url)) return stores.get(url);
      const res=await fetch(url);
      if (!res.ok) throw Error(url+' '+res.status);
      const s=new Store(new Parser({format:'text/turtle',baseIRI:url}).parse(await res.text()));
      stores.set(url,s);
      return s;
    }
    window.kcQuery=async (q,urls)=>{
      const sources=await Promise.all(urls.map(load));
      if (sources.length===1) return engine.queryBindings(q,{sources});
      const merged=new Store();
      for(const source of sources) merged.addQuads(source.getQuads(null,null,null,null));
      return engine.queryBindings(q,{sources:[merged]});
    };
  `},
  bundle:true,minify:true,format:'iife',platform:'browser',
  outfile:'site/lineage-query.js',define:{'process.env.NODE_ENV':'"production"'}
});