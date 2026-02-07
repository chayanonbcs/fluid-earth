# Fluid Earth Iframe Integration Guide

This guide explains how to embed Fluid Earth as an iframe in your Next.js application (or any web application) with **full control from your Next.js app**.

> **💡 Quick Test**: See `NEXTJS_IFRAME_TEST.md` for a complete localhost testing setup!

## Overview

Fluid Earth can be embedded as an iframe and controlled via postMessage API. You can:
- **Hide all default UI controls** in the iframe
- **Control everything from your Next.js app** (datasets, dates, views, projections, administrative levels)
- **Receive updates** when the user interacts with the map
- **Build your own custom UI** in Next.js while the map renders in the iframe

## Architecture

```
┌─────────────────────────────────────┐
│  Your Next.js App (Parent Window)   │
│  ┌───────────────────────────────┐  │
│  │  Your Custom Controls/UI      │  │
│  │  - Dataset Selector            │  │
│  │  - Date Picker                 │  │
│  │  - Zoom Controls              │  │
│  │  - Projection Selector         │  │
│  └───────────────────────────────┘  │
│           │ postMessage              │
│           ▼                          │
│  ┌───────────────────────────────┐  │
│  │  Fluid Earth Iframe            │  │
│  │  (No UI, just the map)        │  │
│  └───────────────────────────────┘  │
└─────────────────────────────────────┘
```

## Setup

### 1. Build Fluid Earth

First, build the Fluid Earth application:

```bash
pnpm install
pnpm run build
```

This will create a `dist` folder with the built application.

### 2. Deploy Fluid Earth

Deploy the `dist` folder to a web server. You can use:
- Static hosting (Netlify, Vercel, GitHub Pages, etc.)
- Your own web server
- CDN

Note the URL where Fluid Earth is hosted (e.g., `https://fluid-earth.example.com`).

### 3. Embed in Next.js

In your Next.js application, create a component to embed Fluid Earth:

```tsx
'use client';

import { useEffect, useRef, useState, useCallback } from 'react';

interface FluidEarthProps {
  className?: string;
  fluidEarthUrl?: string; // URL where Fluid Earth is hosted
  hideDefaultUI?: boolean; // Hide default Fluid Earth UI
}

interface FluidEarthState {
  dataset: string | null;
  date: string | null;
  center: { lat: number; lon: number } | null;
  zoom: number | null;
  projection: string | null;
  administrativeLevel: string | null;
}

export default function FluidEarth({ 
  className = '',
  fluidEarthUrl = 'https://fluid-earth.example.com',
  hideDefaultUI = true
}: FluidEarthProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [isReady, setIsReady] = useState(false);
  const [state, setState] = useState<FluidEarthState>({
    dataset: null,
    date: null,
    center: null,
    zoom: null,
    projection: null,
    administrativeLevel: null,
  });

  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;

    const handleMessage = (event: MessageEvent) => {
      // Verify origin for security (adjust to your Fluid Earth URL)
      // if (event.origin !== 'https://fluid-earth.example.com') return;

      const { source, type, ...data } = event.data;

      if (source === 'fluid-earth') {
        switch (type) {
          case 'ready':
            setIsReady(true);
            console.log('Fluid Earth is ready');
            // Optionally hide UI after ready
            if (hideDefaultUI) {
              hideFluidEarthUI(iframe);
            }
            break;
          
          case 'datasetChanged':
            setState(prev => ({ ...prev, dataset: data.dataset }));
            break;
          
          case 'dateChanged':
            setState(prev => ({ ...prev, date: data.date }));
            break;
          
          case 'viewChanged':
            setState(prev => ({ 
              ...prev, 
              center: data.center, 
              zoom: data.zoom 
            }));
            break;
          
          case 'projectionChanged':
            setState(prev => ({ ...prev, projection: data.projection }));
            break;
          
          case 'administrativeLevelChanged':
            setState(prev => ({ ...prev, administrativeLevel: data.level }));
            break;
        }
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [hideDefaultUI]);

  // Hide default UI by injecting CSS
  const hideFluidEarthUI = (iframe: HTMLIFrameElement) => {
    try {
      const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!iframeDoc) return;

      const style = iframeDoc.createElement('style');
      style.textContent = `
        /* Hide all menus and controls */
        nav, .drawer, .menu, aside {
          display: none !important;
        }
        /* Keep only the map */
        main {
          width: 100% !important;
          height: 100% !important;
        }
      `;
      iframeDoc.head.appendChild(style);
    } catch (e) {
      // Cross-origin restriction - use kiosk mode instead
      console.warn('Cannot hide UI due to CORS. Use kiosk mode or deploy on same domain.');
    }
  };

  // Send commands to Fluid Earth
  const sendCommand = useCallback((type: string, payload: any) => {
    const iframe = iframeRef.current;
    if (!iframe || !isReady) {
      console.warn('Fluid Earth not ready yet');
      return;
    }

    iframe.contentWindow?.postMessage(
      {
        source: 'fluid-earth-parent',
        type,
        ...payload,
      },
      '*' // In production, specify the Fluid Earth origin
    );
  }, [isReady]);

  // Control methods - use these in your Next.js UI
  const setDataset = useCallback((datasetName: string) => {
    sendCommand('setDataset', { dataset: datasetName });
  }, [sendCommand]);

  const setDate = useCallback((date: Date | string) => {
    const dateStr = typeof date === 'string' ? date : date.toISOString();
    sendCommand('setDate', { date: dateStr });
  }, [sendCommand]);

  const setView = useCallback((center: { lat: number; lon: number }, zoom?: number) => {
    sendCommand('setView', { center, zoom });
  }, [sendCommand]);

  const setProjection = useCallback((projection: string) => {
    sendCommand('setProjection', { projection });
  }, [sendCommand]);

  const setAdministrativeLevel = useCallback((level: 'provinces' | 'districts' | 'subdistricts') => {
    sendCommand('setAdministrativeLevel', { level });
  }, [sendCommand]);

  // Expose control methods (you can use these in your Next.js components)
  // Or use React Context to share these methods

  return (
    <div className={className} style={{ position: 'relative', width: '100%', height: '100%' }}>
      <iframe
        ref={iframeRef}
        src={hideDefaultUI ? `${fluidEarthUrl}#kmode=true` : fluidEarthUrl}
        style={{
          width: '100%',
          height: '100%',
          border: 'none',
        }}
        title="Fluid Earth"
        allow="fullscreen"
      />
      
      {/* Your custom controls can go here or in parent component */}
      {!isReady && (
        <div style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          color: 'white',
          fontSize: '18px'
        }}>
          Loading Fluid Earth...
        </div>
      )}
    </div>
  );
}

