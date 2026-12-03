import {writeFile} from 'node:fs/promises';
import {isAbsolute} from 'node:path';
import {bridgeRequest,loadExplicitAsset,readBridgeKey} from './lib/owner-dot-bridge.js';
async function main(){
 const [action,arg,output,...extra]=process.argv.slice(2);
 if(extra.length||!({queue:!arg,'instagram-reply-drafts':!arg,receive:!!arg&&!output,complete:!!arg&&!output,upload:!!arg&&isAbsolute(arg)&&!output,'upload-with-caption':!!arg&&isAbsolute(arg)&&!output,download:!!arg&&!!output&&isAbsolute(output)})[action])throw Error('使用法: queue | instagram-reply-drafts（JSONを標準入力） | receive ID | complete ID（結果を標準入力） | upload 絶対パス | upload-with-caption 絶対パス（投稿文を標準入力） | download 素材ID 保存先の絶対パス');
 let input={id:arg};
 if(action==='upload'||action==='upload-with-caption')input=await loadExplicitAsset(arg);
 if(action==='upload-with-caption'){
  let caption='';process.stdin.setEncoding('utf8');
  for await(const chunk of process.stdin){caption+=chunk;if(caption.length>2200)throw Error('投稿文は2200文字以内です。');}
  input.caption=caption;
 }
 if(action==='complete'){
  let s='';process.stdin.setEncoding('utf8');
  for await(const chunk of process.stdin){s+=chunk;if(s.length>1800)throw Error('結果は1800文字までです。');}
  input.result=s;
 }
 if(action==='instagram-reply-drafts'){
  let s='';process.stdin.setEncoding('utf8');
  for await(const chunk of process.stdin){s+=chunk;if(Buffer.byteLength(s)>8192)throw Error('返信案が長すぎます。');}
  try{input=JSON.parse(s);}catch{throw Error('返信案の形式が正しくありません。');}
 }
 const data=await bridgeRequest(action==='upload-with-caption'?'upload':action,input,await readBridgeKey());
 if(action==='download'){await writeFile(output,data.bytes,{mode:0o600,flag:'wx'});console.log('素材を保存しました。');}
 else console.log(JSON.stringify(data));
}
main().catch(e=>{console.error(e.code?'Dot連携のファイルや端末設定を確認してください。':e.message);process.exitCode=1;});
