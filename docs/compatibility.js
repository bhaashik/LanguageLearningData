// The published v1 prefix is part of the on-device format, independent of Git HEAD.
export const storageKey='1fadf4f5384a69368f0a1a5593bf7a885808aa8c'
const legacyContent='2849c91ecaf7e1e769f16aef72ce163fc335e47e4118668c304d7187be9ad8d7'

export const privateRevision=fingerprint=>'private-'+fingerprint

export function identity(data){
 const {schemaVersion,contentVersion,storageVersion,fingerprint}=data.contract
 const valid=data.revision===storageKey?fingerprint===legacyContent:
  /^[a-f0-9]{64}$/.test(fingerprint)&&data.revision===privateRevision(fingerprint)
 if(!valid||storageVersion!==1||schemaVersion!==1)
  throw Error('This course needs a storage migration. Existing work was left untouched.')
 return {revision:data.revision,schemaVersion,storageVersion,contentVersion,fingerprint}
}

export function compatible(manifest,current){
 if(manifest.revision!==current.revision||manifest.source!=='en')return false
 const fields=['schemaVersion','storageVersion','contentVersion','fingerprint']
 if(fields.every(field=>!(field in manifest)))return current.revision===storageKey&&current.fingerprint===legacyContent
 return fields.every(field=>manifest[field]===current[field])
}
