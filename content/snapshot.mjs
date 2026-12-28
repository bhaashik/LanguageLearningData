import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {catalog,sources} from './catalog.mjs'

// Both consumers fingerprint the same curriculum before Studio adds local defaults.
export async function snapshot(){
 const {courses,plans,archives}=catalog()
 const {contract,numbers}=sources
 const tracing=await readFile(new URL('./tracing-guides.json',import.meta.url))
 const fingerprint=createHash('sha256').update(JSON.stringify({courses,plans,numbers,sections:contract.sections}))
  .update(tracing).digest('hex')
 return {courses,plans,archives,contract,numbers,tracing,fingerprint}
}
