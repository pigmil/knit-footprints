{
const CFG = window.KNIT_CONFIG || {};
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeUrl = u => /^https?:\/\//i.test(String(u||'').trim()) ? String(u).trim() : '';
const store = { get(k){try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}}, set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}} };

/* ---------- 시트 읽기 ---------- */
// 시트 탭 이름과, 그 탭에 꼭 있어야 하는 머리글(탭이 없을 때 첫 탭이 대신 오는 것을 막기 위해)
const TABS = {
  설정:['항목','값'], 공지:['제목','내용'], 실:['이름','굵기'], 작품도안:['이름','난이도'],
  용어사전:['용어','설명'], 영상모음:['유튜브주소'], 유튜브인기:['영상ID','조회수'],
  도구:['이름','종류'], 호수환산:['구분','mm'], 입문도구:['도구','필수'], 부자재:['이름','종류'], 글:['게시판','제목']
};
function parseCSV(t){
  const rows=[];let row=[],f='',q=false;
  for(let i=0;i<t.length;i++){const c=t[i];
    if(q){ if(c==='"'){ if(t[i+1]==='"'){f+='"';i++} else q=false } else f+=c; }
    else if(c==='"') q=true;
    else if(c===','){row.push(f);f=''}
    else if(c==='\n'||c==='\r'){ if(c==='\r'&&t[i+1]==='\n') i++; row.push(f);rows.push(row);row=[];f=''}
    else f+=c;
  }
  if(f!==''||row.length){row.push(f);rows.push(row)}
  return rows;
}
async function loadTab(name){
  const url=`https://docs.google.com/spreadsheets/d/${CFG.SHEET_ID}/gviz/tq?tqx=out:csv&headers=1&sheet=${encodeURIComponent(name)}&t=${Date.now()}`;
  const r=await fetch(url); if(!r.ok) throw new Error(r.status);
  const rows=parseCSV(await r.text()); if(!rows.length) return [];
  const head=rows[0].map(h=>h.trim());
  if(!TABS[name].every(h=>head.includes(h))) return []; // 탭이 아직 없음
  return rows.slice(1).map((r,i)=>{const o={_i:i+1};head.forEach((h,j)=>{if(h)o[h]=(r[j]??'').trim()});o._t=r[0]||'';return o})
    .filter(o=>Object.keys(o).some(k=>k[0]!=='_'&&o[k]));
}
const D={};

/* ---------- 유튜브 ---------- */
function ytId(u){
  u=String(u||'').trim(); if(/^[\w-]{11}$/.test(u)) return u;
  const m=u.match(/(?:youtu\.be\/|v=|\/embed\/|\/shorts\/|\/live\/)([\w-]{11})/); return m?m[1]:'';
}
const ytIds = s => String(s||'').split(/[\s,]+/).map(ytId).filter(Boolean);
const views = n => { n=Number(n)||0; return n>=1e8?(n/1e8).toFixed(1).replace(/\.0$/,'')+'억회':n>=1e4?Math.round(n/1e4).toLocaleString()+'만회':n.toLocaleString()+'회' };
const vidCard = (id,title,sub) => `<button class="vid" data-yt="${esc(id)}" data-title="${esc(title)}"><span class="th"><img loading="lazy" src="https://i.ytimg.com/vi/${esc(id)}/hqdefault.jpg" alt=""></span><b>${esc(title||'영상 보기')}</b>${sub?`<span>${esc(sub)}</span>`:''}</button>`;
const ytSearch = q => `<a class="yt-search" target="_blank" rel="noopener" href="https://www.youtube.com/results?search_query=${encodeURIComponent(q)}">유튜브에서 '${esc(q)}' 영상 찾아보기</a>`;
function itemVideos(o,q){
  const ids=ytIds(o['영상']);
  return (ids.length?`<div class="mini-vids">${ids.map(id=>vidCard(id,o['이름']||o['용어']||'영상','')).join('')}</div>`:'')+ytSearch(q);
}
document.addEventListener('click',e=>{
  const v=e.target.closest('[data-yt]'); if(!v) return;
  $('#modalFrame').innerHTML=`<iframe src="https://www.youtube-nocookie.com/embed/${esc(v.dataset.yt)}?autoplay=1&rel=0" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen title="유튜브 영상"></iframe>`;
  $('#modalTitle').textContent=v.dataset.title||''; $('#modal').hidden=false; $('#modalClose').focus();
});
function closeModal(){ $('#modal').hidden=true; $('#modalFrame').innerHTML=''; }
$('#modalClose').addEventListener('click',closeModal);
$('#modal').addEventListener('click',e=>{ if(e.target.id==='modal') closeModal(); });
document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&!$('#modal').hidden) closeModal(); });

