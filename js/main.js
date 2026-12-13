// main.js - handles all the interactivity for Student Marketplace
// I used one JS file for everything to keep it simple

const API = 'http://localhost:5001/api'; // backend URL

// --- helper functions to save/get login info from browser storage ---
const getToken   = () => localStorage.getItem('sm_token');           // get saved JWT token
const getUser    = () => JSON.parse(localStorage.getItem('sm_user') || 'null'); // get saved user object
const isLoggedIn = () => !!getToken();                               // true if token exists

function saveSession(token, user) {
  localStorage.setItem('sm_token', token);          // save token so user stays logged in
  localStorage.setItem('sm_user', JSON.stringify(user)); // save user info (name, email, id)
}

function clearSession() {
  localStorage.removeItem('sm_token'); // delete token on logout
  localStorage.removeItem('sm_user');  // delete user info on logout
}

// --- sends requests to the backend API ---
async function apiFetch(path, options = {}) {
  const headers = {};
  if (getToken()) headers['Authorization'] = `Bearer ${getToken()}`; // attach token if logged in
  if (!(options.body instanceof FormData)) headers['Content-Type'] = 'application/json'; // don't set for file uploads

  const res  = await fetch(API + path, { ...options, headers }); // make the request
  const data = await res.json().catch(() => ({}));                // parse JSON response
  if (!res.ok) throw new Error(data.errors?.[0]?.msg || data.message || 'Something went wrong'); // throw if error
  return data;
}

// --- shows a small popup message at the bottom of the screen ---
function showToast(msg, type = 'success') {
  document.querySelector('.toast')?.remove(); // remove any existing toast first
  const t = document.createElement('div');    // create a new div
  t.className = `toast ${type}`;              // add success or error class
  t.innerHTML = `<span>${type === 'success' ? '✓' : '✕'}</span> ${msg}`; // tick or cross icon
  document.body.appendChild(t);              // add to page
  requestAnimationFrame(() => requestAnimationFrame(() => t.classList.add('show'))); // animate in
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 400); }, 3000); // remove after 3s
}

// --- navbar: open/close mobile menu when hamburger is clicked ---
const toggle   = document.querySelector('.navbar__toggle'); // hamburger button
const navLinks = document.querySelector('.navbar__links');  // the links container
toggle?.addEventListener('click', () => navLinks.classList.toggle('open')); // toggle open class

// close the menu when any nav link is tapped (important on mobile)
document.querySelectorAll('.navbar__links a').forEach(a => {
  a.addEventListener('click', () => navLinks.classList.remove('open'));
});

// highlight the current page link in the navbar
const rawPage = location.pathname.split('/').pop() || 'index.html'; // get current filename
const page = rawPage.endsWith('.html') ? rawPage : rawPage + '.html'; // normalize for serve (no .html in URL)
document.querySelectorAll('.navbar__links a').forEach(a => {
  if (a.getAttribute('href') === page) a.classList.add('active'); // add active class to matching link
});

// swap "Login" button to "Logout" if user is already logged in
const loginLink = document.querySelector('.navbar__links a.btn-nav');
if (loginLink && isLoggedIn()) {
  loginLink.textContent = 'Logout'; // change text
  loginLink.href = '#';
  loginLink.addEventListener('click', e => {
    e.preventDefault();
    clearSession();           // wipe saved login data
    location.href = 'index.html'; // go back to homepage
  });
}

