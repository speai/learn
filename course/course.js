(function(){
  var root=document.documentElement;
  var lb=document.getElementById('courseLangBtn'), tb=document.getElementById('courseThemeBtn');
  var TOTAL=159;
  function setAttr(sel,attr,prefix){
    document.querySelectorAll(sel).forEach(function(el){
      var v=el.getAttribute(prefix+(root.dataset.lang==='en'?'-en':'-zh'));
      if(v!==null) el.setAttribute(attr,v);
    });
  }
  function applyUi(){
    var en=root.dataset.lang==='en';
    if(lb){lb.textContent=en?'中':'EN';lb.title=en?'Switch to Chinese':'切换到英文';lb.setAttribute('aria-label',lb.title);}
    if(tb){
      var light=root.dataset.theme==='light';
      tb.textContent=light?'☀':'☾';
      tb.title=en?(light?'Switch to dark theme':'Switch to light theme'):(light?'切换到深色':'切换到浅色');
      tb.setAttribute('aria-label',tb.title);
    }
    setAttr('[data-ui-aria-label-zh]','aria-label','data-ui-aria-label');
    setAttr('[data-ui-title-zh]','title','data-ui-title');
  }
  if(lb) lb.addEventListener('click',function(e){
    e.preventDefault();
    var next=root.dataset.lang==='en'?'zh':'en';
    root.dataset.lang=next;root.lang=next==='en'?'en':'zh-CN';
    try{localStorage.setItem('specul-lang',next)}catch(_){}
    applyUi();
  });
  if(tb) tb.addEventListener('click',function(){
    var light=root.dataset.theme==='light';
    if(light) root.removeAttribute('data-theme'); else root.dataset.theme='light';
    try{localStorage.setItem('specul-theme',light?'dark':'light')}catch(_){}
    applyUi();
  });
  var KEY='specul-course-done';
  function done(){try{return JSON.parse(localStorage.getItem(KEY)||'[]')}catch(_){return []}}
  function paint(){
    var d=done();
    document.querySelectorAll('[data-done-id]').forEach(function(el){
      el.classList.toggle('done',d.indexOf(el.getAttribute('data-done-id'))>=0);
    });
    document.querySelectorAll('[data-progress]').forEach(function(el){
      el.style.width=Math.min(100,d.length/TOTAL*100)+'%';
    });
    document.querySelectorAll('[data-progress-label]').forEach(function(el){
      el.textContent=d.length+' / '+TOTAL;
    });
    document.querySelectorAll('[data-mark]').forEach(function(btn){
      var on=d.indexOf(btn.getAttribute('data-mark'))>=0;
      btn.classList.toggle('done',on);
      btn.textContent=root.dataset.lang==='en'?(on?'✓ Completed':'Mark as completed'):(on?'✓ 已学完':'标记为已学完');
    });
  }
  document.querySelectorAll('[data-mark]').forEach(function(btn){
    btn.addEventListener('click',function(){
      var id=btn.getAttribute('data-mark'), d=done(), i=d.indexOf(id);
      if(i>=0) d.splice(i,1); else d.push(id);
      try{localStorage.setItem(KEY,JSON.stringify(d))}catch(_){}
      paint();
    });
  });
  window.addEventListener('storage',paint);
  applyUi();paint();
})();