/* ---------- 공통 그리기 ---------- */
function photo(u){
  u=safeUrl(u); if(!u) return '';
  const d=u.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?id=)([\w-]+)/);
  if(d) return `https://drive.google.com/thumbnail?id=${d[1]}&sz=w800`;
  if(/\.(jpe?g|png|webp|gif)(\?|$)/i.test(u)||/googleusercontent\.com|i\.imgur\.com|pstatic\.net/.test(u)) return u;
  return '';
}
function media(u){
  u=safeUrl(u); if(!u) return null;
  const y=ytId(u); if(y&&/youtu/.test(u)) return {t:'yt',id:y,u};
  const ig=u.match(/instagram\.com\/(?:[\w.]+\/)?(?:p|reel|reels|tv)\/([\w-]+)/); if(ig) return {t:'ig',src:`https://www.instagram.com/p/${ig[1]}/embed`,u};
  const im=photo(u); if(im) return {t:'img',src:im,u};
  return {t:'link',u};
}
const mediaOf=o=>media(o['사진·영상 링크']||o['사진 링크']);
function mediaHtml(o){
  const m=mediaOf(o); if(!m) return '';
  if(m.t==='yt') return `<div class="mini-vids" style="max-width:420px;margin-top:8px">${vidCard(m.id,o['제목'],'유튜브에서 재생')}</div>`;
  if(m.t==='ig') return `<iframe class="embed" loading="lazy" src="${esc(m.src)}" title="인스타그램 게시물"></iframe><div>${linkOut(m.u,'인스타그램에서 보기')}</div>`;
  if(m.t==='img') return `<img class="ph" loading="lazy" src="${esc(m.src)}" alt="">`;
  return linkOut(m.u,'사진 보러 가기');
}
const kv = (o,keys) => `<dl class="kv">${keys.filter(k=>o[k]).map(k=>`<dt>${esc(k)}</dt><dd>${esc(o[k])}</dd>`).join('')}</dl>`;
const empty = msg => `<div class="empty">${esc(msg)}</div>`;
function linkOut(u,label){u=safeUrl(u);return u?`<a class="yt-search" target="_blank" rel="noopener" href="${esc(u)}">${esc(label)}</a>`:''}

// 검색어 + 칩 필터 상태
const F={};
function chips(el,key,values,all='전체'){
  const box=$(el); if(!box) return;
  const vals=[...new Set(values.filter(Boolean))];
  F[key]=F[key]||all;
  box.innerHTML=[all,...vals].map(v=>`<button type="button" class="${F[key]===v?'on':''}" data-v="${esc(v)}">${esc(v)}</button>`).join('');
  box.onclick=e=>{const b=e.target.closest('button');if(!b)return;F[key]=b.dataset.v;render()};
}
const pass=(key,val,all='전체')=>!F[key]||F[key]===all||String(val||'').split(/[,\s]+/).includes(F[key])||val===F[key];
const q=key=>(F['q_'+key]||'').toLowerCase();
const hit=(o,key)=>!q(key)||Object.values(o).join(' ').toLowerCase().includes(q(key));
$$('[data-search]').forEach(i=>i.addEventListener('input',()=>{F['q_'+i.dataset.search]=i.value.trim();render()}));

