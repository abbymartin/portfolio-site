// ascii_world foundation. No dependencies, no build.
// Each block below is independent: delete one and the rest still works.

const world = { actions: {} };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- click ----------
// <pre class="thing" data-click="bloom"> runs world.actions.bloom(element, event).
// Define actions in the page: world.actions.bloom = el => { ... }
document.addEventListener('click', e => {
    const el = e.target.closest('[data-click]');
    if (!el) return;
    const action = world.actions[el.dataset.click];
    if (action) action(el, e);
    else console.warn(`no action named "${el.dataset.click}"`);
});

// ---------- projects ----------
// class="project" with a class="info" box inside: click opens the box, a click
// anywhere else closes it (and still does whatever that click does). On phones the
// box moves out to the world, on top of everything, centered on the project.
const phone = matchMedia('(max-width: 700px)');
const boxes = new Map();            // project -> its info box
let open = null;                    // the open project

for (const project of document.querySelectorAll('.project')) {
    const box = project.querySelector(':scope > .info');
    if (!box) continue;
    boxes.set(project, box);
    project.tabIndex = 0;
    project.setAttribute('role', 'button');
    project.setAttribute('aria-expanded', 'false');
}

// phones: center the box on the project, pushed in to stay inside the world
const place = () => {
    const box = boxes.get(open);
    const world = box.offsetParent;
    const r = open.getBoundingClientRect();
    const center = r.top + r.height / 2 - world.getBoundingClientRect().top;
    const top = Math.min(center - box.offsetHeight / 2, world.offsetHeight - box.offsetHeight);
    box.style.top = `${Math.max(top, 0)}px`;
};

const closeProject = () => {
    if (!open) return;
    const box = boxes.get(open);
    box.classList.remove('open', 'phone');
    box.style.top = '';
    open.append(box);
    open.classList.remove('open');
    open.setAttribute('aria-expanded', 'false');
    open = null;
};

const openProject = project => {
    closeProject();
    const box = boxes.get(project);
    open = project;
    project.classList.add('open');
    project.setAttribute('aria-expanded', 'true');
    box.classList.add('open');
    if (phone.matches) {
        box.classList.add('phone');
        project.closest('.world').append(box);
        place();
    }
};

document.addEventListener('click', e => {
    const box = open && boxes.get(open);
    if (box?.contains(e.target)) return;
    // a link that leaves the page keeps the box open (only #links on this page close it)
    const link = e.target.closest('a[href]');
    if (link) {
        const to = new URL(link.href, location.href);
        if (to.origin + to.pathname + to.search !== location.origin + location.pathname + location.search) return;
    }
    const project = e.target.closest('.project');
    const was = open;
    closeProject();
    if (project && boxes.has(project) && project !== was) openProject(project);
});
document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeProject();
    if ((e.key === 'Enter' || e.key === ' ') && boxes.has(e.target)) {
        e.preventDefault();
        e.target === open ? closeProject() : openProject(e.target);
    }
});
phone.addEventListener('change', closeProject);
addEventListener('resize', () => { if (open && phone.matches) place(); });

// ---------- photo labels ----------
// class="photo" with data-text-tip: on touch screens wider than 700px a tap turns its
// label on or off (.tip-on). Any number can be on at once. Desktop shows labels on hover
// and phones always show them (world.css).
// Photos with the same data-tip-group="name" turn on and off together.
const tapTips = matchMedia('(hover: none) and (min-width: 701px)');
// each photo's shape (--aspect, width / height of its img), for the phone layout in world.css
for (const photo of document.querySelectorAll('.photo')) {
    const img = photo.querySelector('img');
    const w = +img?.getAttribute('width'), h = +img?.getAttribute('height');
    if (w && h) photo.style.setProperty('--aspect', w / h);
}
document.addEventListener('click', e => {
    const photo = e.target.closest('.photo[data-text-tip]');
    if (!photo || !tapTips.matches) return;
    const on = !photo.classList.contains('tip-on');
    const group = photo.dataset.tipGroup;
    const photos = group
        ? document.querySelectorAll(`.photo[data-tip-group="${CSS.escape(group)}"]`)
        : [photo];
    for (const p of photos) p.classList.toggle('tip-on', on);
});

