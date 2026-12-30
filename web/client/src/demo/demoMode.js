/**
 * Demo mode: every screen works in the browser with made-up data and no server.
 * Switched on by VITE_DEMO=true when building. A normal build never loads any of
 * the made-up data, and hides the screens that have no server behind them yet.
 */
export const DEMO = import.meta.env.VITE_DEMO === 'true';