/* ---------- 1. 실 & 작품 ---------- */
function renderYarn(){
  const L=D.실||[];
  chips('#chipYarn','yarnW',L.map(o=>o['굵기']));
  const list=L.filter(o=>pass('yarnW',o['굵기'])&&hit(o,'yarn'));
  $('#listYarn').innerHTML=list.length?list.map(o=>`<article class="card">
    ${photo(o['사진'])?`<img class="ph" loading="lazy" src="${esc(photo(o['사진']))}" alt="${esc(o['이름'])}">`:''}
    <div>${o['굵기']?`<span class="tag">${esc(o['굵기'])}</span>`:''}${o['소재']?`<span class="tag">${esc(o['소재'])}</span>`:''}</div>
    <h3>${esc(o['이름'])}</h3>
    ${kv(o,['브랜드','길이/무게','추천바늘','게이지','세탁법','가격대','구매처'])}
    ${o['후기']?`<p>${esc(o['후기'])}</p>`:''}
    ${itemVideos(o,(o['이름']||'').replace(/^예시\)\s*/,'')+' 실 리뷰')}
  </article>`).join(''):empty('조건에 맞는 실이 없어요.');

  const P=D.작품도안||[];
  chips('#chipPat','patK',P.map(o=>o['기법']));
  const pl=P.filter(o=>pass('patK',o['기법'])&&hit(o,'patterns'));
  $('#listPat').innerHTML=pl.length?pl.map(o=>`<article class="card">
    ${photo(o['사진'])?`<img class="ph" loading="lazy" src="${esc(photo(o['사진']))}" alt="${esc(o['이름'])}">`:''}
    <div>${o['기법']?`<span class="tag">${esc(o['기법'])}</span>`:''}${o['종류']?`<span class="tag">${esc(o['종류'])}</span>`:''}${o['무료유료']?`<span class="tag">${esc(o['무료유료'])}</span>`:''}</div>
    <h3>${esc(o['이름'])}</h3>
    ${o['난이도']?`<div aria-label="난이도 ${esc(o['난이도'])}">난이도 ${'●'.repeat(Math.min(5,+o['난이도']||0))}${'○'.repeat(Math.max(0,5-(+o['난이도']||0)))}</div>`:''}
    ${kv(o,['필요한실','실양','추천바늘'])}
    ${o['설명']?`<p>${esc(o['설명'])}</p>`:''}
    ${linkOut(o['도안링크'],'도안 보러 가기')}
    ${itemVideos(o,(o['이름']||'').replace(/^예시\)\s*/,'')+' 뜨기')}
  </article>`).join(''):empty('조건에 맞는 작품이 없어요.');

  // 영상
  const picks=(D.영상모음||[]).filter(o=>ytId(o['유튜브주소']));
  $('#pickVideos').innerHTML=picks.length?picks.map(o=>vidCard(ytId(o['유튜브주소']),o['제목'],[o['분류'],o['난이도']].filter(Boolean).join(' · '))).join(''):empty('운영진 추천 영상이 아직 없어요. 시트의 영상모음 탭에 주소를 넣으면 여기에 보여요.');
  const pop=popular();
  chips('#chipPop','popQ',pop.map(o=>o['검색어']));
  const pf=pop.filter(o=>pass('popQ',o['검색어'])||F.popQ===o['검색어']);
  const n=F.popN||12;
  $('#popVideos').innerHTML=pf.length?pf.slice(0,n).map(vidPop).join(''):empty('인기 영상은 시트의 자동 모으기 스크립트가 처음 돌고 나면 쌓이기 시작해요.');
  $('#popMore').hidden=pf.length<=n;
  $('#popInfo').textContent=pop.length?`조회수 순 · 지금까지 ${pop.length}개 모음`:'';

  // 용어
  const T=D.용어사전||[];
  chips('#chipTerm','termK',T.map(o=>o['분류']));
  const tl=T.filter(o=>pass('termK',o['분류'])&&hit(o,'terms'));
  $('#tblTerms').innerHTML=`<thead><tr><th>용어</th><th>영어</th><th>약어</th><th>설명</th><th>영상</th></tr></thead><tbody>${
    tl.map(o=>`<tr><td><b>${esc(o['용어'])}</b></td><td>${esc(o['영어'])}</td><td>${esc(o['약어'])}</td><td>${esc(o['설명'])}</td><td>${
      ytIds(o['영상']).map(id=>`<button class="linkbtn" data-yt="${esc(id)}" data-title="${esc(o['용어'])}">영상 보기</button>`).join(' ')||`<a class="yt-search" target="_blank" rel="noopener" href="https://www.youtube.com/results?search_query=${encodeURIComponent(o['용어']+' 뜨는법')}">유튜브 찾기</a>`
    }</td></tr>`).join('')}</tbody>`;
}
$('#popMore').addEventListener('click',()=>{F.popN=(F.popN||12)+12;render()});
const popular=()=> (D.유튜브인기||[]).filter(o=>!/^y/i.test(o['숨김']||'')&&ytId(o['영상ID'])).sort((a,b)=>(+b['조회수']||0)-(+a['조회수']||0));
const vidPop=o=>vidCard(ytId(o['영상ID']),o['제목'],[o['채널'],'조회수 '+views(o['조회수'])].filter(Boolean).join(' · '));