// ---------- places: open and close (phones) ----------
// Every place starts .closed; a tap on its heading toggles it. The class only has an
// effect on phones (world.css), so desktop always shows everything.
const headings = [...document.querySelectorAll('.photos .place > pre')];
const toggleHeading = heading => {
    const closed = heading.parentElement.classList.toggle('closed');
    heading.setAttribute('aria-expanded', String(!closed));
};
// the headings are buttons on phones only
const setHeadingRoles = () => {
    for (const heading of headings) {
        if (phone.matches) {
            heading.tabIndex = 0;
            heading.setAttribute('role', 'button');
            heading.setAttribute('aria-expanded', String(!heading.parentElement.classList.contains('closed')));
        } else {
            for (const name of ['tabindex', 'role', 'aria-expanded']) heading.removeAttribute(name);
        }
    }
};
for (const heading of headings) {
    heading.parentElement.classList.add('closed');
    heading.addEventListener('click', () => { if (phone.matches) toggleHeading(heading); });
    heading.addEventListener('keydown', e => {
        if (!phone.matches || (e.key !== 'Enter' && e.key !== ' ')) return;
        e.preventDefault();
        toggleHeading(heading);
    });
}
setHeadingRoles();
phone.addEventListener('change', setHeadingRoles);

// ---------- page end (phones) ----------
// Ends the world --phone-end units below the last place, cutting off the rest of the
// backdrop. Never longer than the backdrop. Reruns whenever the places change size.
const photosBox = document.querySelector('.world > .photos');
if (photosBox) {
    const worldBox = photosBox.parentElement;
    const backdrop = worldBox.querySelector('.backdrop');
    const fitWorld = () => {
        if (!phone.matches) { worldBox.style.height = ''; return; }
        const unit = worldBox.clientWidth / parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--design-width'));
        const space = (parseFloat(getComputedStyle(photosBox).getPropertyValue('--phone-end')) || 0) * unit;
        const end = photosBox.offsetTop + photosBox.offsetHeight + space;
        worldBox.style.height = `${Math.min(end, backdrop.offsetHeight)}px`;
    };
    new ResizeObserver(fitWorld).observe(photosBox);
    phone.addEventListener('change', fitWorld);
}

// ---------- early loading ----------
// The places photos and maps are loading="lazy" so they don't compete with the top of
// the page. Once everything else has loaded, this fetches them without waiting for a scroll.
addEventListener('load', () => {
    for (const img of document.querySelectorAll('.photos img[loading="lazy"]')) img.loading = 'eager';
}, { once: true });

// ---------- frames ----------
// world.next(el) shows the next frame; usable from actions too.
world.next = el => {
    const frames = [...el.children];
    const i = frames.findIndex(f => f.classList.contains('on'));
    frames[i]?.classList.remove('on');
    frames[(i + 1) % frames.length].classList.add('on');
};

for (const el of document.querySelectorAll('.frames')) {
    el.firstElementChild.classList.add('on');
    const play = el.dataset.play || 'always';
    const ms = 1000 / (el.dataset.fps || 4);
    let timer = null;
    const start = () => { timer ??= setInterval(() => world.next(el), ms); };
    const stop = () => { clearInterval(timer); timer = null; };
    if (play === 'always' && !calm) start();
    if (play === 'hover') {
        el.addEventListener('pointerenter', start);
        el.addEventListener('pointerleave', stop);
    }
}

