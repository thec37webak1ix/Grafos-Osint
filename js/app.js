(function () {
  document.addEventListener('DOMContentLoaded', async () => {
    const store = window.Grafos.Store;
    const canvas = new window.Grafos.Canvas();
    const ui = new window.Grafos.UIController(canvas);
    const dashboard = new window.Grafos.DashboardController(ui, canvas);
    ui.dashboard = dashboard;
    window.Grafos.UI = ui;
    window.Grafos.Dashboard = dashboard;

    store.subscribe((reason) => {
      if (reason === 'selection') {
        canvas.render();
        ui.renderInspector();
        ui.updateHistoryButtons();
      } else {
        ui.updateAll();
      }
    });

    const Cases = window.Grafos.Cases;
    Cases?.loadMeta();

    // Start on Main Projects Hub without auto-entering any single project
    dashboard.switchView('projects', { silent: true });
    ui.updateAll();

    // Initialize IndexedDB & migrate/seed starter projects without opening one
    const legacyGraph = await store.initStorage();
    if (Cases) {
      let initializedOnce = false;
      try {
        initializedOnce = Boolean(localStorage.getItem('grafos_initialized_once'));
      } catch { /* ignore */ }

      if (Cases.meta.cases.length === 0) {
        if (legacyGraph && ((legacyGraph.nodes?.length || 0) > 0 || (legacyGraph.notes?.length || 0) > 0 || (legacyGraph.groups?.length || 0) > 0)) {
          await Cases.createCase(legacyGraph.projectTitle || 'Investigación Principal', legacyGraph, { open: false });
        } else if (!initializedOnce) {
          try { localStorage.setItem('grafos_initialized_once', '1'); } catch { /* ignore */ }
          const demoFld = Cases.createFolder('Investigaciones Demo', '#22d3ee');
          await Cases.createCase(
            'Caso Demo — Red de Infraestructura',
            window.Grafos.createDemoGraph(),
            { open: false, folderId: demoFld?.id || null }
          );
        }
      }

      // Hydrate stats metadata for any existing cases missing it
      let hydratedAny = false;
      for (const c of Cases.meta.cases) {
        if (!c.stats || typeof c.stats.nodes !== 'number') {
          const d = await Cases.loadCaseData(c.id);
          if (d) {
            await Cases.saveCaseData(c.id, d);
            hydratedAny = true;
          }
        }
      }
      if (hydratedAny) Cases.saveMeta();

      ui.updateAll();
    }
  });
})();
