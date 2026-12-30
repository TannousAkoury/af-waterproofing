// The original HTML is also the offline fallback. The editor uses the same
// renderer as the public site so the preview reflects unpublished changes.
(() => {
  const $ = (selector, scope = document) => scope.querySelector(selector);
  const all = (selector, scope = document) => [...scope.querySelectorAll(selector)];
  const page = {
    'index.html': 'home', 'about.html': 'about', 'services.html': 'services',
    'Process.html': 'process', 'projects.html': 'projects', 'contact.html': 'contact',
    'preview-3d.html': 'guide'
  }[location.pathname.split('/').pop() || 'index.html'];

  // Replace only the text node, keeping icons and form controls intact.
  function label(node, value) {
    const text = [...node.childNodes].find(n => n.nodeType === Node.TEXT_NODE && n.textContent.trim());
    if (text) text.textContent = value + (node.querySelector('svg,span') ? ' ' : '');
    else node.append(document.createTextNode(value));
  }

  function link(node, item) {
    label(node, item.label);
    if (safeLink(item.link)) node.setAttribute('href', item.link);
    else node.removeAttribute('href');
  }

  function safeLink(value) {
    if (!value || /[\\\u0000-\u001f]/.test(value)) return false;
    try {
      const url = new URL(value, 'https://site.invalid/');
      return ['https:', 'http:', 'tel:', 'mailto:'].includes(url.protocol) && !value.startsWith('//');
    } catch { return false; }
  }

  function imagePath(path) {
    const file = String(path || '').replace(/^\/+/, '');
    if (/^assets\/web\/[^?#\\]+[.](webp|jpe?g|png|avif|gif)$/i.test(file) && !file.includes('..')) return file;
    return 'assets/af-mark.svg';
  }

  function image(node, item) {
    node.src = imagePath(item.image);
    node.alt = item.alt || '';
  }

  const templates = new Map();
  function list(selector, items, update) {
    const container = $(selector);
    if (!templates.has(selector)) templates.set(selector, container.firstElementChild.cloneNode(true));
    const children = items.map((item, index) => {
      const row = templates.get(selector).cloneNode(true);
      update(row, item, index);
      return row;
    });
    container.replaceChildren(...children);
  }

  function heading(section, item) {
    const kicker = $('.eyebrow', section);
    if (kicker) kicker.textContent = item.eyebrow;
    $('h1,h2', section).textContent = item.title;
    if ('description' in item) $('p:not(.eyebrow)', section).textContent = item.description;
    if ('paragraph' in item) {
      const paragraphs = all('.prose > p:not(.eyebrow)', section);
      paragraphs[0].textContent = item.paragraph;
      paragraphs[1].textContent = item.more || '';
      paragraphs[1].hidden = !item.more;
    }
    if (item.image) image($('img', section), item);
    if (item.button) link($('a', section), item.button);
  }

  function contactInfo(info) {
    const tel = info.phone.replace(/[^+\d]/g, '');
    const chat = 'https://wa.me/' + info.whatsapp.replace(/\D/g, '');
    for (const node of all('a[href^="tel:"]')) {
      node.href = 'tel:' + tel;
      label($('strong,span', node) || node, info.phone);
      if (node.classList.contains('call')) node.setAttribute('aria-label', 'Call ' + info.phone);
    }
    for (const node of all('a[href^="https://wa.me/"]')) node.href = chat;
    for (const node of all('a[href^="mailto:"]')) {
      node.href = 'mailto:' + info.email;
      label($('strong', node) || node, info.email);
    }
    const instagram = $('.footer-grid > div:last-child a:last-child');
    if (safeLink(info.instagram)) instagram.href = info.instagram;
  }

  function shared({site, services}) {
    const {colors, numbers, footer, navigation, brand} = site;
    for (const node of all('.brand')) {
      const [first, ...rest] = brand.name.split(' ');
      const initial = document.createElement('b');
      initial.textContent = first;
      $('span', node).replaceChildren(initial, ' ' + rest.join(' '));
      node.setAttribute('aria-label', brand.name + ' home');
      const logo = $('img',node);
      logo.src = brand.logo ? imagePath(brand.logo) : 'assets/af-mark.svg';
      logo.style.filter = brand.logo ? 'none' : '';
    }
    for (const [name, color] of [['--blue',colors.primary], ['--sky',colors.accent]]) {
      if (/^#[a-f\d]{6}$/i.test(color)) document.documentElement.style.setProperty(name, color);
    }
    contactInfo(site.contact);
    for (const nav of all('#primary, .footer-grid nav')) {
      all('a:not(.menu-chat)', nav).forEach((a, i) => {
        a.textContent = navigation[['home','about','services','process','projects','contact'][i]];
      });
    }
    if ($('.contact-band')) heading($('.contact-band'), site.banner);
    $('.footer-grid p').textContent = footer.description;
    $('.copyright').textContent = footer.copyright;
    const headings = all('.footer-grid h2');
    [footer.explore, footer.services, footer.contact].forEach((value, i) => headings[i].textContent = value);
    const serviceLinks = headings[1].parentElement;
    const more = $('a:last-child', serviceLinks);
    label(more, footer.allServices);
    const top = ['concrete','roof','balcony','damp'].map(id => services.items.find(s => s.id === id)).filter(Boolean);
    const featured = [...new Set([...top, ...services.items])].slice(0,4);
    serviceLinks.replaceChildren(headings[1], ...featured.map(item => {
      const a = document.createElement('a');
      a.href = 'services.html#' + item.id;
      a.textContent = item.title;
      return a;
    }), more);

    const metrics = [numbers.years,numbers.repairs,numbers.projects,
      page === 'home' ? {value: String(services.items.length),label:numbers.services} : numbers.companies];
    all('.metrics dl > div').forEach((node, i) => {
      label($('dt', node), metrics[i].label);
      const value = String(metrics[i].value);
      const dd = $('dd', node);
      dd.textContent = value.replace(/\+$/, '');
      if (value.endsWith('+')) {
        const plus = document.createElement('span');
        plus.textContent = '+';
        dd.append(plus);
      }
    });
  }

  function homepage(data) {
    const {hero, slides, approach} = data.home;
    $('.hero .eyebrow').textContent = hero.eyebrow;
    const title = $('.hero h1');
    title.textContent = hero.title.replace(/&$/, '');
    if (hero.title.endsWith('&')) {
      const amp = document.createElement('span');
      amp.textContent = '&';
      title.append(amp);
    }
    if (hero.subtitle) title.append(document.createElement('br'), hero.subtitle);
    $('.hero .intro').textContent = hero.description;
    link($('.hero .btn'), hero.primary);
    link($('.hero .outline'), hero.secondary);

    $('.hero-images').replaceChildren(...slides.map((item, i) => {
      const img = document.createElement('img');
      img.className = 'slide' + (i ? '' : ' active') + (item.flip ? ' wall' : '');
      img.fetchPriority = i ? 'low' : 'high';
      img.setAttribute('aria-hidden', i ? 'true' : 'false');
      const picture = document.createElement('picture');
      if (item.mobile) {
        const source = document.createElement('source');
        source.media = '(max-width: 640px)';
        source.srcset = encodeURI(imagePath(item.mobile));
        picture.append(source);
      }
      picture.append(img);
      image(img, item);
      return item.mobile ? picture : img;
    }));
    $('.caption').textContent = slides[0].alt;
    $('.track').nextSibling.textContent = String(slides.length).padStart(2,'0');
    $('.slider-controls').style.setProperty('--progress', 100 / slides.length + '%');
    heading($('main .split'), approach);
    for (const type of ['services', 'projects']) {
      const id = '#' + type;
      heading($(id + ' .row-heading'), data.home[type]);
      const items = data[type].items;
      const selected = items.filter(item => item.feature > 0).sort((a,b) => a.feature - b.feature);
      const shown = [...new Set([...selected, ...items])].slice(0,3);
      list(id + ' .feature-grid', shown, (node, item) => {
        node.href = type + '.html#' + item.id;
        image($('img', node), item);
        label($('span', node), item.shortTitle || item.title);
      });
    }
  }

  function contactPage(data) {
    const {intro, form} = data.contact;
    heading($('.contact .prose'), intro);
    const labels = [intro.phoneLabel,intro.chatLabel,intro.emailLabel,intro.areaLabel];
    all('.contact-list > * > span').forEach((node,i) => label(node,labels[i]));
    label($('.contact-list a:nth-child(2) strong'), intro.chat);
    $('.contact-list div strong').textContent = intro.area;
    $('#inspection h2').textContent = form.title;
    all('#inspection label').forEach((node, i) => label(node, form[['name','location','service','details'][i]]));
    $('#inspection textarea').placeholder = form.placeholder;
    $('#inspection p').textContent = form.note;
    label($('#inspection button'), form.submit);
    const select = $('#inspection select');
    select.replaceChildren(new Option(form.general, 'general'),
      ...data.services.items.map(item => new Option(item.title, item.id)));
  }

  function render(data) {
    const current = data[page];
    document.title = current.search.title;
    $('meta[name="description"]').content = current.search.description;
    shared(data);
    if ($('.page-intro')) heading($('.page-intro'), current.intro);
    if (page === 'home') homepage(data);
    if (page === 'about') {
      heading($('.about'), current.intro);
      heading($('main .split:last-child'), current.approach);
    }
    if (page === 'contact') contactPage(data);
    if (page === 'services') {
      list('.services', current.items, (row, item, index) => {
        row.id = item.id;
        heading(row, item);
        $('img', row).loading = index < 2 ? 'eager' : 'lazy';
        const a = $('a', row);
        link(a, {label:item.label, link:item.link || 'contact.html?service=' + encodeURIComponent(item.id) + '#inspection'});
        a.setAttribute('aria-label', item.label + ' for ' + item.title);
      });
    }
    if (page === 'projects') {
      list('.gallery', current.items, (row, item, index) => {
        row.id = item.id;
        row.href = imagePath(item.image);
        image($('img', row), item);
        $('img', row).loading = index < 4 ? 'eager' : 'lazy';
        label($('span', row), item.title);
      });
    }
    if (page === 'process') {
      list('.steps', current.steps, (row, item, index) => {
        heading(row, {...item, eyebrow: 'Step ' + String(index + 1).padStart(2,'0')});
        $('img', row).loading = index < 2 ? 'eager' : 'lazy';
      });
      heading($('.demo-link'), current.guide);
    }
    if (page === 'guide') {
      heading($('.guide > .prose'), current.intro);
      heading($('.guide article'), current.slab);
      heading($('.guide article:last-child'), current.wall);
    }
  }

  async function load() {
    if (!page) return;
    try {
      if (location.protocol === 'file:') {
        // Browsers block JSON fetches over file://. The editor writes a local copy on save.
        await new Promise(resolve => {
          const script = document.createElement('script');
          script.onload = script.onerror = resolve;
          script.src = 'content/local.js';
          document.head.append(script);
        });
        if (!window.afLocalContent) return;
        render(window.afLocalContent);
      } else {
        const response = await fetch('content/site.json', {cache:'no-cache', signal:AbortSignal.timeout(5000)});
        if (!response.ok) throw new Error('Missing site content');
        render(await response.json());
      }
      const anchor = location.hash && document.getElementById(location.hash.slice(1));
      if (anchor && window.scrollY === 0) anchor.scrollIntoView({behavior:'instant'});
    } catch (error) {
      console.warn('Using the HTML fallback.', error);
    }
  }

  window.afReady = load();
  if (window.parent !== window) window.afPreview = render;
})();
