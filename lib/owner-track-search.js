// iTunes Search API (JP): only song-title and artist metadata; no media URLs.
export async function searchTracks(term,request=fetch){
 const q=typeof term==='string'?term.trim().normalize('NFKC'):'';
 if(q.length<2||q.length>100||/[\x00-\x1f\x7f]/.test(q))return null;
 const url=new URL('https://itunes.apple.com/search');
 for(const [k,v] of Object.entries({term:q,country:'JP',media:'music',entity:'song',limit:'12'}))url.searchParams.set(k,v);
 // Workers supports manual redirects; reject non-2xx without following another host.
 const res=await request(url,{signal:AbortSignal.timeout(4500),redirect:'manual',headers:{Accept:'application/json'}});
 if(!res.ok)throw Error('Catalog unavailable');
 const {results}=await res.json();
 if(!Array.isArray(results))throw Error('Unrecognized catalog response');
 const tracks=new Map();
 for(const row of results.slice(0,12)){
  const clean=v=>typeof v==='string'?v.replace(/[\x00-\x1f\x7f]/g,' ').trim():'';
  const title=clean(row?.trackName),artist=clean(row?.artistName);
  if(row?.kind!=='song'||!title||!artist||title.length+artist.length+3>160)continue;
  const label=title+' / '+artist;tracks.set(label.toLowerCase(),{title,artist});
 }
 return [...tracks.values()].slice(0,8);
}
