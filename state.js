const AppState = {
  state: {
    user: null,
    role: null,
    theme: 'light',
    favorites: [],
    compareList: []
  },

  init() {
    Object.keys(this.state).forEach((key) => {
      const stored = localStorage.getItem(`state_${key}`);
      if (stored !== null) {
        try {
          this.state[key] = JSON.parse(stored);
        } catch (error) {
          this.state[key] = stored;
        }
      }
    });
  },

  setState(key, value) {
    this.state[key] = value;
    localStorage.setItem(`state_${key}`, JSON.stringify(value));
  },

  getState(key) {
    if (this.state[key] === undefined) {
      const stored = localStorage.getItem(`state_${key}`);
      if (stored !== null) {
        try {
          this.state[key] = JSON.parse(stored);
        } catch (error) {
          this.state[key] = stored;
        }
      }
    }
    return this.state[key];
  }
};

AppState.init();