// ---------- image strips ----------
// Gives each image strip its height in units (--h) from its own proportions, so
// the phone stretch in world.css can make it taller. An --h you set yourself wins.
const designWidth = +getComputedStyle(document.documentElement).getPropertyValue('--design-width');
for (const img of document.querySelectorAll('img.strip')) {
    if (img.style.getPropertyValue('--h')) continue;
    const set = (w, h) => { if (w && h) img.style.setProperty('--h', h / w * designWidth); };
    const w = +img.getAttribute('width'), h = +img.getAttribute('height');
    if (w && h) set(w, h);
    else if (img.complete) set(img.naturalWidth, img.naturalHeight);
    else img.addEventListener('load', () => set(img.naturalWidth, img.naturalHeight), { once: true });
}

// ---------- phone stretch, strip by strip ----------
// On phones each strip is --mstretch (or --phone-stretch) times taller. This finds
// where each strip starts on desktop and on phones, then gives every thing directly
// in the world its phone position (--py), in units: a thing a third of the way between
// two strips' tops stays a third of the way between them. --my is used instead of
// --y when given. Without this, world.css falls back to --y times --phone-stretch.
const stretchToPhone = () => {
    const css = el => name => parseFloat(getComputedStyle(el).getPropertyValue(name));
    const base = css(document.documentElement)('--phone-stretch') || 1;
    const strips = [...document.querySelectorAll('.backdrop > .strip')];
    // tops of each strip: [desktop, phone], plus a last entry for the end of the last strip
    const tops = [];
    let desk = 0, ph = 0, last = base;
    for (const strip of strips) {
        const get = css(strip);
        const h = get('--h'), overlap = get('--overlap') || 0;
        const m = get('--mstretch') || base;
        if (!h) return;                         // an image strip still loading: wait for it
        desk -= overlap; ph -= overlap * m;
        tops.push([desk, ph]);
        desk += h; ph += h * m; last = m;
    }
    tops.push([desk, ph]);
    const end = tops.length - 1;
    const toPhone = y => {
        if (y >= tops[end][0]) return tops[end][1] + (y - tops[end][0]) * last;   // below the backdrop
        let i = end - 1;
        while (i > 0 && y < tops[i][0]) i--;
        const [d0, p0] = tops[i], [d1, p1] = tops[i + 1];
        return d1 > d0 ? p0 + (y - d0) * (p1 - p0) / (d1 - d0) : p0;
    };
    for (const el of document.querySelectorAll('.world > .thing')) {
        const get = css(el);
        const y = isNaN(get('--my')) ? get('--y') : get('--my');
        if (!isNaN(y)) el.style.setProperty('--py', toPhone(y));
    }
};
stretchToPhone();
for (const img of document.querySelectorAll('img.strip')) {
    if (!img.complete) img.addEventListener('load', stretchToPhone, { once: true });
}

// ---------- reveal ----------
// data-reveal: gets the class "in-view" while on screen. The look is in world.css.
const watcher = new IntersectionObserver(entries => {
    for (const entry of entries) entry.target.classList.toggle('in-view', entry.isIntersecting);
}, { threshold: 0.2 });
for (const el of document.querySelectorAll('[data-reveal]')) watcher.observe(el);

// ---------- parallax ----------
// data-parallax="0.3": lags behind the scroll by 30% (feels further away).
// Negative values move faster (feels closer). The element sits exactly at its
// placed position when it is in the vertical middle of the screen.
// Where the browser supports it, world.css runs this as a scroll-driven
// animation, which stays smooth on phones; the code below is only the fallback.
const movers = [...document.querySelectorAll('[data-parallax]')];
for (const el of movers) el.style.setProperty('--parallax', el.dataset.parallax);
if (movers.length && !calm && !CSS.supports('animation-timeline: view()')) {
    let queued = false;
    const update = () => {
        queued = false;
        const middle = scrollY + innerHeight / 2;
        for (const el of movers) {
            const home = el.offsetTop + el.offsetHeight / 2;
            el.style.translate = `0 ${(middle - home) * el.dataset.parallax}px`;
        }
    };
    const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
    addEventListener('scroll', queue, { passive: true });
    addEventListener('resize', queue);
    update();
}
