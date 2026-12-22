import { initializeAnchors, initializeNavigation } from './story/navigation';
import { initializePrinting } from './story/printing';
import { initializeReveal } from './story/reveal';
import { initializeSplitDemo } from './story/split-demo';
import { initializePreviewSlot } from './story/preview-slot';
import { initializeWorkPreview } from './story/work-preview';
import { initializeContact } from './story/contact';
import { initializeExhibitViewer } from './story/viewer';
import { initializeViewOffer } from './story/view-offer';
import { initializeFullscreenMemory } from './story/fullscreen';
import { initializeViewMenu } from './story/view-menu';
import { initializeRenderBudget } from './story/render-budget';
import { initializeSheetPager } from './story/sheet-pager';

let dispose = () => {};
function initializeStory() {
  dispose();
  if (!document.querySelector('.story-body')) return;
  const controller = new AbortController();
  dispose = () => controller.abort();
  initializeRenderBudget(controller.signal);
  initializeAnchors(controller.signal);
  initializeNavigation(controller.signal);
  initializeSheetPager(controller.signal);
  initializeReveal(controller.signal);
  initializeSplitDemo(controller.signal);
  initializePreviewSlot(controller.signal);
  initializeWorkPreview(controller.signal);
  initializeContact(controller.signal);
  initializeFullscreenMemory(controller.signal);
  initializeExhibitViewer(controller.signal);
  initializeViewMenu(controller.signal);
  initializeViewOffer(controller.signal);
  initializePrinting(controller.signal);
}

initializeStory();
window.addEventListener('pageshow', event => { if (event.persisted) initializeStory(); });
window.addEventListener('pagehide', () => dispose());
