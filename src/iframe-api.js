/**
 * Iframe API for Fluid Earth
 * 
 * This module provides postMessage-based communication between the Fluid Earth
 * iframe and its parent window (e.g., a Next.js application).
 * 
 * Messages from parent to iframe:
 * - { source: 'fluid-earth-parent', type: 'setDataset', dataset: 'temperature at 2 m above ground' }
 * - { source: 'fluid-earth-parent', type: 'setDate', date: '2024-01-01T00:00:00Z' }
 * - { source: 'fluid-earth-parent', type: 'setView', center: { lat: 40, lon: -100 }, zoom: 2 }
 * - { source: 'fluid-earth-parent', type: 'setProjection', projection: 'vertical-perspective' }
 * - { source: 'fluid-earth-parent', type: 'setAdministrativeLevel', level: 'provinces' | 'districts' | 'subdistricts' }
 * 
 * Messages from iframe to parent:
 * - { source: 'fluid-earth', type: 'ready' } - when the app is fully loaded
 * - { source: 'fluid-earth', type: 'datasetChanged', dataset: '...' }
 * - { source: 'fluid-earth', type: 'dateChanged', date: '...' }
 * - { source: 'fluid-earth', type: 'viewChanged', center: { lat, lon }, zoom: ... }
 * - { source: 'fluid-earth', type: 'projectionChanged', projection: '...' }
 */

/**
 * Check if the app is running in an iframe
 */
export function isInIframe() {
  try {
    return window.self !== window.top;
  } catch (e) {
    // Cross-origin iframe
    return true;
  }
}

/**
 * Send a message to the parent window
 */
export function sendToParent(message) {
  if (isInIframe() && window.parent) {
    window.parent.postMessage(
      {
        source: 'fluid-earth',
        ...message,
      },
      '*' // In production, you might want to specify the origin
    );
  }
}

/**
 * Listen for messages from the parent window
 */
export function listenFromParent(handler) {
  const messageHandler = (event) => {
    // Optional: verify event.origin for security
    // if (event.origin !== 'https://your-nextjs-app.com') return;
    
    // Debug logging
    if (event.data) {
      console.log('[Fluid Earth] Received message:', event.data);
      console.log('[Fluid Earth] Message source:', event.data.source);
      console.log('[Fluid Earth] Expected source: fluid-earth-parent');
    }
    
    if (event.data && event.data.source === 'fluid-earth-parent') {
      console.log('[Fluid Earth] ✅ Message source matches, processing...');
      handler(event.data);
    } else if (event.data && event.data.type) {
      console.log('[Fluid Earth] ⚠️ Message received but source mismatch or missing source field');
      console.log('[Fluid Earth] Full event.data:', JSON.stringify(event.data, null, 2));
    }
  };

  window.addEventListener('message', messageHandler);
  
  return () => {
    window.removeEventListener('message', messageHandler);
  };
}

/**
 * Initialize iframe API and send ready signal
 */
export function initIframeAPI() {
  if (isInIframe()) {
    // Send ready signal when app is loaded
    if (document.readyState === 'complete') {
      sendToParent({ type: 'ready' });
    } else {
      window.addEventListener('load', () => {
        sendToParent({ type: 'ready' });
      });
    }
  }
}

/**
 * Create an iframe API handler that can be integrated into the app
 * @param {Object} callbacks - Object with callbacks for handling parent messages
 * @param {Function} callbacks.onSetDataset - Called with dataset name
 * @param {Function} callbacks.onSetDate - Called with Date object
 * @param {Function} callbacks.onSetView - Called with { center: { lat, lon }, zoom }
 * @param {Function} callbacks.onSetProjection - Called with projection name
 * @param {Function} callbacks.onSetAdministrativeLevel - Called with level ('provinces', 'districts', or 'subdistricts')
 * @returns {Function} Cleanup function to remove listeners
 */
export function createIframeAPIHandler(callbacks) {
  if (!isInIframe()) {
    return () => {}; // Return no-op cleanup if not in iframe
  }

  const cleanup = listenFromParent((message) => {
    console.log('[iframe-api] Processing message type:', message.type);
    switch (message.type) {
      case 'setDataset':
        console.log('[iframe-api] setDataset message, dataset:', message.dataset);
        if (callbacks.onSetDataset && message.dataset) {
          console.log('[iframe-api] Calling onSetDataset callback');
          callbacks.onSetDataset(message.dataset);
        } else {
          console.warn('[iframe-api] ⚠️ Missing callback or dataset:', {
            hasCallback: !!callbacks.onSetDataset,
            dataset: message.dataset
          });
        }
        break;
      
      case 'setDate':
        if (callbacks.onSetDate && message.date) {
          const date = new Date(message.date);
          if (!isNaN(date.getTime())) {
            callbacks.onSetDate(date);
          }
        }
        break;
      
      case 'setView':
        if (callbacks.onSetView && message.center) {
          callbacks.onSetView({
            center: message.center,
            zoom: message.zoom,
          });
        }
        break;
      
      case 'setProjection':
        if (callbacks.onSetProjection && message.projection) {
          callbacks.onSetProjection(message.projection);
        }
        break;
      
      case 'setAdministrativeLevel':
        if (callbacks.onSetAdministrativeLevel && message.level) {
          const validLevels = ['provinces', 'districts', 'subdistricts'];
          if (validLevels.includes(message.level)) {
            callbacks.onSetAdministrativeLevel(message.level);
          }
        }
        break;
    }
  });

  return cleanup;
}