// --- homepage: load all items from the API and render them as cards ---
const itemsGrid = document.getElementById('items-grid');
if (itemsGrid) {
  apiFetch('/items').then(data => {
    const items = data.items || [];

    if (items.length === 0) { // no items in the database yet
      itemsGrid.innerHTML = `
        <div class="empty-state">
          <div class="empty-state__icon">📭</div>
          <h3 class="empty-state__title">No items listed yet</h3>
          <p class="empty-state__text">Be the first to add a listing!</p>
          <a href="add-item.html" class="btn btn-primary">+ Add Item</a>
        </div>`;
      return;
    }

    // build a card for each item and inject into the grid
    itemsGrid.innerHTML = items.map(item => `
      <article class="card" data-category="${item.category}">
        <div class="card__image-wrap">
          <img class="card__image"
            src="${item.image_url || `https://picsum.photos/seed/${item.id}/400/300`}"
            alt="${item.title}" />
        </div>
        <div class="card__body">
          <span class="card__category">${item.category}</span>
          <h3 class="card__title">${item.title}</h3>
          <p class="card__desc">${item.description}</p>
          <div class="card__footer">
            <span class="card__price ${item.price == 0 ? 'free' : ''}">
              ${item.price == 0 ? 'Free' : '$' + parseFloat(item.price).toFixed(2)}
            </span>
            <a href="item-detail.html?id=${item.id}" class="btn btn-primary btn-sm">View</a>
          </div>
        </div>
      </article>`).join('');

  }).catch(() => showToast('Could not load items.', 'error'));
}

// --- search bar on homepage: filter cards by typing ---
document.querySelector('.search-bar')?.addEventListener('submit', e => {
  e.preventDefault(); // stop page from refreshing
  const q = e.target.querySelector('input').value.trim().toLowerCase(); // get search text
  let found = 0;
  document.querySelectorAll('.card').forEach(card => {
    const match = !q || card.textContent.toLowerCase().includes(q); // check if card text matches
    card.style.display = match ? '' : 'none'; // show or hide card
    if (match) found++;
  });
  showToast(q ? `${found} result(s) for "${q}"` : 'Showing all items'); // feedback message
});

// --- category filter pills: show only cards matching the selected category ---
document.querySelectorAll('.pill').forEach(pill => {
  pill.addEventListener('click', () => {
    document.querySelectorAll('.pill').forEach(p => p.classList.remove('active')); // deselect all pills
    pill.classList.add('active'); // highlight clicked pill
    const cat = pill.dataset.category; // get category value from data attribute
    document.querySelectorAll('.card[data-category]').forEach(card => {
      card.style.display = (cat === 'all' || card.dataset.category === cat) ? '' : 'none'; // filter
    });
  });
});

// --- login form: send email + password to backend ---
const loginForm = document.getElementById('login-form');
if (loginForm) {
  loginForm.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = loginForm.querySelector('button[type="submit"]');
    btn.disabled = true; btn.textContent = 'Signing in…'; // disable button while waiting
    try {
      const data = await apiFetch('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email:    loginForm.email.value.trim(),    // get email from input
          password: loginForm.password.value,        // get password from input
        }),
      });
      saveSession(data.token, data.user); // save token and user info
      showToast('Logged in!');
      setTimeout(() => location.href = 'profile.html', 1000); // redirect to profile
    } catch (err) {
      showToast(err.message, 'error'); // show error message
      btn.disabled = false; btn.textContent = 'Sign In'; // re-enable button
    }
  });
}

// --- register form: create a new account ---
const registerForm = document.getElementById('register-form');
if (registerForm) {
  registerForm.addEventListener('submit', async e => {
    e.preventDefault();
    if (registerForm.password.value !== registerForm.confirm.value) {
      return showToast('Passwords do not match.', 'error'); // basic validation
    }
    const btn = registerForm.querySelector('button[type="submit"]');
    btn.disabled = true; btn.textContent = 'Creating…';
    try {
      await apiFetch('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name:     registerForm.name.value.trim(),
          email:    registerForm.email.value.trim(),
          password: registerForm.password.value,
        }),
      });
      showToast('Account created! Please log in.');
      setTimeout(() => location.href = 'login.html', 1000); // go to login page
    } catch (err) {
      showToast(err.message, 'error');
      btn.disabled = false; btn.textContent = 'Create Account';
    }
  });
}

// --- add item form: post a new listing to the backend ---
const addItemForm = document.getElementById('add-item-form');
if (addItemForm) {
  if (!isLoggedIn()) { // redirect if not logged in
    showToast('Please log in first.', 'error');
    setTimeout(() => location.href = 'login.html', 1000);
  }
  addItemForm.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = addItemForm.querySelector('button[type="submit"]');
    btn.disabled = true; btn.textContent = 'Publishing…';
    try {
      await apiFetch('/items', { method: 'POST', body: new FormData(addItemForm) }); // FormData handles file upload
      showToast('Item listed!');
      setTimeout(() => location.href = 'profile.html', 1000);
    } catch (err) {
      showToast(err.message, 'error');
      btn.disabled = false; btn.textContent = '🚀 Publish Listing';
    }
  });

  // show a preview of the selected image before uploading
  document.getElementById('item-image')?.addEventListener('change', function () {
    const preview = document.getElementById('image-preview');
    if (!this.files[0] || !preview) return;
    const reader = new FileReader(); // FileReader reads the file locally
    reader.onload = ev => {
      preview.style.display = 'block';           // show the preview box
      preview.querySelector('img').src = ev.target.result; // set image src to file data
    };
    reader.readAsDataURL(this.files[0]); // convert file to base64 URL
  });
}

// --- profile page: load and display the logged-in user's info and listings ---
if (page === 'profile.html') {
  if (!isLoggedIn()) {
    location.href = 'login.html'; // send to login if not logged in
  } else {
    const user = getUser(); // get user from localStorage

    // show initials in the avatar circle (e.g. "John Smith" -> "JS")
    const initials = user.name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
    document.getElementById('avatar-initials').textContent = initials;
    document.getElementById('profile-name').textContent    = user.name;  // show name
    document.getElementById('profile-email').textContent   = user.email; // show email

    // fetch this user's listings from the API
    apiFetch(`/users/${user.id}`).then(data => {
      const listings = data.items || []; // array of items this user posted
      document.getElementById('stat-listings').textContent = listings.length; // update count

      const grid = document.getElementById('my-listings'); // the grid container

      if (listings.length === 0) { // show empty state if no listings
        grid.innerHTML = `
          <div class="empty-state">
            <div class="empty-state__icon">📭</div>
            <h3 class="empty-state__title">No listings yet</h3>
            <p class="empty-state__text">Add your first item to get started.</p>
            <a href="add-item.html" class="btn btn-primary">+ Add Item</a>
          </div>`;
        return;
      }

      // build a card for each listing and inject into the grid
      grid.innerHTML = listings.map(item => `
        <article class="card" data-category="${item.category}">
          <div class="card__image-wrap">
            <img class="card__image"
              src="${item.image_url || `https://picsum.photos/seed/${item.id}/400/300`}"
              alt="${item.title}" />
            ${item.is_sold ? '<span class="card__badge">Sold</span>' : ''}
          </div>
          <div class="card__body">
            <span class="card__category">${item.category}</span>
            <h3 class="card__title">${item.title}</h3>
            <div class="card__footer">
              <span class="card__price ${item.price == 0 ? 'free' : ''}">
                ${item.price == 0 ? 'Free' : '$' + parseFloat(item.price).toFixed(2)}
              </span>
              <button class="btn btn-sm" style="background:#fee2e2;color:#dc2626;border:none;"
                onclick="deleteItem(${item.id}, this)">Delete</button>
            </div>
          </div>
        </article>`).join(''); // join array into one HTML string
    }).catch(() => showToast('Could not load listings.', 'error'));
  }
}

// --- delete a listing (called from the delete button on each card) ---
async function deleteItem(id, btn) {
  if (!confirm('Delete this listing?')) return; // ask user to confirm
  try {
    await apiFetch(`/items/${id}`, { method: 'DELETE' }); // send delete request
    btn.closest('.card').remove(); // remove the card from the page
    showToast('Listing deleted.');
    const count = document.getElementById('stat-listings');
    if (count) count.textContent = parseInt(count.textContent) - 1; // update count
  } catch (err) {
    showToast(err.message, 'error');
  }
}
