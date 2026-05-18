/**
 * Utility Functions
 * Common helper functions for the application
 */

class Utils {
  /**
   * Format currency
   */
  static formatCurrency(amount, currency = 'PHP') {
    return `${currency} ${parseFloat(amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  /**
   * Format date
   */
  static formatDate(dateString) {
    if (!dateString) return '';
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }

  /**
   * Format datetime
   */
  static formatDateTime(dateString) {
    if (!dateString) return '';
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { 
      month: 'short', 
      day: 'numeric', 
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  /**
   * Calculate duration in days
   */
  static calculateDuration(startDate, endDate) {
    const start = new Date(startDate);
    const end = new Date(endDate);
    const diffTime = Math.abs(end - start);
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays + 1; // +1 to include both start and end dates
  }

  /**
   * Calculate rental fee
   */
  static calculateRentalFee(pricePerDay, duration) {
    return pricePerDay * duration;
  }

  /**
   * Calculate platform fee
   */
  static calculatePlatformFee(rentalFee) {
    const commission = (rentalFee * APP_CONFIG.fees.platformCommission) / 100;
    const processingFee = APP_CONFIG.fees.platformFee + 
      (rentalFee * APP_CONFIG.fees.paymentProcessingFee) / 100;
    return commission + processingFee;
  }

  /**
   * Calculate total amount
   */
  static calculateTotalAmount(
    pricePerDay, 
    duration, 
    securityDeposit, 
    deliveryFee = 0, 
    cleaningFee = 0, 
    discount = 0
  ) {
    const rentalFee = this.calculateRentalFee(pricePerDay, duration);
    const platformFee = this.calculatePlatformFee(rentalFee);
    const total = rentalFee + platformFee + securityDeposit + deliveryFee + cleaningFee - discount;
    return Math.max(0, total);
  }

  /**
   * Sanitize string input
   */
  static sanitize(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  /**
   * Validate email
   */
  static isValidEmail(email) {
    const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return re.test(email);
  }

  /**
   * Validate phone
   */
  static isValidPhone(phone) {
    const digits = phone.replace(/\D/g, '');
    return digits.length >= 10;
  }

  /**
   * Get status badge color
   */
  static getStatusBadgeColor(status) {
    const colors = {
      'active': 'success',
      'inactive': 'secondary',
      'suspended': 'danger',
      'verified': 'success',
      'not_submitted': 'warning',
      'pending_review': 'info',
      'pending_owner_approval': 'info',
      'pending_approval': 'info',
      'awaiting_payment': 'warning',
      'rejected_by_owner': 'danger',
      'active_rental': 'info',
      'deposit_paid': 'warning',
      'held': 'warning',
      'returned': 'success',
      'deducted': 'warning',
      'approved': 'success',
      'rejected': 'danger',
      'completed': 'success',
      'cancelled': 'danger',
      'overdue': 'danger',
      'disputed': 'warning',
      'paid': 'success',
      'unpaid': 'danger'
    };
    return colors[status] || 'secondary';
  }

  /**
   * Get status display text
   */
  static getStatusText(status) {
    const texts = {
      'active': 'Active',
      'inactive': 'Inactive',
      'suspended': 'Suspended',
      'verified': 'Verified',
      'not_submitted': 'Not Submitted',
      'pending_review': 'Pending Review',
      'pending_owner_approval': 'Pending Owner Approval',
      'pending_approval': 'Pending Approval',
      'awaiting_payment': 'Awaiting Payment',
      'rejected_by_owner': 'Rejected by Owner',
      'active_rental': 'Active Rental',
      'deposit_paid': 'Deposit Paid',
      'like_new': 'Like New',
      'new': 'New',
      'good': 'Good',
      'fair': 'Fair',
      'held': 'Held',
      'returned': 'Returned',
      'deducted': 'Deducted',
      'approved': 'Approved',
      'rejected': 'Rejected',
      'completed': 'Completed',
      'cancelled': 'Cancelled',
      'overdue': 'Overdue',
      'disputed': 'Disputed',
      'paid': 'Paid',
      'unpaid': 'Unpaid'
    };
    if (texts[status]) return texts[status];
    return `${status || ''}`
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (char) => char.toUpperCase());
  }

  /**
   * Show toast notification
   */
  static showToast(message, type = 'info', duration = 3000) {
    if (typeof showToast === 'function') {
      showToast(message, type);
      return;
    }

    const toastContainer = document.getElementById('toast-container') || this.createToastContainer();
    const toast = document.createElement('div');
    toast.className = `alert alert-${type} alert-dismissible fade show`;
    toast.innerHTML = `
      ${message}
      <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
    `;

    toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.remove();
    }, duration);
  }

  /**
   * Create toast container if not exists
   */
  static createToastContainer() {
    const container = document.createElement('div');
    container.id = 'toast-container';
    container.style.cssText = 'position: fixed; top: 20px; right: 20px; z-index: 9999; width: 300px;';
    document.body.appendChild(container);
    return container;
  }

  /**
   * Debounce helper
   */
  static debounce(fn, delay = 300) {
    let timeoutId;
    return (...args) => {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => fn.apply(null, args), delay);
    };
  }

  /**
   * Show modal
   */
  static showModal(title, body, actions = []) {
    const modal = document.createElement('div');
    modal.className = 'modal fade';
    modal.tabIndex = -1;
    modal.innerHTML = `
      <div class="modal-dialog">
        <div class="modal-content">
          <div class="modal-header">
            <h5 class="modal-title">${this.sanitize(title)}</h5>
            <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
          </div>
          <div class="modal-body">
            ${body}
          </div>
          <div class="modal-footer">
            ${actions.map(action => `
              <button type="button" class="btn btn-${action.type || 'secondary'}" 
                id="${action.id}">
                ${this.sanitize(action.label)}
              </button>
            `).join('')}
            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Close</button>
          </div>
        </div>
      </div>
    `;
    
    document.body.appendChild(modal);
    const bsModal = new bootstrap.Modal(modal);
    
    // Attach event listeners
    actions.forEach(action => {
      const btn = document.getElementById(action.id);
      if (btn && action.callback) {
        btn.addEventListener('click', () => {
          action.callback();
          bsModal.hide();
        });
      }
    });
    
    // Clean up on hide
    modal.addEventListener('hidden.bs.modal', () => {
      modal.remove();
    });
    
    bsModal.show();
  }

  /**
   * Show loading spinner
   */
  static showLoading(message = 'Loading...') {
    const loader = document.createElement('div');
    loader.id = 'app-loader';
    loader.innerHTML = `
      <div style="display: flex; justify-content: center; align-items: center; height: 100vh;">
        <div class="text-center">
          <div class="spinner-border text-primary mb-3" role="status">
            <span class="visually-hidden">Loading...</span>
          </div>
          <p class="text-muted">${this.sanitize(message)}</p>
        </div>
      </div>
    `;
    document.body.appendChild(loader);
  }

  /**
   * Hide loading spinner
   */
  static hideLoading() {
    const loader = document.getElementById('app-loader');
    if (loader) {
      loader.remove();
    }
  }

  /**
   * Validate form
   */
  static validateForm(formId) {
    const form = document.getElementById(formId);
    if (!form) return false;
    return form.checkValidity();
  }

  /**
   * Get form data as object
   */
  static getFormData(formId) {
    const form = document.getElementById(formId);
    if (!form) return {};
    
    const formData = new FormData(form);
    const data = {};
    
    for (let [key, value] of formData.entries()) {
      if (data[key]) {
        // Handle multiple values
        if (Array.isArray(data[key])) {
          data[key].push(value);
        } else {
          data[key] = [data[key], value];
        }
      } else {
        data[key] = value;
      }
    }
    
    return data;
  }

  /**
   * Redirect to page
   */
  static redirect(path) {
    window.location.href = path;
  }

  /**
   * Get URL parameter
   */
  static getURLParameter(name) {
    const params = new URLSearchParams(window.location.search);
    return params.get(name);
  }

  /**
   * Build query string
   */
  static buildQueryString(params) {
    const qs = new URLSearchParams(params);
    return qs.toString();
  }

  /**
   * Generate unique ID
   */
  static generateId() {
    return 'id_' + Math.random().toString(36).substr(2, 9);
  }

  /**
   * Truncate text
   */
  static truncate(text, length = 100) {
    if (!text) return '';
    return text.length > length ? text.substring(0, length) + '...' : text;
  }

  /**
   * Get initials from name
   */
  static getInitials(name) {
    if (!name) return 'U';
    return name.split(' ').map(n => n.charAt(0)).join('').toUpperCase().substring(0, 2);
  }

  /**
   * Debounce function
   */
  static debounce(func, wait = 300) {
    let timeout;
    return function executedFunction(...args) {
      const later = () => {
        clearTimeout(timeout);
        func(...args);
      };
      clearTimeout(timeout);
      timeout = setTimeout(later, wait);
    };
  }

  /**
   * Check if user is authenticated
   */
  static isAuthenticated() {
    return !!localStorage.getItem('userSession');
  }

  /**
   * Get current user from session
   */
  static getCurrentUser() {
    const session = localStorage.getItem('userSession');
    if (session) {
      try {
        return JSON.parse(session);
      } catch (e) {
        return null;
      }
    }
    return null;
  }

  /**
   * Check user role
   */
  static hasRole(role) {
    const user = this.getCurrentUser();
    return user && user.role === role;
  }

  /**
   * Check account type
   */
  static hasAccountType(type) {
    const user = this.getCurrentUser();
    return user && user.account_type === type;
  }

  /**
   * Is user verified
   */
  static isVerified() {
    const user = this.getCurrentUser();
    return user && user.verification_status === APP_CONFIG.status.ACTIVE;
  }

  /**
   * Logout
   */
  static async logout() {
    await firebaseService.logoutUser();
    this.redirect('/static/index.html');
  }
}

// Export for use
if (typeof module !== 'undefined' && module.exports) {
  module.exports = Utils;
}
