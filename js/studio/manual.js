'use strict';
// In-app manual.
(()=>{
const docs=SS_DOCS;
const dialog=$('manual'),article=$('manualArticle'),nav=$('manualNav'),search=$('manualSearch');
let current=0,filtered=[],tokens=[];
const pad=n=>String(n+1).padStart(2,'0');
function highlight(){
 if(!tokens.length)return;
 const walker=document.createTreeWalker(article,NodeFilter.SHOW_TEXT),nodes=[];
 while(walker.nextNode())if(!walker.currentNode.parentElement.closest('button,pre'))nodes.push(walker.currentNode);
 const re=new RegExp('('+tokens.map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')+')','gi');
 for(let n of nodes){let a=n.nodeValue.split(re);if(a.length>1)n.replaceWith(...a.map((s,i)=>{if(!(i%2))return document.createTextNode(s);let m=document.createElement('mark');m.textContent=s;return m}))}
}
// Some topics belong to a section of each view, such as the two for exports. The one that this view has goes first.
function placeOf(i){let t=docs[i].tab;return t<0||VIEW_TABS[view].includes(t)||EXPORTS.includes(t)?t:heads.find(([at,topic])=>topic===i&&VIEW_TABS[view].includes(at))?.[0]??t}
function select(i,show=true){
 current=i;
 if(show)dialog.classList.remove('showList');
 for(let btn of nav.querySelectorAll('button')){if(+btn.dataset.id===i)btn.setAttribute('aria-current','page');else btn.removeAttribute('aria-current')}
 let k=filtered.indexOf(i);
 $('manualPrev').disabled=k<=0;$('manualNext').disabled=k<0||k===filtered.length-1;
 $('manualGo').hidden=i<0;
 if(i<0){article.innerHTML='<h2>No matches</h2><p>Try a shorter phrase such as “gaps”, “reggae” or “FFT”.</p>';$('manualPlace').textContent='';return}
 let t=docs[i];$('manualPlace').textContent=(k+1)+' of '+filtered.length;
 article.innerHTML='<div class="sub">'+t.group+' &nbsp; / &nbsp; '+pad(i)+'</div><h2>'+t.title+'</h2>'+t.html;
 let at=placeOf(i);$('manualGo').textContent='Open '+(at>=0&&at!==t.tab?pages[at]:t.destination);
 article.querySelectorAll('pre').forEach(el=>{
 let btn=document.createElement('button');btn.textContent='Copy example';el.after(btn);
 btn.onclick=async()=>{try{await navigator.clipboard.writeText(el.textContent);btn.textContent='Copied'}catch{let r=document.createRange();r.selectNodeContents(el);let s=window.getSelection();s.removeAllRanges();s.addRange(r);btn.textContent='Selected · use Copy'}}
 });
 if(i===0)article.insertAdjacentHTML('beforeend','<div class="row"><button data-read="1">For musicians</button><button data-read="11">For scientists</button><button data-read="17">Troubleshooting</button></div>');
 highlight();article.scrollTop=0;
 let active=nav.querySelector('[aria-current]');if(active)active.scrollIntoView({block:'nearest'});
}
function list(request,show){
 tokens=search.value.toLowerCase().trim().split(/\s+/).filter(Boolean).slice(0,12);
 filtered=docs.map((d,i)=>i).filter(i=>tokens.every(x=>docs[i].index.includes(x)));
 if(tokens.length)filtered.sort((a,b)=>tokens.reduce((n,x)=>n+Number(docs[b].title.toLowerCase().includes(x))-Number(docs[a].title.toLowerCase().includes(x)),0));
 nav.innerHTML='<div id="manualCount" role="status">'+filtered.length+(filtered.length===1?' topic':' topics')+'</div>'+filtered.map(i=>'<button data-id="'+i+'"><span>'+pad(i)+'</span>'+docs[i].title+'</button>').join('');
 if(!filtered.length)nav.insertAdjacentHTML('beforeend','<p>No results. Try one word.</p>');
 select(filtered.includes(request)?request:(filtered[0]??-1),show)
}
function open(i=0){
 if($('studyBox').open)return;
 search.value='';if(!dialog.open)dialog.showModal();list(i,true);$('manualClose').focus({preventScroll:true})
}
search.oninput=()=>{list(-1,false);dialog.classList.add('showList')};
search.onkeydown=e=>{if(e.key==='Enter'&&current>=0){e.preventDefault();select(current);article.focus()}};
nav.onclick=e=>{let b=e.target.closest('button');if(b){select(+b.dataset.id);article.focus()}};
article.onclick=e=>{if(e.target.dataset.read)open(+e.target.dataset.read)};
$('manualClose').onclick=()=>dialog.close();
$('manualPrev').onclick=()=>select(filtered[filtered.indexOf(current)-1]);
$('manualNext').onclick=()=>select(filtered[filtered.indexOf(current)+1]);
$('manualMenu').onclick=()=>dialog.classList.toggle('showList');
$('manualGo').onclick=()=>{
 let d=docs[current],at=placeOf(current);
 dialog.close();
 if(at>=0)tab(at,true);
 if(['library','importer','lookup'].includes(d.target))openSource(d.target);
 if(['notes','piano'].includes(d.target)&&view!=='music')setView('music');
 if(d.target==='notes')showStage('score');
 if(d.target==='piano')showPiano(true);
 // The palettes and the maps are in Biology, and Analysis has no letters.
 if(d.destination==='alignment'){
  if(d.target==='lookBox'||view==='stats')setView('science');
  if(view==='science')showStage(d.selector==='#showMaps'?'maps':'rows')
 }
 let el=at===d.tab?document.querySelector(d.selector):partOf(at);
 for(let up=el;up;up=up.parentElement)if(up.tagName==='DETAILS')up.open=true;
 if(el)reveal(el);
 if(el)el.scrollIntoView({block:at<0?'nearest':'start'})
};
dialog.onkeydown=e=>e.stopPropagation();
window.addEventListener('keydown',e=>{if(e.key==='?'&&!e.ctrlKey&&!e.metaKey&&!dialog.open&&!$('studyBox').open&&!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)){e.preventDefault();open()}});
$('helpLaunch').onclick=()=>open();
// The ? of a section stands beside its heading. A section with several cards has one at each card that has a topic of its own.
const heads=[[0,7],[1,8],[2,9],[4,11],[33,12],[43,12],[41,30],[5,6],[6,31],[8,13],[10,28],[11,36],[12,32],[13,34],[14,38],[15,2],[16,33],[17,25],[18,33],[19,4],[20,27],[21,37],[22,13],[23,10],[24,14],[26,16],[27,21],[28,16],[29,24],[30,40],[31,40],[32,16],[45,49],[38,41],[34,42],[35,42],[36,42],[42,46],[37,43],[40,11],[39,44],[44,44]],
 cards=[['#importer h4',3],['#p3 section:nth-child(1) h4',29],['#p3 section:nth-child(2) h4',10],['#p5 section:nth-child(2) h4',22],['#p25 section:nth-child(1) h4',15]];
function helpButton(i){let btn=document.createElement('button');btn.className='helpTopic';btn.textContent='?';btn.title='Help: '+docs[i].title;btn.setAttribute('aria-label','Help for '+docs[i].title);btn.onclick=()=>open(i);return btn}
SS.helpButton=helpButton;
for(let [i,topic] of heads)tabButtons[i].after(helpButton(topic));
for(let [selector,topic] of cards)document.querySelector(selector).prepend(helpButton(topic));
$('lookOpen').after(helpButton(19));
$('takeClear').after(helpButton(30));
})();
