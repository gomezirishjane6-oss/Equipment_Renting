/**
 * Firebase Service Module
 * Handles all Firebase operations (Auth, Firestore, Storage)
 */

class FirebaseService {
  constructor() {
    this.db = null;
    this.rtdb = null;
    this.auth = null;
    this.currentUser = null;
    this.initialized = false;
    this.initPromise = null;
    this.authReady = false;
    this.profileLoadPromise = null;
    this.offlineWarningShown = false;
  }

  /**
   * Initialize Firebase
   */
  async init() {
    if (this.initialized) return true;
    if (this.initPromise) return this.initPromise;

    this.initPromise = this.initInternal();
    const result = await this.initPromise;
    this.initPromise = null;
    return result;
  }

  async initInternal() {
    try {
      // Get Firebase from window
      if (!window.firebase) {
        throw new Error('Firebase SDK not loaded. Add Firebase to your HTML.');
      }

      // Initialize Firebase app
      if (!firebase.apps.length) {
        firebase.initializeApp(FIREBASE_CONFIG);
      }
      
      // Get Firestore and Auth instances
      this.db = firebase.firestore();
      this.rtdb = firebase.database ? firebase.database() : null;
      this.auth = firebase.auth();
      
      // Set up auth state listener
      this.auth.onAuthStateChanged((user) => {
        this.currentUser = user;
        this.authReady = true;
        this.onAuthStateChange(user);
      });

      this.initialized = true;
      return true;
    } catch (error) {
      console.error('Firebase initialization error:', error);
      return false;
    }
  }

