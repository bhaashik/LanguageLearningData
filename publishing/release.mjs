import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdir,readFile,readdir,writeFile,stat,mkdtemp} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {pathToFileURL} from 'node:url'
import {build,verify,sha,json,parse} from './packages.mjs'
import approvals from './approvals.json' with {type:'json'}

const repository='bhaashik/LanguageLearningData'
const limit=120*1024*1024
async function read(path){
 assert((await stat(path)).size<=limit,'File exceeds 120 MB')
 return readFile(path)
}

export async function load(dir){
 const bundle=new Map()
 for(const entry of await readdir(dir,{withFileTypes:true})){
  assert(entry.isFile()&&/^(index\.json|bhaasa-[a-z0-9.-]+\.zip)$/.test(entry.name),'Unexpected file '+entry.name)
  bundle.set(entry.name,await read(join(dir,entry.name)))
 }
 await verify(bundle)
 return bundle
}

export async function writeVersion(parent,bundle,candidate){
 const {version}=await verify(bundle,candidate)
 const dir=join(parent,'v'+version)
 await mkdir(parent,{recursive:true})
 await mkdir(dir) // refuse replacement, including an existing incomplete build
 for(const [name,data] of bundle)if(name!=='index.json')await writeFile(join(dir,name),data,{flag:'wx'})
 await writeFile(join(dir,'index.json'),bundle.get('index.json'),{flag:'wx'})
 return dir
}

export function clearance(bundle,decisions){
 const index=parse(bundle.get('index.json'))
 assert(!index.packages.some(p=>p.kind==='audio'),'Keep audio in the private distribution channel')
 const matching=decisions.filter(d=>d.version===index.version)
 assert.equal(matching.length,1,'A unique distribution decision is required for this release')
 const [approval]=matching
 assert(approval.repository===repository&&approval.indexSha256===sha(bundle.get('index.json'))&&
  approval.status==='approved'&&approval.rights==='cleared'&&approval.visibility==='public'&&
  typeof approval.reference==='string'&&approval.reference.trim(),'Missing or mismatched distribution clearance')
 return approval
}

// No implicit network calls. Stage only the exact bytes that passed validation.
export async function draft(bundle,decisions,gh){
 const {version}=await verify(bundle)
 const approval=clearance(bundle,decisions)
 const stage=await mkdtemp(join(tmpdir(),'bhaasa-release-'))
 const files=[]
 for(const [name,bytes] of [...bundle,['clearance.json',json(approval)]]){
  const path=join(stage,name)
  await writeFile(path,bytes,{flag:'wx'})
  files.push(path)
 }
 const tag='course-v'+version
 gh(['release','create',tag,'--repo',repository,'--draft','--verify-tag','--title','Bhaasa course '+version,
  '--notes','Course reader v1. Index SHA-256 '+approval.indexSha256,...files])
}

async function main([command,arg,...paths]){
 assert(arg&&['build','verify','draft'].includes(command),'Use build VERSION [ZIP ...], verify DIR or draft DIR')
 if(command!=='build')assert(!paths.length,'Unexpected arguments')
 const bundle=command==='build'
  ?await build(arg,await Promise.all(paths.map(async path=>new Blob([await read(path)]))))
  :await load(arg)
 if(command==='build')console.log(await writeVersion('course-releases',bundle))
 if(command==='draft')await draft(bundle,approvals,args=>execFileSync('gh',args,{stdio:'inherit'}))
 for(const [name,bytes] of bundle)console.log(sha(bytes),bytes.length,name)
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1})
}
