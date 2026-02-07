# Testing Fluid Earth Iframe Integration Locally

This guide shows you how to test the Fluid Earth iframe integration with a Next.js app running on localhost.

## Setup Instructions

### 1. Start Fluid Earth on Localhost

In your Fluid Earth project directory:

```bash
# Install dependencies (if not already done)
pnpm install

# Start the development server
pnpm run dev
```

Fluid Earth will typically run on `http://localhost:5173` (or check the terminal output for the actual port).

### 2. Create Next.js Test Project

In a **new terminal/command prompt**, create a Next.js project:

```bash
# Create Next.js app
npx create-next-app@latest fluid-earth-test --typescript --tailwind --app --no-src-dir

# Navigate to the project
cd fluid-earth-test

# Install dependencies
npm install
```

### 3. Create Fluid Earth Component

Create a new file: `app/components/FluidEarth.tsx`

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

interface FluidEarthProps {
  fluidEarthUrl?: string;
}

export default function FluidEarth({ 
  fluidEarthUrl = 'http://localhost:5173' // Default to Fluid Earth dev server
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
      // For localhost testing, you can be more permissive with origin checking
      // In production, always verify: if (event.origin !== 'https://fluid-earth.example.com') return;

      const { source, type, ...data } = event.data;

      if (source === 'fluid-earth') {
        switch (type) {
          case 'ready':
            setIsReady(true);
            console.log('✅ Fluid Earth is ready!');
            break;
          case 'datasetChanged':
            setState(prev => ({ ...prev, dataset: data.dataset }));
            console.log('📊 Dataset changed:', data.dataset);
            break;
          case 'dateChanged':
            setState(prev => ({ ...prev, date: data.date }));
            console.log('📅 Date changed:', data.date);
            break;
          case 'viewChanged':
            setState(prev => ({ 
              ...prev, 
              center: data.center, 
              zoom: data.zoom 
            }));
            console.log('🗺️ View changed:', data.center, data.zoom);
            break;
          case 'projectionChanged':
            setState(prev => ({ ...prev, projection: data.projection }));
            console.log('🌍 Projection changed:', data.projection);
            break;
          case 'administrativeLevelChanged':
            setState(prev => ({ ...prev, administrativeLevel: data.level }));
            console.log('📍 Administrative level changed:', data.level);
            break;
        }
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const sendCommand = useCallback((type: string, payload: any) => {
    const iframe = iframeRef.current;
    if (!iframe || !isReady) {
      console.warn('⚠️ Fluid Earth not ready yet');
      return;
    }

    iframe.contentWindow?.postMessage(
      {
        source: 'fluid-earth-parent',
        type,
        ...payload,
      },
      '*' // For localhost, '*' is acceptable. In production, use specific origin.
    );
    console.log('📤 Sent command:', type, payload);
  }, [isReady]);

  // Control methods
  const setDataset = useCallback((name: string) => {
    sendCommand('setDataset', { dataset: name });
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

  return (
    <div style={{ width: '100vw', height: '100vh', display: 'flex', position: 'relative' }}>
      {/* Control Panel */}
      <div style={{
        width: '320px',
        background: '#1a1a1a',
        color: 'white',
        padding: '20px',
        overflowY: 'auto',
        borderRight: '1px solid #333'
      }}>
        <h2 style={{ marginTop: 0, marginBottom: '20px' }}>Fluid Earth Controls</h2>
        
        {/* Status */}
        <div style={{ 
          padding: '10px', 
          background: isReady ? '#0a5' : '#f50', 
          borderRadius: '5px',
          marginBottom: '20px',
          textAlign: 'center',
          fontWeight: 'bold'
        }}>
          {isReady ? '✅ Ready' : '⏳ Loading...'}
        </div>

        {/* Dataset Selector */}
        <div style={{ marginBottom: '20px' }}>
          <label style={{ display: 'block', marginBottom: '5px', fontSize: '14px' }}>
            Dataset:
          </label>
          <select 
            value={state.dataset || ''} 
            onChange={(e) => setDataset(e.target.value)}
            style={{ 
              width: '100%', 
              padding: '8px', 
              background: '#2a2a2a',
              color: 'white',
              border: '1px solid #444',
              borderRadius: '4px'
            }}
          >
            <option value="">Select dataset...</option>
            <option value="temperature at 2 m above ground">Temperature at 2 m</option>
            <option value="wind speed at 10 m above ground">Wind Speed at 10 m</option>
            <option value="precipitation in previous hour">Precipitation (hourly)</option>
            <option value="average precipitation per day">Average Precipitation (daily)</option>
            <option value="mean sea level pressure">Mean Sea Level Pressure</option>
            <option value="relative humidity at 2 m above ground">Relative Humidity at 2 m</option>
            <option value="total cloud water">Total Cloud Water</option>
            <option value="sea surface temperature">Sea Surface Temperature</option>
          </select>
        </div>

        {/* Date Picker */}
        <div style={{ marginBottom: '20px' }}>
          <label style={{ display: 'block', marginBottom: '5px', fontSize: '14px' }}>
            Date:
          </label>
          <input
            type="datetime-local"
            value={state.date ? new Date(state.date).toISOString().slice(0, 16) : ''}
            onChange={(e) => setDate(new Date(e.target.value))}
            style={{ 
              width: '100%', 
              padding: '8px',
              background: '#2a2a2a',
              color: 'white',
              border: '1px solid #444',
              borderRadius: '4px'
            }}
          />
        </div>

        {/* Administrative Level */}
        <div style={{ marginBottom: '20px' }}>
          <label style={{ display: 'block', marginBottom: '5px', fontSize: '14px' }}>
            Boundary Level:
          </label>
          <select
            value={state.administrativeLevel || 'provinces'}
            onChange={(e) => setAdministrativeLevel(e.target.value as any)}
            style={{ 
              width: '100%', 
              padding: '8px',
              background: '#2a2a2a',
              color: 'white',
              border: '1px solid #444',
              borderRadius: '4px'
            }}
          >
            <option value="provinces">Provinces</option>
            <option value="districts">Districts</option>
            <option value="subdistricts">Subdistricts</option>
          </select>
        </div>

        {/* Projection Selector */}
        <div style={{ marginBottom: '20px' }}>
          <label style={{ display: 'block', marginBottom: '5px', fontSize: '14px' }}>
            Projection:
          </label>
          <select
            value={state.projection || 'equirectangular'}
            onChange={(e) => setProjection(e.target.value)}
            style={{ 
              width: '100%', 
              padding: '8px',
              background: '#2a2a2a',
              color: 'white',
              border: '1px solid #444',
              borderRadius: '4px'
            }}
          >
            <option value="equirectangular">Wall Map</option>
            <option value="vertical-perspective">Globe</option>
            <option value="orthographic">Orthographic</option>
            <option value="stereographic">Stereographic</option>
          </select>
        </div>

        {/* Zoom Controls */}
        {state.zoom !== null && (
          <div style={{ marginBottom: '20px' }}>
            <label style={{ display: 'block', marginBottom: '5px', fontSize: '14px' }}>
              Zoom: {state.zoom.toFixed(2)}
            </label>
            <input
              type="range"
              min="0.375"
              max="50"
              step="0.1"
              value={state.zoom}
              onChange={(e) => setView(state.center || { lat: 15, lon: 100 }, parseFloat(e.target.value))}
              style={{ width: '100%' }}
            />
          </div>
        )}

        {/* Quick Actions */}
        <div style={{ marginTop: '30px', paddingTop: '20px', borderTop: '1px solid #333' }}>
          <h3 style={{ fontSize: '16px', marginBottom: '10px' }}>Quick Actions</h3>
          <button
            onClick={() => setView({ lat: 15, lon: 100 }, 10)}
            style={{
              width: '100%',
              padding: '10px',
              marginBottom: '10px',
              background: '#0066cc',
              color: 'white',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer'
            }}
          >
            Focus on Thailand
          </button>
          <button
            onClick={() => setDate(new Date())}
            style={{
              width: '100%',
              padding: '10px',
              marginBottom: '10px',
              background: '#0066cc',
              color: 'white',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer'
            }}
          >
            Set to Today
          </button>
        </div>

        {/* Current State Display */}
        <div style={{ 
          marginTop: '20px', 
          padding: '10px', 
          background: '#2a2a2a',
          borderRadius: '4px',
          fontSize: '12px',
          opacity: 0.8
        }}>
          <div style={{ marginBottom: '5px' }}><strong>Current State:</strong></div>
          {state.dataset && <div>Dataset: {state.dataset}</div>}
          {state.date && <div>Date: {new Date(state.date).toLocaleString()}</div>}
          {state.administrativeLevel && <div>Level: {state.administrativeLevel}</div>}
          {state.projection && <div>Projection: {state.projection}</div>}
          {state.center && (
            <div>Center: {state.center.lat.toFixed(2)}, {state.center.lon.toFixed(2)}</div>
          )}
          {state.zoom !== null && <div>Zoom: {state.zoom.toFixed(2)}</div>}
        </div>
      </div>

      {/* Fluid Earth iframe */}
      <div style={{ flex: 1, position: 'relative', background: '#000' }}>
        <iframe
          ref={iframeRef}
          src={`${fluidEarthUrl}#kmode=true`}
          style={{ 
            width: '100%', 
            height: '100%', 
            border: 'none' 
          }}
          title="Fluid Earth"
          allow="fullscreen"
        />
        {!isReady && (
          <div style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            color: 'white',
            fontSize: '18px',
            background: 'rgba(0,0,0,0.7)',
            padding: '20px',
            borderRadius: '8px'
          }}>
            ⏳ Loading Fluid Earth...
          </div>
        )}
      </div>
    </div>
  );
}
```

### 4. Create Test Page

Create or update: `app/page.tsx`

```tsx
import FluidEarth from './components/FluidEarth';

export default function Home() {
  return (
    <main style={{ margin: 0, padding: 0, width: '100vw', height: '100vh', overflow: 'hidden' }}>
      <FluidEarth fluidEarthUrl="http://localhost:5173" />
    </main>
  );
}
```

### 5. Run Both Servers

**Terminal 1** - Fluid Earth:
```bash
cd fluid-earth
pnpm run dev
# Should run on http://localhost:5173
```

**Terminal 2** - Next.js:
```bash
cd fluid-earth-test
npm run dev
# Should run on http://localhost:3000
```

### 6. Test It!

1. Open `http://localhost:3000` in your browser
2. You should see:
   - Left panel: Control panel with all the controls
   - Right side: Fluid Earth map in iframe
3. Try the controls:
   - Change dataset
   - Change date
   - Switch administrative levels
   - Change projection
   - Adjust zoom

## Troubleshooting

### Messages not being received by Fluid Earth

If you see messages being sent from Next.js but nothing happens in Fluid Earth:

1. **Check Fluid Earth Console** (open DevTools on the iframe):
   - Right-click on the iframe → Inspect (or use browser DevTools)
   - Look for logs starting with `[Fluid Earth]` or `[iframe-api]`
   - You should see: `[Fluid Earth] Received message:` when messages arrive

2. **Verify Message Format**:
   - Messages MUST include `source: 'fluid-earth-parent'`
   - Check the Next.js console - you should see: `📤 Sent command: setDataset {dataset: '...'}`
   - Check Fluid Earth console - you should see: `[Fluid Earth] Received message:`

3. **Check if iframe is detected**:
   - In Fluid Earth console, look for: `[App.svelte] Setting up iframe API handler`
   - If you don't see this, Fluid Earth might not be detecting it's in an iframe

4. **Verify Dataset Names Match Exactly**:
   - In Fluid Earth console, you should see: `[App.svelte] Available datasets: [...]`
   - The dataset name must match EXACTLY (case-sensitive)
   - Common names: `'temperature at 2 m above ground'`, `'precipitation 1 day'`, `'wind at 10 m above ground'`

5. **Check Ready State**:
   - Make sure you see `✅ Fluid Earth is ready!` in Next.js console
   - Don't send commands before the ready message

### Iframe not loading
- Check that Fluid Earth is running on `http://localhost:5173`
- Check browser console for CORS errors
- Verify the port number matches

### CORS issues
- For localhost testing, CORS should work fine
- If you see CORS errors, make sure both are on `localhost` (not `127.0.0.1`)

### Debug Checklist

When messages aren't working, check these in order:

1. ✅ Is Fluid Earth running? (http://localhost:5173)
2. ✅ Is Next.js running? (http://localhost:3000)
3. ✅ Do you see `✅ Fluid Earth is ready!` in Next.js console?
4. ✅ Do you see `[App.svelte] Setting up iframe API handler` in Fluid Earth console?
5. ✅ When you change dataset, do you see `📤 Sent command:` in Next.js console?
6. ✅ Do you see `[Fluid Earth] Received message:` in Fluid Earth console?
7. ✅ Do you see `[iframe-api] Processing message type: setDataset` in Fluid Earth console?
8. ✅ Do you see `[App.svelte] onSetDataset called with:` in Fluid Earth console?
9. ✅ Does the dataset name match exactly? Check `[App.svelte] Available datasets:`

## Next Steps

Once localhost testing works:
1. Build Fluid Earth: `pnpm run build` in fluid-earth directory
2. Deploy Fluid Earth to a static host
3. Update the `fluidEarthUrl` in your Next.js component to the deployed URL
4. Deploy your Next.js app

## Example Console Output

When everything works, you should see in the browser console:
```
✅ Fluid Earth is ready!
📤 Sent command: setDataset {dataset: "temperature at 2 m above ground"}
📊 Dataset changed: temperature at 2 m above ground
📤 Sent command: setAdministrativeLevel {level: "districts"}
📍 Administrative level changed: districts
```

