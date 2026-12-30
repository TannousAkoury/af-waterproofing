// Keep the shared layout available over both HTTP and local file previews.
(() => {
  const pages = [
    ['index.html', 'Home'],
    ['about.html', 'About Us'],
    ['services.html', 'Services'],
    ['Process.html', 'Our Process'],
    ['projects.html', 'Projects'],
    ['contact.html', 'Contact']
  ];
  const current = location.pathname.split('/').pop() || 'index.html';
  const activePage = current === 'preview-3d.html' ? 'Process.html' : current;
  const links = pages.map(([url, label]) =>
    `<a href="${url}"${url === activePage ? ' aria-current="page"' : ''}>${label}</a>`
  ).join('');
  const brand = `<a class="brand" href="index.html" aria-label="AF Waterproofing home">
    <img src="assets/af-mark.svg" width="54" height="47" alt="">
    <span><b>AF</b> Waterproofing</span>
  </a>`;
  const phone = '+961 71 154 244';
  const number = phone.replaceAll(' ', '');
  const email = 'afwaterproofing@outlook.com';
  const icon = name => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"></use></svg>`;

  document.body.insertAdjacentHTML('afterbegin', `
    <svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" class="symbols" aria-hidden="true">
      <symbol id="i-arrow" viewBox="0 0 24 24"><path d="M3 12h18m-7-7 7 7-7 7"/></symbol>
      <symbol id="i-up-right" viewBox="0 0 24 24"><path d="M5 19 19 5M6 5h13v13"/></symbol>
      <symbol id="i-close" viewBox="0 0 24 24"><path d="m5 5 14 14M19 5 5 19"/></symbol>
      <symbol id="i-phone" viewBox="0 0 24 24">
        <path d="M6.7 2.8a2 2 0 0 1 2 1.6l.6 3a2 2 0 0 1-.5 1.8l-1.4 1.4a15 15 0 0 0 6 6l1.4-1.4a2 2 0 0 1 1.8-.5l3 .6a2 2 0 0 1 1.6 2v2A2 2 0 0 1 19 21.4C10.5 20.5 3.5 13.5 2.6 5a2 2 0 0 1 2.1-2.2z"/>
      </symbol>
      <symbol id="i-mail" viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="16" rx="2.5"/><path d="m3 6 9 7 9-7"/></symbol>
      <symbol id="i-pin" viewBox="0 0 24 24"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/></symbol>
      <symbol id="i-whatsapp" viewBox="0 0 24 24">
        <path d="M3.5 17a10 10 0 1 1 3.6 3.65L2 22Z"/>
        <path fill="currentColor" stroke="none" d="M8.3 6.7c-.4 0-1.9 1.2-1.7 3 .2 2 2.7 5.2 5.3 6.5 2.9 1.5 4.4 1.1 5.4-.2.3-.4.5-1.5.3-1.7s-2.6-1.4-2.9-1.3l-1.2 1.4c-1.7-.6-3.2-2.1-3.9-3.4.6-.7 1.2-1.1 1-1.7l-1-2.4c-.2-.3-.8-.2-1.3-.2Z"/>
      </symbol>
      <symbol id="i-instagram" viewBox="0 0 24 24"><rect x="2.5" y="2.5" width="19" height="19" rx="5"/><circle cx="12" cy="12" r="4.5"/><circle cx="17.7" cy="6.3" r=".6"/></symbol>
      <symbol id="i-award" viewBox="0 0 40 40"><circle cx="20" cy="15" r="12"/><path d="m15 15 3.5 3.5 6-7M12 24 9 37l11-5 11 5-3-13"/></symbol>
      <symbol id="i-drop" viewBox="0 0 40 40"><path d="M22 36a13 13 0 0 1-16-13C6 16 19 3 19 3s8 8 11 15M12 23a7 7 0 0 0 5 7"/><path d="m23 27 4 4 10-10"/></symbol>
      <symbol id="i-building" viewBox="0 0 40 40"><path d="M3 36h34M7 36V5a1 1 0 0 1 1-1h15a1 1 0 0 1 1 1v31m0-22h8a1 1 0 0 1 1 1v21M13 10h5m-5 6h5m-5 6h5m-5 14v-8h5v8m11-16v2m0 5v2"/></symbol>
      <symbol id="i-layers" viewBox="0 0 40 40"><path d="M3 12 20 4l17 8-17 8zM3 20l17 8 17-8M3 28l17 8 17-8"/></symbol>
    </svg>
    <a class="skip" href="#main">Skip to content</a>
    <header class="site-header">
      <div class="wrap header-row">
        ${brand}
        <button type="button" class="menu" aria-label="Open menu" aria-controls="primary" aria-expanded="false">
          <span></span><span></span><span></span>
        </button>
        <nav id="primary" aria-label="Main">
          ${links}
          <a class="menu-chat" href="https://wa.me/${number.slice(1)}" target="_blank" rel="noopener">${icon('whatsapp')} Chat on WhatsApp</a>
        </nav>
        <a class="btn call" href="tel:${number}" aria-label="Call ${phone}">${icon('phone')}<span>${phone}</span></a>
      </div>
    </header>
  `);

  const contactBanner = `
    <section class="contact-band" id="contact" aria-labelledby="contact-title">
      <div class="wrap">
        <div>
          <h2 id="contact-title">Need a leak inspection?</h2>
          <p>Tell us where you’ve noticed water and when it first appeared.</p>
        </div>
        <a class="btn white" href="contact.html#inspection">Request an Inspection ${icon('arrow')}</a>
      </div>
    </section>`;

  document.body.insertAdjacentHTML('beforeend', `
    ${current === 'contact.html' ? '' : contactBanner}
    <footer class="site-footer">
      <div class="wrap">
        <div class="footer-grid">
          <div>${brand}<p>Waterproofing and concrete leak repair for homes and commercial buildings across Lebanon.</p></div>
          <nav aria-label="Footer"><h2>Explore</h2>${links}</nav>
          <div>
            <h2>Services</h2>
            <a href="services.html#concrete">Concrete leak repair</a>
            <a href="services.html#roof">Roof waterproofing</a>
            <a href="services.html#balcony">Balcony leak repair</a>
            <a href="services.html#damp">Damp wall treatment</a>
            <a href="services.html">All services ${icon('arrow')}</a>
          </div>
          <div>
            <h2>Get in touch</h2>
            <a href="tel:${number}">${icon('phone')}${phone}</a>
            <a href="mailto:${email}">${icon('mail')}${email}</a>
            <a href="https://wa.me/${number.slice(1)}" target="_blank" rel="noopener">${icon('whatsapp')}WhatsApp</a>
            <a href="https://www.instagram.com/af.waterproofing/" target="_blank" rel="noopener">${icon('instagram')}Instagram</a>
          </div>
        </div>
        <p class="copyright">© 2027 AF Waterproofing. All rights reserved.</p>
      </div>
      ${current === 'contact.html' ? '' : `<a href="https://wa.me/${number.slice(1)}" class="whatsapp" target="_blank" rel="noopener" aria-label="Chat on WhatsApp">${icon('whatsapp')}</a>`}
    </footer>
  `);
})();