/* 실 양 계산기 */
const W=['핑거링','스포츠','DK','워스티드','벌키'];
const ITEMS={'모자 (성인)':[350,300,250,200,130],'목도리 (20×160cm)':[600,500,420,350,220],'장갑 (성인)':[300,250,200,170,110],'양말 (성인)':[400,350,300,250,170],'아기 담요 (75×90cm)':[1300,1100,900,750,500],'스웨터 (성인 M)':[1600,1400,1200,1050,750],'카디건 (성인 M)':[1700,1500,1300,1150,800],'삼각 숄':[800,700,600,500,350]};
{const f=$('#calcYarnA');f.item.innerHTML=Object.keys(ITEMS).map(k=>`<option>${esc(k)}</option>`).join('');f.w.innerHTML=W.map((w,i)=>`<option value="${i}" ${i===3?'selected':''}>${w}</option>`).join('')}
function calcYarn(){
  const a=$('#calcYarnA'); const m=ITEMS[a.item.value][+a.w.value]; const ball=+a.ball.value||0;
  $('#resYarnA').innerHTML=`약 <big>${Math.round(m*0.9).toLocaleString()}~${Math.round(m*1.15).toLocaleString()}m</big>${ball?`실 ${Math.ceil(m*1.15/ball)}볼 정도 준비하면 넉넉해요.`:''}`;
  const b=$('#calcYarnB'); const sa=(+b.sw.value)*(+b.sh.value), g=+b.sg.value, A=+b.area.value, bg=+b.bg.value;
  if(sa>0&&g>0&&A>0){const need=g*A/sa*1.1;$('#resYarnB').innerHTML=`필요한 실 <big>${Math.round(need).toLocaleString()}g</big>${bg>0?`${bg}g 볼로 ${Math.ceil(need/bg)}볼이에요.`:''}`}
  else $('#resYarnB').textContent='숫자를 모두 넣어 주세요.';
}

/* ---------- 2. 도구 ---------- */
function renderTools(){
  const L=D.도구||[];
  chips('#chipTool','toolK',L.map(o=>o['종류']));
  const tl=L.filter(o=>pass('toolK',o['종류'])&&hit(o,'tools'));
  $('#listTool').innerHTML=tl.length?tl.map(o=>`<article class="card">
    ${photo(o['사진'])?`<img class="ph" loading="lazy" src="${esc(photo(o['사진']))}" alt="${esc(o['이름'])}">`:''}
    <div>${o['종류']?`<span class="tag">${esc(o['종류'])}</span>`:''}${o['재질']?`<span class="tag">${esc(o['재질'])}</span>`:''}</div>
    <h3>${esc(o['이름'])}</h3>
    ${kv(o,['호수','장점','단점','추천대상','가격대','구매처'])}
    ${itemVideos(o,o['이름']+' 사용법')}
  </article>`).join(''):empty('조건에 맞는 도구가 없어요.');
  const S=D.호수환산||[];
  chips('#chipSize','sizeK',S.map(o=>o['구분']));
  const head=S.length?Object.keys(S[0]).filter(k=>k[0]!=='_'):[];
  const sl=S.filter(o=>pass('sizeK',o['구분']));
  $('#tblSize').innerHTML=S.length?`<thead><tr>${head.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${sl.map(o=>`<tr>${head.map(h=>`<td>${esc(o[h])}</td>`).join('')}</tr>`).join('')}</tbody>`:'';
  const C=D.입문도구||[]; const done=store.get('knit_checks')||{};
  const groups=[...new Set(C.map(o=>o['구분']))];
  $('#startList').innerHTML=C.length?groups.map(g=>`<h3 style="grid-column:1/-1">${esc(g)}</h3>`+C.filter(o=>o['구분']===g).map(o=>{const k=g+'|'+o['도구'];return `<label><input type="checkbox" data-k="${esc(k)}" ${done[k]?'checked':''}><span>${esc(o['도구'])} <span class="tag">${esc(o['필수'])}</span><small>${esc(o['이유'])}</small></span></label>`}).join('')).join(''):empty('입문 도구 목록이 아직 없어요.');
}
$('#startList').addEventListener('change',e=>{const k=e.target.dataset.k;if(!k)return;const d=store.get('knit_checks')||{};d[k]=e.target.checked;store.set('knit_checks',d)});

