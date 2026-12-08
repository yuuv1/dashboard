/* ══════════════════════════════════════
   TEMAS — só DOIS, completos: claro e escuro
   (data-theme="escuro" no <html>; claro = sem atributo)
   Guardamos ids antigos mapeados para não quebrar
   backups/nuvem que ainda mandem o tema pelo nome.
══════════════════════════════════════ */
const THEMES=[
  {id:'claro',  name:'Claro',  sub:'fundo branco',   dark:false, sw:['#ffffff','#f4f5f9','#4f46e5']},
  {id:'escuro', name:'Escuro', sub:'fundo escuro',   dark:true,  sw:['#141a28','#0b0f19','#8b85ff']}
];
const LEGACY_THEMES=['default','buttermilk','berry','denim','graphite','gunmetal','basalt','obsidian','crimson',
  'arctic','emerald','neon','lemon','peach','space','light','dark'];
function normTheme(id){
  const v=String(id||'').trim().toLowerCase();
  if(v==='claro'||v==='escuro') return v;
  if(v==='dark'||v==='night') return 'escuro';
  if(v==='light') return 'claro';
  if(LEGACY_THEMES.includes(v)){
    /* temas claros antigos viram o claro; o resto (chumbo/vibrante) vira escuro */
    return ['default','buttermilk','berry','denim'].includes(v)?'claro':'escuro';
  }
  return 'claro';
}
function isDarkTheme(id){ return normTheme(id)==='escuro'; }
/* aplica o tema sem tocar em estado: usado no boot, na nuvem e na troca */
function applyTheme(id,{silent=false}={}){
  const t=THEMES.find(x=>x.id===normTheme(id))||THEMES[0];
  S.theme=t.id;
  if(t.dark) document.documentElement.setAttribute('data-theme','escuro');
  else document.documentElement.removeAttribute('data-theme');
  /* cor da barra do navegador acompanha o tema */
  const mt=document.querySelector('meta[name="theme-color"]');
  if(mt) mt.setAttribute('content', t.dark?'#0b0f19':'#f4f5f9');
  syncPalette();                                            // gráficos
  if(typeof rptApplyTheme==='function') rptApplyTheme();    // relatório automático
  if(typeof paintThemeGrid==='function') paintThemeGrid();
  if(!silent){
    const cur=document.querySelector('.page.active');
    if(cur&&cur.id==='page-analytics') updateAn(); else updateDash();
    save();
  }
}
/* o seletor de tema nas Configurações (2 botões) */
function paintThemeGrid(){
  const g=document.getElementById('themeGrid');
  if(!g) return;
  g.innerHTML=THEMES.map(t=>`
    <button type="button" class="theme-btn ${normTheme(S.theme)===t.id?'sel':''}" onclick="pickTheme('${t.id}')" aria-pressed="${normTheme(S.theme)===t.id}">
      <span class="theme-sw">${t.sw.map(c=>`<i style="background:${c}"></i>`).join('')}</span>
      <span class="theme-nm">${t.name}<em>${t.sub}</em></span>
    </button>`).join('');
}
function pickTheme(id){ applyTheme(id); }
function syncThemeUI(){ paintThemeGrid(); }

/* PAL dos gráficos lê as variáveis CSS do tema ativo */
function syncPalette(){
  const cs=getComputedStyle(document.documentElement);
  const g=n=>cs.getPropertyValue(n).trim();
  const hexA=(hex,a)=>{
    const h=hex.replace('#','');
    if(h.length!==6) return hex;
    const r=parseInt(h.slice(0,2),16),gg=parseInt(h.slice(2,4),16),b=parseInt(h.slice(4,6),16);
    return `rgba(${r},${gg},${b},${a})`;
  };
  const up=g('--green')||'#0b8f6a', down=g('--red')||'#d81b4a', acc=g('--accent')||'#4f46e5';
  const teal=g('--teal')||up;
  PAL.up=up; PAL.down=down; PAL.accent=acc;
  PAL.win=teal; PAL.loss=down; PAL.warn=g('--warn')||'#b45309';
  PAL.upFill=hexA(up,.30);   PAL.upFill0=hexA(up,0);
  PAL.downFill=hexA(down,.28);PAL.downFill0=hexA(down,0);
  PAL.accentFill=hexA(acc,.30);PAL.accentFill0=hexA(acc,0);
  PAL.ink=g('--white')||'#111827';
  PAL.muted=g('--lgray')||'#5b6478';
  PAL.tick=g('--dim')||'#7c8497';
  PAL.slate=g('--dim')||'#7c8497';
  PAL.grid=hexA(PAL.ink,.10);
  PAL.tooltipBg=hexA(g('--surf')||'#ffffff',.96);
}