  /**
   * Wait for auth to be ready
   */
  async waitForAuthReady(timeout = 5000) {
    const startTime = Date.now();
    while (!this.authReady && (Date.now() - startTime < timeout)) {
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    return this.authReady;
  }

  notifyError(error) {
    if (this.isOfflineError(error)) {
      this.notifyOfflineOnce();
      return;
    }
    if (typeof showToast === 'function') {
      showToast(this.getFriendlyAuthError(error), 'error');
    }
  }

  isOfflineError(error) {
    const message = `${error?.message || ''}`.toLowerCase();
    return error?.code === 'unavailable' || message.includes('offline') || message.includes('network');
  }

  notifyOfflineOnce() {
    if (this.offlineWarningShown) return;
    this.offlineWarningShown = true;
    if (typeof showToast === 'function') {
      showToast('Firestore is offline. Showing saved account data until the connection returns.', 'warning');
    }
  }

  getFriendlyAuthError(error) {
    const messages = {
      'auth/email-already-in-use': 'That email is already registered. Try logging in instead.',
      'auth/invalid-email': 'Please enter a valid email address.',
      'auth/weak-password': 'Password should be at least 6 characters.',
      'auth/operation-not-allowed': 'Email/password signup is not enabled in Firebase.',
      'auth/network-request-failed': 'Network error. Please check your connection and try again.',
      'auth/wrong-password': 'Incorrect email or password.',
      'auth/user-not-found': 'No account found with that email.'
    };

    return messages[error?.code] || error?.message || 'An error occurred';
  }

  /**
   * Auth State Change Listener (override in app)
   */
  onAuthStateChange(user) {
    // Override this in your app to handle auth changes
    if (user) {
      this.profileLoadPromise = this.loadUserProfile(user.uid);
      this.profileLoadPromise.finally(() => {
        this.profileLoadPromise = null;
      });
      AppState.setState('user', { uid: user.uid, email: user.email });
    } else {
      localStorage.removeItem('userSession');
      AppState.setState('user', null);
    }
  }

  // ===== AUTHENTICATION METHODS =====

  /**
   * Normalize account type to the supported choices.
   */
  normalizeAccountType(type) {
    return type === 'owner' ? 'owner' : 'renter';
  }

  /**
   * Register new user
   */
  async registerUser(email, password, userData) {
    let userCred = null;
    try {
      userCred = await this.auth.createUserWithEmailAndPassword(email, password);
      const uid = userCred.user.uid;

      // Create user document in Firestore
      const userDoc = {
        uid,
        email,
        full_name: userData.full_name || '',
        phone: userData.phone || '',
        address: userData.address || '',
        username: userData.username || '',
        account_type: this.normalizeAccountType(userData.account_type),
        role: 'user',
        verification_status: userData.verification_status || 'not_submitted',
        status: 'active',
        created_at: new Date().toISOString(),
        last_login: new Date().toISOString(),
        emergency_contact_name: userData.emergency_contact_name || '',
        emergency_contact_number: userData.emergency_contact_number || '',
        average_rating: 0,
        total_reviews: 0,
        profile_photo: '',
        bio: '',
        verified_documents: userData.idImageUrl ? [userData.idImageUrl] : []
      };

      try {
        await this.db.collection(APP_CONFIG.collections.users).doc(uid).set(userDoc);
      } catch (profileError) {
        console.error('Create user profile error:', profileError);
        try {
          await userCred.user.delete();
        } catch (deleteError) {
          console.error('Rollback auth user error:', deleteError);
        }
        return {
          success: false,
          error: 'Account authentication was created, but the Firestore user profile could not be saved. Check your Firestore security rules.',
          code: profileError.code
        };
      }
      
      // Set session
      await this.setUserSession(uid);
      
      return { success: true, uid };
    } catch (error) {
      this.notifyError(error);
      return { success: false, error: this.getFriendlyAuthError(error), code: error.code };
    }
  }

  /**
   * Login user
   */
  async loginUser(email, password) {
    try {
      const userCred = await this.auth.signInWithEmailAndPassword(email, password);
      const uid = userCred.user.uid;
      
      // Update last login
      await this.db.collection(APP_CONFIG.collections.users).doc(uid).update({
        last_login: new Date().toISOString()
      });

      // Set session
      await this.setUserSession(uid);
      
      return { success: true, uid };
    } catch (error) {
      this.notifyError(error);
      return { success: false, error: this.getFriendlyAuthError(error), code: error.code };
    }
  }

  /**
   * Logout user
   */
  async logoutUser() {
    try {
      await this.auth.signOut();
      localStorage.removeItem('userSession');
      this.currentUser = null;
      return { success: true };
    } catch (error) {
      this.notifyError(error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Set user session in localStorage
   */
  async setUserSession(uid) {
    try {
      const userDoc = await this.db.collection(APP_CONFIG.collections.users).doc(uid).get();
      if (userDoc.exists) {
        const userData = userDoc.data();
        localStorage.setItem('userSession', JSON.stringify({
          uid,
          ...userData,
          account_type: this.normalizeAccountType(userData.account_type),
          sessionTime: Date.now()
        }));
        return true;
      }
      const authUser = this.auth?.currentUser;
      if (authUser && authUser.uid === uid) {
        localStorage.setItem('userSession', JSON.stringify({
          uid,
          email: authUser.email,
          full_name: authUser.displayName || authUser.email,
          role: 'user',
          account_type: 'renter',
          sessionTime: Date.now()
        }));
        return true;
      }
      return false;
    } catch (error) {
      console.error('Session error:', error);
      if (this.isOfflineError(error)) {
        this.notifyOfflineOnce();
        return !!this.getCurrentUserSession();
      }
      return false;
    }
  }

  /**
   * Get current user from session
   */
  getCurrentUserSession() {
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
   * Load user profile from Firestore
   */
  async loadUserProfile(uid) {
    try {
      const userDoc = await this.db.collection(APP_CONFIG.collections.users).doc(uid).get();
      if (userDoc.exists) {
        const userData = userDoc.data();
        localStorage.setItem('userSession', JSON.stringify({
          uid,
          ...userData,
          account_type: this.normalizeAccountType(userData.account_type),
          sessionTime: Date.now()
        }));
        return userData;
      }
      const authUser = this.auth?.currentUser;
      if (authUser && authUser.uid === uid) {
        const fallbackProfile = {
          uid,
          email: authUser.email,
          full_name: authUser.displayName || authUser.email,
          phone: '',
          address: '',
          username: '',
          account_type: 'renter',
          role: 'user',
          verification_status: 'not_submitted',
          status: 'active',
          created_at: new Date().toISOString(),
          last_login: new Date().toISOString(),
          emergency_contact_name: '',
          emergency_contact_number: '',
          average_rating: 0,
          total_reviews: 0,
          profile_photo: '',
          bio: '',
          verified_documents: []
        };
        await this.db.collection(APP_CONFIG.collections.users).doc(uid).set(fallbackProfile);
        await this.setUserSession(uid);
        return fallbackProfile;
      }
      return null;
    } catch (error) {
      if (this.isOfflineError(error)) {
        this.notifyOfflineOnce();
        return this.getCurrentUserSession();
      }
      console.error('Load profile error:', error);
      this.notifyError(error);
      return null;
    }
  }

  /**
   * Update user profile
   */
  async updateUserProfile(uid, updates) {
    try {
      const payload = {
        ...updates,
        updated_at: new Date().toISOString()
      };
      if (Object.prototype.hasOwnProperty.call(payload, 'account_type')) {
        payload.account_type = this.normalizeAccountType(payload.account_type);
      }

      await this.db.collection(APP_CONFIG.collections.users).doc(uid).update({
        ...payload
      });
      
      // Update session
      await this.setUserSession(uid);
      
      return { success: true };
    } catch (error) {
      this.notifyError(error);
      return { success: false, error: error.message };
    }
  }

  // ===== EQUIPMENT LISTINGS METHODS =====

  /**
   * Create new equipment listing
   */
  async createListing(ownerId, listingData) {
    try {
      const docRef = await this.db.collection(APP_CONFIG.collections.listings).add({
        owner_id: ownerId,
        equipment_name: listingData.equipment_name,
        category_id: listingData.category_id,
        category_name: listingData.category_name || this.formatCategoryName(listingData.category_id),
        brand_id: listingData.brand_id || null,
        model: listingData.model || '',
        description: listingData.description,
        specifications: listingData.specifications || '',
        condition_status: listingData.condition_status,
        quantity: listingData.quantity || 1,
        price_per_hour: listingData.price_per_hour || null,
        price_per_day: listingData.price_per_day,
        price_per_week: listingData.price_per_week || null,
        security_deposit: listingData.security_deposit,
        pickup_allowed: listingData.pickup_allowed || false,
        delivery_allowed: listingData.delivery_allowed || false,
        delivery_fee: listingData.delivery_fee || 0,
        general_location: listingData.general_location,
        minimum_rental_duration: listingData.minimum_rental_duration || 1,
        requires_deposit: listingData.requires_deposit !== false,
        listing_status: 'pending_approval',
        images: listingData.images || [],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        total_rentals: 0,
        total_completed_rentals: 0,
        average_rating: 0
      });

      return { success: true, id: docRef.id };
    } catch (error) {
      this.notifyError(error);
      return { success: false, error: error.message };
    }
  }

  formatCategoryName(categoryId) {
    if (!categoryId) return 'Gadgets';
    return String(categoryId)
      .split('_')
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ');
  }

  async getOwnerListings(ownerId) {
    try {
      const snapshot = await this.db.collection(APP_CONFIG.collections.listings)
        .where('owner_id', '==', ownerId)
        .get();

      const listings = [];
      snapshot.forEach((doc) => {
        listings.push({ id: doc.id, ...doc.data() });
      });
      listings.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));

      return { success: true, listings };
    } catch (error) {
      console.error('Get owner listings error:', error);
      this.notifyError(error);
      return { success: false, error: error.message, listings: [] };
    }
  }

  /**
   * Get all active listings with filters
   */
  async getListings(filters = {}) {
    try {
      let query = this.db.collection(APP_CONFIG.collections.listings);

      // Apply filters
      if (filters.status) {
        query = query.where('listing_status', '==', filters.status);
      } else {
        query = query.where('listing_status', '==', APP_CONFIG.listingStatus.ACTIVE);
      }

      if (filters.category_id) {
        query = query.where('category_id', '==', filters.category_id);
      }

      if (filters.owner_id) {
        query = query.where('owner_id', '==', filters.owner_id);
      }

      if (filters.min_price || filters.max_price) {
        if (filters.min_price) {
          query = query.where('price_per_day', '>=', filters.min_price);
        }
        if (filters.max_price) {
          query = query.where('price_per_day', '<=', filters.max_price);
        }
      }

      const snapshot = await query.get();
      const listings = [];
      
      for (const doc of snapshot.docs) {
        const data = doc.data();
        const owner = await this.getUser(data.owner_id);
        listings.push({
          id: doc.id,
          ...data,
          owner_name: owner?.full_name,
          owner_rating: owner?.average_rating
        });
      }

      if (filters.sortBy === 'price_low') {
        listings.sort((a, b) => Number(a.price_per_day || 0) - Number(b.price_per_day || 0));
      } else if (filters.sortBy === 'price_high') {
        listings.sort((a, b) => Number(b.price_per_day || 0) - Number(a.price_per_day || 0));
      } else if (filters.sortBy === 'rated' || filters.sortBy === 'rating') {
        listings.sort((a, b) => Number(b.average_rating || 0) - Number(a.average_rating || 0));
      } else {
        listings.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
      }

      const visibleListings = filters.limit ? listings.slice(0, filters.limit) : listings;

      return { success: true, listings: visibleListings };
    } catch (error) {
      console.error('Get listings error:', error);
      this.notifyError(error);
      return { success: false, error: error.message, listings: [] };
    }
  }

  /**
   * Get single listing by ID
   */
  async getListing(listingId) {
    try {
      const doc = await this.db.collection(APP_CONFIG.collections.listings).doc(listingId).get();
      if (doc.exists) {
        const data = doc.data();
        const owner = await this.getUser(data.owner_id);
        return {
          success: true,
          listing: {
            id: doc.id,
            ...data,
            owner_name: owner?.full_name,
            owner_email: owner?.email,
            owner_phone: owner?.phone
          }
        };
      }
      return { success: false, error: 'Listing not found' };
    } catch (error) {
      this.notifyError(error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Update listing
   */
  async updateListing(listingId, updates) {
    try {
      await this.db.collection(APP_CONFIG.collections.listings).doc(listingId).update({
        ...updates,
        updated_at: new Date().toISOString()
      });
      return { success: true };
    } catch (error) {
      this.notifyError(error);
      return { success: false, error: error.message };
    }
  }

  async deleteListing(listingId) {
    try {
      await this.db.collection(APP_CONFIG.collections.listings).doc(listingId).delete();
      return { success: true };
    } catch (error) {
      this.notifyError(error);
      return { success: false, error: error.message };
    }
  }

  async getAdminListings(status = null) {
    try {
      let query = this.db.collection(APP_CONFIG.collections.listings);
      if (status) {
        query = query.where('listing_status', '==', status);
      }

      const snapshot = await query.get();
      const listings = [];
      snapshot.forEach((doc) => {
        listings.push({ id: doc.id, ...doc.data() });
      });
      listings.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));

      return { success: true, listings };
    } catch (error) {
      console.error('Get admin listings error:', error);
      this.notifyError(error);
      return { success: false, error: error.message, listings: [] };
    }
  }

  // ===== BOOKING METHODS =====

  /**
   * Create booking
   */
  async createBooking(bookingData) {
    try {
      const bookingCode = 'BK-' + Math.random().toString(36).substr(2, 10).toUpperCase();
      const docRef = await this.db.collection(APP_CONFIG.collections.bookings).add({
        listing_id: bookingData.listing_id,
        owner_id: bookingData.owner_id,
        renter_id: bookingData.renter_id,
        rental_start_datetime: bookingData.rental_start_datetime,
        rental_end_datetime: bookingData.rental_end_datetime,
        booking_code: bookingCode,
        booking_status: APP_CONFIG.bookingStatus.PENDING,
        rental_fee: bookingData.rental_fee,
        security_deposit: bookingData.security_deposit,
        platform_fee: bookingData.platform_fee,
        total_amount: bookingData.total_amount,
        payment_status: APP_CONFIG.paymentStatus.UNPAID,
        deposit_status: 'held',
        delivery_fee: bookingData.delivery_fee || 0,
        notes: bookingData.notes || '',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      });

      await this.createNotification(bookingData.owner_id, {
        title: 'New booking request',
        message: `A renter requested ${bookingCode}. Review it in your dashboard.`,
        type: 'booking'
      });

      return { success: true, bookingId: docRef.id };
    } catch (error) {
      this.notifyError(error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Get bookings for user
   */
  async getUserBookings(userId, role = 'renter') {
    try {
      let query = this.db.collection(APP_CONFIG.collections.bookings);
      
      if (role === 'owner') {
        query = query.where('owner_id', '==', userId);
      } else {
        query = query.where('renter_id', '==', userId);
      }

      const snapshot = await query.get();
      const bookings = [];

      for (const doc of snapshot.docs) {
        const data = doc.data();
        const listing = await this.getListing(data.listing_id);
        bookings.push({
          id: doc.id,
          ...data,
          listing: listing.listing
        });
      }
      bookings.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));

      return { success: true, bookings };
    } catch (error) {
      console.error('Get bookings error:', error);
      this.notifyError(error);
      return { success: false, error: error.message, bookings: [] };
    }
  }

  // ===== REVIEW & RATING METHODS =====

  /**
   * Create review
   */
  async createReview(reviewData) {
    try {
      const docRef = await this.db.collection(APP_CONFIG.collections.reviews).add({
        booking_id: reviewData.booking_id,
        listing_id: reviewData.listing_id,
        reviewer_id: reviewData.reviewer_id,
        reviewed_user_id: reviewData.reviewed_user_id,
        rating: reviewData.rating,
        review_text: reviewData.review_text || '',
        created_at: new Date().toISOString()
      });

      // Update user average rating
      await this.updateUserRating(reviewData.reviewed_user_id);

      return { success: true, reviewId: docRef.id };
    } catch (error) {
      this.notifyError(error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Update user rating
   */
  async updateUserRating(userId) {
    try {
      const snapshot = await this.db.collection(APP_CONFIG.collections.reviews)
        .where('reviewed_user_id', '==', userId)
        .get();

      if (snapshot.empty) {
        return;
      }

      let totalRating = 0;
      snapshot.forEach(doc => {
        totalRating += doc.data().rating;
      });

      const averageRating = (totalRating / snapshot.size).toFixed(2);

      await this.db.collection(APP_CONFIG.collections.users).doc(userId).update({
        average_rating: parseFloat(averageRating),
        total_reviews: snapshot.size
      });
    } catch (error) {
      console.error('Update rating error:', error);
      this.notifyError(error);
    }
  }

  // ===== USER METHODS =====

  /**
   * Get user by ID
   */
  async getUser(userId) {
    try {
      const doc = await this.db.collection(APP_CONFIG.collections.users).doc(userId).get();
      if (doc.exists) {
        return doc.data();
      }
      return null;
    } catch (error) {
      console.error('Get user error:', error);
      return null;
    }
  }

  /**
   * Check if username exists
   */
  async checkUsernameExists(username) {
    try {
      const snapshot = await this.db.collection(APP_CONFIG.collections.users)
        .where('username', '==', username)
        .get();
      return !snapshot.empty;
    } catch (error) {
      console.error('Username check error:', error);
      return false;
    }
  }

  /**
   * Search users
   */
  async searchUsers(query) {
    try {
      const snapshot = await this.db.collection(APP_CONFIG.collections.users)
        .where('full_name', '>=', query)
        .where('full_name', '<=', query + '\uf8ff')
        .limit(10)
        .get();

      const users = [];
      snapshot.forEach(doc => {
        users.push({ id: doc.id, ...doc.data() });
      });

      return { success: true, users };
    } catch (error) {
      console.error('Search users error:', error);
      this.notifyError(error);
      return { success: false, users: [] };
    }
  }

  async getAllBookings() {
    try {
      const snapshot = await this.db.collection(APP_CONFIG.collections.bookings).get();
      const bookings = [];

      for (const doc of snapshot.docs) {
        const data = doc.data();
        const listing = data.listing_id ? await this.getListing(data.listing_id) : { listing: null };
        bookings.push({
          id: doc.id,
          ...data,
          listing: listing.listing
        });
      }
      bookings.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));

      return { success: true, bookings };
    } catch (error) {
      console.error('Get all bookings error:', error);
      this.notifyError(error);
      return { success: false, error: error.message, bookings: [] };
    }
  }

  async updateBookingStatus(bookingId, status) {
    try {
      const bookingDoc = await this.db.collection(APP_CONFIG.collections.bookings).doc(bookingId).get();
      const updates = {
        booking_status: status,
        updated_at: new Date().toISOString()
      };
      if (status === APP_CONFIG.bookingStatus.ACTIVE) {
        updates.started_at = new Date().toISOString();
      }
      if (status === APP_CONFIG.bookingStatus.COMPLETED) {
        updates.completed_at = new Date().toISOString();
      }
      await this.db.collection(APP_CONFIG.collections.bookings).doc(bookingId).update(updates);
      if (bookingDoc.exists) {
        const booking = bookingDoc.data();
        const message = status === APP_CONFIG.bookingStatus.AWAITING_PAYMENT
          ? 'Your booking request was approved. Payment is the next step.'
          : status === APP_CONFIG.bookingStatus.REJECTED
            ? 'Your booking request was rejected by the owner.'
            : `Your booking status changed to ${typeof Utils !== 'undefined' ? Utils.getStatusText(status) : `${status}`.replace(/_/g, ' ')}.`;
        await this.createNotification(booking.renter_id, {
          title: 'Booking updated',
          message,
          type: 'booking'
        });
      }
      return { success: true };
    } catch (error) {
      this.notifyError(error);
      return { success: false, error: error.message };
    }
  }

  async updateDepositStatus(bookingId, depositData) {
    try {
      const bookingDoc = await this.db.collection(APP_CONFIG.collections.bookings).doc(bookingId).get();
      const status = depositData.status;
      const amountDeducted = Number(depositData.amount_deducted || 0);
      const reason = depositData.reason || '';
      const updates = {
        deposit_status: status,
        deposit_amount_deducted: status === 'deducted' ? amountDeducted : 0,
        deposit_deduction_reason: status === 'deducted' ? reason : '',
        deposit_resolved_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      await this.db.collection(APP_CONFIG.collections.bookings).doc(bookingId).update(updates);

      if (bookingDoc.exists) {
        const booking = bookingDoc.data();
        await this.createNotification(booking.renter_id, {
          title: status === 'returned' ? 'Security deposit returned' : 'Security deposit deducted',
          message: status === 'returned'
            ? 'The owner marked your security deposit as returned.'
            : `The owner recorded a deposit deduction${reason ? `: ${reason}` : '.'}`,
          type: 'payment'
        });
      }

      return { success: true };
    } catch (error) {
      this.notifyError(error);
      return { success: false, error: error.message };
    }
  }

  async processPayment(bookingId, paymentData) {
    try {
      const bookingDoc = await this.db.collection(APP_CONFIG.collections.bookings).doc(bookingId).get();
      const paymentMode = paymentData.payment_mode || 'deposit_only';
      const amountPaid = Number(paymentData.amount_paid || 0);
      const nextPaymentStatus = paymentMode === 'full_payment' ? APP_CONFIG.paymentStatus.PAID : 'deposit_paid';

      await this.db.collection(APP_CONFIG.collections.bookings).doc(bookingId).update({
        booking_status: APP_CONFIG.bookingStatus.APPROVED,
        payment_status: nextPaymentStatus,
        payment_provider: paymentData.provider,
        payment_mode: paymentMode,
        amount_paid: amountPaid,
        balance_due: Number(paymentData.balance_due || 0),
        payment_reference: 'PAY-' + Math.random().toString(36).slice(2, 10).toUpperCase(),
        paid_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      });

      if (bookingDoc.exists) {
        const booking = bookingDoc.data();
        await this.createNotification(booking.owner_id, {
          title: 'Booking payment received',
          message: paymentMode === 'full_payment'
            ? 'A renter completed full payment. You can prepare the equipment.'
            : 'A renter paid the deposit. The remaining balance is due at pickup/shop.',
          type: 'payment'
        });
      }

      return { success: true };
    } catch (error) {
      this.notifyError(error);
      return { success: false, error: error.message };
    }
  }

  // ===== WITHDRAWAL METHODS =====

  calculateWithdrawalFee(amount) {
    const grossAmount = Number(amount || 0);
    const percentFee = grossAmount * (Number(APP_CONFIG.fees.withdrawalFeePercent || 0) / 100);
    const minimumFee = Number(APP_CONFIG.fees.minimumWithdrawalFee || 0);
    return Math.min(grossAmount, Math.max(percentFee, minimumFee));
  }

  async getOwnerWithdrawalSummary(ownerId) {
    try {
      const [bookingResult, withdrawalResult] = await Promise.all([
        this.getUserBookings(ownerId, 'owner'),
        this.getOwnerWithdrawals(ownerId)
      ]);
      const completedEarnings = (bookingResult.bookings || [])
        .filter((booking) => booking.booking_status === APP_CONFIG.bookingStatus.COMPLETED)
        .reduce((sum, booking) => sum + Number(booking.rental_fee || 0), 0);
      const withdrawals = withdrawalResult.withdrawals || [];
      const pendingAmount = withdrawals
        .filter((withdrawal) => withdrawal.status === 'pending')
        .reduce((sum, withdrawal) => sum + Number(withdrawal.amount || 0), 0);
      const approvedAmount = withdrawals
        .filter((withdrawal) => withdrawal.status === 'approved')
        .reduce((sum, withdrawal) => sum + Number(withdrawal.amount || 0), 0);
      const rejectedAmount = withdrawals
        .filter((withdrawal) => withdrawal.status === 'rejected')
        .reduce((sum, withdrawal) => sum + Number(withdrawal.amount || 0), 0);
      const platformFees = withdrawals
        .filter((withdrawal) => withdrawal.status === 'approved')
        .reduce((sum, withdrawal) => sum + Number(withdrawal.fee || 0), 0);

      return {
        success: true,
        completedEarnings,
        pendingAmount,
        approvedAmount,
        rejectedAmount,
        platformFees,
        available: Math.max(completedEarnings - pendingAmount - approvedAmount, 0),
        withdrawals
      };
    } catch (error) {
      console.error('Withdrawal summary error:', error);
      this.notifyError(error);
      return { success: false, error: error.message, withdrawals: [], available: 0 };
    }
  }

  async getOwnerWithdrawals(ownerId) {
    try {
      const snapshot = await this.db.collection(APP_CONFIG.collections.withdrawals)
        .where('owner_id', '==', ownerId)
        .get();
      const withdrawals = [];
      snapshot.forEach((doc) => {
        withdrawals.push({ id: doc.id, ...doc.data() });
      });
      withdrawals.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
      return { success: true, withdrawals };
    } catch (error) {
      console.error('Get owner withdrawals error:', error);
      this.notifyError(error);
      return { success: false, error: error.message, withdrawals: [] };
    }
  }

  async getAllWithdrawals() {
    try {
      const snapshot = await this.db.collection(APP_CONFIG.collections.withdrawals).get();
      const withdrawals = [];
      for (const doc of snapshot.docs) {
        const data = doc.data();
        const owner = data.owner_id ? await this.getUser(data.owner_id) : null;
        withdrawals.push({
          id: doc.id,
          ...data,
          owner
        });
      }
      withdrawals.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
      return { success: true, withdrawals };
    } catch (error) {
      console.error('Get all withdrawals error:', error);
      this.notifyError(error);
      return { success: false, error: error.message, withdrawals: [] };
    }
  }

  async createWithdrawalRequest(owner, requestData) {
    try {
      const amount = Number(requestData.amount || 0);
      const fee = this.calculateWithdrawalFee(amount);
      const netAmount = Math.max(amount - fee, 0);
      const summary = await this.getOwnerWithdrawalSummary(owner.uid);

      if (amount <= 0) {
        return { success: false, error: 'Enter a valid withdrawal amount.' };
      }
      if (amount > Number(summary.available || 0)) {
        return { success: false, error: 'Withdrawal amount is higher than the available balance.' };
      }
      if (netAmount <= 0) {
        return { success: false, error: 'Withdrawal amount must be higher than the withdrawal fee.' };
      }

      const docRef = await this.db.collection(APP_CONFIG.collections.withdrawals).add({
        owner_id: owner.uid,
        owner_name: owner.full_name || owner.email || '',
        owner_email: owner.email || '',
        amount,
        fee,
        net_amount: netAmount,
        payout_method: requestData.payout_method,
        account_name: requestData.account_name,
        account_number: requestData.account_number,
        status: 'pending',
        admin_note: '',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      });

      await this.createNotification(owner.uid, {
        title: 'Withdrawal request submitted',
        message: `Your withdrawal request for PHP ${amount.toFixed(2)} is waiting for admin approval.`,
        type: 'payment'
      });

      return { success: true, withdrawalId: docRef.id };
    } catch (error) {
      this.notifyError(error);
      return { success: false, error: error.message };
    }
  }

  async updateWithdrawalStatus(withdrawalId, status, adminId, note = '') {
    try {
      const doc = await this.db.collection(APP_CONFIG.collections.withdrawals).doc(withdrawalId).get();
      if (!doc.exists) {
        return { success: false, error: 'Withdrawal request not found.' };
      }
      const withdrawal = doc.data();
      await this.db.collection(APP_CONFIG.collections.withdrawals).doc(withdrawalId).update({
        status,
        admin_note: note,
        reviewed_by: adminId,
        reviewed_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      });

      await this.createNotification(withdrawal.owner_id, {
        title: status === 'approved' ? 'Withdrawal approved' : 'Withdrawal rejected',
        message: status === 'approved'
          ? `Your withdrawal was approved. Net payout: PHP ${Number(withdrawal.net_amount || 0).toFixed(2)}.`
          : `Your withdrawal was rejected${note ? `: ${note}` : '.'}`,
        type: 'payment'
      });

      return { success: true };
    } catch (error) {
      this.notifyError(error);
      return { success: false, error: error.message };
    }
  }

  async getAllUsers() {
    try {
      const snapshot = await this.db.collection(APP_CONFIG.collections.users).get();
      const users = [];
      snapshot.forEach((doc) => {
        users.push({ id: doc.id, ...doc.data() });
      });
      users.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));

      return { success: true, users };
    } catch (error) {
      console.error('Get all users error:', error);
      this.notifyError(error);
      return { success: false, error: error.message, users: [] };
    }
  }

  async updateUserStatus(userId, status) {
    try {
      await this.db.collection(APP_CONFIG.collections.users).doc(userId).update({
        status,
        updated_at: new Date().toISOString()
      });

      return { success: true };
    } catch (error) {
      this.notifyError(error);
      return { success: false, error: error.message };
    }
  }

  // ===== CATEGORY & BRAND METHODS =====

  /**
   * Get all categories
   */
  async getCategories() {
    try {
      const snapshot = await this.db.collection(APP_CONFIG.collections.categories)
        .where('status', '==', APP_CONFIG.status.ACTIVE)
        .orderBy('category_name')
        .get();

      const categories = [];
      snapshot.forEach(doc => {
        categories.push({ id: doc.id, ...doc.data() });
      });

      return { success: true, categories };
    } catch (error) {
      console.error('Get categories error:', error);
      this.notifyError(error);
      return { success: false, categories: [] };
    }
  }

  /**
   * Get all brands
   */
  async getBrands() {
    try {
      const snapshot = await this.db.collection(APP_CONFIG.collections.brands)
        .where('status', '==', APP_CONFIG.status.ACTIVE)
        .orderBy('brand_name')
        .limit(50)
        .get();

      const brands = [];
      snapshot.forEach(doc => {
        brands.push({ id: doc.id, ...doc.data() });
      });

      return { success: true, brands };
    } catch (error) {
      console.error('Get brands error:', error);
      this.notifyError(error);
      return { success: false, brands: [] };
    }
  }

  // ===== NOTIFICATION METHODS =====

  /**
   * Create notification
   */
  async createNotification(userId, notification) {
    try {
      await this.db.collection(APP_CONFIG.collections.notifications).add({
        user_id: userId,
        title: notification.title,
        message: notification.message,
        type: notification.type || 'info',
        is_read: false,
        created_at: new Date().toISOString()
      });
      return { success: true };
    } catch (error) {
      this.notifyError(error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Get user notifications
   */
  async getUserNotifications(userId, limit = 20) {
    try {
      const snapshot = await this.db.collection(APP_CONFIG.collections.notifications)
        .where('user_id', '==', userId)
        .get();

      const notifications = [];
      snapshot.forEach(doc => {
        notifications.push({ id: doc.id, ...doc.data() });
      });
      notifications.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));

      return { success: true, notifications: notifications.slice(0, limit) };
    } catch (error) {
      console.error('Get notifications error:', error);
      this.notifyError(error);
      return { success: false, notifications: [] };
    }
  }

  async markNotificationRead(notificationId) {
    try {
      await this.db.collection(APP_CONFIG.collections.notifications).doc(notificationId).update({
        is_read: true,
        read_at: new Date().toISOString()
      });
      return { success: true };
    } catch (error) {
      this.notifyError(error);
      return { success: false, error: error.message };
    }
  }

  async markAllNotificationsRead(userId) {
    try {
      const snapshot = await this.db.collection(APP_CONFIG.collections.notifications)
        .where('user_id', '==', userId)
        .get();
      const batch = this.db.batch();
      let updates = 0;
      snapshot.forEach((doc) => {
        if (doc.data().is_read) return;
        updates += 1;
        batch.update(doc.ref, {
          is_read: true,
          read_at: new Date().toISOString()
        });
      });
      if (updates > 0) {
        await batch.commit();
      }
      return { success: true };
    } catch (error) {
      this.notifyError(error);
      return { success: false, error: error.message };
    }
  }

  // ===== REALTIME CHAT METHODS =====

  ensureRealtimeDatabase() {
    if (!this.rtdb) {
      throw new Error('Realtime Database SDK is not loaded.');
    }
  }

  getConversationId(renterId, ownerId, listingId) {
    return [listingId, renterId, ownerId]
      .join('_')
      .replace(/[.#$/\[\]]/g, '_');
  }

  async startConversation({ listing, renter, ownerId }) {
    try {
      this.ensureRealtimeDatabase();
      const owner = await this.getUser(ownerId);
      const conversationId = this.getConversationId(renter.uid, ownerId, listing.id);
      const conversationRef = this.rtdb.ref(`conversations/${conversationId}`);
      const snapshot = await conversationRef.once('value');
      const now = new Date().toISOString();

      if (!snapshot.exists()) {
        await conversationRef.set({
          id: conversationId,
          listing_id: listing.id,
          listing_name: listing.equipment_name || 'Equipment',
          owner_id: ownerId,
          owner_name: owner?.full_name || owner?.email || 'Owner',
          renter_id: renter.uid,
          renter_name: renter.full_name || renter.email || 'Renter',
          participant_ids: [renter.uid, ownerId],
          participants: {
            [renter.uid]: true,
            [ownerId]: true
          },
          unread: {
            [renter.uid]: 0,
            [ownerId]: 0
          },
          last_message: '',
          last_sender_id: '',
          created_at: now,
          updated_at: now
        });

        await this.createNotification(ownerId, {
          title: 'New message conversation',
          message: `${renter.full_name || renter.email || 'A renter'} started a conversation about ${listing.equipment_name || 'your equipment'}.`,
          type: 'message'
        });
      }

      return { success: true, conversationId };
    } catch (error) {
      this.notifyError(error);
      return { success: false, error: error.message };
    }
  }

  async getUserConversations(userId) {
    try {
      this.ensureRealtimeDatabase();
      const snapshot = await this.rtdb.ref('conversations').once('value');
      const conversations = [];
      snapshot.forEach((child) => {
        const conversation = child.val();
        const participantIds = conversation.participant_ids || [];
        if (conversation.participants?.[userId] || participantIds.includes(userId)) {
          conversations.push({ id: child.key, ...conversation });
        }
      });
      conversations.sort((a, b) => new Date(b.updated_at || 0) - new Date(a.updated_at || 0));
      return { success: true, conversations };
    } catch (error) {
      this.notifyError(error);
      return { success: false, conversations: [], error: error.message };
    }
  }

  listenConversationMessages(conversationId, callback) {
    this.ensureRealtimeDatabase();
    const ref = this.rtdb.ref(`conversation_messages/${conversationId}`).limitToLast(100);
    ref.on('value', (snapshot) => {
      const messages = [];
      snapshot.forEach((child) => {
        messages.push({ id: child.key, ...child.val() });
      });
      callback(messages);
    });
    return () => ref.off();
  }

  async sendChatMessage(conversationId, sender, text) {
    try {
      this.ensureRealtimeDatabase();
      const trimmed = `${text || ''}`.trim();
      if (!trimmed) {
        return { success: false, error: 'Message cannot be empty.' };
      }

      const conversationRef = this.rtdb.ref(`conversations/${conversationId}`);
      const conversationSnapshot = await conversationRef.once('value');
      if (!conversationSnapshot.exists()) {
        return { success: false, error: 'Conversation not found.' };
      }

      const conversation = conversationSnapshot.val();
      const now = new Date().toISOString();
      await this.rtdb.ref(`conversation_messages/${conversationId}`).push({
        sender_id: sender.uid,
        sender_name: sender.full_name || sender.email || 'User',
        text: trimmed,
        created_at: now
      });

      const updates = {
        last_message: trimmed,
        last_sender_id: sender.uid,
        updated_at: now
      };
      const participantIds = conversation.participant_ids || Object.keys(conversation.participants || {});
      participantIds.forEach((participantId) => {
        if (participantId !== sender.uid) {
          updates[`unread/${participantId}`] = Number(conversation.unread?.[participantId] || 0) + 1;
        }
      });
      await conversationRef.update(updates);

      await Promise.all(participantIds
        .filter((participantId) => participantId !== sender.uid)
        .map((participantId) => this.createNotification(participantId, {
          title: 'New chat message',
          message: `${sender.full_name || sender.email || 'Someone'} sent a message about ${conversation.listing_name || 'a listing'}.`,
          type: 'message'
        })));

      return { success: true };
    } catch (error) {
      this.notifyError(error);
      return { success: false, error: error.message };
    }
  }

  async markConversationRead(conversationId, userId) {
    try {
      this.ensureRealtimeDatabase();
      await this.rtdb.ref(`conversations/${conversationId}/unread/${userId}`).set(0);
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }
}

// Create singleton instance
const firebaseService = new FirebaseService();