function calcTools(){
  const g=$('#calcGauge'),st=+g.st.value,rw=+g.rw.value;
  $('#resGauge').innerHTML=st>0&&rw>0?`<big>${Math.round(st/10*(+g.w.value))}코 × ${Math.round(rw/10*(+g.h.value))}단</big>가로 ${esc(g.w.value)}cm, 세로 ${esc(g.h.value)}cm 기준이에요.`:'게이지를 넣어 주세요.';
  const c=$('#calcConv'),pg=+c.pg.value,mg=+c.mg.value,n=+c.n.value;
  $('#resConv').innerHTML=pg>0&&mg>0&&n>0?`내 게이지로 잡을 코 수 <big>${Math.round(n*mg/pg)}코</big>도안 그대로 ${n}코를 잡으면 완성 너비가 도안의 ${Math.round(pg/mg*100)}%가 돼요.`:'숫자를 모두 넣어 주세요.';
  const e=$('#calcEven'),S=Math.floor(+e.s.value),N=Math.floor(+e.n.value),inc=e.m.value==='inc';
  let out='숫자를 모두 넣어 주세요.';
  if(S>0&&N>0){
    const base=Math.floor(S/N),extra=S%N;
    if(inc){ out=`<big>${S+N}코</big>`+(extra?`${base+1}코 뜨고 1코 늘리기를 ${extra}번, `:'')+`${base}코 뜨고 1코 늘리기를 ${N-extra}번 해요.`; }
    else if(base<2) out='줄일 코가 너무 많아요. 한 단에서는 지금 코 수의 절반까지만 줄일 수 있어요.';
    else { out=`<big>${S-N}코</big>`+(extra?`${base-1}코 뜨고 2코 모아뜨기를 ${extra}번, `:'')+`${base-2}코 뜨고 2코 모아뜨기를 ${N-extra}번 해요.`; }
  }
  $('#resEven').innerHTML=out;
  const r=$('#calcRows'),R=Math.floor(+r.r.value),M=Math.floor(+r.n.value);
  if(R>0&&M>0&&M<=R){const b=Math.floor(R/M),x=R%M;$('#resRows').innerHTML=`<big>${x?`${b+1}단마다 ${x}번, `:''}${b}단마다 ${M-x}번</big>모두 ${R}단 안에 ${M}번 늘림 또는 줄임을 해요.`}
  else $('#resRows').textContent='횟수는 단 수보다 작거나 같아야 해요.';
  const bt=$('#calcBtn'),d=+bt.d.value,bs=+bt.st.value;
  if(d>0&&bs>0){const k=Math.max(1,Math.round(d/10*bs/10));$('#resBtn').innerHTML=`단추구멍 <big>${Math.max(1,k-1)}~${k}코</big>니트는 늘어나니 적은 쪽(${Math.max(1,k-1)}코)으로 먼저 떠서 단추를 끼워 보세요.`}
}
['#calcYarnA','#calcYarnB'].forEach(s=>{$(s).addEventListener('input',calcYarn);$(s).addEventListener('submit',e=>e.preventDefault())});
['#calcGauge','#calcConv','#calcEven','#calcRows','#calcBtn'].forEach(s=>{$(s).addEventListener('input',calcTools);$(s).addEventListener('submit',e=>e.preventDefault())});

