// Both demonstrations share lighting, playback controls and a static photo fallback.
(() => {
  if (!window.THREE) return;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function concreteMaterial() {
    const texture = document.createElement('canvas');
    texture.width = texture.height = 512;
    const context = texture.getContext('2d');
    context.fillStyle = '#d6dce1';
    context.fillRect(0, 0, 512, 512);
    context.fillStyle = '#293b4b35';
    for (let i = 0; i < 28000; i++) {
      const size = Math.random() ** 5 * 2 + .4;
      context.fillRect(Math.random() * 512, Math.random() * 512, size, size);
    }
    const map = new THREE.CanvasTexture(texture);
    map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: .9 });
  }

  function addBox(group, size, position, material) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
    mesh.position.set(...position);
    group.add(mesh);
    return mesh;
  }

  function addCrack(group, points, radius, color) {
    const curve = new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(...point)));
    const geometry = new THREE.TubeGeometry(curve, 128, radius, 8);
    group.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color })));
    return geometry;
  }

  function slabModel(group) {
    addBox(group, [6.8, .55, 4.2], [0, -.28, 0], concreteMaterial());
    addBox(group, [6.8, .09, 4.2], [0, -.6, 0], new THREE.MeshStandardMaterial({ color: 0x95aec5 }));
    addCrack(group, [
      [-3.35, 0, -1.08], [-2.12, 0, -.32], [-1.2, 0, -.62], [-.42, 0, .02],
      [.35, 0, -.14], [1.14, 0, .72], [2.05, 0, .44], [3.35, 0, 1.1]
    ], .024, 0x455365);

    const membrane = addBox(group, [6.8, .085, 4.2], [0, .045, 0],
      new THREE.MeshStandardMaterial({ color: 0x077ae5, roughness: .2, metalness: .2 }));

    const dropShape = new THREE.SphereGeometry(.055, 12, 10);
    const dropMaterial = new THREE.MeshStandardMaterial({ color: 0x5ec7ff, roughness: .1 });
    const ringShape = new THREE.RingGeometry(.16, .18, 36);
    const drops = Array.from({ length: 24 }, (_, index) => {
      const drop = new THREE.Mesh(dropShape, dropMaterial);
      const ring = new THREE.Mesh(ringShape, new THREE.MeshBasicMaterial({
        color: 0xbdeaff, transparent: true, side: THREE.DoubleSide
      }));
      drop.position.set(Math.random() * 6 - 3, 0, Math.random() * 3.6 - 1.8);
      ring.position.copy(drop.position);
      ring.rotation.x = -Math.PI / 2;
      group.add(drop, ring);
      return { drop, ring, phase: index / 24 };
    });

    return (time, coverage) => {
      group.rotation.y = -.12 + Math.sin(time * .35) * .1;
      membrane.scale.x = coverage;
      membrane.position.x = -3.4 + 3.4 * coverage;
      for (const { drop, ring, phase } of drops) {
        const t = (time * .72 + phase) % 1;
        const surface = drop.position.x < -3.4 + 6.8 * coverage ? .093 : 0;
        drop.visible = t < .7;
        drop.scale.y = 1 + t;
        drop.position.y = surface + .05 + 3.2 * (1 - (t / .7) ** 2);
        ring.visible = !drop.visible;
        ring.position.y = surface + .005;
        ring.scale.setScalar(.25 + (t - .7) * 5);
        ring.material.opacity = (1 - t) * 2.4;
      }
    };
  }

  function wallModel(group) {
    const concrete = concreteMaterial();
    addBox(group, [6, 4.6, .55], [0, 0, -.28], concrete);
    addBox(group, [6.7, .24, 3.2], [0, -2.42, .99], concrete);
    const path = [
      [-.82, 2.14, 0], [-.37, 1.7, 0], [-.57, 1.2, 0], [-.08, .76, 0],
      [-.25, 0, 0], [.14, -.5, 0], [-.09, -1.09, 0], [.53, -1.67, 0], [.35, -2.27, 0]
    ];
    addCrack(group, path, .039, 0xe8791b);
    const seal = addCrack(group, path, .074, 0x087afa);
    const total = seal.index.count;
    return (time, coverage) => {
      group.rotation.y = -.11 + Math.sin(time * .33) * .12;
      seal.setDrawRange(0, Math.floor(total * coverage / 3) * 3);
    };
  }

  function mount(canvas, createModel, view, target) {
    const fallback = canvas.parentElement.querySelector('.fallback');
    const control = canvas.parentElement.querySelector('button');
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    } catch {
      // The photo and explanation remain available on devices without WebGL.
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, .1, 100);
    camera.position.set(...view);
    camera.lookAt(...target);
    const light = new THREE.DirectionalLight(0xffffff, 2.5);
    light.position.set(3, 7, 5);
    scene.add(light, new THREE.HemisphereLight(0xeaf6ff, 0x1c3852, 1.8));
    const group = new THREE.Group();
    scene.add(group);
    const update = createModel(group);

    let visible = false;
    let paused = reducedMotion.matches;
    let time = 2.4;
    let lastFrame;
    let frame;

    function draw() {
      // Sweep once, hold the completed repair, then restart the illustration.
      const progress = Math.min((time % 6) / 3.8, 1);
      const coverage = .02 + .98 * (1 - Math.cos(progress * Math.PI)) / 2;
      update(time, coverage);
      renderer.render(scene, camera);
    }

    function animate(now) {
      time += Math.min((now - lastFrame) / 1000, .1);
      lastFrame = now;
      draw();
      frame = requestAnimationFrame(animate);
    }

    function refreshPlayback() {
      cancelAnimationFrame(frame);
      control.textContent = paused ? 'Play animation' : 'Pause animation';
      if (visible && !paused && !document.hidden) {
        lastFrame = performance.now();
        frame = requestAnimationFrame(animate);
      }
    }

    function resize() {
      const { width, height } = canvas.getBoundingClientRect();
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      draw();
    }

    resize();
    fallback.hidden = true;
    control.hidden = false;
    control.addEventListener('click', () => {
      paused = !paused;
      refreshPlayback();
    });
    document.addEventListener('visibilitychange', refreshPlayback);
    reducedMotion.addEventListener('change', () => {
      paused = reducedMotion.matches;
      refreshPlayback();
    });
    new ResizeObserver(resize).observe(canvas);
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      refreshPlayback();
    }).observe(canvas);
  }

  mount(document.getElementById('waterproofing-scene'), slabModel, [4.7, 5.9, 7.8], [0, .5, 0]);
  mount(document.getElementById('leak-path-scene'), wallModel, [4.4, 3.2, 9.4], [0, -.45, .65]);
})();
