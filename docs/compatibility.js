// The published v1 prefix is part of the on-device format, independent of Git HEAD.
export const storageKey='1fadf4f5384a69368f0a1a5593bf7a885808aa8c'
const legacyContent='2849c91ecaf7e1e769f16aef72ce163fc335e47e4118668c304d7187be9ad8d7'

export function identity(data){
 const {schemaVersion,contentVersion,storageVersion,fingerprint}=data.contract
 if(data.revision!==storageKey||storageVersion!==1||schemaVersion!==1||fingerprint!==legacyContent)
  throw Error('This course needs a storage migration. Existing work was left untouched.')
 return {revision:storageKey,schemaVersion,storageVersion,contentVersion,fingerprint}
}

export function compatible(manifest,current){
 if(manifest.revision!==current.revision||manifest.source!=='en')return false
 const fields=['schemaVersion','storageVersion','contentVersion','fingerprint']
 if(fields.every(field=>!(field in manifest)))return current.fingerprint===legacyContent
 return fields.every(field=>manifest[field]===current[field])
}