// Export control methods for use in other components
export type FluidEarthControls = {
  setDataset: (name: string) => void;
  setDate: (date: Date | string) => void;
  setView: (center: { lat: number; lon: number }, zoom?: number) => void;
  setProjection: (projection: string) => void;
  setAdministrativeLevel: (level: 'provinces' | 'districts' | 'subdistricts') => void;
  isReady: boolean;
  state: FluidEarthState;
};
```

### 4. Use in Your Next.js Pages

```tsx
import FluidEarth from '@/components/FluidEarth';

export default function WeatherPage() {
  return (
    <div style={{ width: '100vw', height: '100vh' }}>
      <FluidEarth 
        fluidEarthUrl="https://fluid-earth.example.com"
      />
    </div>
  );
}
```

## API Reference

### Messages from Parent to Iframe

Send these messages to control Fluid Earth:

#### `setDataset`
```javascript
{
  source: 'fluid-earth-parent',
  type: 'setDataset',
  dataset: 'temperature at 2 m above ground'
}
```

Available datasets include:
- `'temperature at 2 m above ground'`
- `'wind at 10 m above ground'`
- `'precipitation 1 day'`
- And many more (see the app's dataset menu)

#### `setDate`
```javascript
{
  source: 'fluid-earth-parent',
  type: 'setDate',
  date: '2024-01-01T00:00:00Z' // ISO 8601 format
}
```

#### `setView`
```javascript
{
  source: 'fluid-earth-parent',
  type: 'setView',
  center: { lat: 40, lon: -100 }, // latitude and longitude
  zoom: 2 // optional, zoom level
}
```

#### `setProjection`
```javascript
{
  source: 'fluid-earth-parent',
  type: 'setProjection',
  projection: 'vertical-perspective' // projection name
}
```

Available projections:
- `'vertical-perspective'` (globe view)
- `'equirectangular'` (wall map)
- `'orthographic'`
- `'stereographic'`
- And more (see the app's projection menu)

#### `setAdministrativeLevel`
```javascript
{
  source: 'fluid-earth-parent',
  type: 'setAdministrativeLevel',
  level: 'provinces' // or 'districts' or 'subdistricts'
}
```

Controls which administrative boundary level to display (Thailand-specific).

### Messages from Iframe to Parent

Listen for these messages to track user interactions:

#### `ready`
```javascript
{
  source: 'fluid-earth',
  type: 'ready'
}
```
Sent when Fluid Earth is fully loaded and ready to receive commands.

#### `datasetChanged`
```javascript
{
  source: 'fluid-earth',
  type: 'datasetChanged',
  dataset: 'temperature at 2 m above ground'
}
```

#### `dateChanged`
```javascript
{
  source: 'fluid-earth',
  type: 'dateChanged',
  date: '2024-01-01T00:00:00Z'
}
```

#### `viewChanged`
```javascript
{
  source: 'fluid-earth',
  type: 'viewChanged',
  center: { lat: 40, lon: -100 },
  zoom: 2
}
```

#### `projectionChanged`
```javascript
{
  source: 'fluid-earth',
  type: 'projectionChanged',
  projection: 'vertical-perspective'
}
```

#### `administrativeLevelChanged`
```javascript
{
  source: 'fluid-earth',
  type: 'administrativeLevelChanged',
  level: 'provinces' // or 'districts' or 'subdistricts'
}
```

## Security Considerations

1. **Origin Verification**: Always verify the `event.origin` in your message handlers to prevent XSS attacks:
   ```javascript
   if (event.origin !== 'https://fluid-earth.example.com') return;
   ```

2. **CSP Headers**: Configure Content Security Policy headers on your Fluid Earth deployment to restrict which domains can embed it.

3. **HTTPS**: Always use HTTPS for both the parent application and the Fluid Earth iframe.

## Troubleshooting

### Iframe not loading
- Check that the Fluid Earth URL is correct and accessible
- Verify CORS headers allow embedding
- Check browser console for errors

### Messages not working
- Ensure both windows are using the same protocol (http/https)
- Verify message source identifiers match (`'fluid-earth'` and `'fluid-earth-parent'`)
- Check browser console for postMessage errors

### State not syncing
- Wait for the `ready` message before sending commands
- Check that message format matches the API exactly
- Verify dataset/projection names match exactly (case-sensitive)

## Example: Full Integration

Here's a complete example with state management:

```tsx
'use client';

