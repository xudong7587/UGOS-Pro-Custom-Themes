import {sha256} from '@noble/hashes/sha256';
const site='https://ugos-placeholder.invalid';
const preferred='__UGOS_DEFAULT_THEME__';
export const accepts=()=>site ? location.origin===site : ['http:','https:'].includes(location.protocol);
export const effective=id=>id==='system'?'':id||preferred;
export const remember=id=>id||'system';
export const digest=bytes=>crypto.subtle?crypto.subtle.digest('SHA-256',bytes):sha256(bytes);
export const controls='';
export const builtins=__UGOS_PACKS__;
export const messages={
  loading:'正在读取 NAS 自带主题…',offline:'部分图标包无法读取，请检查安装状态。',
  missing:'已保留选择，请从 GitHub 更新主题。',builtin:'主题和 Dock 同步预览，点「确定」保存。'
};
export async function catalog(github,only){
  await github.bundled(only);
  return {state:'builtin',list:[]};
}
