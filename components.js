function escapeAttr(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderListingCard(data) {
  const title = data.title || data.equipment_name || 'Equipment';
  const category = data.category || data.category_name || (typeof Utils !== 'undefined' ? Utils.getStatusText(data.category_id) : data.category_id) || 'Gadget';
  const price = data.pricePerDay || data.price_per_day || 0;
  const ownerName = data.ownerName || data.owner_name || 'Owner';
  const location = data.location || data.general_location || '';
  const description = data.description || '';
  const rating = data.averageRating || data.average_rating || 0;
  const stars = '*'.repeat(Math.round(rating)) + '-'.repeat(5 - Math.round(rating));
  const initials = ownerName.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase();
  const imageUrl = data.thumbnailUrl || data.images?.[0] || 'https://via.placeholder.com/400x280?text=Listing';

  return `
    <div class="card listing-card" data-title="${escapeAttr(title)}" data-category="${escapeAttr(category)}" data-price="${Number(price).toFixed(2)}" data-location="${escapeAttr(location)}" data-owner="${escapeAttr(ownerName)}" data-image="${escapeAttr(imageUrl)}" data-description="${escapeAttr(description)}">
      <div class="listing-image" style="background-image:url('${imageUrl}')"></div>
      <div class="listing-body">
        <div class="listing-top">
          <span class="chip">${category}</span>
          <span class="badge-price">PHP ${Number(price).toFixed(2)}/day</span>
        </div>
        <h3 class="listing-title">${title}</h3>
        <div class="listing-meta">
          <span class="rating">${stars}</span>
          <span class="rating-count">${data.reviewCount || 0} reviews</span>
        </div>
        <div class="listing-owner">
          <div class="owner-avatar">${initials}</div>
          <span>${ownerName}</span>
          <button class="fav-btn" data-id="${data.id || ''}">♥</button>
        </div>
        <div class="listing-actions">
          <button class="btn-primary" data-action="book" data-id="${data.id || ''}">Book</button>
        </div>
      </div>
    </div>
  `;
}

function ensureListingModal() {
  let modal = document.getElementById('listing-modal');
  if (modal) return modal;

  modal = document.createElement('div');
  modal.id = 'listing-modal';
  modal.className = 'listing-modal';
  modal.innerHTML = `
    <div class="listing-modal-backdrop" data-close-listing-modal></div>
    <div class="listing-modal-panel" role="dialog" aria-modal="true" aria-labelledby="listing-modal-title">
      <button class="listing-modal-close" type="button" data-close-listing-modal aria-label="Close">&times;</button>
      <div class="listing-modal-image" id="listing-modal-image"></div>
      <div class="listing-modal-content">
        <span class="chip" id="listing-modal-category"></span>
        <h3 id="listing-modal-title"></h3>
        <strong id="listing-modal-price"></strong>
        <p id="listing-modal-location"></p>
        <p id="listing-modal-owner"></p>
        <p id="listing-modal-description"></p>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  modal.addEventListener('click', (event) => {
    if (event.target.closest('[data-close-listing-modal]')) {
      modal.classList.remove('show');
    }
  });
  return modal;
}

function openListingModalFromCard(card) {
  const modal = ensureListingModal();
  document.getElementById('listing-modal-image').style.backgroundImage = `url('${card.dataset.image || ''}')`;
  document.getElementById('listing-modal-category').textContent = card.dataset.category || 'Gadget';
  document.getElementById('listing-modal-title').textContent = card.dataset.title || 'Equipment';
  document.getElementById('listing-modal-price').textContent = `PHP ${card.dataset.price || '0.00'} / day`;
  document.getElementById('listing-modal-location').textContent = card.dataset.location ? `Location: ${card.dataset.location}` : '';
  document.getElementById('listing-modal-owner').textContent = card.dataset.owner ? `Owner: ${card.dataset.owner}` : '';
  document.getElementById('listing-modal-description').textContent = card.dataset.description || 'No description provided.';
  modal.classList.add('show');
}

document.addEventListener('click', (event) => {
  const bookButton = event.target.closest('[data-action="book"]');
  if (bookButton) {
    event.preventDefault();
    event.stopPropagation();
    const appInstance = window.app || (typeof app !== 'undefined' ? app : null);
    if (appInstance) {
      appInstance.addToCart(bookButton.dataset.id);
    }
    return;
  }

  const card = event.target.closest('.listing-card');
  if (!card || event.target.closest('button, a')) return;
  openListingModalFromCard(card);
});

function renderSkeletonCard() {
  return `
    <div class="card listing-card">
      <div class="skeleton skeleton-card"></div>
    </div>
  `;
}

function renderBookingRow(data) {
  return `
    <tr>
      <td>${data.listingTitle || 'Listing'}</td>
      <td>${data.startDate || ''} - ${data.endDate || ''}</td>
      <td>PHP ${Number(data.totalAmount || 0).toFixed(2)}</td>
      <td><span class="chip">${typeof Utils !== 'undefined' ? Utils.getStatusText(data.status || 'pending') : (data.status || 'pending')}</span></td>
      <td><button class="btn-secondary" data-action="pdf" data-id="${data.id || ''}">Download PDF</button></td>
    </tr>
  `;
}

function renderReviewCard(data) {
  const rating = data.rating || 0;
  const stars = '*'.repeat(Math.round(rating)) + '-'.repeat(5 - Math.round(rating));
  return `
    <div class="card review-card">
      <div class="review-header">
        <strong>${data.renterName || 'User'}</strong>
        <span class="rating">${stars}</span>
      </div>
      <p>${data.comment || ''}</p>
    </div>
  `;
}

function renderMessageBubble(data, currentUserId) {
  const isSelf = data.senderId === currentUserId;
  return `
    <div class="message-bubble ${isSelf ? 'self' : 'other'}">
      <p>${data.text || ''}</p>
      <span class="message-time">${data.timestamp || ''}</span>
    </div>
  `;
}
