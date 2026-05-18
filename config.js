/**
 * Configuration File
 * Equipment Renting - Static Version
 * 
 * Add your Firebase and Cloudinary credentials here
 */

// ===== FIREBASE CONFIGURATION =====
// Replace with your Firebase config from Firebase Console
const FIREBASE_CONFIG = {
  apiKey: "AIzaSyBUIO1heJOVhGak9g82BiaiHtERdzFYDCg",
  authDomain: "equiprent-be0a1.firebaseapp.com",
  databaseURL: "https://equiprent-be0a1-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "equiprent-be0a1",
  storageBucket: "equiprent-be0a1.firebasestorage.app",
  messagingSenderId: "216540182350",
  appId: "1:216540182350:web:929a6a8d95af11e81d501f"
};

// ===== CLOUDINARY CONFIGURATION =====
// Replace with your Cloudinary credentials
const CLOUDINARY_CONFIG = {
  cloudName: "depbx8tkc",
  uploadPreset: "vo0z68ka" // Create this in Cloudinary settings
};

// ===== APP CONFIGURATION =====
const APP_CONFIG = {
  appName: 'Equipment Renting',
  version: '1.0.0',
  baseUrl: window.location.origin,
  sessionTimeout: 1800000, // 30 minutes in milliseconds
  
  // Firebase Collection Names
  collections: {
    users: 'users',
    listings: 'equipment_listings',
    bookings: 'bookings',
    reviews: 'reviews',
    disputes: 'disputes',
    payments: 'payments',
    notifications: 'notifications',
    withdrawals: 'withdrawals',
    categories: 'categories',
    brands: 'brands'
  },

  // Status Constants
  status: {
    ACTIVE: 'active',
    INACTIVE: 'inactive',
    SUSPENDED: 'suspended',
    DELETED: 'deleted'
  },

  // User Roles
  roles: {
    USER: 'user',
    ADMIN: 'admin',
    STAFF: 'staff'
  },

  // Account Types
  accountTypes: {
    RENTER: 'renter',
    OWNER: 'owner'
  },

  // Listing Status
  listingStatus: {
    DRAFT: 'draft',
    PENDING: 'pending_approval',
    ACTIVE: 'active',
    PAUSED: 'paused',
    RENTED: 'rented',
    MAINTENANCE: 'under_maintenance',
    REMOVED: 'removed',
    REJECTED: 'rejected'
  },

  // Booking Status
  bookingStatus: {
    PENDING: 'pending_owner_approval',
    REJECTED: 'rejected_by_owner',
    AWAITING_PAYMENT: 'awaiting_payment',
    APPROVED: 'approved',
    ACTIVE: 'active_rental',
    COMPLETED: 'completed',
    CANCELLED: 'cancelled',
    DISPUTED: 'disputed',
    OVERDUE: 'overdue'
  },

  // Payment Status
  paymentStatus: {
    UNPAID: 'unpaid',
    PAID: 'paid',
    HELD: 'held',
    REFUNDED: 'refunded'
  },

  // Fees
  fees: {
    platformCommission: 15.00, // 15%
    platformFee: 0.00,
    paymentProcessingFee: 2.50, // 2.5%
    withdrawalFeePercent: 5.00, // admin/platform fee from owner withdrawals
    minimumWithdrawalFee: 50.00,
    defaultSecurityDeposit: 1000.00,
    defaultLateFeePerDay: 500.00,
    defaultLateFeePerHour: 50.00
  },

  // File Upload Limits
  upload: {
    maxImageSize: 2097152, // 2MB
    maxDocumentSize: 5242880, // 5MB
    allowedImageTypes: ['jpg', 'jpeg', 'png', 'webp'],
    allowedImageMimes: ['image/jpeg', 'image/png', 'image/webp']
  }
};

// Export for module usage
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { FIREBASE_CONFIG, CLOUDINARY_CONFIG, APP_CONFIG };
}