/* ---------- 3. 부자재 ---------- */
function renderNotions(){
  const L=D.부자재||[];
  chips('#chipNot','notK',L.map(o=>o['종류']));
  const nl=L.filter(o=>pass('notK',o['종류'])&&hit(o,'notions'));
  $('#listNot').innerHTML=nl.length?nl.map(o=>`<article class="card">
    ${photo(o['사진'])?`<img class="ph" loading="lazy" src="${esc(photo(o['사진']))}" alt="${esc(o['이름'])}">`:''}
    <div>${o['종류']?`<span class="tag">${esc(o['종류'])}</span>`:''}${o['재질']?`<span class="tag">${esc(o['재질'])}</span>`:''}</div>
    <h3>${esc(o['이름'])}</h3>
    ${kv(o,['크기','특징','사용팁','구매처'])}
    ${itemVideos(o,o['이름']+' 다는 법')}
  </article>`).join(''):empty('조건에 맞는 부자재가 없어요.');
}

/* ---------- 4. 소통 ---------- */
const setting=k=>((D.설정||[]).find(o=>o['항목']===k)||{})['값']||'';
const posts=()=> (D.글||[]).filter(o=>!/^y/i.test(o['숨김']||'')).map(o=>({...o,no:o._i}));
const day=t=>{const m=String(t||'').match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);return m?`${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`:String(t||'')};
const byBoard=b=>posts().filter(o=>o['게시판']===b).reverse();
function formUrl(board,target){
  let u=safeUrl(setting('폼_'+board))||safeUrl(setting('글쓰기폼'));
  if(target&&u.includes('TARGETNO')) u=u.replace('TARGETNO',encodeURIComponent(target));
  return u;
}
function postHtml(o,withReplies=true){
  const reps=withReplies?posts().filter(r=>r['게시판']==='답글'&&String(r['답글 대상 글번호']).replace(/\D/g,'')===String(o.no)):[];
  const meta=[o['모임 일시']&&'일시 '+o['모임 일시'],o['모임 장소']&&'장소 '+o['모임 장소'],o['진행 상태'],o['가격·거래 방법'],o['사용한 실·도구·부자재']&&'사용 재료 '+o['사용한 실·도구·부자재']].filter(Boolean);
  return `<article class="post" id="post-${o.no}">
    <header><span>#${o.no}</span><b>${esc(o['닉네임'])}</b>${o['지역']?`<span class="tag">${esc(o['지역'])}</span>`:''}<time>${esc(day(o._t))}</time></header>
    <h3>${esc(o['제목'])}</h3>
    ${meta.length?`<div class="meta">${meta.map(m=>`<span class="tag">${esc(m)}</span>`).join('')}</div>`:''}
    <div class="body">${esc(o['내용'])}</div>
    ${mediaHtml(o)}
    ${o['연락 방법']?`<p class="small">연락: ${safeUrl(o['연락 방법'])?linkOut(o['연락 방법'],o['연락 방법']):esc(o['연락 방법'])}</p>`:''}
    ${withReplies?`<div class="replies">${reps.map(r=>`<div class="reply"><b>${esc(r['닉네임'])}</b>${esc(r['내용'])}</div>`).join('')}
      ${formUrl('답글',o.no)?`<a class="linkbtn" target="_blank" rel="noopener" href="${esc(formUrl('답글',o.no))}">답글 쓰기${reps.length?` (${reps.length})`:''}</a>`:''}</div>`:''}
  </article>`;
}
const galCard=o=>{const m=mediaOf(o);
  const pic=m&&m.t==='yt'?`<img loading="lazy" src="https://i.ytimg.com/vi/${esc(m.id)}/hqdefault.jpg" alt="${esc(o['제목'])}">`
    :m&&m.t==='img'?`<img loading="lazy" src="${esc(m.src)}" alt="${esc(o['제목'])}">`
    :`<span class="ph-ic"><svg viewBox="0 0 48 48"><use href="#yarn"/></svg><span class="badge">${m&&m.t==='ig'?'인스타그램 게시물':m?'링크 보기':'사진 없음'}</span></span>`;
  return `<a class="gcard" href="#community-gallery" data-post="${o.no}"><div class="img">${pic}</div>
  <div class="txt"><b>${esc(o['제목'])}</b><span class="small muted">${esc(o['닉네임'])}${o['진행 상태']?' · '+esc(o['진행 상태']):''}</span></div></a>`};
