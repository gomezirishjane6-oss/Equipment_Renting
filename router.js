const Router = {
  routes: {},
  defaultRoute: null,

  add(path, handler) {
    this.routes[path] = handler;
    return this;
  },

  setDefault(path) {
    this.defaultRoute = path;
    return this;
  },

  navigate() {
    const hash = window.location.hash || this.defaultRoute || '#/';
    const handler = this.routes[hash];
    if (handler) handler();
  },

  init() {
    window.addEventListener('hashchange', () => this.navigate());
    this.navigate();
  }
};
