/* =========================================================
   Brew & Bliss Café — script.js
   Vanilla JavaScript, no libraries.

   Contents
   1.  Helpers & shared data
   2.  Image fallback
   3.  Navigation (sticky bar, mobile menu, active link)
   4.  Smooth scrolling
   5.  Live open / closed status
   6.  Menu rendering and category filtering
   7.  Gallery lightbox
   8.  Offers (today's highlight + dialog)
   9.  Form validation helpers
   10. Table reservation
   11. Contact form
   12. Back-to-top button & footer year
   ========================================================= */

(function () {
  'use strict';

  /* ---------------------------------------------------------
     1. Helpers & shared data
     --------------------------------------------------------- */
  const $  = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** Opening hours in minutes after midnight. Index 0 = Sunday. */
  const WEEKDAY = { open: 7 * 60 + 30, close: 21 * 60 };   // 7:30 am to 9:00 pm
  const WEEKEND = { open: 8 * 60,      close: 22 * 60 };   // 8:00 am to 10:00 pm
  const HOURS = [WEEKEND, WEEKDAY, WEEKDAY, WEEKDAY, WEEKDAY, WEEKDAY, WEEKEND];

  /** Turn minutes after midnight into "7:30 am". */
  function formatMinutes(total) {
    const h24 = Math.floor(total / 60);
    const m = total % 60;
    const suffix = h24 >= 12 ? 'pm' : 'am';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return m === 0 ? `${h12}:00 ${suffix}` : `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
  }

  /** Today's date as YYYY-MM-DD in the visitor's local time zone (used for <input type="date">). */
  function toDateInputValue(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  /** Build an Unsplash image URL. `id` is the photo ID, `w` the width in pixels. */
  const photo = (id, w = 700) =>
    `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=70`;

  /* ---------------------------------------------------------
     2. Image fallback
     If a photo cannot load (offline, blocked, removed), hide the broken icon
     so the brown gradient behind it shows instead. 'error' does not bubble,
     so it is captured at the document level.
     --------------------------------------------------------- */
  document.addEventListener('error', (event) => {
    if (event.target.tagName === 'IMG') event.target.classList.add('is-broken');
  }, true);

  /* ---------------------------------------------------------
     3. Navigation
     --------------------------------------------------------- */
  const nav = $('#nav');
  const navToggle = $('#navToggle');
  const navLinks = $('#navLinks');

  /** Open or close the mobile menu and keep ARIA attributes in sync. */
  function setMenuOpen(open) {
    nav.classList.toggle('is-open', open);
    navToggle.setAttribute('aria-expanded', String(open));
    navToggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    document.body.style.overflow = open ? 'hidden' : '';
  }

  navToggle.addEventListener('click', () => {
    setMenuOpen(navToggle.getAttribute('aria-expanded') !== 'true');
  });

  // Close the menu when a link is chosen, Escape is pressed, or the window grows to desktop width
  navLinks.addEventListener('click', (e) => { if (e.target.closest('a')) setMenuOpen(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenuOpen(false); });
  window.matchMedia('(min-width: 901px)').addEventListener('change', (e) => { if (e.matches) setMenuOpen(false); });

  // Solid navigation bar once the page is scrolled
  function updateNavBackground() {
    nav.classList.toggle('is-solid', window.scrollY > 40);
  }

  // Highlight the link for the section that is currently in view
  const sectionLinks = $$('.nav__links a[href^="#"]:not(.btn)');
  const watchedSections = sectionLinks
    .map((link) => $(link.getAttribute('href')))
    .filter(Boolean);

  const sectionObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      sectionLinks.forEach((link) => {
        link.classList.toggle('is-active', link.getAttribute('href') === `#${entry.target.id}`);
      });
    });
  }, { rootMargin: '-45% 0px -50% 0px' });

  watchedSections.forEach((section) => sectionObserver.observe(section));

  /* ---------------------------------------------------------
     4. Smooth scrolling
     Every in-page link scrolls smoothly, leaving room for the fixed navigation.
     --------------------------------------------------------- */
  function scrollToTarget(target) {
    const top = target.getBoundingClientRect().top + window.scrollY - (nav.offsetHeight - 1);
    window.scrollTo({ top: Math.max(top, 0), behavior: prefersReducedMotion ? 'auto' : 'smooth' });
  }

  document.addEventListener('click', (e) => {
    const link = e.target.closest('a[href^="#"]');
    if (!link) return;
    const hash = link.getAttribute('href');
    if (hash.length < 2) return;
    const target = $(hash);
    if (!target) return;

    e.preventDefault();
    scrollToTarget(hash === '#home' ? document.body : target);
    history.pushState(null, '', hash);
    // Move keyboard focus to the section so screen readers follow the jump
    target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  });

  /* ---------------------------------------------------------
     5. Live open / closed status (hero)
     --------------------------------------------------------- */
  function updateOpenStatus() {
    const status = $('#openStatus');
    const text = $('#openStatusText');
    const now = new Date();
    const minutes = now.getHours() * 60 + now.getMinutes();
    const today = HOURS[now.getDay()];

    status.classList.remove('is-open', 'is-closed');

    if (minutes >= today.open && minutes < today.close) {
      status.classList.add('is-open');
      text.textContent = `Open now, serving until ${formatMinutes(today.close)}`;
    } else {
      status.classList.add('is-closed');
      if (minutes < today.open) {
        text.textContent = `Closed now, opening today at ${formatMinutes(today.open)}`;
      } else {
        const tomorrow = HOURS[(now.getDay() + 1) % 7];
        text.textContent = `Closed now, opening tomorrow at ${formatMinutes(tomorrow.open)}`;
      }
    }
  }
  updateOpenStatus();
  setInterval(updateOpenStatus, 60 * 1000);

  /* ---------------------------------------------------------
     6. Menu rendering and category filtering
     --------------------------------------------------------- */
  const MENU_ITEMS = [
    // Hot coffee
    { category: 'hot', name: 'Classic Espresso', price: 3.20, tag: 'Bestseller', photo: '1510707577719-ae7c14805e3a',
      desc: 'A double shot of our house blend with notes of dark chocolate and toasted hazelnut.', alt: 'Espresso in a small white cup' },
    { category: 'hot', name: 'Velvet Cappuccino', price: 4.50, photo: '1497935586351-b67a49e012bf',
      desc: 'Equal parts espresso, steamed milk and thick, silky foam.', alt: 'Cappuccino with latte art' },
    { category: 'hot', name: 'Caramel Latte', price: 5.20, tag: 'Customer favourite', photo: '1514432324607-a09d9b4aefdd',
      desc: 'Espresso, steamed milk and house-made salted caramel.', alt: 'Latte with heart-shaped art' },
    { category: 'hot', name: 'Flat White', price: 4.80, photo: '1509042239860-f550ce710b93',
      desc: 'A ristretto double shot with a thin layer of micro-foamed milk.', alt: 'Flat white in a ceramic cup' },

    // Cold coffee
    { category: 'cold', name: 'Iced Vanilla Latte', price: 5.40, tag: 'Bestseller', photo: '1517701604599-bb29b565090c',
      desc: 'Espresso over ice with cold milk and real vanilla bean syrup.', alt: 'Iced latte in a tall glass' },
    { category: 'cold', name: '18-Hour Cold Brew', price: 4.90, photo: '1461023058943-07fcbe16d735',
      desc: 'Steeped slowly in cold water for a smooth, low-acid finish.', alt: 'Glass of cold brew coffee with ice' },
    { category: 'cold', name: 'Mocha Frappe', price: 5.80, photo: '1572442388796-11668a67e53d',
      desc: 'Blended espresso, dark chocolate and ice, topped with cream.', alt: 'Blended mocha frappe with whipped cream' },
    { category: 'cold', name: 'Hazelnut Iced Americano', price: 4.60, tag: 'Vegan', photo: '1517256064527-09c73fc73e38',
      desc: 'Two shots over ice and cold water with a hint of roasted hazelnut.', alt: 'Iced americano in a clear cup' },

    // Tea & beverages
    { category: 'tea', name: 'Masala Chai', price: 3.90, tag: 'Bestseller', photo: '1544787219-7f47ccb76574',
      desc: 'Black tea simmered with ginger, cardamom, cinnamon and milk.', alt: 'Cup of spiced chai tea' },
    { category: 'tea', name: 'Ceremonial Matcha Latte', price: 5.50, photo: '1556679343-c7306c1976bc',
      desc: 'Stone-ground matcha whisked with your choice of milk.', alt: 'Green matcha latte' },
    { category: 'tea', name: 'Hibiscus Iced Tea', price: 4.20, tag: 'Vegan', photo: '1564890369478-c89ca6d9cde9',
      desc: 'Tart hibiscus and orange peel, lightly sweetened and served over ice.', alt: 'Glass of iced tea with citrus' },
    { category: 'tea', name: 'Dark Hot Chocolate', price: 4.70, photo: '1542990253-a781e04c0082',
      desc: 'Melted 70% dark chocolate and steamed milk, finished with a pinch of sea salt.', alt: 'Mug of hot chocolate' },

    // Cakes & desserts
    { category: 'dessert', name: 'Dark Chocolate Torte', price: 6.20, tag: 'Bestseller', photo: '1578985545062-69928b1d9587',
      desc: 'Dense, glossy and not too sweet, with a ganache glaze.', alt: 'Slice of dark chocolate cake' },
    { category: 'dessert', name: 'Berry Cheesecake', price: 6.50, photo: '1565958011703-44f9829ba187',
      desc: 'Baked vanilla cheesecake on a biscuit base with a fresh berry compote.', alt: 'Cheesecake topped with berries' },
    { category: 'dessert', name: 'Walnut Brownie', price: 4.40, photo: '1464349095431-e9a21285b5f3',
      desc: 'Fudgy in the middle, crisp at the edges, studded with toasted walnuts.', alt: 'Chocolate brownie with walnuts' },
    { category: 'dessert', name: 'Cinnamon Glazed Donut', price: 3.80, photo: '1551024601-bec78aea704b',
      desc: 'Yeasted, fried to order and rolled in cinnamon sugar.', alt: 'Glazed donuts on a tray' },

    // Snacks
    { category: 'snack', name: 'Butter Croissant', price: 3.60, tag: 'Baked daily', photo: '1555507036-ab1f4038808a',
      desc: 'Laminated by hand with 27 layers of French butter.', alt: 'Golden butter croissant' },
    { category: 'snack', name: 'Avocado Sourdough Toast', price: 8.50, tag: 'Vegan', photo: '1525351484163-7529414344d8',
      desc: 'Smashed avocado, lemon, chilli flakes and seeds on toasted sourdough.', alt: 'Avocado toast on sourdough' },
    { category: 'snack', name: 'Chicken Pesto Panini', price: 9.20, photo: '1481070555726-e2fe8357725c',
      desc: 'Grilled chicken, basil pesto, mozzarella and sun-dried tomato.', alt: 'Toasted panini sandwich' },
    { category: 'snack', name: 'Egg & Cheese Brioche', price: 7.80, photo: '1504754524776-8f4f37790ca0',
      desc: 'Soft scrambled egg and aged cheddar in a toasted brioche bun.', alt: 'Breakfast plate with egg and bread' }
  ];

  const CATEGORY_LABELS = {
    all: 'all items', hot: 'hot coffee', cold: 'cold coffee',
    tea: 'tea and beverages', dessert: 'cakes and desserts', snack: 'snacks'
  };

  const menuGrid = $('#menuGrid');
  const menuCount = $('#menuCount');
  const filterButtons = $$('.filter');

  /** Build the HTML for a single menu card. */
  function menuCardHTML(item, index) {
    const tag = item.tag ? `<span class="card__tag">${item.tag}</span>` : '';
    return `
      <article class="card" style="--n:${index}">
        <div class="card__media">
          <img src="${photo(item.photo)}" alt="${item.alt}" loading="lazy" width="700" height="525">
          <span class="card__price">$${item.price.toFixed(2)}</span>
        </div>
        <div class="card__body">
          <h3>${item.name}</h3>
          <p>${item.desc}</p>
          ${tag}
        </div>
      </article>`;
  }

  /** Show only the items in `category` ('all' shows everything). */
  function renderMenu(category) {
    const items = category === 'all' ? MENU_ITEMS : MENU_ITEMS.filter((i) => i.category === category);
    menuGrid.innerHTML = items.map(menuCardHTML).join('');
    menuCount.textContent = `Showing ${items.length} ${items.length === 1 ? 'item' : 'items'} in ${CATEGORY_LABELS[category]}.`;
  }

  filterButtons.forEach((button) => {
    button.addEventListener('click', () => {
      filterButtons.forEach((b) => {
        const active = b === button;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      renderMenu(button.dataset.filter);
    });
  });

  renderMenu('all');

  /* ---------------------------------------------------------
     7. Gallery lightbox
     --------------------------------------------------------- */
  const lightbox = $('#lightbox');
  const lbImg = $('#lbImg');
  const lbCaption = $('#lbCaption');
  const galleryItems = $$('#galleryGrid .g');
  let lbIndex = 0;

  function showLightbox(index) {
    lbIndex = (index + galleryItems.length) % galleryItems.length;
    const thumb = $('img', galleryItems[lbIndex]);
    // Request a larger version of the same photo for the viewer
    lbImg.src = thumb.src.replace(/w=\d+/, 'w=1600');
    lbImg.alt = thumb.alt;
    lbCaption.textContent = galleryItems[lbIndex].dataset.caption || thumb.alt;
  }

  galleryItems.forEach((item, index) => {
    item.addEventListener('click', () => {
      showLightbox(index);
      lightbox.showModal();
    });
  });

  $('#lbPrev').addEventListener('click', () => showLightbox(lbIndex - 1));
  $('#lbNext').addEventListener('click', () => showLightbox(lbIndex + 1));
  lightbox.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') showLightbox(lbIndex - 1);
    if (e.key === 'ArrowRight') showLightbox(lbIndex + 1);
  });

  /* ---------------------------------------------------------
     8. Offers: highlight today's deals and open the offers dialog
     --------------------------------------------------------- */
  const todayNumber = String(new Date().getDay());
  $$('#dailyOffers .offer').forEach((offer) => {
    if (offer.dataset.days.split(',').includes(todayNumber)) offer.classList.add('is-today');
  });

  const offersDialog = $('#offersDialog');
  $('#viewOffersBtn').addEventListener('click', () => offersDialog.showModal());

  // Any element with data-close shuts its dialog; clicking the dark backdrop does too
  $$('dialog').forEach((dialog) => {
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog || e.target.closest('[data-close]')) dialog.close();
    });
  });

  /* ---------------------------------------------------------
     9. Form validation helpers
     Each form has a `rules` object: field name -> function(value) that returns
     an error message, or '' when the value is valid.
     --------------------------------------------------------- */
  const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  /** Show or clear the error message for one input. */
  function setFieldError(input, message) {
    const wrapper = input.closest('.field');
    const output = $(`#${input.id}-error`);
    wrapper.classList.toggle('has-error', Boolean(message));
    input.setAttribute('aria-invalid', message ? 'true' : 'false');
    if (message) input.setAttribute('aria-describedby', output.id); else input.removeAttribute('aria-describedby');
    output.textContent = message;
  }

  /** Validate a single input against the rules. Returns true when valid. */
  function validateField(input, rules) {
    const rule = rules[input.name];
    const message = rule ? rule(input.value.trim()) : '';
    setFieldError(input, message);
    return !message;
  }

  /** Validate every field and focus the first invalid one. Returns true when all are valid. */
  function validateForm(form, rules) {
    let firstInvalid = null;
    $$('input, select, textarea', form).forEach((input) => {
      if (!validateField(input, rules) && !firstInvalid) firstInvalid = input;
    });
    if (firstInvalid) firstInvalid.focus();
    return !firstInvalid;
  }

  /** Re-check a field when the visitor leaves it, and clear errors as soon as they fix them. */
  function attachLiveValidation(form, rules) {
    $$('input, select, textarea', form).forEach((input) => {
      input.addEventListener('blur', () => { if (input.value !== '' || input.closest('.field').classList.contains('has-error')) validateField(input, rules); });
      input.addEventListener('input', () => { if (input.closest('.field').classList.contains('has-error')) validateField(input, rules); });
    });
  }

  /* ---------------------------------------------------------
     10. Table reservation
     --------------------------------------------------------- */
  const resForm = $('#reservationForm');
  const resDate = $('#resDate');
  const resTime = $('#resTime');
  const confirmPanel = $('#bookingConfirm');

  // Dates before today cannot be chosen; bookings open up to 90 days ahead
  const todayDate = new Date();
  const lastBookable = new Date();
  lastBookable.setDate(todayDate.getDate() + 90);
  resDate.min = toDateInputValue(todayDate);
  resDate.max = toDateInputValue(lastBookable);

  /** Parse "YYYY-MM-DD" as a local date (new Date("2026-01-05") would be read as UTC). */
  function parseLocalDate(value) {
    const [y, m, d] = value.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  const reservationRules = {
    name: (v) => (v.length < 2 ? 'Enter your full name.' : /\d/.test(v) ? 'Names cannot contain numbers.' : ''),

    email: (v) => (!v ? 'Enter your email address.' : !EMAIL_PATTERN.test(v) ? 'Enter a valid email, like name@example.com.' : ''),

    phone: (v) => {
      if (!v) return 'Enter your phone number.';
      if (!/^[+\d\s().-]+$/.test(v)) return 'Use digits only. Spaces, +, - and brackets are fine.';
      const digits = v.replace(/\D/g, '').length;
      return digits < 7 || digits > 15 ? 'Phone numbers need 7 to 15 digits.' : '';
    },

    date: (v) => {
      if (!v) return 'Choose a reservation date.';
      const chosen = parseLocalDate(v);
      const startOfToday = new Date(todayDate.getFullYear(), todayDate.getMonth(), todayDate.getDate());
      if (isNaN(chosen)) return 'Enter a valid date.';
      if (chosen < startOfToday) return 'That date has passed. Choose today or a later date.';
      if (chosen > lastBookable) return 'We take bookings up to 90 days ahead.';
      return '';
    },

    time: (v) => {
      if (!v) return 'Choose a reservation time.';
      const [h, m] = v.split(':').map(Number);
      const minutes = h * 60 + m;
      // Opening hours depend on the chosen day, so the date has to be valid first
      if (!resDate.value || reservationRules.date(resDate.value)) return 'Choose a valid date first.';
      const day = parseLocalDate(resDate.value);
      const hours = HOURS[day.getDay()];
      const lastSeating = hours.close - 60;
      if (minutes < hours.open || minutes > lastSeating) {
        return `On that day we take bookings from ${formatMinutes(hours.open)} to ${formatMinutes(lastSeating)}.`;
      }
      // For a booking today the time must still be at least 30 minutes away
      const now = new Date();
      const isToday = toDateInputValue(day) === toDateInputValue(now);
      if (isToday && minutes < now.getHours() * 60 + now.getMinutes() + 30) {
        return 'Choose a time at least 30 minutes from now.';
      }
      return '';
    },

    guests: (v) => (!v ? 'Select the number of guests.' : ''),
  };

  attachLiveValidation(resForm, reservationRules);
  // Changing the date can make an already-entered time invalid, so re-check it
  resDate.addEventListener('change', () => { if (resTime.value) validateField(resTime, reservationRules); });

  /** Short, readable booking reference, e.g. BB-4K7Q2. Letters I, O, 0 and 1 are skipped. */
  function makeReference() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let ref = 'BB-';
    for (let i = 0; i < 5; i++) ref += chars[Math.floor(Math.random() * chars.length)];
    return ref;
  }

  resForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!validateForm(resForm, reservationRules)) return;

    const data = new FormData(resForm);
    const [h, m] = data.get('time').split(':').map(Number);
    const guests = Number(data.get('guests'));

    // Fill the confirmation panel
    $('#confName').textContent = data.get('name').trim().split(/\s+/)[0];
    $('#confGuests').textContent = `${guests} ${guests === 1 ? 'guest' : 'guests'}`;
    $('#confDate').textContent = parseLocalDate(data.get('date')).toLocaleDateString(undefined, {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
    });
    $('#confTime').textContent = formatMinutes(h * 60 + m);
    $('#confRef').textContent = makeReference();

    resForm.hidden = true;
    confirmPanel.hidden = false;
    confirmPanel.focus();
    scrollToTarget($('#reservation'));
  });

  $('#newBooking').addEventListener('click', () => {
    resForm.reset();
    $$('.field', resForm).forEach((f) => f.classList.remove('has-error'));
    $$('.field__error', resForm).forEach((p) => { p.textContent = ''; });
    confirmPanel.hidden = true;
    resForm.hidden = false;
    $('#resName').focus();
  });

  /* ---------------------------------------------------------
     11. Contact form
     --------------------------------------------------------- */
  const contactForm = $('#contactForm');
  const contactSuccess = $('#contactSuccess');

  const contactRules = {
    name: (v) => (v.length < 2 ? 'Enter your name.' : ''),
    email: (v) => (!v ? 'Enter your email address.' : !EMAIL_PATTERN.test(v) ? 'Enter a valid email, like name@example.com.' : ''),
    message: (v) => (v.length < 10 ? 'Write a message of at least 10 characters.' : ''),
  };

  attachLiveValidation(contactForm, contactRules);

  contactForm.addEventListener('submit', (e) => {
    e.preventDefault();
    contactSuccess.hidden = true;
    if (!validateForm(contactForm, contactRules)) return;

    const firstName = $('#ctName').value.trim().split(/\s+/)[0];
    contactForm.reset();
    contactSuccess.textContent = `Thanks, ${firstName}. Your message is on its way and we'll reply within a day.`;
    contactSuccess.hidden = false;
  });

  /* ---------------------------------------------------------
     12. Back-to-top button & footer year
     --------------------------------------------------------- */
  const toTop = $('#toTop');

  function updateToTop() {
    toTop.classList.toggle('is-visible', window.scrollY > 600);
  }

  toTop.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
  });

  // One throttled scroll handler (runs at most once per animation frame)
  let ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      updateNavBackground();
      updateToTop();
      ticking = false;
    });
  }, { passive: true });
  updateNavBackground();
  updateToTop();

  $('#year').textContent = new Date().getFullYear();
})();