function renderCommunity(){
  const gal=byBoard('작품자랑');
  chips('#chipGal','galS',['진행 중','완성']);
  const gl=gal.filter(o=>pass('galS',o['진행 상태']));
  $('#listGal').innerHTML=gl.length?(F.galOpen?postHtml(gal.find(o=>o.no==F.galOpen)||gl[0])+'<button class="linkbtn" data-close-post>← 갤러리로</button>':gl.map(galCard).join('')):empty('첫 작품을 올려 주세요!');
  const meet=[...byBoard('모임공지'),...byBoard('함께뜨기')].sort((a,b)=>b.no-a.no);
  chips('#chipMeet','meetR',meet.map(o=>o['지역']),'전체 지역');
  const ml=meet.filter(o=>pass('meetR',o['지역'],'전체 지역')||F.meetR===o['지역']);
  $('#listMeet').innerHTML=ml.length?ml.map(o=>postHtml(o)).join(''):empty('아직 모임 공지가 없어요. 누구나 올릴 수 있어요.');
  const qa=byBoard('질문').filter(o=>hit(o,'qna'));
  $('#listQna').innerHTML=qa.length?qa.map(o=>postHtml(o)).join(''):empty('질문이 아직 없어요.');
  const mk=byBoard('나눔장터');
  chips('#chipMkt','mktS',mk.map(o=>o['진행 상태']));
  const mkl=mk.filter(o=>pass('mktS',o['진행 상태'])||F.mktS===o['진행 상태']);
  $('#listMkt').innerHTML=mkl.length?mkl.map(o=>postHtml(o)).join(''):empty('나눔이나 판매 글이 아직 없어요.');
  const st=byBoard('내보관함').filter(o=>!q('stash')||String(o['닉네임']).toLowerCase().includes(q('stash')));
  const who=[...new Set(st.map(o=>o['닉네임']))];
  $('#listStash').innerHTML=who.length?who.map(n=>`<article class="card"><h3>${esc(n)}님의 보관함</h3>${st.filter(o=>o['닉네임']===n).map(o=>`<div><b>${esc(o['제목'])}</b><div class="body small">${esc(o['내용'])}</div></div>`).join('')}</article>`).join(''):empty('보관함에 등록된 실과 바늘이 없어요.');
  // 글쓰기 버튼
  let missing=false;
  $$('.write').forEach(a=>{const u=formUrl(a.dataset.board);if(u){a.href=u;a.target='_blank';a.rel='noopener';a.removeAttribute('aria-disabled')}else{missing=true;a.href='#';a.removeAttribute('target');a.setAttribute('aria-disabled','true')}});
  $('#setupNote').hidden=!missing;
}
document.addEventListener('click',e=>{
  const w=e.target.closest('.write[aria-disabled=true]'); if(w){e.preventDefault();const n=$('#setupNote');n.hidden=false;n.scrollIntoView({block:'center'});return}
  const g=e.target.closest('[data-post]'); if(g){e.preventDefault();F.galOpen=g.dataset.post;render();$('#listGal').scrollIntoView({block:'start'});return}
  if(e.target.closest('[data-close-post]')){F.galOpen=null;render()}
});

/* ---------- 홈 ---------- */
function renderHome(){
  const name=setting('사이트이름')||'뜨개 발자국';
  document.title=name; $('#siteName').textContent=name; $('#heroTitle').textContent=name;
  if(setting('한줄소개')) $('#tagline').textContent=setting('한줄소개');
  $('#intro').textContent=setting('모임소개')||'';
  $('#rules').innerHTML=setting('이용규칙').split(/\n+/).filter(Boolean).map(r=>`<li>${esc(r)}</li>`).join('');
  const c=setting('관리자연락처'); $('#contact').innerHTML=c?`운영진 연락: ${safeUrl(c)?linkOut(c,c):esc(c)}`:'';
  const N=(D.공지||[]).map((o,i)=>({...o,i})).sort((a,b)=>(/^y/i.test(b['고정'])-/^y/i.test(a['고정']))||String(b['날짜']).localeCompare(a['날짜'])||b.i-a.i);
  $('#homeNotice').innerHTML=N.length?N.slice(0,5).map(o=>`<li>${/^y/i.test(o['고정'])?'<span class="pin">고정</span>':''}<b>${esc(o['제목'])}</b><time>${esc(o['날짜'])}</time><div>${esc(o['내용'])}</div></li>`).join(''):'<li class="muted">공지가 없어요.</li>';
  const meet=[...byBoard('모임공지'),...byBoard('함께뜨기')].sort((a,b)=>b.no-a.no).slice(0,3);
  $('#homeMeet').innerHTML=meet.length?meet.map(o=>postHtml(o,false)).join(''):empty('아직 모임 공지가 없어요. 소통 메뉴에서 누구나 올릴 수 있어요.');
  const gal=byBoard('작품자랑').slice(0,4);
  $('#homeGallery').innerHTML=gal.length?gal.map(galCard).join(''):empty('첫 작품을 기다리고 있어요.');
  const pop=popular().slice(0,4);
  $('#homeVideos').innerHTML=pop.length?pop.map(vidPop).join(''):empty('인기 영상이 모이면 여기에 보여요.');
  const mk=byBoard('나눔장터').slice(0,3);
  $('#homeMarket').innerHTML=mk.length?mk.map(o=>postHtml(o,false)).join(''):empty('장터 새 글이 없어요.');
}

