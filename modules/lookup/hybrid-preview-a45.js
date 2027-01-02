(function(){
 'use strict';
 let generation=0,controller=null;
 function begin(){if(controller)controller.abort();controller=null;return ++generation;}
 function elem(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n;}
 function displayPinyin(p){
  const marks=['','\u0304','\u0301','\u030c','\u0300',''];
  return String(p||'').split(' ').map(token=>{
   const m=/^([a-züv:]+)([1-5])$/i.exec(token);if(!m)return token;
   let letters=m[1].replace(/u:/gi,x=>x[0]==='U'?'Ü':'ü').replace(/v/gi,x=>x==='V'?'Ü':'ü');
   const low=letters.toLowerCase(),tone=+m[2];
   if(tone===5)return letters;
   let at=low.indexOf('a');if(at<0)at=low.indexOf('e');if(at<0)at=low.indexOf('ou');
   if(at<0){for(let i=low.length-1;i>=0;i--)if('aeiouü'.includes(low[i])){at=i;break;}}
   return at<0?token:(letters.slice(0,at)+letters[at]+marks[tone]+letters.slice(at+1)).normalize('NFC');
  }).join(' ');
 }
 function card(title){const s=elem('section','panel tt-hybrid');const inner=elem('div','panel-inner tt-hybrid-inner');s.append(inner);inner.append(elem('h2','tt-hybrid-title',title));return {s,inner};}
 function renderPanel(data,mode){
  const {s,inner}=card(mode==='detail'?'Cách đọc & nghĩa':'Tra từ');
  s.dataset.hybridSurface=data.surface;
  if(mode!=='detail'){
   const h=elem('div','tt-hybrid-headword',data.surface);inner.append(h);

  }
  const groups=data.readingGroups||[],courses=data.courseOccurrences||[];
  if(groups.length){

   const list=elem('div','tt-hybrid-list');
   for(const g of groups){
    const details=elem('details','tt-hybrid-group');details.open=mode!=='detail'||groups.length<=2||!g.matchesPrimaryReading;
    const summary=elem('summary','tt-hybrid-summary');
    summary.append(elem('span','tt-hybrid-reading',g.readingKey?displayPinyin(g.readingKey):g.entries[0]?.reading||'Chưa chuẩn hóa'));
    if(g.matchesPrimaryReading&&groups.length>1)summary.append(elem('span','tt-hybrid-note','Cách đọc chính'));
    details.append(summary);
    // Reading-level context is separate from individual dictionary senses.
    const context=(g.contextVi||[]).map(x=>x.vi).filter(Boolean);
    const unique=[...new Set(context)];
    if(unique.length){
     const vi=elem('div','tt-hybrid-context-vi',unique.join(' · '));
     vi.append(elem('small','tt-hybrid-ref',' · Theo cách đọc'));
     details.append(vi);
    }
    for(const e of g.entries){
     const row=elem('div','tt-hybrid-entry');
     const form=[e.traditional,displayPinyin(e.reading)].filter(Boolean).join(' · ');
     if(form&&(g.entries.length>1||e.traditional!==data.surface))row.append(elem('strong','tt-hybrid-form',form));
     if(e.referenceStatus==='REFERENCE_ONLY'&&e.referenceVi){row.append(elem('div','tt-hybrid-vi',e.referenceVi));}
     const english=String(e.meaningEn||'').split('|').join(' · ');
     if(english)row.append(elem('div','tt-hybrid-en',english));
     details.append(row);
    }
    list.append(details);
   }
   inner.append(list);
  }
  if(data.characterReference){
   const x=data.characterReference;
   const row=elem('div','tt-hybrid-course');
   if(x.evidence.kMandarin)row.append(elem('strong','tt-hybrid-reading',x.evidence.kMandarin));
   row.append(elem('div','tt-hybrid-vi',x.vi||'Chưa có định nghĩa'));
   if(x.evidence.kDefinition)row.append(elem('div','tt-hybrid-en',x.evidence.kDefinition));
   inner.append(row);
  }
  if(courses.length){
   inner.append(elem('h3','tt-hybrid-subtitle','Trong bài học New HSK'));
   const label={vocabulary:'Từ mới',properNouns:'Tên riêng',supplementalVocabulary:'Từ bổ sung'};
   const list=elem('div','tt-hybrid-list');
   for(const c of courses){
    const row=elem('div','tt-hybrid-course');
    row.append(elem('span','tt-hybrid-course-label','HSK '+c.level+' · Bài '+c.lesson+' · '+(label[c.group]||'Từ vựng')));
    if(c.pinyin)row.append(elem('strong','tt-hybrid-reading',c.pinyin));
    row.append(elem('div','tt-hybrid-vi',c.meaningVi||'Chưa có nghĩa trong bài học'));
    if(c.referenceEn)row.append(elem('div','tt-hybrid-en',c.referenceEn));
    list.append(row);
   }
   inner.append(list);
  }
  return s;
 }
 function addA45(data,view,onLookup,onSpeak){
  const existingWords=new Set([...view.querySelectorAll('[data-search-char]')].map(n=>n.dataset.searchChar));
  const rel=(data.a45Related||[]).filter(w=>!existingWords.has(w.word));
  if(rel.length){
   const {s,inner}=card('Từ liên quan');
   for(const w of rel){
    const b=elem('button','word-card-search tt-hybrid-related');b.type='button';b.dataset.searchChar=w.word;
    b.append(elem('strong','word-main',w.word),elem('span','word-pinyin',displayPinyin(w.pinyin)),elem('span','word-meaning',w.meaningVi));
    b.addEventListener('click',()=>onLookup(w.word,b));inner.append(b);
   }
   view.append(s);
  }
  const seen=new Set([...view.querySelectorAll('.sentence-card .zh')].map(n=>n.textContent.trim()));
  const rows=(data.a45Examples||[]).filter(x=>!seen.has(x.chinese)&&x.chinese.includes(data.surface)&&x.pinyin&&x.meaningVi);
  if(rows.length){
   const {s,inner}=card('Câu ví dụ');
   for(const x of rows){
    const row=elem('div','sentence-card quality-card'),top=elem('div','sentence-top');
    const b=elem('button','word-speak-btn icon-audio-btn');b.type='button';b.setAttribute('aria-label','Nghe câu');b.title='Nghe câu';
    b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"></path><path d="M16 9.5c1.2 1.4 1.2 3.6 0 5M18.5 7c2.6 2.8 2.6 7.2 0 10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"></path></svg>';
    b.addEventListener('click',()=>onSpeak(x.chinese));top.append(elem('div','zh',x.chinese),b);
    row.append(top,elem('div','py',x.pinyin),elem('div','vi',x.meaningVi));inner.append(row);
   }
   view.append(s);
  }
 }
 function fillMissingHero(data,hero){
  const meaning=hero.querySelector('.primary-meaning');
  if(!meaning||!['','Chưa có nghĩa phù hợp'].includes(meaning.textContent.trim()))return;
  const all=(data.readingGroups||[]).flatMap(g=>g.entries);
  const matched=(data.readingGroups||[]).filter(g=>g.matchesPrimaryReading).flatMap(g=>g.entries);
  let unique=matched.length===1?matched[0]:all.length===1?all[0]:null;
  // Never attach a gloss to a different primary reading.
  // If primary has a reading but none matched, leave the hero unchanged.
  const py=hero.querySelector('.pinyin');
  if(py?.textContent.trim()&&matched.length!==1)unique=null;
  const rare=data.characterReference;
  const v=rare?.vi||unique?.referenceVi;
  if(v){meaning.textContent=v;if(py&&!py.textContent.trim())py.textContent=rare?.evidence.kMandarin||displayPinyin(unique?.reading);}
 }
 function isCurrent(token){return token===generation;}
 async function request(token,query){
  if(!isCurrent(token)||!query)return null;
  if(controller)controller.abort();const current=new AbortController();controller=current;
  try{
   let n=2166136261;for(const c of query)n=Math.imul(n^c.codePointAt(0),16777619);
   const bucket=(n>>>0 & 127).toString(16).padStart(2,'0');
   const res=await fetch('./hybrid-data-a45/'+bucket+'.json',{signal:current.signal,cache:'default'});
   if(!res.ok)return null;const records=await res.json();
   if(!Object.hasOwn(records,query))return null;const data=records[query];
   if(!isCurrent(token)||current.signal.aborted||data.surface!==query)return null;
   return data;
  }catch(e){if(e.name!=='AbortError')console.warn('[Lookup Hybrid preview] optional source not available');return null;}
 }
 async function exact(token,query){
  const data=await request(token,query);
  if(!data||data.hasPrimary||!data.supplement||!(data.readingGroups?.length||data.courseOccurrences?.length))return null;
  return data;
 }
 function renderExact(data,view,message){
  view.replaceChildren(renderPanel(data,'exact'));view.hidden=false;message.hidden=true;
 }
 function attachSupplement(data,view,onLookup,onSpeak){
  const hero=view.querySelector('#lookup-hero-section');
  if(!hero)return;

  if(data.readingGroups?.length||data.courseOccurrences?.length||data.characterReference)hero.insertAdjacentElement('afterend',renderPanel(data,'detail'));
  if(data.supplement.contextWords?.length){
   const {s,inner}=card('Từ cùng ngữ cảnh / chủ đề');
   s.id='hybrid-context-words';
   for(const w of data.supplement.contextWords){
    const b=elem('button','word-card-search tt-hybrid-related');b.type='button';b.dataset.searchChar=w.word;
    b.append(elem('strong','word-main',w.word),elem('span','word-pinyin',w.pinyin),elem('span','word-meaning',w.meaningVi));
    b.addEventListener('click',()=>onLookup(w.word,b));inner.append(b);
   }
   view.append(s);
  }
  if(data.supplement.authoredExamples?.length){
   const {s,inner}=card('Ví dụ bổ sung');
   for(const x of data.supplement.authoredExamples){
    const row=elem('div','sentence-card quality-card'),top=elem('div','sentence-top');
    const b=elem('button','word-speak-btn icon-audio-btn');b.type='button';b.setAttribute('aria-label','Nghe câu');b.title='Nghe câu';
    b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"></path><path d="M16 9.5c1.2 1.4 1.2 3.6 0 5M18.5 7c2.6 2.8 2.6 7.2 0 10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"></path></svg>';
    b.addEventListener('click',()=>onSpeak(x.chinese));
    top.append(elem('div','zh',x.chinese),b);row.append(top,elem('div','py',x.pinyin),elem('div','vi',x.meaningVi));inner.append(row);
   }
   view.append(s);
  }
  addA45(data,view,onLookup,onSpeak);
  const displaySources=(data.supplement.sentenceSources||[]).filter(s=>s!=='Tra cứu hiện có');
  if(displaySources.length){
   const panel=[...view.querySelectorAll('.panel')].find(n=>n.querySelector('.sentence-card-list'));
   if(panel)panel.append(elem('p','tt-hybrid-note','Nguồn: '+displaySources.join(' · ')));
  }
 }
 async function show(token,mode,query,view,message,onLookup,onSpeak){
  if(!isCurrent(token)||mode!=='detail'||!view||!message)return;
  const hero=view.querySelector('#lookup-hero-section');
  if(hero)hero.querySelectorAll('.meta-chip').forEach(n=>{if(n.textContent.trim().toLowerCase()==='unknown')n.remove();});
  const data=await request(token,query);
  if(!data||!hero||!hero.isConnected||view.hidden||!(data.readingGroups?.length||data.courseOccurrences?.length||data.characterReference||data.a45Examples?.length||data.a45Related?.length))return;
  view.querySelectorAll('.tt-hybrid').forEach(n=>n.remove());
  fillMissingHero(data,hero);
  if(data.readingGroups?.length||data.courseOccurrences?.length||data.characterReference)hero.insertAdjacentElement('afterend',renderPanel(data,mode));
  addA45(data,view,onLookup,onSpeak);
 }
 window.TTHybridPreview={begin,isCurrent,exact,renderExact,attachSupplement,show,displayPinyin,renderPanel};
})();
