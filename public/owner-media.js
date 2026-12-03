const ROOT='/api/owner-media/files';
const PANEL='owner-media';
const dateFmt=new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const trackLabels={instagram:'Instagram内で追加',embedded:'動画に入っている音を使用',silent:'BGMを追加しない'};
const musicText=m=>m&&Object.hasOwn(trackLabels,m.mode)?trackLabels[m.mode]+(m.mode==='instagram'&&m.track?'：'+m.track:''):'';
const statuses={draft:'未送信',queued:'受け取り待ち',received:'受け取り済み',complete:'対応完了'};
export const renderOwnerMedia=()=>`<section class="panel owner-media" id="${PANEL}">
 <div class="panelhead"><h2>素材・Dotへの依頼</h2><span class="badge">本人専用</span></div>
 <p>動画・画像を確認し、制作・修正・投稿予約の依頼をまとめます。</p>
 <div class="owner-media-status note" role="status" aria-live="polite">読み込み中…</div>
 <div class="owner-media-library">
  <div class="actions"><label>素材を登録 <input class="owner-media-upload" type="file" accept="image/jpeg,image/png,image/webp,video/mp4" disabled></label></div>
  <p class="note">JPG、PNG、WebP、MP4 ／ 25 MBまで ／ 非公開</p>
  <div class="owner-media-filters actions"><label>登録済み素材を検索 <input type="search" class="owner-media-filter" maxlength="120" placeholder="動画名・画像名"></label><label>形式 <select class="owner-media-format"><option value="">すべて</option><option value="video/mp4">動画</option><option value="image/">画像</option></select></label></div>
  <p class="owner-media-filter-help note" hidden>検索対象は読み込み済みの素材です。「さらに表示」で対象を広げられます。</p>
  <div class="owner-media-gallery" aria-label="素材一覧"></div><button class="owner-media-more" type="button" hidden>さらに表示</button>
  <details class="owner-media-archived" hidden><summary>削除した素材を表示・復元</summary><p class="note">素材は完全には削除されません。送信済みの依頼やInstagramには影響しません。</p><div class="owner-media-gallery" aria-label="削除した素材"></div><button class="owner-media-archived-more" type="button" hidden>さらに表示</button></details>
 </div>
 <form class="owner-media-form">
  <label>依頼の種類<select name="type"><option>制作</option><option>修正</option><option>投稿予約</option></select></label>
  <label>対象素材<select name="assetId"><option value="">素材を指定しない</option></select></label>
  <label class="owner-media-date" hidden>希望日時（日本時間）<input type="datetime-local" name="scheduledJst"></label>
  <label class="owner-media-music" hidden>投稿時の音楽<select name="musicMode" disabled><option value="">未指定</option><option value="instagram">Instagram内で追加</option><option value="embedded">動画に入っている音を使用</option><option value="silent">BGMを追加しない</option></select></label>
  <div class="owner-media-track" hidden>
   <label>曲名・アーティスト <input name="musicTrack" type="text" maxlength="160" autocomplete="off" placeholder="曲名かアーティスト名を途中まで" disabled></label>
   <button class="owner-media-track-search secondary" type="button">曲候補を検索</button>
   <p class="note">入力した検索語だけをiTunesの日本向けカタログで検索します。Instagramで使えるかは、投稿を作るときにInstagramの音源画面で確認してください。候補を選ばず手入力もできます。</p>
   <p class="owner-media-track-status note" role="status"></p><div class="owner-media-track-results actions"></div>
  </div>
  <label>依頼内容<textarea name="note" placeholder="例：冒頭5秒をもう少し強く。タイトルを大きくしてほしい。" rows="3" required maxlength="900"></textarea></label>
  <div class="actions"><button class="primary" type="submit">依頼を保存</button></div>
  <p class="owner-media-help note">依頼を保存しても自動で予約・公開はされません。</p>
 </form>
 <div class="actions"><h3>依頼履歴</h3><button class="owner-media-refresh" type="button">依頼状況を更新</button></div><div class="owner-media-history"></div>
 </section>`;
