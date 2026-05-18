/**
 * Main Application Script
 * Equipment Renting - Static Version
 */

class EquipmentRentalApp {
  constructor() {
    this.firebaseService = firebaseService;
    this.currentUser = null;
    this.initialized = false;
  }

  async init() {
    try {
      if (!this.firebaseService.initialized) {
        const initResult = await this.firebaseService.init();
        if (!initResult) {
          showToast('Failed to initialize Firebase', 'error');
          return false;
        }
      }

      await this.firebaseService.waitForAuthReady();
      const authUser = this.firebaseService.currentUser || this.firebaseService.auth?.currentUser;
      if (authUser) {
        await (this.firebaseService.profileLoadPromise || this.firebaseService.loadUserProfile(authUser.uid));
      }

      this.currentUser = this.firebaseService.getCurrentUserSession();
      if (!this.currentUser && authUser) {
        this.currentUser = {
          uid: authUser.uid,
          email: authUser.email,
          full_name: authUser.displayName || authUser.email,
          role: 'user',
          account_type: 'renter',
          sessionTime: Date.now()
        };
        localStorage.setItem('userSession', JSON.stringify(this.currentUser));
      }
      AppState.setState('user', this.currentUser);

      this.applyTheme(AppState.getState('theme') || 'light');
      this.renderNavigation();
      this.renderFooter();
      this.setupSessionTimeout();

      this.initialized = true;
      return true;
    } catch (error) {
      showToast('App initialization error', 'error');
      return false;
    }
  }

  applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    AppState.setState('theme', theme);
    localStorage.setItem('theme', theme);
  }

  toggleTheme() {
    const current = AppState.getState('theme') || 'light';
    const next = current === 'light' ? 'dark' : 'light';
    this.applyTheme(next);
  }

  renderNavigation() {
    const header = document.getElementById('header');
    if (!header) return;

    const base = this.getBaseUrl();
    const user = this.currentUser;
    const role = user?.role || 'renter';

    const authLinks = user
      ? `
        <button class="notification-btn" id="notif-btn" aria-label="Notifications">
          <i class="fas fa-bell"></i>
          <span class="notification-badge" id="notif-count" style="display:none;">0</span>
        </button>
        <button class="theme-toggle js-theme-toggle" type="button" aria-label="Toggle theme">
          <i class="fas fa-moon"></i>
        </button>
        <div class="dropdown account-menu">
          <button class="account-toggle dropdown-toggle" type="button" aria-expanded="false">
            <span class="account-avatar">${this.getUserInitials(user)}</span>
            <span class="account-name">${user.full_name || user.email || 'Account'}</span>
            <i class="fas fa-chevron-down"></i>
          </button>
          <ul class="dropdown-menu">
            <li><a class="dropdown-item logout-link" href="#"><i class="fas fa-sign-out-alt"></i>Logout</a></li>
          </ul>
        </div>
      `
      : `
        <button class="theme-toggle js-theme-toggle" type="button" aria-label="Toggle theme">
          <i class="fas fa-moon"></i>
        </button>
        <a class="btn-secondary" href="${base}login.html">Login</a>
        <a class="btn-primary" href="${base}register.html">Register</a>
      `;

    const links = user
      ? `
        <li><a href="${base}index.html">Home</a></li>
        <li><a href="${base}browse.html">Browse</a></li>
        <li><a href="${base}dashboard.html">Dashboard</a></li>
        <li><a href="${base}messages.html">Messages</a></li>
      `
      : `
        <li><a href="${base}index.html">Home</a></li>
        <li><a href="${base}browse.html">Browse</a></li>
      `;

    header.innerHTML = `
      <nav class="navbar">
        <a href="${base}index.html" class="navbar-brand">
          <img class="brand-logo" src="${base}logo.png" alt="Equipment Renting logo">
          <span>Equipment Renting</span>
        </a>
        <ul class="navbar-links">
          ${links}
        </ul>
        <div class="navbar-actions">
          ${authLinks}
        </div>
      </nav>
    `;

    this.bindNavEvents();
    this.updateNotificationBadge();
  }

  getUserInitials(user) {
    const name = user?.full_name || user?.email || 'Account';
    return name
      .split(/[\s@.]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join('');
  }

  bindNavEvents() {
    document.querySelectorAll('.js-theme-toggle').forEach((themeToggle) => {
      themeToggle.addEventListener('click', () => this.toggleTheme());
    });

    document.querySelectorAll('.logout-link').forEach((logoutLink) => {
      logoutLink.addEventListener('click', (e) => {
        e.preventDefault();
        this.logout();
      });
    });

    const notificationButton = document.getElementById('notif-btn');
    if (notificationButton) {
      notificationButton.addEventListener('click', () => {
        window.location.href = `${this.getBaseUrl()}dashboard.html?tab=messages`;
      });
    }

    document.querySelectorAll('.dropdown-toggle').forEach((dropdownToggle) => {
      dropdownToggle.addEventListener('click', (e) => {
        e.preventDefault();
        const menu = dropdownToggle.nextElementSibling;
        if (!menu) return;

        const isOpen = menu.classList.toggle('show');
        dropdownToggle.setAttribute('aria-expanded', String(isOpen));

        document.querySelectorAll('.dropdown-menu').forEach((otherMenu) => {
          if (otherMenu !== menu) otherMenu.classList.remove('show');
        });
      });
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.dropdown')) {
        document.querySelectorAll('.dropdown-menu').forEach((menu) => menu.classList.remove('show'));
        document.querySelectorAll('.dropdown-toggle').forEach((toggle) => {
          toggle.setAttribute('aria-expanded', 'false');
        });
      }
    });

  }

  async updateNotificationBadge() {
    const badge = document.getElementById('notif-count');
    if (!badge || !this.currentUser) return;

    const result = await this.firebaseService.getUserNotifications(this.currentUser.uid, 20);
    if (!result.success) return;

    const unreadCount = result.notifications.filter((notification) => !notification.is_read).length;
    badge.textContent = unreadCount;
    badge.style.display = unreadCount > 0 ? 'inline-flex' : 'none';
  }

  /**
   * Render footer
   */
  renderFooter() {
    const footer = document.getElementById('footer');
    if (!footer) return;

    const base = this.getBaseUrl();
    const year = new Date().getFullYear();
    const footerHTML = `
      <div class="footer-content container">
        <div class="footer-brand">
          <a href="${base}index.html" class="footer-logo">
            <img class="brand-logo" src="${base}logo.png" alt="Equipment Renting logo">
            <span>Equipment Renting</span>
          </a>
          <span>Rent smarter. List faster.</span>
        </div>

        <nav class="footer-social" aria-label="Social links">
          <a href="https://www.facebook.com/" target="_blank" rel="noopener" aria-label="Facebook"><i class="fab fa-facebook-f"></i></a>
          <a href="https://www.instagram.com/" target="_blank" rel="noopener" aria-label="Instagram"><i class="fab fa-instagram"></i></a>
          <a href="https://x.com/" target="_blank" rel="noopener" aria-label="X"><i class="fab fa-x-twitter"></i></a>
          <a href="mailto:support@equipmentrenting.com" aria-label="Email support"><i class="fas fa-envelope"></i></a>
        </nav>

        <p>&copy; ${year} Equipment Renting</p>
      </div>
    `;

    footer.innerHTML = footerHTML;
  }

  /**
   * Get base URL
   */
  getBaseUrl() {
    return './';
  }

  /**
   * Setup session timeout
   */
  setupSessionTimeout() {
    let timeoutId;
    
    const resetTimeout = () => {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        if (this.currentUser) {
          Utils.showToast('Session expired. Please login again.', 'warning');
          this.logout();
        }
      }, APP_CONFIG.sessionTimeout);
    };

    // Reset timeout on user activity
    ['mousedown', 'keydown', 'scroll', 'touchstart', 'click'].forEach(event => {
      document.addEventListener(event, resetTimeout);
    });

    resetTimeout();
  }

  /**
   * Logout user
   */
  async logout() {
    const result = await this.firebaseService.logoutUser();
    if (result.success) {
      AppState.setState('user', null);
      showToast('Logged out successfully', 'info');
      setTimeout(() => {
        window.location.href = `${this.getBaseUrl()}index.html`;
      }, 1000);
    }
  }

  /**
   * Check if user is authenticated
   */
  isAuthenticated() {
    return !!this.currentUser;
  }

  /**
   * Get current user
   */
  getCurrentUser() {
    return this.currentUser;
  }

  /**
   * Check if user has specific role
   */
  hasRole(role) {
    return this.currentUser && this.currentUser.role === role;
  }

  /**
   * Check if user has specific account type
   */
  hasAccountType(type) {
    return this.currentUser && this.currentUser.account_type === type;
  }

  /**
   * Require authentication
   */
  requireAuth(redirectPath = null) {
    if (!this.isAuthenticated()) {
      Utils.showToast('Please login to continue', 'warning');
      setTimeout(() => {
        Utils.redirect(redirectPath || `${this.getBaseUrl()}login.html`);
      }, 1500);
      return false;
    }
    return true;
  }

  /**
   * Require role
   */
  requireRole(role, redirectPath = null) {
    if (!this.hasRole(role)) {
      Utils.showToast('Access denied', 'danger');
      setTimeout(() => {
        Utils.redirect(redirectPath || `${this.getBaseUrl()}dashboard.html`);
      }, 1500);
      return false;
    }
    return true;
  }

  /**
   * Require account type
   */
  requireAccountType(type, redirectPath = null) {
    if (!this.hasAccountType(type)) {
      Utils.showToast('You need the appropriate account type to access this', 'warning');
      setTimeout(() => {
        Utils.redirect(redirectPath || `${this.getBaseUrl()}dashboard.html`);
      }, 1500);
      return false;
    }
    return true;
  }

  /**
   * Load featured listings for homepage
   */
  async loadFeaturedListings() {
    try {
      const result = await this.firebaseService.getListings({
        status: APP_CONFIG.listingStatus.ACTIVE,
        limit: 6,
        sortBy: 'rented'
      });

      if (result.success && result.listings.length > 0) {
        const container = document.getElementById('featured-listings');
        if (container) {
          container.innerHTML = result.listings.map(listing => this.createListingCard(listing)).join('');
        }
      }
    } catch (error) {
      console.error('Load featured listings error:', error);
    }
  }

  /**
   * Create listing card HTML
   */
  createListingCard(listing) {
    if (typeof renderListingCard === 'function') {
      return renderListingCard(listing);
    }
    return '';
  }

  /**
   * Get star rating HTML
   */
  getStarRating(rating) {
    let stars = '';
    const fullStars = Math.floor(rating);
    const hasHalfStar = rating % 1 >= 0.5;

    for (let i = 0; i < 5; i++) {
      if (i < fullStars) {
        stars += '<i class="fas fa-star"></i>';
      } else if (i === fullStars && hasHalfStar) {
        stars += '<i class="fas fa-star-half-alt"></i>';
      } else {
        stars += '<i class="far fa-star"></i>';
      }
    }

    return stars;
  }

  /**
   * Add to cart (placeholder)
   */
  addToCart(listingId) {
    if (this.requireAuth()) {
      if (this.currentUser?.role === 'admin') {
        Utils.showToast('Admins cannot rent equipment.', 'warning');
        return;
      }
      Utils.redirect(`${this.getBaseUrl()}listing-detail.html?id=${encodeURIComponent(listingId)}`);
    }
  }
}

// Create global app instance
const app = new EquipmentRentalApp();
window.app = app;

// Initialize app on load
window.addEventListener('load', async () => {
  await app.init();
});

// Export for module usage
if (typeof module !== 'undefined' && module.exports) {
  module.exports = EquipmentRentalApp;
}
