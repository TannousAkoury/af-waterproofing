// A browser is active while a visible website tab has checked in within two minutes.
(async () => {
  if (window !== window.top || !/^https?:$/.test(location.protocol) ||
      navigator.doNotTrack === '1' || navigator.globalPrivacyControl) return;
  const file = location.pathname.split('/').pop().toLowerCase().replace(/\.html$/,'');
  const page = {'':'home',index:'home',about:'about',services:'services',process:'process',
    projects:'projects',contact:'contact','preview-3d':'guide'}[file];
  if (!page) return;
  const local = location.hostname === '127.0.0.1';
  let url = 'visits';
  if (!local) {
    if (location.protocol !== 'https:' || location.hostname === 'localhost') return;
    const response = await fetch('content/visitors.json',{cache:'no-cache',credentials:'omit'});
    if (!response.ok) return;
    url = (await response.json()).url;
    if (typeof url !== 'string' || !/^https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9_-]{12,}\/exec$/.test(url)) return;
  }
  const date = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Beirut'});
  const storageKey = 'af-visitor-' + location.pathname.slice(0,location.pathname.lastIndexOf('/'));
  let memory = '';
  function identity() {
    const prefix = date.format(new Date()) + ':';
    let value = memory;
    try { value = localStorage.getItem(storageKey) || value; } catch {}
    if (!value.startsWith(prefix) || !/^v[a-f0-9]{32}$/.test(value.slice(prefix.length))) {
      const bytes = crypto.getRandomValues(new Uint8Array(16));
      value = prefix + 'v' + Array.from(bytes,b => b.toString(16).padStart(2,'0')).join('');
      try { localStorage.setItem(storageKey,value); } catch {}
    }
    memory = value;
    return value.slice(prefix.length);
  }
  let viewed = false;
  function checkIn() {
    if (document.visibilityState !== 'visible') return;
    const type = viewed ? 'pulse' : 'view';
    viewed = true;
    fetch(url,{method:'POST',mode:local ? 'same-origin' : 'no-cors',keepalive:true,
      credentials:'omit',referrerPolicy:'no-referrer',
      body:JSON.stringify({action:'visit',type,visitor:identity(),page})}).catch(()=>{});
  }
  checkIn();
  document.addEventListener('visibilitychange',checkIn);
  setInterval(checkIn,45000);
})().catch(()=>{});