/* ---------- 히어로 그림: 겉뜨기 차트 위 발자국 ---------- */
{
  const foot=['..........................','...##..........##.........','..####........####........','..####.........##.....##..','..####...............####.','...##................####.','.....................####.','.......##.............##..','......####.....##.........','......####....####........','......####....####........','.......##.....####........','...............##.........','..........................'];
  const C=26,R=foot.length,sz=24,dots='.,.';
  let s='';
  foot.forEach((row,y)=>[...row].forEach((ch,x)=>{
    const on=ch==='#'; const fill=on?((x+y)%5===0?'#ffcfb3':'#f6a5b3'):((x*7+y*3)%11===0?'#cdb8ee':'#dccdf5');
    s+=`<use href="#vst" x="${x*sz}" y="${y*sz*0.86}" width="${sz}" height="${sz}" fill="${fill}"/>`;
  }));
  const svg=$('#knitChart'); svg.setAttribute('viewBox',`0 0 ${C*sz} ${R*sz*0.86+sz*0.2}`); svg.innerHTML=s;
}

/* ---------- 화면 전환 ---------- */
const DEF={yarn:'yarn',tools:'list',notions:'list',community:'gallery'};
function route(){
  let h=(location.hash||'#home').slice(1); let [v,t]=h.split('-');
  if(!document.getElementById('v-'+v)){v='home';t=''}
  $$('.view').forEach(s=>s.classList.toggle('on',s.id==='v-'+v));
  $$('#nav a').forEach(a=>a.classList.toggle('on',a.dataset.v===v));
  if(DEF[v]){ t=t||store.get('tab_'+v)||DEF[v]; if(!document.querySelector(`[data-p="${v}-${t}"]`)) t=DEF[v];
    store.set('tab_'+v,t);
    $$(`[data-group="${v}"] button`).forEach(b=>b.classList.toggle('on',b.dataset.t===t));
    $$(`#v-${v} .pane`).forEach(p=>p.classList.toggle('on',p.dataset.p===`${v}-${t}`)); }
  window.scrollTo(0,0);
}
$$('.tabs').forEach(g=>g.addEventListener('click',e=>{const b=e.target.closest('button');if(b)location.hash=g.dataset.group+'-'+b.dataset.t}));
window.addEventListener('hashchange',route);

function render(){ try{renderHome()}catch(e){console.error(e)} try{renderYarn()}catch(e){console.error(e)} try{renderTools()}catch(e){console.error(e)} try{renderNotions()}catch(e){console.error(e)} try{renderCommunity()}catch(e){console.error(e)} }

async function boot(){
  route(); calcYarn(); calcTools();
  if(!CFG.SHEET_ID){ $('#loadState').textContent='config.js 에 SHEET_ID를 넣어 주세요.'; return }
  let ok=0,fail=0;
  await Promise.all(Object.keys(TABS).map(n=>loadTab(n).then(r=>{D[n]=r;ok++}).catch(()=>{D[n]=[];fail++}).finally(render)));
  $('#loadState').textContent=fail===Object.keys(TABS).length?'구글 시트를 불러오지 못했어요. 시트가 "링크가 있는 모든 사용자"에게 공개되어 있는지 확인해 주세요.':`최신 정보로 불러왔어요 (${new Date().toLocaleString('ko-KR')}).`;
}
boot();
}
