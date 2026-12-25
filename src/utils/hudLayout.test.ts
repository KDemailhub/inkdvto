import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HudDrawerState,
  partitionHudTools,
  reduceHudDrawerState,
  resolveHudErgonomicAnchors,
  shouldShowEdgeZoomRail,
} from './hudLayout';

test('reduceHudDrawerState enforces mutual exclusivity between inspector and scenarios', () => {
  const initial: HudDrawerState = {
    panel: 'none',
    sectionId: 'sculpt',
    zenCollapsed: false,
  };

  const openInspector = reduceHudDrawerState(initial, {
    type: 'select_section',
    sectionId: 'growth',
  });
  assert.equal(openInspector.panel, 'inspector');
  assert.equal(openInspector.sectionId, 'growth');

  // Opening scenarios closes inspector cleanly
  const openScenarios = reduceHudDrawerState(openInspector, {
    type: 'toggle_scenarios',
  });
  assert.equal(openScenarios.panel, 'scenarios');
  assert.equal(openScenarios.sectionId, 'growth');

  // Tapping scenarios again closes it
  const closed = reduceHudDrawerState(openScenarios, {
    type: 'toggle_scenarios',
  });
  assert.equal(closed.panel, 'none');
});

test('reduceHudDrawerState toggles active section closed on repeat tap and switches on different section', () => {
  const openSculpt: HudDrawerState = {
    panel: 'inspector',
    sectionId: 'sculpt',
    zenCollapsed: false,
  };

  const switchDisplay = reduceHudDrawerState(openSculpt, {
    type: 'select_section',
    sectionId: 'display',
  });
  assert.equal(switchDisplay.panel, 'inspector');
  assert.equal(switchDisplay.sectionId, 'display');

  const closeDisplay = reduceHudDrawerState(switchDisplay, {
    type: 'select_section',
    sectionId: 'display',
  });
  assert.equal(closeDisplay.panel, 'none');
  assert.equal(closeDisplay.sectionId, 'display');
});

test('reduceHudDrawerState zen mode closes open drawers and restores cleanly on drawer tap', () => {
  const openInspector: HudDrawerState = {
    panel: 'inspector',
    sectionId: 'tooth',
    zenCollapsed: false,
  };

  const zen = reduceHudDrawerState(openInspector, { type: 'toggle_zen' });
  assert.equal(zen.zenCollapsed, true);
  assert.equal(zen.panel, 'none');

  // Opening scenarios from zen exits zen cleanly
  const backFromZen = reduceHudDrawerState(zen, { type: 'toggle_scenarios' });
  assert.equal(backFromZen.zenCollapsed, false);
  assert.equal(backFromZen.panel, 'scenarios');
});

test('resolveHudErgonomicAnchors mirrors tablet drawer and zoom rail for one-handed L/R ergonomics', () => {
  const rightTablet = resolveHudErgonomicAnchors('right', 'tablet');
  assert.equal(rightTablet.drawerAnchor, 'right');
  assert.equal(rightTablet.zoomRailSide, 'left');
  assert.equal(rightTablet.dockJustify, 'end');

  const leftTablet = resolveHudErgonomicAnchors('left', 'tablet');
  assert.equal(leftTablet.drawerAnchor, 'left');
  assert.equal(leftTablet.zoomRailSide, 'right');
  assert.equal(leftTablet.dockJustify, 'start');

  const rightDesktop = resolveHudErgonomicAnchors('right', 'desktop');
  assert.equal(rightDesktop.drawerAnchor, 'right');
  assert.equal(rightDesktop.zoomRailSide, 'left');
  assert.equal(rightDesktop.dockJustify, 'center');
});

test('partitionHudTools keeps primary buttons within touch-safe limits per form factor', () => {
  const tools = ['move', 'mark', 'arch', 'ipr', 'pan', 'measure'];

  const mobile = partitionHudTools(tools, 'mobile');
  assert.deepEqual(mobile.primary, ['move', 'mark']);
  assert.deepEqual(mobile.overflow, ['arch', 'ipr', 'pan', 'measure']);

  const tablet = partitionHudTools(tools, 'tablet');
  assert.equal(tablet.primary.length, 4);
  assert.deepEqual(tablet.overflow, ['pan', 'measure']);

  const desktop = partitionHudTools(tools, 'desktop');
  assert.equal(desktop.primary.length, 6);
  assert.equal(desktop.overflow.length, 0);
});

test('shouldShowEdgeZoomRail hides floating zoom rail on compact mobile phones only', () => {
  assert.equal(shouldShowEdgeZoomRail('mobile'), false);
  assert.equal(shouldShowEdgeZoomRail('tablet'), true);
  assert.equal(shouldShowEdgeZoomRail('desktop'), true);
});
