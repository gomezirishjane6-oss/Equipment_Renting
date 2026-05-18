const ChartService = {
  charts: {},

  destroy(canvasId) {
    if (this.charts[canvasId]) {
      this.charts[canvasId].destroy();
      delete this.charts[canvasId];
    }
  },

  renderBookingsChart(canvasId, data) {
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;
    this.destroy(canvasId);
    this.charts[canvasId] = new Chart(ctx, {
      type: 'line',
      data,
      options: {
        maintainAspectRatio: false,
        responsive: true,
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true } }
      }
    });
    return this.charts[canvasId];
  },

  renderEarningsChart(canvasId, data) {
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;
    this.destroy(canvasId);
    this.charts[canvasId] = new Chart(ctx, {
      type: 'bar',
      data,
      options: {
        maintainAspectRatio: false,
        responsive: true,
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true } }
      }
    });
    return this.charts[canvasId];
  },

  renderPopularityChart(canvasId, data) {
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;
    this.destroy(canvasId);
    this.charts[canvasId] = new Chart(ctx, {
      type: 'doughnut',
      data,
      options: {
        maintainAspectRatio: false,
        responsive: true,
        plugins: { legend: { position: 'bottom' } }
      }
    });
    return this.charts[canvasId];
  }
};