export function ownerRequestText(r,fileName){
 return ['【SICK STYLEアプリからの依頼】','依頼：'+r.type,'依頼ID：'+r.id,r.scheduledJst?'希望：'+r.scheduledJst.replace('T',' ')+'（日本時間）':null,r.assetId?'対象素材：'+(fileName||r.assetId)+'（必要に応じてファイルを添付）':null,musicText(r.music)?'音楽：'+musicText(r.music):null,'',r.note,'',r.type==='投稿予約'?'投稿内容・日時を確認してから進めてください。':null].filter(v=>v!==null&&v!==undefined).join('\n').replace(/\n{3,}/g,'\n\n').trim();
}
export function bindOwnerMedia({panel,api,esc}){
 if(!panel)return;
 const find=s=>panel.querySelector(s),statusEl=find('.owner-media-status'),form=find('form'),upload=find('.owner-media-upload'),more=find('.owner-media-more'),gallery=find('.owner-media-gallery');
 const filter=find('.owner-media-filter'),format=find('.owner-media-format'),track=find('.owner-media-track'),trackSearch=find('.owner-media-track-search'),trackStatus=find('.owner-media-track-status'),trackResults=find('.owner-media-track-results');
 const archived=find('.owner-media-archived'),archivedGallery=archived.querySelector('.owner-media-gallery'),archivedMore=archived.querySelector('button');
 const asset=form.elements.assetId,date=form.elements.scheduledJst,musicMode=form.elements.musicMode,musicTrack=form.elements.musicTrack,submit=form.querySelector('button[type=submit]'),history=find('.owner-media-history');
 let files=[],requests=[],cursor=null,requestId=crypto.randomUUID(),available=false,bridge=false,archivedFiles=[],archivedCursor=null,trackAbort=null,trackSeq=0;
 const captionDrafts=new Map(),captionSaving=new Set();
 const setStatus=(v)=>{statusEl.textContent=v;};
 const fmt=d=>dateFmt.format(new Date(d));
 function thumb(f){return f.type==='video/mp4'?'<video controls playsinline preload="none" src="'+ROOT+'/'+esc(f.id)+'" aria-label="'+esc(f.name)+'"></video>':'<img loading="lazy" alt="'+esc(f.name)+'" src="'+ROOT+'/'+esc(f.id)+'">';}
 function paintFiles(){
  const selected=asset.value;
  asset.innerHTML='<option value="">素材を指定しない</option>'+files.map(f=>`<option value="${esc(f.id)}">${esc(f.name)}</option>`).join('');
  if(files.some(f=>f.id===selected))asset.value=selected;
  const q=filter.value.trim().normalize('NFKC').toLowerCase(),kind=format.value;
  const visible=files.filter(f=>(!kind||f.type.startsWith(kind))&&f.name.normalize('NFKC').toLowerCase().includes(q));
  const captionMarkup=f=>f.type!=='video/mp4'?'':`<details class="owner-media-caption" ${captionDrafts.has(f.id)?'open':''}><summary>${f.caption?'投稿文を見る・コピー':'投稿文を追加'}</summary><label>投稿文<textarea rows="6" maxlength="2200" placeholder="動画と一緒に使う投稿文">${esc(f.caption||'')}</textarea></label><div class="actions"><button type="button" data-owner-caption-save="${esc(f.id)}">保存</button><button type="button" data-owner-caption-copy="${esc(f.id)}" ${f.caption?'':'disabled'}>コピー</button></div></details>`;
  gallery.innerHTML=visible.length?visible.map(f=>`<article class="owner-media-card"><div class="owner-media-frame">${thumb(f)}</div><b>${esc(f.name)}</b><small>${fmt(f.createdAt)} ・ ${(f.bytes/(1024*1024)).toFixed(1)} MB</small>${captionMarkup(f)}<button type="button" data-owner-use="${esc(f.id)}">修正を依頼</button><button type="button" data-owner-use="${esc(f.id)}" data-owner-schedule>投稿予約を依頼</button><button type="button" class="secondary" data-owner-archive="${esc(f.id)}">投稿しない・一覧から削除</button></article>`).join(''):(available?`<p class="note">${q||kind?(cursor?'読み込み済みの素材に該当なし。「さらに表示」で続きも検索できます。':'該当する素材がありません。'):'登録済みの素材はこのページにありません。'}</p>`:'');
  for(const b of gallery.querySelectorAll('[data-owner-caption-save]')){
   const id=b.dataset.ownerCaptionSave,host=b.closest('details'),area=host.querySelector('textarea');
   area.value=captionDrafts.get(id)??files.find(f=>f.id===id)?.caption??'';
   b.disabled=area.disabled=captionSaving.has(id);
   area.oninput=()=>{
    const saved=files.find(f=>f.id===id)?.caption??'';
    if(area.value===saved)captionDrafts.delete(id);
    else captionDrafts.set(id,area.value);
   };
   b.onclick=async()=>{
    if(captionSaving.has(id))return;
    const value=area.value;
    captionDrafts.set(id,value);
    captionSaving.add(id);b.disabled=area.disabled=true;
    try{
     const res=await fetch(ROOT+'/'+encodeURIComponent(id),{method:'PATCH',credentials:'same-origin',headers:{'Content-Type':'application/json','X-Sickstyle-Media-Action':'caption'},body:JSON.stringify({caption:value})});
     const data=await res.json();if(!res.ok||data.id!==id||typeof data.caption!=='string')throw Error(data.error||'投稿文を保存できませんでした。');
     files=files.map(f=>f.id===id?{...f,caption:data.caption}:f);
     captionDrafts.delete(id);
     const live=gallery.querySelector('[data-owner-caption-save="'+CSS.escape(id)+'"]')?.closest('details');
     if(live){
      live.querySelector('textarea').value=data.caption;
      live.querySelector('summary').textContent=data.caption?'投稿文を見る・コピー':'投稿文を追加';
      live.querySelector('[data-owner-caption-copy]').disabled=!data.caption;
     }
     setStatus('この動画の投稿文を保存しました。Instagramには反映していません。');
    }catch(e){setStatus(e.message);}
    finally{
     captionSaving.delete(id);
     const live=gallery.querySelector('[data-owner-caption-save="'+CSS.escape(id)+'"]');
     if(live){live.disabled=false;live.closest('details').querySelector('textarea').disabled=false;}
    }
   };
  }
  for(const b of gallery.querySelectorAll('[data-owner-caption-copy]'))b.onclick=async()=>{
   const area=b.closest('details').querySelector('textarea'),saved=files.find(f=>f.id===b.dataset.ownerCaptionCopy)?.caption;
   if(!saved)return;
   if(area.value!==saved){setStatus('編集した投稿文は、先に保存してからコピーしてください。');return;}
   try{await navigator.clipboard.writeText(saved);setStatus('投稿文をコピーしました。');}
   catch{area.focus();area.select();setStatus('投稿文を選択しました。手動でコピーできます。');}
  };
  more.hidden=!cursor;find('.owner-media-filter-help').hidden=!(cursor&&(q||kind));
  for(const button of gallery.querySelectorAll('[data-owner-use]'))button.onclick=()=>{asset.value=button.dataset.ownerUse;form.elements.type.value=button.hasAttribute('data-owner-schedule')?'投稿予約':'修正';mode();(date.required?date:form.elements.note).focus();};
  for(const button of gallery.querySelectorAll('[data-owner-archive]'))button.onclick=()=>changeArchive(button,button.dataset.ownerArchive,'archived');
 }
 function paintArchived(){
  archivedGallery.innerHTML=archivedFiles.length?archivedFiles.map(f=>`<article class="owner-media-card"><div class="owner-media-frame">${thumb(f)}</div><b>${esc(f.name)}</b><button type="button" data-owner-restore="${esc(f.id)}">素材一覧へ復元</button></article>`).join(''):'<p class="note">削除した素材はこのページにありません。</p>';
  archivedMore.hidden=!archivedCursor;
  for(const button of archivedGallery.querySelectorAll('[data-owner-restore]'))button.onclick=()=>changeArchive(button,button.dataset.ownerRestore,'active');
 }
 async function loadArchived(append=false){
  const data=await api('owner-media/files?view=archived'+(append&&archivedCursor?'&cursor='+encodeURIComponent(archivedCursor):''));
  archivedCursor=data.cursor;
  archivedFiles=append?[...new Map([...archivedFiles,...data.files].map(f=>[f.id,f])).values()]:data.files;
  paintArchived();
 }
 async function changeArchive(button,id,state){
  button.disabled=true;
  try{
   const res=await fetch(ROOT+'/'+encodeURIComponent(id),{method:'PATCH',credentials:'same-origin',headers:{'X-Sickstyle-Media-State':state}});
   const data=await res.json();
   if(!res.ok||data.id!==id||data.state!==state)throw Error(data.error||'素材を更新できませんでした。');
   if(state==='archived'){files=files.filter(f=>f.id!==id);paintFiles();}
   else{archivedFiles=archivedFiles.filter(f=>f.id!==id);paintArchived();}
   try{await Promise.all([loadFiles(),...(archived.open?[loadArchived()]:[])]);}
   catch{setStatus('素材の状態は更新しましたが、一覧の更新に失敗しました。画面を再読み込みしてください。');return;}
   setStatus(state==='archived'?'素材を一覧から削除しました。「削除した素材を表示・復元」から戻せます。':'素材を一覧へ復元しました。');
   (state==='archived'?archived.querySelector('summary'):upload).focus();
  }catch(e){setStatus(e.message);}finally{button.disabled=false;}
 }
 function paintHistory(){
  history.innerHTML=requests.length?requests.map(r=>`<article class="owner-media-request"><div><b>${esc(r.type)}</b> <span class="badge">${statuses[r.state]||statuses.draft}</span> <small>${fmt(r.createdAt)}</small></div>${r.scheduledJst?'<small>希望日時 '+esc(r.scheduledJst.replace('T',' '))+' JST</small>':''}${musicText(r.music)?'<p><b>音楽：</b>'+esc(musicText(r.music))+'</p>':''}<p>${esc(r.note)}</p>${r.result?'<p><b>Dotからの結果</b><br>'+esc(r.result)+'</p>':''}${bridge&&r.state==='draft'?'<button class="primary" type="button" data-owner-send="'+esc(r.id)+'">Dotに送る</button>':''}<button type="button" data-owner-copy="${esc(r.id)}">指示をコピー</button><textarea class="owner-media-copy" rows="5" hidden readonly aria-label="コピーする指示"></textarea></article>`).join(''):'<p class="note">依頼はまだありません。</p>';
  for(const button of history.querySelectorAll('[data-owner-send]'))button.onclick=async()=>{
   button.disabled=true;
   try{
    const saved=await api('owner-media/requests/send','POST',{id:button.dataset.ownerSend});
    requests=requests.map(r=>r.id===saved.id?saved:r);paintHistory();
    setStatus('Dotへの受け渡し待ちです。投稿や予約はまだ実行されていません。');
   }catch(e){setStatus(e.message);}finally{button.disabled=false;}
  };
  for(const button of history.querySelectorAll('[data-owner-copy]'))button.onclick=async()=>{
   const r=requests.find(x=>x.id===button.dataset.ownerCopy),text=ownerRequestText(r,files.find(f=>f.id===r.assetId)?.name);
   try{await navigator.clipboard.writeText(text);setStatus('指示をコピーしました。Dotチャットに貼って送信してください。');}
   catch{const area=button.nextElementSibling;area.hidden=false;area.value=text;area.select();}
  };
 }
 async function loadFiles(append=false){
  const data=await api('owner-media/files'+(append&&cursor?'?cursor='+encodeURIComponent(cursor):''));
  available=data.available;cursor=data.cursor;
  files=append?[...new Map([...files,...data.files].map(x=>[x.id,x])).values()]:data.files;
  upload.disabled=!available;archived.hidden=!available;
  paintFiles();
 }
 function mode(){
  const scheduled=form.elements.type.value==='投稿予約';
  date.required=scheduled;asset.required=scheduled;date.parentElement.hidden=!scheduled;
  musicMode.disabled=!scheduled;musicMode.parentElement.hidden=!scheduled;
  const needsTrack=scheduled&&musicMode.value==='instagram';
  musicTrack.disabled=!needsTrack;musicTrack.required=needsTrack;track.hidden=!needsTrack;
  resetTracks();
 }
 function resetTracks(){
  trackAbort?.abort();trackAbort=null;++trackSeq;trackSearch.disabled=false;
  trackStatus.textContent='';trackResults.replaceChildren();
 }
 function showTracks(labels){
  trackResults.replaceChildren();
  for(const label of labels){
   const button=document.createElement('button');button.type='button';button.textContent=label;
   button.onclick=()=>{musicTrack.value=label;resetTracks();trackStatus.textContent='曲名を依頼に入力しました。追加はInstagramで行ってください。';musicTrack.focus();};
   trackResults.append(button);
  }
 }
 musicTrack.oninput=()=>{
  resetTracks();
  const term=musicTrack.value.trim().normalize('NFKC').toLowerCase();
  if(!term)return;
  const prev=[...new Set(requests.map(r=>r.music?.mode==='instagram'?r.music.track:null).filter(v=>typeof v==='string'&&v.normalize('NFKC').toLowerCase().includes(term)))].slice(0,5);
  if(prev.length){trackStatus.textContent='以前に選んだ曲';showTracks(prev);}
 };
 trackSearch.onclick=async()=>{
  const q=musicTrack.value.trim();resetTracks();
  if(q.length<2||q.length>100){trackStatus.textContent='曲名・アーティスト名を2〜100文字で入力してください。';return;}
  const seq=trackSeq;trackAbort=new AbortController();trackSearch.disabled=true;trackStatus.textContent='iTunesの曲候補を検索中…';
  try{
   const {tracks}=await api('owner-media/tracks','POST',{q},trackAbort.signal);
   if(seq!==trackSeq)return;
   trackStatus.textContent=tracks.length?'曲候補（iTunes・Instagramでの使用可否は未確認）':'候補がありません。入力を変えるか、そのまま手入力で指定できます。';
   showTracks(tracks.map(t=>t.title+' / '+t.artist));
  }catch(e){if(seq===trackSeq)trackStatus.textContent=e.message;}
  finally{if(seq===trackSeq){trackSearch.disabled=false;trackAbort=null;}}
 };
 filter.oninput=()=>paintFiles();format.onchange=()=>paintFiles();
 form.elements.type.onchange=mode;musicMode.onchange=mode;mode();
 more.onclick=async()=>{more.disabled=true;try{await loadFiles(true);}catch(e){setStatus(e.message);}finally{more.disabled=false;}};
 archived.ontoggle=()=>{if(archived.open)loadArchived().catch(e=>setStatus(e.message));};
 archivedMore.onclick=async()=>{archivedMore.disabled=true;try{await loadArchived(true);}catch(e){setStatus(e.message);}finally{archivedMore.disabled=false;}};
 upload.onchange=async()=>{
  const file=upload.files[0];if(!file)return;
  if(file.size>25*1024*1024){setStatus('ファイルは25 MBまでです。');upload.value='';return;}
  upload.disabled=true;setStatus('素材を登録しています…');
  try{
   const res=await fetch(ROOT,{method:'POST',credentials:'same-origin',headers:{'Content-Type':file.type,'X-Sickstyle-Media-Name':encodeURIComponent(file.name)},body:file});
   const data=await res.json();if(!res.ok)throw Error(data.error||'登録できませんでした。');
   files=[data,...files];paintFiles();asset.value=data.id;setStatus('素材を登録しました。');
  }catch(e){setStatus(e.message);}finally{upload.disabled=!available;upload.value='';}
 };
 form.onsubmit=async(event)=>{
  event.preventDefault();submit.disabled=true;const d=new FormData(form);
  try{const record=await api('owner-media/requests','POST',{id:requestId,type:d.get('type'),assetId:d.get('assetId')||null,scheduledJst:d.get('type')==='投稿予約'?d.get('scheduledJst'):null,note:d.get('note'),...(d.get('musicMode')?{music:{mode:d.get('musicMode'),track:d.get('musicTrack')||''}}:{})});
   requests=[record,...requests.filter(x=>x.id!==record.id)];paintHistory();form.reset();mode();requestId=crypto.randomUUID();setStatus('依頼を保存しました。Dotにはまだ送信していません。');
  }catch(e){if(e.body?.error?.includes('別の依頼ID'))requestId=crypto.randomUUID();setStatus(e.message);}finally{submit.disabled=false;}
 };
 async function loadRequests(){const d=await api('owner-media/requests');requests=d.requests;bridge=d.bridge===true;find('.owner-media-help').textContent=bridge?'保存した依頼の「Dotに送る」で受け渡しを開始します。予約・公開は自動では行いません。':'Dotへの直接連携は未接続です。「指示をコピー」で、いつものDotチャットに貼って送信できます。';paintHistory();}
 const refresh=find('.owner-media-refresh');
 refresh.onclick=async()=>{refresh.disabled=true;try{await loadRequests();setStatus('依頼状況を更新しました。');}catch(e){setStatus(e.message);}finally{refresh.disabled=false;}};
 Promise.allSettled([loadFiles(),loadRequests()]).then(results=>{
  const err=results.find(r=>r.status==='rejected');setStatus(err?err.reason.message:available?'':'素材の非公開保存先は未接続です。依頼の保存は利用できます。');
 });
}
