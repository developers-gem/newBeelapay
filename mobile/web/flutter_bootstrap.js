{{flutter_js}}
{{flutter_build_config}}
// Everything comes from this folder: no fonts or code from other sites.
_flutter.loader.load({
  config: { canvasKitBaseUrl: 'canvaskit/', canvasKitVariant: 'full', fontFallbackBaseUrl: 'fonts/' },
  onEntrypointLoaded: async (engine) => {
    const app = await engine.initializeEngine();
    document.getElementById('loading')?.remove();
    await app.runApp();
  },
});