import { useEffect, useRef, useState, useCallback } from 'react';

interface FluidEarthState {
  dataset: string | null;
  date: string | null;
  center: { lat: number; lon: number } | null;
  zoom: number | null;
  projection: string | null;
  administrativeLevel: string | null;
}

export default function FluidEarthContainer() {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [isReady, setIsReady] = useState(false);
  const [state, setState] = useState<FluidEarthState>({
    dataset: null,
    date: null,
    center: null,
    zoom: null,
    projection: null,
    administrativeLevel: null,
  });

  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;

    const handleMessage = (event: MessageEvent) => {
      // Verify origin for security
      // if (event.origin !== 'https://fluid-earth.example.com') return;

      const { source, type, ...data } = event.data;

      if (source === 'fluid-earth') {
        switch (type) {
          case 'ready':
            setIsReady(true);
            break;
          case 'datasetChanged':
            setState(prev => ({ ...prev, dataset: data.dataset }));
            break;
          case 'dateChanged':
            setState(prev => ({ ...prev, date: data.date }));
            break;
          case 'viewChanged':
            setState(prev => ({ 
              ...prev, 
              center: data.center, 
              zoom: data.zoom 
            }));
            break;
          case 'projectionChanged':
            setState(prev => ({ ...prev, projection: data.projection }));
            break;
          case 'administrativeLevelChanged':
            setState(prev => ({ ...prev, administrativeLevel: data.level }));
            break;
        }
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const sendCommand = useCallback((type: string, payload: any) => {
    if (!isReady || !iframeRef.current) return;
    
    iframeRef.current.contentWindow?.postMessage(
      { source: 'fluid-earth-parent', type, ...payload },
      '*' // In production, specify the Fluid Earth origin
    );
  }, [isReady]);

  // Your custom control methods
  const setDataset = useCallback((name: string) => {
    sendCommand('setDataset', { dataset: name });
  }, [sendCommand]);

  const setDate = useCallback((date: Date | string) => {
    sendCommand('setDate', { date: typeof date === 'string' ? date : date.toISOString() });
  }, [sendCommand]);

  const setView = useCallback((center: { lat: number; lon: number }, zoom?: number) => {
    sendCommand('setView', { center, zoom });
  }, [sendCommand]);

  const setProjection = useCallback((projection: string) => {
    sendCommand('setProjection', { projection });
  }, [sendCommand]);

  const setAdministrativeLevel = useCallback((level: 'provinces' | 'districts' | 'subdistricts') => {
    sendCommand('setAdministrativeLevel', { level });
  }, [sendCommand]);

  return (
    <div style={{ width: '100vw', height: '100vh', position: 'relative', display: 'flex' }}>
      {/* Your custom control panel */}
      <div style={{
        width: '300px',
        background: '#1a1a1a',
        color: 'white',
        padding: '20px',
        overflowY: 'auto'
      }}>
        <h2>Map Controls</h2>
        
        {/* Dataset Selector */}
        <div style={{ marginBottom: '20px' }}>
          <label>Dataset:</label>
          <select 
            value={state.dataset || ''} 
            onChange={(e) => setDataset(e.target.value)}
            style={{ width: '100%', padding: '8px', marginTop: '5px' }}
          >
            <option value="temperature at 2 m above ground">Temperature</option>
            <option value="wind at 10 m above ground">Wind</option>
            <option value="precipitation 1 day">Precipitation</option>
          </select>
        </div>

        {/* Date Picker */}
        <div style={{ marginBottom: '20px' }}>
          <label>Date:</label>
          <input
            type="datetime-local"
            value={state.date ? new Date(state.date).toISOString().slice(0, 16) : ''}
            onChange={(e) => setDate(new Date(e.target.value))}
            style={{ width: '100%', padding: '8px', marginTop: '5px' }}
          />
        </div>

        {/* Administrative Level */}
        <div style={{ marginBottom: '20px' }}>
          <label>Boundary Level:</label>
          <select
            value={state.administrativeLevel || 'provinces'}
            onChange={(e) => setAdministrativeLevel(e.target.value as any)}
            style={{ width: '100%', padding: '8px', marginTop: '5px' }}
          >
            <option value="provinces">Provinces</option>
            <option value="districts">Districts</option>
            <option value="subdistricts">Subdistricts</option>
          </select>
        </div>

        {/* Projection Selector */}
        <div style={{ marginBottom: '20px' }}>
          <label>Projection:</label>
          <select
            value={state.projection || 'equirectangular'}
            onChange={(e) => setProjection(e.target.value)}
            style={{ width: '100%', padding: '8px', marginTop: '5px' }}
          >
            <option value="equirectangular">Wall Map</option>
            <option value="vertical-perspective">Globe</option>
            <option value="orthographic">Orthographic</option>
          </select>
        </div>

        {/* Zoom Controls */}
        {state.zoom && (
          <div style={{ marginBottom: '20px' }}>
            <label>Zoom: {state.zoom.toFixed(2)}</label>
            <input
              type="range"
              min="0.375"
              max="50"
              step="0.1"
              value={state.zoom}
              onChange={(e) => setView(state.center || { lat: 15, lon: 100 }, parseFloat(e.target.value))}
              style={{ width: '100%', marginTop: '5px' }}
            />
          </div>
        )}

        {/* Status */}
        <div style={{ marginTop: '20px', fontSize: '12px', opacity: 0.7 }}>
          <div>Status: {isReady ? 'Ready' : 'Loading...'}</div>
          {state.center && (
            <div>Center: {state.center.lat.toFixed(2)}, {state.center.lon.toFixed(2)}</div>
          )}
        </div>
      </div>

      {/* Fluid Earth iframe (no UI) */}
      <div style={{ flex: 1, position: 'relative' }}>
        <iframe
          ref={iframeRef}
          src="https://fluid-earth.example.com#kmode=true"
          style={{ width: '100%', height: '100%', border: 'none' }}
          title="Fluid Earth"
        />
        {!isReady && (
          <div style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            color: 'white',
            fontSize: '18px'
          }}>
            Loading map...
          </div>
        )}
      </div>
    </div>
  );
}
```

## Quick Start Summary

**Yes, this is absolutely possible!** Here's the workflow:

1. **Deploy Fluid Earth** to a static host (e.g., `https://fluid-earth.yourdomain.com`)
2. **Embed in Next.js** using an iframe
3. **Hide default UI** - Fluid Earth automatically enables kiosk mode when in iframe (or use `#kmode=true`)
4. **Control everything from Next.js** using postMessage API:
   - `setDataset()` - Change what data is displayed
   - `setDate()` - Change the time
   - `setView()` - Pan and zoom
   - `setProjection()` - Change map projection
   - `setAdministrativeLevel()` - Switch between provinces/districts/subdistricts
5. **Receive updates** when user interacts with map (pan, zoom, etc.)

The iframe becomes a "headless" map renderer - you build all the UI controls in Next.js!

## Key Benefits

✅ **Full control** - All UI/logic in your Next.js app  
✅ **Clean separation** - Map rendering isolated in iframe  
✅ **Easy updates** - Update Fluid Earth independently  
✅ **Custom branding** - Your Next.js app controls the entire UX  
✅ **State management** - Use React state, Redux, Zustand, etc. in Next.js  

## Support

For questions or issues, please refer to the main Fluid Earth repository or contact the development team.