/* ══════════════════════════════════════
   STATE
══════════════════════════════════════ */
const DEFAULT_ASSETS=['EUR/USD','EUR/GBP','EUR/JPY','USD/JPY','GBP/JPY','GBP/USD'];
/* Estados emocionais padrão: o usuário pode criar outros nas Configurações. */
const DEFAULT_EMOTIONS=['Calmo','Confiante','Ansioso','Apressado','Cansado','Revanche','FOMO'];
function cleanName(v){return String(v??'').trim().replace(/\s+/g,' ');}
function nameKey(v){return cleanName(v).toLocaleUpperCase('pt-BR');}
function uniqueNames(values){
  const out=[],seen=new Set();
  (Array.isArray(values)?values:[]).forEach(v=>{
    const n=cleanName(v&&typeof v==='object'?(v.name??v.label??''):v),k=nameKey(n);
    if(n&&!seen.has(k)){seen.add(k);out.push(n);}
  });
  return out;
}
function isTradeDirection(v){return v==='CALL'||v==='PUT';}
/* Leitores compatíveis com backups antigos: antes, "type" podia ser direção OU ativo. */
function opDirection(o){
  const d=cleanName(o&&o.direction).toUpperCase();
  if(isTradeDirection(d)) return d;
  const t=cleanName(o&&o.type).toUpperCase();
  return isTradeDirection(t)?t:'';
}
function opAsset(o){
  const a=cleanName(o&&(o.asset??o.pair));
  if(a) return a;
  const t=cleanName(o&&o.type);
  return t&&!isTradeDirection(t.toUpperCase())?t:'';
}
function opOperationals(o){
  const raw=o&&(Array.isArray(o.operationals)?o.operationals:
    (Array.isArray(o.checks)?o.checks:(o.operational?[o.operational]:[])));
  return uniqueNames(raw||[]);
}
/* Estado emocional registrado na operação (opcional, multi-seleção). */
function opEmotions(o){
  const raw=o&&(Array.isArray(o.emotions)?o.emotions:(o.emotion?[o.emotion]:[]));
  return uniqueNames(raw||[]);
}
function makeInitialState(){
  return {
    profile:{name:'Trader',avatar:'',avatarData:'',logo:''},
    settings:{initialCapital:1000,currentCapital:1000,usdRate:5,stopLoss:5,target:2.5,
      maxLosses:3,maxHand:10,tickerOn:true,tickerSpeed:40},
    theme:'claro',assets:[...DEFAULT_ASSETS],operationals:[],
    emotions:[...DEFAULT_EMOTIONS],operations:[],cp:'all'
  };
}
/* Migração única usada tanto pelo localStorage (ec7) quanto pela importação de backup. */
function migrateState(raw){
  raw=raw&&typeof raw==='object'?raw:{};
  const base=makeInitialState();
  const out={...base,...raw};
  out.profile={...base.profile,...(raw.profile&&typeof raw.profile==='object'?raw.profile:{})};
  out.settings={...base.settings,...(raw.settings&&typeof raw.settings==='object'?raw.settings:{})};
  delete out.metal;                      /* o brilho metálico saiu do app */
  delete out.bg;                         /* e a imagem de fundo também */
  delete out.rainbow;
  if(typeof out.settings.tickerOn!=='boolean') out.settings.tickerOn=true;
  if(!(out.settings.tickerSpeed>0)) out.settings.tickerSpeed=40;
  out.theme=normTheme(out.theme);
  const rate=Number(out.settings.usdRate)||1;
  const sourceOps=Array.isArray(raw.operations)?raw.operations:[];
  out.operations=sourceOps.map((old,i)=>{
    const o=old&&typeof old==='object'?old:{};
    const asset=opAsset(o),direction=opDirection(o),value=Number(o.value);
    const result=cleanName(o.result).toUpperCase();
    const usd=Number(o.usd);
    return {...o,
      id:String(o.id??('legacy_'+i)),date:cleanName(o.date),time:cleanName(o.time),
      value:Number.isFinite(value)?value:0,usd:Number.isFinite(usd)?usd:((Number.isFinite(value)?value:0)/rate),
      result,direction,type:direction,asset,operationals:opOperationals(o),emotions:opEmotions(o),
      reason:typeof o.reason==='string'?o.reason.trim():'',plan:o.plan==='yes'||o.plan==='no'?o.plan:'',
      img:typeof o.img==='string'?o.img:'',yt:typeof o.yt==='string'?o.yt.trim():'',notes:typeof o.notes==='string'?o.notes.trim():'',
      shots:Array.isArray(o.shots)?o.shots.filter(Boolean).map(String):[],createdAt:o.createdAt||''};
  });
  out.assets=uniqueNames([...DEFAULT_ASSETS,...(Array.isArray(raw.assets)?raw.assets:[]),...out.operations.map(opAsset)]);
  const savedOperationals=Array.isArray(raw.operationals)?raw.operationals:(Array.isArray(raw.checks)?raw.checks:[]);
  out.operationals=uniqueNames([...savedOperationals,...out.operations.flatMap(opOperationals)]);
  const savedEmotions=Array.isArray(raw.emotions)?raw.emotions:[];
  out.emotions=uniqueNames([...DEFAULT_EMOTIONS,...savedEmotions,...out.operations.flatMap(opEmotions)]);
  delete out.checks;
  return out;
}
let S=makeInitialState();
let curId=null, CH={};
