(function(){
'use strict';


var DOMAINS = META.domains, PURPOSES = META.purposes, LEVELS = META.levels;

/* ── 双语取词（2026-10-04）─────────────────────────────────────────
   meta.js 的 18 条（8 域 / 4 用途 / 6 层）此前只有中文，英文态下
   实测首屏仍显示「核心概念 / 第一层·入门层 / 21 词」。
   data/meta.js 已补 nameEn / shortEn / descEn，这里负责按语言取值。
   **所有双语取值都必须走这两个函数** —— 逐处写三元表达式在新增调用点时必漏。 */
function IS_EN(){ return document.documentElement.lang === 'en'; }
/* 取 meta 对象的 name / desc（field 为 'name' 或 'desc'）*/
function L(meta, field){
  if(!meta) return '';
  var en = meta[field + 'En'];
  return (IS_EN() && en) ? en : meta[field];
}
/* 取层级的短名 */
function LS(k){
  var lv = LEVELS[k];
  if(!lv) return '';
  return IS_EN() && lv.shortEn ? lv.shortEn : lv.short;
}
/* 组装「第X 段 · 段名」的写法（v7 §1.3：六层→六段，2026-10-18）
 * ⚠ 锚点 id 仍是 `layer-N` —— 它出现在 260 个词条页的面包屑里，
 *   改 id 等于全站死链。名字改、锚点不改（anchor-check 守的就是它）。 */
function LN(k){
  var lv = LEVELS[k];
  if(!lv) return '';
  var n = IS_EN() && lv.nameEn ? lv.nameEn : lv.name;
  return IS_EN() ? ('Stage ' + k + ' · ' + LS(k))
                 : ('第' + n + '段 · ' + LS(k));
}
var PATH_LEVEL_LABELS = {
  starter: {zh:'入门', en:'Starter'},
  builder: {zh:'进阶', en:'Builder'},
  deep: {zh:'深入', en:'Deep dive'},
  ship: {zh:'落地', en:'Ship it'}
};
function pathLevelLabel(k){
  var l = PATH_LEVEL_LABELS[k];
  return l ? (IS_EN() ? l.en : l.zh) : '';
}
var DCOLOR = {};
Object.keys(DOMAINS).forEach(function(k){ DCOLOR[k] = DOMAINS[k].color; });

function esc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

/* 词条正文里我用了 **强调** 标记（和档案里一致）。esc 会把 * 原样输出，
 * 页面上就会露出裸的 ** —— 所以这里做一次轻量 markdown 处理：
 * 只处理 **加粗**，其余字符保持 esc 后的结果。
 * 用占位符往返，避免动到已转义的实体。 */
function escMd(s){
  var out = esc(s);
  var slots = [];
  out = out.replace(/\*\*([^*]+)\*\*/g, function(_, inner){
    slots.push(inner);
    return '\u0000' + (slots.length - 1) + '\u0000';
  });
  out = out.replace(/\u0000(\d+)\u0000/g, function(_, i){
    return '<strong>' + slots[Number(i)] + '</strong>';
  });
  return out;
}

// 建立扁平列表 + 索引（terms.all.js 在需要渲染词墙时才异步加载）
var FLAT = [];
var byZh = {};
function buildTermsIndex(){
  FLAT.length = 0;
  byZh = {};
  TERMS.forEach(function(L){
    L.terms.forEach(function(t){ t._layer = L.name; t._lvlName = LEVELS[String(t.level)].name; FLAT.push(t); });
  });
  FLAT.forEach(function(t){ byZh[t.zh] = t; });
}

function groupsOf(mode, terms){
  if(mode === 'flat') return [{key:'all',
      name:IS_EN()?'All terms':'全部名词',
      desc:IS_EN()?'Not grouped, sorted alphabetically. Best when you already know what you want.'
                  :'不分组，按首字排。适合已经知道要找什么。',
      items:terms.slice()}];
  if(mode === 'domain'){
    return Object.keys(DOMAINS).map(function(k){
      return {key:k, name:L(DOMAINS[k],'name'), desc:L(DOMAINS[k],'desc'),
        items:terms.filter(function(t){ return t.domain===k; })};
    }).filter(function(g){ return g.items.length; });
  }
  if(mode === 'purpose'){
    return Object.keys(PURPOSES).map(function(k){
      return {key:k, name:L(PURPOSES[k],'name'), desc:L(PURPOSES[k],'desc'),
        items:terms.filter(function(t){ return t.purposeTag===k; })};
    }).filter(function(g){ return g.items.length; });
  }
  // level
  return Object.keys(LEVELS).map(function(k){
    return {key:k, name:LN(k), desc:L(LEVELS[k], 'desc'),
      items:terms.filter(function(t){ return String(t.level)===k; })};
  }).filter(function(g){ return g.items.length; });
}

/* 搜索匹配。返回命中层级（0=不中，数字越大越相关），
 * 排序时命中词名的要排在只命中解释的前面 —— 否则搜「显存」
 * 会把只在正文里提过一句的词排在「显存」自己前面。 */
function matchScore(t, q){
  if(!q) return 1;
  q = q.toLowerCase();
  if(t.zh.toLowerCase().indexOf(q)>=0) return 6;          // 词名
  if((t.alias||[]).join(' ').toLowerCase().indexOf(q)>=0) return 5; // 别名
  if((t.en||'').toLowerCase().indexOf(q)>=0) return 4;    // 英文名
  if([t.purpose,t.purposeEn].join(' ').toLowerCase().indexOf(q)>=0) return 3;
  if((t.def||[]).concat(t.defEn||[]).join(' ').toLowerCase().indexOf(q)>=0) return 2;
  if([t.why,t.whyEn].join(' ').toLowerCase().indexOf(q)>=0) return 1;
  return 0;
}
function match(t, q){ return matchScore(t, q) > 0; }

var mode = 'domain', query = '';

function tile(t){
  var en=IS_EN(), name=en?(t.en||t.zh):t.zh, purpose=en?(t.purposeEn||t.purpose):t.purpose;
  return '<button class="tb" type="button" data-term="'+esc(t.zh)+'" style="--dc:'+DCOLOR[t.domain]+'" aria-label="'+esc(name+(en?' — open definition':'，点击查看解释'))+'">'
    + '<span class="tb-lv">L'+t.level+'</span>'
    + '<span class="tb-n">'+esc(name)+'</span>'
    + (!en&&t.en ? '<span class="tb-en">'+esc(t.en)+'</span>' : '')
    + (purpose ? '<span class="tb-p">'+escMd(purpose)+'</span>' : '')
    + '</button>';
}

/* ===== 维度对照视图 =====
 * 这不是第四种排布，而是**另一张表**：把分区维度摊开，
 * 每个维度下挂它涉及的名词，点词照样开抽屉。
 */
function renderDims(q){
  var h = '<div class="dintro"><h2>'+(IS_EN()?'Dimensions ↔ terms':'分区维度 ↔ 名词对照表')+'</h2>'
    + (IS_EN()
      ? '<p>The atlas sites compare products along a fixed set of dimensions. This table connects those dimensions to the term map — <b>what each dimension asks, which terms it involves, click a term to read it</b>.</p>'
      : '<p>站群在比较产品时，看的是固定的几组维度。这张表把维度和名词地图接起来——<b>一个维度在问什么，涉及哪些名词，点词进解释</b>。</p>')
    + (IS_EN()
        ? '<p class="warn">Only the eight IDE / CLI / Harness dimensions and the three MCP ones are listed. Most <b>introductory, usage and deployment terms</b> are not here — those are about <em>how to put AI to work</em>, while the sites compare <em>how to choose among comparable products</em>. Different purposes, not an omission.</p>'
        : '<p class="warn">这里只列 IDE / CLI / Harness 的八维与 MCP 的三维。名词地图里的<b>进门、上手、跑起来三段大部分词不在这张表里</b>——那些是「怎么把AI 用起来」的知识，而站点比较的是「同类产品怎么选」。两者用途不同，不是遗漏。</p>') + '</div>';
  var totalUsed = 0;
  [[IS_EN()?'Eight dimensions · IDE / CLI / Harness':'八维 · IDE / CLI / Harness 共用', DIMS.DIMENSIONS8], [IS_EN()?'Three dimensions · MCP':'三维 · MCP 分区专用', DIMS.DIMENSIONS3]].forEach(function(pair){
    h += '<section class="dset"><h3>'+esc(pair[0])+'</h3><p>'+(IS_EN()?'Each dimension maps to a fixed set of profile questions.':'每个维度对应档案里的一组固定考察项。')+'</p>';
    pair[1].forEach(function(d){
      var items = d.terms.map(function(z){ return byZh[z]; }).filter(Boolean);
      totalUsed += items.length;
      // 搜索过滤：维度里任一词命中就保留该维度
      var visible = !q || items.some(function(t){ return match(t, q); });
      if(!visible) return;
      var shown = q ? items.filter(function(t){ return match(t, q); }) : items;
      h += '<div class="drow"><div class="drow-h"><b>'+esc(L(d,'label'))+'</b>'
         + '<span class="tagcode">'+esc(d.key)+'</span>'
         + '<span class="n">'+shown.length+(IS_EN()?' terms':' 个词')+'</span></div>'
         + '<div class="drow-q">'+escMd(d.q)+'</div><div class="dchips">';
      shown.forEach(function(t){
        h += '<button class="dchip" type="button" data-term="'+esc(t.zh)+'" style="border-color:'+DCOLOR[t.domain]+'33">'+esc(IS_EN()?(t.en||t.zh):t.zh)+'</button>';
      });
      h += '</div>';
      if(d.caveat && !q) h += '<div class="dcaveat"><i>'+(IS_EN()?'Common misunderstanding':'容易误解')+'</i>　'+escMd(d.caveat)+'</div>';
      h += '</div>';
    });
    h += '</section>';
  });
  document.getElementById('wall').innerHTML = h;
  document.getElementById('empty').hidden = true;
  var cov = Math.round(totalUsed / FLAT.length * 100);
  document.getElementById('cnt').textContent = (IS_EN()?'Dimensions ':'维度 ')
    + (DIMS.DIMENSIONS8.length+DIMS.DIMENSIONS3.length)
    + (IS_EN()
        ? ' · covering ' + totalUsed + ' / ' + FLAT.length + ' terms (' + cov + '%)'
        : ' 个 · 覆盖名词 ' + totalUsed + ' / ' + FLAT.length + '（' + cov + '%）')
    + (q ? (IS_EN()?(' (filter: '+q+')') : ('（筛选：'+q+'）')) : '');
}

function render(){
  if(mode === 'dims'){ renderDims(query); return; }
  var terms = FLAT.filter(function(t){ return match(t, query); });
  //有关键词时按命中层级排序，命中越直接越靠前
  if(query){
    terms = terms.slice().sort(function(a,b){
      return matchScore(b, query) - matchScore(a, query);
    });
  }
  var groups = groupsOf(mode, terms);
  var h = '';
  groups.forEach(function(g){
    /* B3：给分层视图的每个分组一个稳定锚点 id="layer-N"。
     * 为什么需要：词条独立页的面包屑写着「← 第N层」并链到 ../../#layer-5，
     * 而原先首页**根本没有这个 id** —— 点了等于没反应（死锚点，2026-10-09 发现）。
     * 只在分层模式下挂 id：别的视图里「层」不是分组轴，挂了反而会误导。 */
    var lvl = (mode === 'level' && g.items[0]) ? g.items[0].level : null;
    h += '<section class="grp"' + (lvl ? ' id="layer-'+lvl+'"' : '') + '><div class="gh"><span class="gnum">'+g.items.length+(IS_EN()?' terms':' 词')+'</span>'
       + '<h2>'+esc(g.name)+'</h2><p>'+esc(g.desc)+'</p>'
       /* v7 §1.3：分层视图里每一段都自带「学完你能…」与「通往下一段」。
        * 只有分层模式有「站」这个概念，别的排布（域/用途/字母）不挂。 */
       + (lvl ? '<p class="t-take">'+esc(TAKE_TAKE(lvl))+'</p>' : '')
       + (lvl && NEXT_TAKE(lvl) ? '<p class="t-next">'+esc(NEXT_TAKE(lvl))+'</p>' : '')
       + '</div><div class="wall">';
    g.items.forEach(function(t){ h += tile(t); });
    h += '</div></section>';
  });
  document.getElementById('wall').innerHTML = h;
  document.getElementById('empty').hidden = terms.length > 0;
  document.getElementById('cnt').textContent = terms.length + ' / ' + FLAT.length + (IS_EN()?' terms':' 个名词')
    + (query ? (IS_EN()?' (filter: '+query+')':'（筛选：'+query+'）') : '');
}

/* 相关词算法（三次修正后的最终版）
 *
 * 第一版：同域 +2 / 同用途 +2 / 同层 +1 ——「幻觉」的相关词里
 *   混进「可替换性」「bpw」，因为同层信号太弱、被同域无关词挤满 8 个。
 * 第二版：去掉同层、加英文名匹配 ——「幻觉」的相关词里
 *   出现「供应商锁定」「差异对比」。根因：**purpose 标签太粗**，
 *   guard(不出事) 下有 18 个词，「同用途」等于把整类都拉进来。
 * 最终版：**必须命中「被提及」或「同域」之一才进榜**，
 *   同用途/英文名匹配只作为加权项，不能单独构成相关。
 */
function related(t){
  var out=[], seen={};
  var tText = ((t.def||[]).concat([t.purpose], [t.why||''])).join(' ');
  var tEn = (t.en||'').toLowerCase().replace(/[^a-z]/g,'');
  FLAT.forEach(function(o){
    if(o.zh===t.zh) return;
    if(seen[o.zh]) return;
    var s = 0;
    // 强信号：一方解释里直接提到另一方
    var mentioned = tText.indexOf(o.zh)>=0 || oTextHits(o, t.zh);
    if(mentioned) s += 6;
    // 弱信号：同一功能域
    if(o.domain===t.domain) s += 2;
    // 修饰项：同用途 / 英文名包含（只能加分，不能单独进榜）
    if(o.purposeTag===t.purposeTag) s += 1;
    if(tEn.length>4){
      var oEn=(o.en||'').toLowerCase().replace(/[^a-z]/g,'');
      if(oEn.indexOf(tEn)>=0 || (tEn.indexOf(oEn)>=0 && oEn.length>4)) s += 2;
    }
    // 门槛：必须有强信号或同域，否则不相关
    if(!mentioned && o.domain!==t.domain) return;
    if(s < 3) return;
    seen[o.zh]=1;
    out.push([o.zh, s]);
  });
  out.sort(function(a,b){ return b[1]-a[1] || (a[0]<b[0]?-1:1); });
  return out.slice(0,8).map(function(x){ return x[0]; });
}
function oTextHits(o, zh){
  var txt=((o.def||[]).concat([o.purpose],[o.why||''])).join(' ');
  return txt.indexOf(zh)>=0;
}

/* ===== 入门路径 =====
 * 这不是第四种排布，而是**一条顺序**：把 6 个难度层编成 1→6 步，
 * 每步给一句「学完这层你能干什么」+ 该层词数 + 几个代表词。
 * 数据源就是 groupsOf('level') —— 与方块墙读同一份 LEVELS/FLAT，
 * **不存在两套词表对不上的可能**（这是刻意的：另建一份索引必然漂移）。
 */
/* v7 §1.3「学完你能…」与「通往下一段」——**真相源在 meta.js 的 levels[].take / next**。
 * 原先这两句手写在首页里（PATH_TAKE / PATH_TAKE_EN），与 meta.js 的 desc 各说各话；
 * 同一句话存两处必然漂（本项目头号疾病「同一件事两个口径」），所以搬进 meta.js 只留一份。 */
function TAKE_TAKE(k){
  var lv = LEVELS[k] || {};
  if(IS_EN()) return lv.takeEn || LS(k);
  return '学完能：' + (lv.take || lv.short);
}
function NEXT_TAKE(k){
  var lv = LEVELS[k] || {};
  return IS_EN() ? (lv.nextEn || '') : (lv.next || '');
}
function renderPath(){
  var groups = groupsOf('level', FLAT);
  var h = '';
  groups.forEach(function(g, i){
    var key = g.key;
    // 每层挑 3 个代表词：优先用途标签是「搞懂概念」的，其余按原序
    var picks = g.items.filter(function(t){ return t.purposeTag === 'learn'; }).slice(0, 3);
    if(picks.length < 3) picks = g.items.slice(0, 3);
    h += '<li class="step"><div class="step-h">'
      + '<span class="step-n">'+(i+1)+'</span>'
      + '<div class="step-txt"><b>'+esc(LN(key))+'</b>'
      + '<span class="step-take">'+esc(TAKE_TAKE(key))+'</span></div>'
      + '<span class="step-n2">'+g.items.length+(IS_EN()?' terms':' 词')+'</span></div>'
      + '<p class="step-d">'+esc(L(LEVELS[key],'desc'))+'</p>'
      + (NEXT_TAKE(key) ? '<p class="t-next">'+esc(NEXT_TAKE(key))+'</p>' : '')
      + '<div class="step-words">';
    picks.forEach(function(t){
      h += '<button class="wchip" type="button" data-term="'+esc(t.zh)+'" style="border-color:'+DCOLOR[t.domain]+'33">'+esc(IS_EN()?(t.en||t.zh):t.zh)+'</button>';
    });
    h += '<button class="step-all" type="button" data-level="'+esc(key)+'">'
      + (IS_EN()? 'See all ' + g.items.length + ' terms in this station →'
                : '看这一段全部 ' + g.items.length + ' 词 →') + '</button>'
      + '</div></li>';
  });
  document.getElementById('steps').innerHTML = h;
  document.getElementById('pathFoot').textContent = IS_EN()
    ? FLAT.length + ' terms in all. You do not need to read them in order — stopping at one station is enough. '
      + 'Most people do not deploy locally, so station 5 can be skipped.'
    : '一共 ' + FLAT.length + ' 个词。全部读完不需要顺序，但停在一段就够用了——'
      + '大多数人不做本地部署，第 5 段可以先跳过。';
}

/* S23（2026-10-19）· 路径导览条：读 data/paths.js（产物；真相源 paths/*.json）。
 * 卡片版式全部走共享层 brand.css 的 .t-pathcard / .t-grid（宪章 1：
 * 与 path/<id>/ 路径页同一套类，learn.css 里不写路径样式）。 */
var pathLevel = 'all';
function renderPaths(){
  var list = (typeof PATHS !== 'undefined' && PATHS) ? PATHS : [];
  var host = document.getElementById('pathLevel');
  var cards = document.getElementById('pathCards');
  if(!cards) return;
  if(host){
    var order = ['all','starter','builder','deep','ship'];
    var counts = {all:list.length};
    list.forEach(function(p){ counts[p.level] = (counts[p.level]||0)+1; });
    host.innerHTML = order.map(function(k){
      var label = k==='all' ? (IS_EN()?'All':'全部') : pathLevelLabel(k);
      var on = pathLevel===k ? ' aria-pressed="true"' : ' aria-pressed="false"';
      return '<button type="button" data-level="'+k+'"'+on+'>'+esc(label)+' <span>'+counts[k]+'</span></button>';
    }).join('');
    host.onclick = function(e){
      var b = e.target.closest('button[data-level]');
      if(!b) return;
      pathLevel = b.dataset.level;
      renderPaths();
    };
  }
  var shown = list.filter(function(p){ return pathLevel==='all' || p.level===pathLevel; });
  var h = '';
  shown.forEach(function(p){
    var lv = p.level ? '<span class="t-level is-'+esc(p.level)+'">'+esc(pathLevelLabel(p.level))+'</span>' : '';
    h += '<div class="t-pathcard" data-level="'+esc(p.level||'')+'">'
      + '<h3>'+esc(IS_EN()?p.en:p.zh)+'</h3>'
      + '<p class="t-pathmeta">'+lv+'<span class="t-pathspan">'+esc(IS_EN()?p.span.en:p.span.zh)+' · '+p.steps.length+(IS_EN()?' terms':' 词')+'</span></p>'
      + '<p class="t-pathlead">'+esc(IS_EN()?p.lead.en:p.lead.zh)+'</p>'
      + '<a class="t-pathgo" href="path/'+encodeURIComponent(p.id)+'/">'+(IS_EN()?'Open this route →':'打开这条路径 →')+'</a>'
      + '</div>';
  });
  cards.innerHTML = h;
}

/* S24（2026-10-19）· 指南导览条：读 data/guides.js（产物；真相源 guides/*.md frontmatter）。
 * 卡片版式走共享层 brand.css 的 .t-guidecard（宪章 1：与 guide/<slug>/ 页同一套类）。 */
function renderGuides(){
  var list = (typeof GUIDES !== 'undefined' && GUIDES) ? GUIDES : [];
  var el = document.getElementById('guideCards');
  if (!el) return;
  var h = '';
  list.forEach(function(g){
    var lead = IS_EN() ? g.lead.en : g.lead.zh;
    var kind = g.kind === 'myth' ? (IS_EN() ? 'Myth' : '误区') : g.kind === 'paper' ? (IS_EN() ? 'Paper card' : '论文卡') : (IS_EN() ? 'Guide' : '指南');
    h += '<div class="t-guidecard">'
      + '<h3>'+esc(IS_EN()?g.en:g.zh)+'</h3>'
      + '<span class="t-guidespan">'+kind+' · '+(IS_EN()?'Stage ':'第')+esc(String(g.station))+(IS_EN()?'':'段')+' · ~'+g.span+(IS_EN()?' min':' 分钟')+'</span>'
      + '<p class="t-guidelead">'+esc(lead)+'</p>'
      + '<a class="t-guidego" href="guide/'+encodeURIComponent(g.id)+'/">'+(g.kind==='paper'?(IS_EN()?'Read this paper card →':'打开这张论文卡 →'):(IS_EN()?'Read this guide →':'打开这篇指南 →'))+'</a>'
      + '</div>';
  });
  el.innerHTML = h;
}

var cur = null, termTrigger = null, termOverflow = '';
document.getElementById('drawer').inert = true;

function openTerm(zh){
  var t = byZh[zh];
  if(!t) return;
  if(!cur){ termTrigger=document.activeElement; termOverflow=document.body.style.overflow; }
  cur = zh;
  document.getElementById('dTitle').textContent = IS_EN()?(t.en||t.zh):t.zh;
  document.getElementById('dEn').textContent = t.en || '';
  document.getElementById('dEn').hidden = IS_EN();
  var tg = document.getElementById('dTags');
  tg.innerHTML = ''
    + '<span class="dtag d" style="--dc:'+DCOLOR[t.domain]+'">'+esc(L(DOMAINS[t.domain],'name'))+'</span>'
    + '<span class="dtag">'+esc(L(PURPOSES[t.purposeTag],'name'))+'</span>'
    + '<span class="dtag">'+(IS_EN()?'Stage '+esc(t.level)+' · '+esc(LS(t.level)):'第'+esc(t._lvlName)+'段 · '+esc(LS(t.level)))+'</span>'
    + '<span class="dtag">'+esc(IS_EN() ? LS(String(t.level)) : t._layer)+'</span>'
    /* B1：链到该词的独立页（/term/<slug>/）。没有这条，260 个词条页就是孤岛。
     * slug 来自数据字段（不是从 zh 拼的 —— 9 个词的 zh 与文件名不同）。 */
    + (t.slug ? '<a class="dtag dlink" href="term/'+encodeURIComponent(t.slug)+'/"><span data-zh>独立页面</span><span data-en>Standalone page</span> ↗</a>' : '');
  var b = document.getElementById('dBody');
  var h = '';
  var purposeTxt = IS_EN() ? (t.purposeEn || t.purpose) : t.purpose;
  if(purposeTxt) h += '<div class="ds p"><div class="dslabel">'
    + (IS_EN()?'What problem it solves':'它解决什么问题')
    + '</div><div class="ds txt">'+escMd(purposeTxt)+'</div></div>';
  h += '<div class="dslabel">'+(IS_EN()?'What it is':'这是什么')+'</div>';
  /* def的渲染收敛到这一处：原先下面还有一行 (t.def||[]).forEach 渲染中文，
   * 那样加了 defEn 之后英文态会**同时**显示中英两段（实测 .ddef 里全是中文）。
   * 现在按语言选一份列表，逐条渲染成 .ddef（保留原有样式与结构）。 */
  var defList = (IS_EN() && t.defEn && t.defEn.length) ? t.defEn : t.def;
  (defList||[]).forEach(function(d){ h += '<div class="ddef">'+escMd(d)+'</div>'; });
  /* 别名渲染。
   * 英文态优先 aliasEn（terms.en.json 提供），**并且过滤掉含汉字的别名**——
   * 之前是「有 aliasEn 就用它，否则整包回落中文 alias」，于是 MCP→模型上下文协议、
   * Token→词元、幻觉→胡说八道 这类中文别名在英文态原样露出（20 个词条受影响）。
   * 不给它们硬造英文译名：多数只是英文名的直译（MCP = Model Context Protocol
   * 已经在 en 字段里了），编一个反而是假信息。含汉字的一律不显示，
   * 纯 ASCII 的缩写（AI / LLM / RAG / TP / TTS / ASR / Git / tok/s）照常显示。 */
  var aliasList = (IS_EN() && t.aliasEn && t.aliasEn.length) ? t.aliasEn : (t.alias || []);
  if(IS_EN()) aliasList = aliasList.filter(function(a){ return !/[一-鿿]/.test(String(a)); });
  if(aliasList.length){
    h += '<div class="alias">';
    aliasList.forEach(function(a){ h += '<span>'+(IS_EN()?'Also called ':'也叫 ')+esc(a)+'</span>'; });
    h += '</div>';
  }
  var whyTxt = IS_EN() ? (t.whyEn || t.why) : t.why;
  if(whyTxt) h += '<div class="ds w"><div class="dslabel">'
    + (IS_EN()?'Why it is worth knowing':'为什么需要知道')
    + '</div><div class="ds txt">'+escMd(whyTxt)+'</div></div>';
  if(t.refs && t.refs.length){
    /* refs = 出处与实例（2026-10-08 起语义明确化）。
     * 每条 = [中文标签, url] 或 [中文标签, url, 英文标签]。
     * ⚠ 原 h4 硬编码「看具体例子」没有英文分支、标签也只输出中文 r[0] ——
     *   英文态整块露中文（探针补了「点开带 refs 的词条」后才抓到）。
     *   英文标签缺失时回落中文（可接受降级，但探针会如实报出来）。*/
    h += '<div class="refs"><h4>'+(IS_EN()?'Sources & examples':'出处与实例')+'</h4><div class="refs-grid">';
    t.refs.forEach(function(r){
      var lab = (IS_EN() && r[2]) ? r[2] : r[0];
      h += '<a href="'+esc(r[1])+'" target="_blank" rel="noopener">'+esc(lab)+' ↗</a>';
    });
    h += '</div></div>';
  }
  var rel = related(t);
  if(rel.length){
    h += '<div class="related"><h4>'+(IS_EN()?'Related terms':'相关的词')+'</h4>'
      + '<p>'+(IS_EN()?'Click to jump there.':'点一下跳过去看。')+'</p><div class="rgrid">';
    rel.forEach(function(z){ h += '<button class="rbtn" type="button" data-go="'+esc(z)+'">'+esc(IS_EN()?(byZh[z]?.en||z):z)+'</button>'; });
    h += '</div></div>';
  }
  var i = FLAT.indexOf(t);
  h += '<div class="dnav">'
     + '<button type="button" id="prevT"'+(i<=0?' disabled':'')+'><b>'+(IS_EN()?'Previous':'上一个')+'</b><span>'+(i>0?esc(IS_EN()?FLAT[i-1].en:FLAT[i-1].zh):'')+'</span></button>'
     + '<button type="button" id="nextT"'+(i>=FLAT.length-1?' disabled':'')+'><b>'+(IS_EN()?'Next':'下一个')+'</b><span>'+(i<FLAT.length-1?esc(IS_EN()?FLAT[i+1].en:FLAT[i+1].zh):'')+'</span></button>'
     + '</div>';
  b.innerHTML = h;
  b.scrollTop = 0;
  document.getElementById('drawer').classList.add('on');
  document.getElementById('drawer').inert = false;
  document.getElementById('drawer').setAttribute('role','dialog');
  document.getElementById('drawer').setAttribute('aria-modal','true');
  document.getElementById('drawer').setAttribute('aria-hidden','false');
  document.body.style.overflow = 'hidden';
  document.getElementById('scrim').classList.add('on');
  Array.prototype.forEach.call(document.querySelectorAll('.tb'), function(x){
    x.classList.toggle('is-open', x.dataset.term === zh);
  });
  document.getElementById('dClose').focus();
}

function closeDrawer(){
  if(!cur) return;
  document.getElementById('drawer').classList.remove('on');
  document.getElementById('drawer').inert = true;
  document.getElementById('drawer').removeAttribute('aria-modal');
  document.getElementById('drawer').setAttribute('aria-hidden','true');
  document.getElementById('scrim').classList.remove('on');
  Array.prototype.forEach.call(document.querySelectorAll('.tb'), function(x){ x.classList.remove('is-open'); });
  cur = null;
  document.body.style.overflow = termOverflow;
  var trigger=termTrigger?.isConnected?termTrigger:Array.from(document.querySelectorAll('[data-term]')).find(function(el){return el.dataset.term===termTrigger?.dataset?.term;});
  (trigger || document.getElementById('q')).focus({preventScroll:true});
}

document.getElementById('wall').addEventListener('click', function(e){
  // 维度视图里的词是 .dchip，其余三种是 .tb
  var t = e.target.closest('.tb') || e.target.closest('.dchip');
  if(t) openTerm(t.dataset.term);
});
document.getElementById('dBody').addEventListener('click', function(e){
  var g = e.target.closest('[data-go]');
  if(g){ openTerm(g.dataset.go); return; }
  // ⚠ 必须用 closest()，不能写 e.target.id === 'nextT'（2026-10-03 修）。
  // 上一版就是那么写的，于是「上一个/下一个」**基本点不动** ——
  // 按钮内容全是子元素（<b>上一个</b><span>词名</span>），没有直接文本节点，
  // 访客点「下一个」那三个字时 e.target 是那个 <b>，id 为空，判断永远不成立。
  // 表现与那几个「静默丢内容」的坑同一类：不报错、元素在那、就是不响应。
  // （旁边的 .rbtn 一直用 closest()，所以相关词跳转是好的 —— 一个不留神就会漏掉）
  var nb = e.target.closest('#prevT');
  var na = e.target.closest('#nextT');
  if(nb){ var i=FLAT.findIndex(function(t){return t.zh===cur;}); if(i>0) openTerm(FLAT[i-1].zh); return; }
  if(na){ var j=FLAT.findIndex(function(t){return t.zh===cur;}); if(j<FLAT.length-1) openTerm(FLAT[j+1].zh); return; }
});
document.getElementById('dClose').addEventListener('click', closeDrawer);
document.getElementById('scrim').addEventListener('click', closeDrawer);
document.addEventListener('keydown', function(e){
  if(!cur) return;
  if(e.key === 'Escape'){ e.preventDefault(); closeDrawer(); }
  if(e.key !== 'Tab') return;
  var nodes=Array.from(document.querySelectorAll('#drawer a[href],#drawer button:not([disabled])')).filter(function(el){return el.getClientRects().length>0;});
  var first=nodes[0], last=nodes[nodes.length-1];
  if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
  else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
});

// 数据脚本按需加载：首屏只保留静态的「从哪条路线开始」网格 + meta/dims；词墙/路径/指南靠近视口或交互时再取。
var DATA_BASE = IS_EN() ? '/data/' : 'data/';
var DATA_URL = {terms: DATA_BASE+'terms.all.js', paths: DATA_BASE+'paths.js', guides: DATA_BASE+'guides.js', reading: DATA_BASE+'reading.js'};
var loaded = {terms:false, paths:false, guides:false, reading:false};
var loading = {};
function loadScript(url){
  return new Promise(function(resolve, reject){
    var script = document.createElement('script');
    script.src = url; script.async = true;
    script.onload = function(){ resolve(); };
    script.onerror = function(){ script.remove(); reject(new Error('load failed: '+url)); };
    document.head.appendChild(script);
  });
}
function ensureData(key, url, onload, cb){
  if(loaded[key]){ if(cb) cb(true); return; }
  if(!loading[key]){
    loading[key] = loadScript(url).then(function(){
      try{ onload(); loaded[key] = true; return true; }
      catch(err){ console.error(err); return false; }
    }, function(){ loading[key] = null; return false; });
  }
  loading[key].then(function(ok){ if(cb) cb(ok); });
}
function ensureTerms(cb){
  if(FLAT.length){ if(cb) cb(true); return; }
  ensureData('terms', DATA_URL.terms, function(){
    buildTermsIndex();
    document.getElementById('c-flat').textContent = FLAT.length;
    renderPath();
    render();
  }, cb);
}
function ensurePaths(cb){
  ensureData('paths', DATA_URL.paths, function(){
    renderPaths();
    if(!loaded.reading){
      loaded.reading = true;
      loadScript(DATA_URL.reading).catch(function(){});
    }
  }, cb);
}
function ensureGuides(cb){
  ensureData('guides', DATA_URL.guides, function(){ renderGuides(); }, cb);
}
function whenVisible(selector, fn){
  var el = document.querySelector(selector);
  if(!el) return;
  if(!('IntersectionObserver' in window)){ fn(); return; }
  var seen = false;
  var io = new IntersectionObserver(function(entries){
    if(seen) return;
    if(entries.some(function(en){ return en.isIntersecting; })){ seen = true; io.disconnect(); fn(); }
  }, {rootMargin: '900px 0px'});
  io.observe(el);
}

// 入门路径：代表词直接开抽屉；「看全部」切到按难度排布
document.getElementById('steps').addEventListener('click', function(e){
  var w = e.target.closest('.wchip');
  if(w){ ensureTerms(function(){ openTerm(w.dataset.term); }); return; }
  var a = e.target.closest('[data-level]');
  if(!a) return;
  ensureTerms(function(){
    var segs = document.querySelectorAll('#segGroup .seg');
    var target = null;
    Array.prototype.forEach.call(segs, function(s){ if(s.dataset.mode === 'level') target = s; });
    if(target) target.click();
    var grp = document.querySelectorAll('#wall .grp');
    var lvls = groupsOf('level', FLAT).map(function(g){ return g.key; });
    var idx = lvls.indexOf(a.dataset.level);
    if(grp[idx]) grp[idx].scrollIntoView({ behavior:'smooth', block:'start' });
  });
});

var segBox = document.getElementById('segGroup');
segBox.addEventListener('click', function(e){
  var b = e.target.closest('.seg');
  if(!b) return;
  mode = b.dataset.mode;
  Array.prototype.forEach.call(segBox.querySelectorAll('.seg'), function(x){
    x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
  });
  ensureTerms(function(){ render(); });
});

/* B3：让 #layer-N 这个锚点真的能用（词墙按需渲染，等数据到了再切模式、滚动并聚焦）。 */
function gotoLayerHash(){
  var m = (location.hash || '').match(/^#layer-([1-6])$/);
  if(!m) return false;
  var lvl = m[1];
  ensureTerms(function(){
    if(mode !== 'level'){
      var seg = null;
      Array.prototype.forEach.call(segBox.querySelectorAll('.seg'), function(s){ if(s.dataset.mode === 'level') seg = s; });
      if(seg) seg.click();
    }
    var el = document.getElementById('layer-' + lvl);
    if(!el) return;
    el.scrollIntoView({ block:'start' });
    el.setAttribute('tabindex','-1');
    el.focus({ preventScroll:true });
  });
  return true;
}
window.addEventListener('hashchange', function(){ gotoLayerHash(); });

var qEl = document.getElementById('q');
qEl.addEventListener('focus', function(){ ensureTerms(); });
qEl.addEventListener('input', function(){ query = qEl.value.trim(); ensureTerms(function(){ render(); }); });

// 各模式词数标注：domain/purpose/level/dims 来自已加载的 meta/dims；flat 在词表到达后填。
['domain','purpose','level'].forEach(function(k){
  document.getElementById('c-'+k).textContent = Object.keys(k==='domain'?DOMAINS:k==='purpose'?PURPOSES:LEVELS).length;
});
document.getElementById('c-dims').textContent = DIMS.DIMENSIONS8.length + DIMS.DIMENSIONS3.length;

// 静态网格已由构建时写入；Path 卡片、指南卡片与词墙分别按需加载，避免首屏解析 900KB 数据脚本。
whenVisible('#path', function(){ ensureTerms(); });
whenVisible('#paths', function(){ ensurePaths(); });
whenVisible('#guides', function(){ ensureGuides(); });
whenVisible('#wall', function(){ ensureTerms(); });
whenVisible('.ctrl', function(){ ensureTerms(); });

// Re-render localized data without resetting the current search, mode or term.
var renderedLanguage = document.documentElement.lang;
document.addEventListener('specul:preferences', function(){
  if(renderedLanguage === document.documentElement.lang) return;
  renderedLanguage = document.documentElement.lang;
  var y=window.scrollY, focus=document.activeElement, term=focus?.dataset?.term;
  var body=document.getElementById('dBody'), bodyY=body.scrollTop;
  var focusId=focus?.id, go=focus?.dataset?.go;
  if(loaded.paths) renderPaths();
  if(loaded.guides) renderGuides();
  if(FLAT.length){ renderPath(); render(); if(cur){ openTerm(cur); } }
  // openTerm 会把抽屉正文滚回顶部：语言切换重渲染后恢复原滚动位置（2026-12-18）。
  if(body) body.scrollTop = bodyY;
  var next=focus?.isConnected?focus:(focusId?document.getElementById(focusId):null);
  if(!next && term) next=Array.from(document.querySelectorAll('[data-term]')).find(function(el){return el.dataset.term===term;});
  if(!next && go) next=Array.from(body.querySelectorAll('[data-go]')).find(function(el){return el.dataset.go===go;});
  next?.focus({preventScroll:true});
  window.scrollTo({top:y,behavior:'instant'});
});

/* 首屏「上次读到」恢复条（2026-12-18）：paths.js / reading.js 首屏不加载（perf-budget），
   这里内嵌 paths 摘要（id/中英名/类型/步骤）同步渲染；reading.js 懒加载后会接管同一节点。 */
var RESUME_ROUTES = [["quick-start","半小时入门","The Half-Hour Primer","tttttttttt",["人工智能","机器学习","大模型 - 大语言模型","提示词","Token","上下文窗口","AI 产品 vs AI 模型","生成式 AI","AI Agent 与聊天机器人的区别","能力边界"]],["afternoon-principles","一个下午看懂原理","One Afternoon Under the Hood","tttttttttttt",["大模型 - 大语言模型","Token","训练","预训练","训练三阶段","Transformer","嵌入层","注意力机制","自回归生成","幻觉的成因","上下文窗口的代价","缩放定律"]],["full-week","一周路线","The Full Week","ttttttttttttttttttttttttt",["人工智能","大模型 - 大语言模型","提示词","能力边界","幻觉","温度","知识截止","联网 - 检索增强","智能体 - Agent","工具调用","MCP","工作流编排","评估","Transformer","注意力机制","训练三阶段","上下文窗口的代价","显存","量化","GGUF","llama.cpp","开源模型","许可证","基准测试","模型评测的局限"]],["for-writers","内容工作者路线","The Writer's Route","tttttttttt",["生成式 AI","提示词","上下文窗口","幻觉","幻觉的成因","知识截止","联网 - 检索增强","温度","系统提示","水印与内容凭证"]],["for-builders","动手开发者路线","The Builder's Route","tttttttttttttt",["API - 接口调用","OpenAI 兼容接口","上下文窗口","向量 - 嵌入","分块","联网 - 检索增强","工具定义","工具调用","MCP","智能体 - Agent","工作流编排","评估","单次调用成本","提示注入"]],["for-managers","选型决策者路线","The Decision-Maker's Route","tttttttttttttt",["AI 产品 vs AI 模型","开源模型","开放权重","许可证","成本","自托管成本","供应商锁定","退出成本","数据不出网","数据驻留","隐私与合规","生成式 AI 合规义务","基准测试","模型评测的局限"]],["for-researchers","研究学习者路线","The Researcher's Route","ttgttgtgtgggtttgtgtttgt",["Transformer","注意力机制","论文卡-Attention Is All You Need","预训练","训练三阶段","论文卡-GPT-3","缩放定律","论文卡-Chinchilla","微调","论文卡-InstructGPT","论文卡-Self-Instruct","论文卡-LIMA","知识蒸馏","量化","困惑度","怎么读一篇AI论文","基准测试","论文卡-HELM","模型评测的局限","数据污染","开放权重","论文卡-Llama 2","模型卡"]],["for-operators","运维上线路线","The Operator's Route","tttttttttttttt",["推理成本","首字延迟","吞吐","KV 缓存","缓存策略","连续批处理","速率限制","可观测性","护栏","提示注入","权限","服务中断风险","模型退役","本地部署"]],["for-consumers","普通消费者路线","The Everyday User's Route","tttttttt",["人工智能","生成式 AI","提示词","AI 搜索","幻觉","多模态","隐私与合规","水印与内容凭证"]],["for-creators","图像 / 视频 / 音频创作者路线","The Image / Video / Audio Creator's Route","tttttttt",["生成式 AI","文生图","视频生成","语音合成","多模态","水印与内容凭证","生成式 AI 合规义务","隐私与合规"]],["for-safety-review","安全与合规评审路线","The Safety and Compliance Review Route","tttttttttttt",["AI 安全","提示注入","偏好对齐","拒答","输出越界与拒答","红队测试","数据不出网","数据驻留","隐私与合规","生成式 AI 合规义务","水印与内容凭证","可观测性"]],["for-eval-builders","评测与质量路线","The Evaluation and Quality Route","ttttttttttt",["评估","基准测试","模型评测的局限","评测饱和","训练集与测试集","数据污染","幻觉","幻觉的成因","结构化输出","迁移评估","可观测性"]],["for-robotics","机器人软件与学习路线","Robot software and learning route","ttttttttt",["具身智能","机器人策略","模仿学习","遥操作","物理仿真","运动规划","机器人中间件","仿真到实机迁移","视觉语言动作模型"]],["for-office","办公与写作路线","The Office Route","tttttttttgggg",["AI Agent 与聊天机器人的区别","提示词","结构化输出","上下文窗口","幻觉","人工复核队列","护栏","许可证","数据驻留","怎么用 AI 做会议纪要","怎么用 AI 做 PPT","怎么用 AI 分析表格","怎么用 AI 写邮件与排日程"]],["for-data","数据与 RAG 路线","The Data & RAG Route","tttttttggg",["数据授权","训练数据溯源","训练集与测试集","数据污染","分块","混合检索","检索质量度量","怎么用 AI 清洗数据","怎么给数据集写数据卡","怎么用 AI 搭 RAG 语料"]],["for-teachers","教师与课堂路线","The Teacher Route","tttttttggg",["生成式 AI","幻觉","提示词","结构化输出","护栏","模型评测的局限","人工复核队列","怎么用 AI 备课","怎么用 AI 出题与批改","怎么设计课堂 AI 互动"]]];
function renderResume(){
  var anchor = document.getElementById('reading-start');
  if(!anchor) return;
  anchor.querySelectorAll('.reading-resume').forEach(function(n){ n.remove(); });
  var raw = null;
  try { raw = localStorage.getItem('specul-reading-v1'); } catch(e){ return; }
  if(!raw) return;
  var memory = null;
  try { memory = JSON.parse(raw); } catch(e){ return; }
  if(!memory || typeof memory !== 'object') return;
  var latest = null, lastSlug = '', latestAt = -1;
  RESUME_ROUTES.forEach(function(r){
    var m = memory[r[0]];
    if(!m || !m.last || r[4].indexOf(m.last) < 0) return;
    var at = Number(m.updated) || 0;
    if(!latest || at > latestAt){ latest = r; lastSlug = m.last; latestAt = at; }
  });
  if(!latest) return;
  var i = latest[4].indexOf(lastSlug);
  var type = latest[3].charAt(i) === 'g' ? 'guide' : 'term';
  var localPrefix = location.pathname.indexOf('/learn.specul/') === 0 ? '/learn.specul' : '';
  var enPrefix = /^\/en(?:\/|$)/.test(location.pathname.slice(localPrefix.length)) ? '/en' : '';
  var href = localPrefix + enPrefix + '/' + type + '/' + encodeURIComponent(lastSlug) + '/?path=' + encodeURIComponent(latest[0]);
  var p = document.createElement('p');
  p.className = 't-sm reading-resume';
  p.appendChild(document.createTextNode(IS_EN() ? 'Last visited: ' : '上次读到：'));
  var a = document.createElement('a');
  a.href = href;
  a.textContent = (IS_EN() ? latest[2] : latest[1]) + (IS_EN() ? ' · Resume' : ' · 继续阅读');
  p.appendChild(a);
  anchor.appendChild(p);
}
document.addEventListener('specul:preferences', renderResume);
window.addEventListener('storage', function(e){ if(e.key === 'specul-reading-v1' || e.key === null) renderResume(); });
window.addEventListener('pageshow', renderResume);
renderResume();
/* ⚠ 必须在首次 render() 之后调；只有 URL 带 #layer-N 时才触发词表加载。 */
gotoLayerHash();

})();
