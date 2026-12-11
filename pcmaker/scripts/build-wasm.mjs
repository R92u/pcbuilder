import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';

const cwd=resolve(import.meta.dirname,'..');
const build=spawnSync('rustc',[
 '--edition=2021','--crate-type=cdylib','--target=wasm32-unknown-unknown',
 '-Copt-level=3','-Clto=fat','-Ccodegen-units=1','-Cpanic=abort','-Cstrip=symbols',
 'rust/lib.rs','-o','-'
],{cwd,maxBuffer:2**20});
if(build.error)throw build.error;
if(build.status!==0)throw Error(build.stderr.toString());
const module=new WebAssembly.Module(build.stdout);
if(WebAssembly.Module.imports(module).length)throw Error('Unexpected imports');
const file=resolve(cwd,'dist/geometry.wasm');
if(process.argv.includes('--check')){
 if(!readFileSync(file).equals(build.stdout))throw Error('Rebuild geometry.wasm with rustc 1.91.1');
}else writeFileSync(file,build.stdout);
console.log('geometry.wasm',build.stdout.length,'bytes');
