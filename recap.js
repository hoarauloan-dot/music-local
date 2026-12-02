'use strict';
/* Récaps locaux : aucun événement envoyé à un serveur et aucun changement aux fichiers audio. */
(() => {
  const DB_NAME = 'loans-music-listening-v1';
  const DEMO_KEY = 'lm-recap-demo-2026-v1';
  const START_KEY = 'lm-recap-start-year';
  const START_TIME_KEY = 'lm-recap-start-time';
  const REMINDER_KEY = 'lm-recap-renewal-seen';
  const yearStarted = Number(localStorage.getItem(START_KEY)) || new Date().getFullYear();
  if (!localStorage.getItem(START_KEY)) localStorage.setItem(START_KEY, String(yearStarted));
  const activatedAt = Number(localStorage.getItem(START_TIME_KEY)) || Date.now();
  if (!localStorage.getItem(START_TIME_KEY)) localStorage.setItem(START_TIME_KEY, String(activatedAt));
  const horizon = yearStarted + 3;
  let historyDB, session = null, lastPosition = null, lastClock = null, lastSave = 0;
  let screen = 'list', selected = null, slide = 0, soundOn = false, touchStart = null;
  let audioContext;
  const shell = document.createElement('dialog');
  shell.id = 'recap-dialog';
  shell.setAttribute('aria-label', 'Mes récaps d’écoute');
  document.body.append(shell);
  const button = document.createElement('button');
  button.id = 'recap-home-button';
  button.type = 'button';
  button.innerHTML = '<span aria-hidden="true">✦</span><span><b>Mes récaps</b><small>Ton année en musique</small></span><span aria-hidden="true">↗</span>';
  document.querySelector('.hero')?.insertAdjacentElement('afterend', button);
  button.onclick = () => openList();
  const hero = document.querySelector('.hero');
  const syncHome = () => { button.hidden = hero?.hidden || false; };
  new MutationObserver(syncHome).observe(hero, {attributes:true, attributeFilter:['hidden']});
  syncHome();
  const settingsButton = document.createElement('button');
  settingsButton.textContent = '✦ Voir mes récaps';
  settingsButton.type = 'button';
  settingsButton.onclick = () => { document.getElementById('settings-dialog')?.close(); openList(); };
  document.getElementById('settings-dialog')?.querySelector('.storage')?.after(settingsButton);
  const safe = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const fmt = value => new Intl.NumberFormat('fr-FR').format(Math.round(value));
  const hours = seconds => seconds >= 3600 ? `${fmt(seconds / 3600)} h` : `${fmt(seconds / 60)} min`;
  const artistNames = artist => {
    if (typeof trackArtists === 'function') {
      const names = trackArtists({artist}).map(item => item.name);
      if (names.length) return names;
    }
    return [artist || 'Artiste inconnu'];
  };
  function openHistory() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => request.result.createObjectStore('sessions', {keyPath:'id'});
      request.onsuccess = () => { historyDB = request.result; resolve(historyDB); };
      request.onerror = () => reject(request.error);
    });
  }
  async function allSessions() {
    if (!historyDB) await openHistory();
    return new Promise((resolve, reject) => {
      const request = historyDB.transaction('sessions','readonly').objectStore('sessions').getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  function persist() {
    if (!session || !historyDB || session.seconds < 1) return;
    const record = {...session};
    try { historyDB.transaction('sessions','readwrite').objectStore('sessions').put(record); }
    catch (error) { console.warn('Historique indisponible', error); }
    lastSave = Date.now();
  }
  function finish() { sample(); persist(); session = null; lastPosition = null; lastClock = null; }
  function begin() {
    const t = trackById(currentId);
    if (!t || !audio.src) return;
    if (session?.trackId === t.id) return;
    if (session) finish();
    const now = Date.now();
    session = {id:`${now}-${Math.random().toString(36).slice(2)}`, trackId:t.id, title:t.title,
      artist:t.artist || 'Artiste inconnu', started:now, seconds:0, duration:Number(t.duration)||0};
    lastPosition = Number(audio.currentTime) || 0;
    lastClock = now;
  }
  function sample() {
    if (!session || audio.seeking) return;
    const now = Date.now(), position = Number(audio.currentTime) || 0;
    const delta = position - lastPosition;
    // Le temps média écarte les lectures interrompues ; le temps réel écarte les sauts de lecture.
    if (delta > 0 && lastClock != null) session.seconds += Math.min(delta, Math.max(0, (now-lastClock)/1000)+3);
    if (delta < -1) { persist(); session = null; if (!audio.paused) begin(); return; }
    lastPosition = position;
    lastClock = now;
    if (now - lastSave > 7000) persist();
  }
  audio.addEventListener('play', begin);
  audio.addEventListener('timeupdate', sample);
  audio.addEventListener('seeking', () => { sample(); });
  audio.addEventListener('seeked', () => { lastPosition = Number(audio.currentTime)||0; lastClock = Date.now(); });
  audio.addEventListener('pause', finish);
  audio.addEventListener('ended', finish);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { sample(); persist(); } });
  window.addEventListener('pagehide', () => { sample(); persist(); });
  openHistory().catch(error => console.warn('Historique des écoutes indisponible', error));
  function summary(records, start, end) {
    const rows = records.filter(r => r.started >= start && r.started < end && r.seconds > 0);
    const artists = new Map(), songs = new Map(), days = new Map(), hoursOfDay = new Map();
    let seconds = 0, plays = 0;
    for (const r of rows) {
      seconds += r.seconds;
      const qualifies = r.seconds >= Math.min(30, Math.max(10, (r.duration || 60) / 2));
      if (qualifies) plays++;
      const song = songs.get(r.trackId) || {name:r.title, artist:r.artist, count:0, seconds:0};
      song.count += Number(qualifies); song.seconds += r.seconds; songs.set(r.trackId, song);
      for (const name of artistNames(r.artist)) {
        const key = typeof artistKey === 'function' ? artistKey(name) : name.toLowerCase();
        const value = artists.get(key) || {name, seconds:0, count:0};
        value.seconds += r.seconds; value.count += Number(qualifies); artists.set(key,value);
      }
      const date = new Date(r.started), day = `${date.getFullYear()}-${date.getMonth()+1}-${date.getDate()}`;
      days.set(day, (days.get(day)||0)+r.seconds);
      hoursOfDay.set(date.getHours(), (hoursOfDay.get(date.getHours())||0)+r.seconds);
    }
    const rank = values => [...values].sort((a,b) => b.seconds-a.seconds);
    const topArtists = rank(artists.values()), topSongs = rank(songs.values());
    const topDay = [...days].sort((a,b)=>b[1]-a[1])[0];
    const peak = [...hoursOfDay].sort((a,b)=>b[1]-a[1])[0];
    return {seconds, plays, topArtists, topSongs, days:days.size, uniqueSongs:songs.size,
      uniqueArtists:artists.size, topDay, peakHour:peak?.[0], records:rows.length};
  }
  function periods(records) {
    const result = [], now = Date.now(), first = Math.min(yearStarted, new Date().getFullYear());
    for (let year = new Date().getFullYear(); year >= first; year--) {
      const end = new Date(year+1,0,1).getTime();
      const start = new Date(year,0,1).getTime();
      if (end <= activatedAt) continue;
      if (end <= now || year === new Date().getFullYear()) result.push({kind:'year',year,start,end,
        available:end<=now, data:summary(records,start,Math.min(end,now))});
      for (let q = 3; q >= 0; q--) {
        const qs = new Date(year,q*3,1).getTime(), qe = new Date(year,q*3+3,1).getTime();
        if (qs > now || qe <= activatedAt) continue;
        result.push({kind:'quarter',year,quarter:q+1,start:qs,end:qe,available:qe<=now,
          data:summary(records,qs,Math.min(qe,now))});
      }
    }
    return result;
  }
  function maybeReminder() {
    const now = new Date();
    if (now < new Date(horizon,11,1) || localStorage.getItem(REMINDER_KEY) === String(horizon)) return;
    const banner = document.createElement('div');
    banner.className = 'recap-reminder';
    banner.innerHTML = `<span>✦</span><div><b>Les 3 ans de récaps arrivent à leur terme</b><small>Reviens me voir pour renouveler la présentation des prochaines années. Tes écoutes restent enregistrées.</small></div><button type="button" aria-label="Masquer le rappel">✕</button>`;
    banner.querySelector('button').onclick = () => { localStorage.setItem(REMINDER_KEY, String(horizon)); banner.remove(); };
    button.after(banner);
  }
  function close() { shell.close(); shell.replaceChildren(); screen='list'; }
  shell.addEventListener('close', () => { shell.replaceChildren(); screen='list'; });
  async function openList() {
    screen='list';
    let records;
    try { records = await allSessions(); }
    catch { shell.innerHTML='<div class="recap-error">Impossible d’ouvrir l’historique local.</div>'; shell.showModal(); return; }
    const items = periods(records);
    shell.innerHTML = `<div class="recap-list"><div class="recap-list-head"><div><span class="recap-kicker">LOAN’S MUSIC · TON HISTOIRE</span><h2>Mes récaps<span>✦</span></h2><p>Les écoutes sont comptées sur cet appareil depuis l’activation de cette version.</p></div><button type="button" class="recap-close" aria-label="Fermer">✕</button></div><div class="recap-items"></div><p class="recap-privacy">Tes statistiques restent sur cet appareil. La démo ne compte jamais dans ton historique. Les écoutes précédentes ne peuvent pas être reconstituées.</p></div>`;
    shell.querySelector('.recap-close').onclick=close;
    const holder = shell.querySelector('.recap-items');
    for (const p of items) {
      const item = document.createElement('button'); item.type='button'; item.className=`recap-item ${p.kind}`;
      const label = p.kind === 'year' ? `L’année ${p.year}` : `${['Janvier → mars','Avril → juin','Juillet → septembre','Octobre → décembre'][p.quarter-1]} ${p.year}`;
      item.innerHTML = `<span class="recap-item-icon">${p.kind==='year'?'✷':'✦'}</span><span><b>${safe(label)}</b><small>${!p.available?'En cours · ':''}${p.data.seconds ? `${hours(p.data.seconds)} d’écoute` : 'En attente de tes premières écoutes'}</small></span><span>↗</span>`;
      item.onclick=()=>openStory(p);
      holder.append(item);
    }
    if (!items.length) holder.innerHTML='<p>Le suivi commence aujourd’hui. Ton premier mini-récap sera prêt à la fin du trimestre.</p>';
    if (!shell.open) shell.showModal();
  }
  function imageFor(name) {
    const key = typeof artistKey === 'function' ? artistKey(name) : '';
    const path = typeof artistPhotos === 'object' && artistPhotos[key];
    return path && /^artists\/[a-z0-9-]+\.jpg$/.test(path) ? `<img src="${path}" alt="" loading="lazy">` : '<span aria-hidden="true">♫</span>';
  }
  function slidesFor(p) {
    const d=p.data, period=p.kind==='year' ? String(p.year) : `T${p.quarter} · ${p.year}`;
    const best = d.topArtists[0], song = d.topSongs[0];
    const intro = `<div class="story-overline">LOAN’S MUSIC · ${period}</div><div class="story-number">${hours(d.seconds)}</div><h2>de musique<br>dans ta vie.</h2><p>${fmt(d.plays)} écoutes · ${fmt(d.days)} jours en musique</p><div class="story-orbit" aria-hidden="true">✦</div>`;
    const favorite = `<div class="story-overline">TON ARTISTE NUMÉRO 1</div><div class="story-portrait">${imageFor(best?.name)}</div><h2>${safe(best?.name || 'À découvrir')}</h2><p>${best ? `${hours(best.seconds)} à ses côtés · ${fmt(best.count)} écoutes` : 'Écoute quelques morceaux pour découvrir ton artiste préféré.'}</p>`;
    const quarterEnd = `<div class="story-overline">LE SON DU TRIMESTRE</div><div class="story-disc" aria-hidden="true">♪</div><h2>${safe(song?.name || 'Ton histoire commence')}</h2><p>${song ? `${safe(song.artist)} · ${fmt(song.count)} écoutes` : 'On se retrouve à la fin du trimestre.'}</p><div class="story-statline"><span>${fmt(d.uniqueSongs)} titres</span><span>${fmt(d.uniqueArtists)} artistes</span></div>`;
    if(p.kind==='quarter') return [intro, favorite, quarterEnd];
    const podium = `<div class="story-overline">TON TOP ARTISTES</div><h2>Ils ont fait<br>ton année.</h2><div class="story-podium">${d.topArtists.slice(0,5).map((a,i)=>`<div><em>${String(i+1).padStart(2,'0')}</em><span>${safe(a.name)}</span><b>${hours(a.seconds)}</b></div>`).join('') || '<p>Ton classement apparaîtra avec tes écoutes.</p>'}</div>`;
    const songs = `<div class="story-overline">TES SONS EN BOUCLE</div><h2>Encore une fois.<br>Et encore.</h2><div class="story-podium">${d.topSongs.slice(0,5).map((s,i)=>`<div><em>${String(i+1).padStart(2,'0')}</em><span>${safe(s.name)}<small>${safe(s.artist)}</small></span><b>${fmt(s.count)}×</b></div>`).join('') || '<p>Ton classement apparaîtra avec tes écoutes.</p>'}</div>`;
    const moments = `<div class="story-overline">TON ANNÉE EN CHIFFRES</div><h2>Chaque instant<br>a sa bande-son.</h2><div class="story-tiles"><div><b>${fmt(d.uniqueSongs)}</b><span>titres différents</span></div><div><b>${fmt(d.uniqueArtists)}</b><span>artistes</span></div><div><b>${fmt(d.days)}</b><span>jours en musique</span></div><div><b>${d.peakHour == null ? '—' : `${d.peakHour} h`}</b><span>heure préférée</span></div></div><p>${d.topDay ? `Ta journée la plus musicale : le ${new Date(d.topDay[0].replace(/-/g,'/')).toLocaleDateString('fr-FR',{day:'numeric',month:'long'})}.` : 'Les plus beaux moments sont encore à venir.'}</p>`;
    const trophy = `<div class="story-overline">TON TROPHÉE ${period}</div><div class="story-trophy" aria-hidden="true">🏆</div><h2>Une année.<br>Ta musique.</h2><p>Un souvenir à garder, avec ton propre palmarès.</p><button class="recap-pdf" type="button">↓ Télécharger mon trophée PDF</button>`;
    return [intro,favorite,podium,songs,moments,trophy];
  }
  function chime() {
    if (!soundOn) return;
    try {
      audioContext ||= new (window.AudioContext||window.webkitAudioContext)();
      if(audioContext.state==='suspended') audioContext.resume();
      const now=audioContext.currentTime;
      for(const [i,f] of [523.25,783.99].entries()){
        const o=audioContext.createOscillator(), gain=audioContext.createGain();
        o.type='sine';o.frequency.value=f;gain.gain.setValueAtTime(0.0001,now+i*.09);
        gain.gain.exponentialRampToValueAtTime(.035,now+i*.09+.025);
        gain.gain.exponentialRampToValueAtTime(.0001,now+i*.09+.32);
        o.connect(gain).connect(audioContext.destination);o.start(now+i*.09);o.stop(now+i*.09+.35);
      }
    } catch { soundOn=false; }
  }
  function openStory(p) { selected=p; screen='story'; slide=0; if(!shell.open)shell.showModal(); showSlide(); }
  function showSlide() {
    if(!selected)return;
    const pages=slidesFor(selected);slide=Math.max(0,Math.min(pages.length-1,slide));
    const title=selected.kind==='year'?`L’année ${selected.year}`:`Trimestre ${selected.quarter} · ${selected.year}`;
    shell.innerHTML=`<div class="recap-story theme-${slide%4} ${selected.demo?'demo':''}" role="group" aria-label="${safe(title)}, diapositive ${slide+1} sur ${pages.length}"><div class="story-glow"></div><div class="story-top"><button class="recap-back" aria-label="Retour aux récaps">‹</button><div class="story-progress">${pages.map((_,i)=>`<span class="${i<=slide?'done':''}"></span>`).join('')}</div><button class="recap-close" aria-label="Fermer">✕</button></div><div class="story-badge">${selected.demo?'DÉMO · DONNÉES FICTIVES':`${selected.available?'RÉCAP':'EN COURS'} · ${safe(title.toUpperCase())}`}</div><div class="story-content" key="${slide}">${pages[slide]}</div><div class="story-bottom"><button class="story-sound" aria-label="${soundOn?'Couper les sons':'Activer les sons'}">${soundOn?'♪ Sons activés':'♪ Activer les sons'}</button><span>${slide+1} / ${pages.length}</span><div><button class="story-prev" aria-label="Diapositive précédente" ${slide===0?'disabled':''}>←</button><button class="story-next" aria-label="${slide===pages.length-1?'Terminer':'Diapositive suivante'}">${slide===pages.length-1?'Terminer':'→'}</button></div></div></div>`;
    shell.querySelector('.recap-close').onclick=close;
    shell.querySelector('.recap-back').onclick=()=>openList();
    shell.querySelector('.story-prev').onclick=()=>move(-1);
    shell.querySelector('.story-next').onclick=()=>move(1);
    shell.querySelector('.story-sound').onclick=()=>{soundOn=!soundOn;showSlide();chime();};
    shell.querySelector('.recap-pdf')?.addEventListener('click',()=>downloadTrophy(selected));
    shell.querySelector('.recap-story').ontouchstart=e=>{touchStart=e.touches[0]?.clientX;};
    shell.querySelector('.recap-story').ontouchend=e=>{if(touchStart==null)return;const d=e.changedTouches[0]?.clientX-touchStart;touchStart=null;if(Math.abs(d)>65)move(d<0?1:-1);};
  }
  function move(direction){if(!selected)return;const count=slidesFor(selected).length;if(slide+direction>=count){selected.demo?close():openList();return;}if(slide+direction<0)return;slide+=direction;showSlide();chime();}
  shell.addEventListener('keydown',e=>{if(screen!=='story')return;if(e.key==='ArrowRight'){e.preventDefault();move(1);}if(e.key==='ArrowLeft'){e.preventDefault();move(-1);}});
  function downloadTrophy(p) {
    const d=p.data, ascii=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\x20-\x7E]/g,'').slice(0,72);
    const escape=s=>ascii(s).replace(/[\\()]/g,'\\$&');
    const commands=['0.035 0.045 0.09 rg 0 0 595 842 re f','0.94 0.81 0.45 rg 36 36 523 770 re S'];
    const label=(txt,x,y,size,color='1 1 1')=>commands.push(`${color} rg BT /F1 ${size} Tf ${x} ${y} Td (${escape(txt)}) Tj ET`);
    label("LOAN'S MUSIC",58,765,15,'0.94 0.81 0.45');
    label(p.demo?'SPECIMEN - DONNEES FICTIVES':'TROPHEE ANNUEL',58,730,13,'0.73 0.75 0.8');
    // Coupe stylisée en vecteurs : reste nette même imprimée.
    commands.push('0.94 0.81 0.45 rg 245 550 105 85 re f 270 518 55 31 re f 250 504 95 14 re f');
    commands.push('5 w 0.94 0.81 0.45 RG 246 611 m 202 612 207 565 245 564 c S 350 611 m 393 612 387 565 350 564 c S');
    label(String(p.year),239,445,68,'0.94 0.81 0.45');
    label('TON ANNEE EN MUSIQUE',58,390,21);
    label(`Temps d'ecoute : ${hours(d.seconds)}`,58,340,15);
    label(`Ecoutes : ${fmt(d.plays)}`,58,310,15);
    label(`Artistes decouverts : ${fmt(d.uniqueArtists)}`,58,280,15);
    label(`Titres differents : ${fmt(d.uniqueSongs)}`,58,250,15);
    label(`Artiste prefere : ${d.topArtists[0]?.name||'A venir'}`,58,210,15);
    label(`Titre prefere : ${d.topSongs[0]?.name||'A venir'}`,58,180,15);
    label(p.demo?'Apercu uniquement - aucune ecoute reelle utilisee.':'Genere localement sur cet appareil.',58,91,11,'0.73 0.75 0.8');
    const content=commands.join('\n')+'\n', objects=[];
    objects.push('<< /Type /Catalog /Pages 2 0 R >>');
    objects.push('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
    objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>');
    objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
    objects.push(`<< /Length ${content.length} >>\nstream\n${content}endstream`);
    let pdf='%PDF-1.4\n', offsets=[0];
    for (let i=0;i<objects.length;i++){offsets.push(pdf.length);pdf+=`${i+1} 0 obj\n${objects[i]}\nendobj\n`;}
    const xref=pdf.length;pdf+=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n`;
    for(const offset of offsets.slice(1))pdf+=`${String(offset).padStart(10,'0')} 00000 n \n`;
    pdf+=`trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
    const url=URL.createObjectURL(new Blob([pdf],{type:'application/pdf'}));
    const a=document.createElement('a');a.href=url;a.download=`loans-music-trophee-${p.year}${p.demo?'-demo':''}.pdf`;
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
  maybeReminder();
  const demo = {kind:'year',year:new Date().getFullYear()-1,available:true,demo:true,
    data:{seconds:278*3600+19*60,plays:2840,days:213,uniqueSongs:387,uniqueArtists:72,peakHour:22,
      topDay:['2025-08-16',4*3600],topArtists:[{name:'N’Dji',seconds:68*3600,count:429},{name:'SMITH',seconds:47*3600,count:306},{name:'Ninho',seconds:33*3600,count:218},{name:'Zola',seconds:29*3600,count:191},{name:'Indila',seconds:21*3600,count:132}],
      topSongs:[{name:'31',artist:'N’Dji ft. SMITH',count:87,seconds:18500},{name:'Bro Bro',artist:'Zola',count:74,seconds:15900},{name:'Tourner dans le vide',artist:'Indila',count:64,seconds:14000},{name:'Jefe',artist:'Ninho',count:58,seconds:13000},{name:'Wow',artist:'Zola',count:51,seconds:11200}]}};
  // Une seule ouverture après la mise à jour, jamais réinjectée dans les statistiques.
  const demoTimer=setInterval(()=>{
    if(localStorage.getItem(DEMO_KEY)){clearInterval(demoTimer);return;}
    if(window.loanLibraryReady && !document.querySelector('dialog[open]')){
      localStorage.setItem(DEMO_KEY,'1');clearInterval(demoTimer);setTimeout(()=>openStory(demo),500);
    }
  },800);
  setTimeout(()=>clearInterval(demoTimer),30000);
  window.LoanRecaps = {summary, periods, openList, openDemo:()=>openStory(demo)};
})();
