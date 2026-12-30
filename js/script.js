const menu = document.querySelector('.menu');
const header = document.querySelector('.site-header');

function toggleMenu(open) {
  menu.setAttribute('aria-expanded', String(open));
  menu.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
}

menu.addEventListener('click', () => toggleMenu(menu.getAttribute('aria-expanded') !== 'true'));
document.addEventListener('click', event => {
  if (!header.contains(event.target) || event.target.closest('a')) toggleMenu(false);
});
header.addEventListener('focusout', event => {
  if (event.relatedTarget && !header.contains(event.relatedTarget)) toggleMenu(false);
});
header.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    toggleMenu(false);
    menu.focus();
  }
});
window.matchMedia('(max-width: 980px)').addEventListener('change', () => toggleMenu(false));

function enableSwipe(element, changePhoto) {
  let start;
  element.addEventListener('touchstart', event => {
    start = event.touches.length === 1 ? event.touches[0] : null;
  }, { passive: true });
  element.addEventListener('touchend', event => {
    if (!start) return;
    const end = event.changedTouches[0];
    const dx = end.clientX - start.clientX;
    const dy = end.clientY - start.clientY;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      changePhoto(dx < 0 ? 1 : -1);
    }
    start = null;
  });
}

async function startPage() {
  await window.afReady;
  initSlider();
  initGallery();
  initInspection();
}

function initSlider() {
  const hero = document.querySelector('.hero');
  if (!hero) return;
  const slides = [...hero.querySelectorAll('.slide')];
  const controls = hero.querySelector('.slider-controls');
  let current = 0;

  function showPhoto(step) {
    current = (current + step + slides.length) % slides.length;
    slides.forEach((slide, index) => {
      slide.classList.toggle('active', index === current);
      slide.setAttribute('aria-hidden', String(index !== current));
    });
    controls.querySelector('.caption').textContent = slides[current].alt;
    controls.querySelector('.position').textContent = String(current + 1).padStart(2, '0');
    controls.style.setProperty('--progress', (current + 1) * 100 / slides.length + '%');
  }

  controls.hidden = slides.length < 2;
  enableSwipe(hero, showPhoto);
  controls.querySelector('.prev').addEventListener('click', () => showPhoto(-1));
  controls.querySelector('.next').addEventListener('click', () => showPhoto(1));
  controls.addEventListener('keydown', event => {
    if (event.key === 'ArrowRight') showPhoto(1);
    if (event.key === 'ArrowLeft') showPhoto(-1);
  });
}

function initGallery() {
  const viewer = document.getElementById('viewer');
  if (!viewer?.showModal) return;
  const photos = [...document.querySelectorAll('.project')];
  const image = viewer.querySelector('img');
  let current = 0;

  function showProject(index) {
    current = (index + photos.length) % photos.length;
    const photo = photos[current];
    image.src = photo.href;
    image.alt = photo.querySelector('img').alt;
    viewer.querySelector('figcaption').textContent = photo.querySelector('span').textContent;
    viewer.querySelector('.photo-index').textContent = `${current + 1} / ${photos.length}`;
  }

  photos.forEach((photo, index) => {
    photo.setAttribute('aria-haspopup', 'dialog');
    photo.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      showProject(index);
      viewer.showModal();
    });
  });

  enableSwipe(viewer, step => showProject(current + step));
  viewer.querySelector('.close').addEventListener('click', () => viewer.close());
  viewer.querySelector('.prev').addEventListener('click', () => showProject(current - 1));
  viewer.querySelector('.next').addEventListener('click', () => showProject(current + 1));
  viewer.addEventListener('click', event => {
    if (event.target === viewer) viewer.close();
  });
  viewer.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft') showProject(current - 1);
    if (event.key === 'ArrowRight') showProject(current + 1);
  });
}

function initInspection() {
  const form = document.getElementById('inspection');
  if (!form) return;
  const service = form.elements.service;
  const requested = new URLSearchParams(location.search).get('service');
  if ([...service.options].some(option => option.value === requested)) {
    service.value = requested;
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(form);
    const message = [
      `Hello AF Waterproofing, my name is ${data.get('name').trim()}.`,
      `I'd like to arrange an inspection in ${data.get('location').trim()}.`,
      `Service: ${service.selectedOptions[0].text}`,
      data.get('details').trim()
    ].filter(Boolean).join('\n');
    const chat = document.querySelector('.contact-list a[href^="https://wa.me/"]');
    const url = new URL(chat.href);
    url.searchParams.set('text', message);
    window.location.assign(url.href);
  });

  form.hidden = false;
}

startPage();
