# Fluid Earth Iframe API - Complete Reference

This document lists all commands that Next.js (or any parent application) can send to Fluid Earth via postMessage.

## Message Format

All messages must follow this format:
```typescript
{
  source: 'fluid-earth-parent',  // Required: identifies message source
  type: 'command-name',          // Required: the command to execute
  // ... command-specific parameters
}
```

## Available Commands

### 1. `setDataset`

Change the displayed dataset (temperature, wind, precipitation, etc.).

**Message:**
```typescript
{
  source: 'fluid-earth-parent',
  type: 'setDataset',
  dataset: string  // Exact dataset name (case-sensitive)
}
```

**Example:**
```typescript
iframe.contentWindow?.postMessage({
  source: 'fluid-earth-parent',
  type: 'setDataset',
  dataset: 'temperature at 2 m above ground'
}, '*');
```

**Available Datasets:**
- `'average precipitation per day'`
- `'average precipitation per day anomaly'`
- `'average temperature at 2 m above ground'`
- `'average temperature at 2 m above ground anomaly'`
- `'carbon monoxide at surface'`
- `'dust at surface'`
- `'sulfur dioxide at surface'`
- `'convective available potential energy at surface'`
- `'total cloud water'`
- `'geopotential height at 10 mb'`
- `'geopotential height at 200 mb'`
- `'geopotential height at 300 mb'`
- `'geopotential height at 500 mb'`
- `'geopotential height at 850 mb'`
- `'geopotential height at surface'`
- `'mean sea level pressure'`
- `'total ozone'`
- `'total precipitable water'`
- `'precipitation in previous hour'`
- `'relative humidity at 10 mb'`
- `'relative humidity at 2 m above ground'`
- `'relative humidity at 200 mb'`
- `'relative humidity at 300 mb'`
- `'relative humidity at 500 mb'`
- `'relative humidity at 850 mb'`
- `'total relative humidity'`
- `'sunshine in previous hour'`
- `'temperature at 10 mb'`
- `'temperature at 2 m above ground'`
- `'temperature at 200 mb'`
- `'temperature at 300 mb'`
- `'temperature at 500 mb'`
- `'temperature at 850 mb'`
- `'wind speed at 10 m above ground'`
- `'wind speed at 10 mb'`
- `'wind speed at 200 mb'`
- `'wind speed at 300 mb'`
- `'wind speed at 500 mb'`
- `'wind speed at 850 mb'`
- `'primary wave direction (from)'`
- `'primary wave mean period'`
- `'significant wave height'`
- `'[v1] ocean surface currents speed'`
- `'ocean surface currents speed'`
- `'permafrost probability'`
- `'permafrost probability [low resolution]'`
- `'permafrost zones'`
- `'sea surface temperature'`
- `'none'` (clears the dataset)

**Note:** Dataset names must match **exactly** (case-sensitive). Check the Fluid Earth console for the full list when the iframe loads.

---

### 2. `setDate`

Change the date/time of the displayed data.

**Message:**
```typescript
{
  source: 'fluid-earth-parent',
  type: 'setDate',
  date: string  // ISO 8601 format: 'YYYY-MM-DDTHH:mm:ss.sssZ'
}
```

**Example:**
```typescript
// Set to a specific date
iframe.contentWindow?.postMessage({
  source: 'fluid-earth-parent',
  type: 'setDate',
  date: '2024-01-15T12:00:00.000Z'
}, '*');

// Set to current date
iframe.contentWindow?.postMessage({
  source: 'fluid-earth-parent',
  type: 'setDate',
  date: new Date().toISOString()
}, '*');
```

**Format:** ISO 8601 date string (e.g., `'2024-01-15T12:00:00.000Z'`)

**Note:** The date will be automatically adjusted to the nearest valid date for the current dataset.

---

### 3. `setView`

Change the map center and zoom level.

**Message:**
```typescript
{
  source: 'fluid-earth-parent',
  type: 'setView',
  center: {
    lat: number,  // Latitude in degrees (-90 to 90)
    lon: number   // Longitude in degrees (-180 to 180)
  },
  zoom?: number  // Optional: zoom level (0.375 to 50)
}
```

**Example:**
```typescript
// Center on Thailand
iframe.contentWindow?.postMessage({
  source: 'fluid-earth-parent',
  type: 'setView',
  center: { lat: 15, lon: 100 },
  zoom: 10
}, '*');

// Center on New York (zoom optional)
iframe.contentWindow?.postMessage({
  source: 'fluid-earth-parent',
  type: 'setView',
  center: { lat: 40.7128, lon: -74.0060 }
}, '*');
```

**Parameters:**
- `center.lat`: Latitude in degrees (range: -90 to 90)
- `center.lon`: Longitude in degrees (range: -180 to 180)
- `zoom`: Optional zoom level (range: 0.375 to 50, default: current zoom)

---

### 4. `setProjection`

Change the map projection (how the Earth is displayed).

**Message:**
```typescript
{
  source: 'fluid-earth-parent',
  type: 'setProjection',
  projection: string  // Projection name (case-insensitive, spaces become hyphens)
}
```

**Example:**
```typescript
// Set to wall map (equirectangular)
iframe.contentWindow?.postMessage({
  source: 'fluid-earth-parent',
  type: 'setProjection',
  projection: 'equirectangular'
}, '*');

// Set to globe view
iframe.contentWindow?.postMessage({
  source: 'fluid-earth-parent',
  type: 'setProjection',
  projection: 'vertical-perspective'
}, '*');
```

**Available Projections:**
- `'equirectangular'` - Wall map (default)
- `'mercator'` - Mercator projection
- `'equal-earth'` - Equal Earth projection
- `'orthographic'` - Globe view (orthographic)
- `'vertical-perspective'` - Globe view (satellite perspective)
- `'stereographic'` - Stereographic projection
- `'mollweide'` - Mollweide projection
- `'winkel-tripel'` - Winkel tripel projection
- `'robinson'` - Robinson projection

**Note:** Projection names are case-insensitive and spaces are converted to hyphens. For example:
- `'vertical perspective'` → `'vertical-perspective'`
- `'Equal Earth'` → `'equal-earth'`
- `'Winkel tripel'` → `'winkel-tripel'`

---

### 5. `setAdministrativeLevel`

Change the administrative boundary level displayed (Thailand-specific).

**Message:**
```typescript
{
  source: 'fluid-earth-parent',
  type: 'setAdministrativeLevel',
  level: 'provinces' | 'districts' | 'subdistricts'
}
```

**Example:**
```typescript
// Show provinces
iframe.contentWindow?.postMessage({
  source: 'fluid-earth-parent',
  type: 'setAdministrativeLevel',
  level: 'provinces'
}, '*');

// Show districts
iframe.contentWindow?.postMessage({
  source: 'fluid-earth-parent',
  type: 'setAdministrativeLevel',
  level: 'districts'
}, '*');

// Show subdistricts
iframe.contentWindow?.postMessage({
  source: 'fluid-earth-parent',
  type: 'setAdministrativeLevel',
  level: 'subdistricts'
}, '*');
```

**Valid Values:**
- `'provinces'` - Show province boundaries
- `'districts'` - Show district boundaries
- `'subdistricts'` - Show subdistrict boundaries

**Note:** This requires GeoJSON files to be available at:
- `/geojson/provinces.json`
- `/geojson/districts.json`
- `/geojson/subdistricts.json`

---

## Complete Next.js Example

```typescript
'use client';

import { useRef, useEffect, useState, useCallback } from 'react';

export default function FluidEarthController() {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data?.source === 'fluid-earth' && event.data?.type === 'ready') {
        setIsReady(true);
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

  // Control methods
  const setDataset = (name: string) => 
    sendCommand('setDataset', { dataset: name });
  
  const setDate = (date: Date | string) => 
    sendCommand('setDate', { date: typeof date === 'string' ? date : date.toISOString() });
  
  const setView = (center: { lat: number; lon: number }, zoom?: number) => 
    sendCommand('setView', { center, zoom });
  
  const setProjection = (projection: string) => 
    sendCommand('setProjection', { projection });
  
  const setAdministrativeLevel = (level: 'provinces' | 'districts' | 'subdistricts') => 
    sendCommand('setAdministrativeLevel', { level });

  return (
    <div>
      <iframe
        ref={iframeRef}
        src="http://localhost:5173#kmode=true"
        style={{ width: '100%', height: '100vh', border: 'none' }}
      />
      
      {isReady && (
        <div>
          <button onClick={() => setDataset('temperature at 2 m above ground')}>
            Temperature
          </button>
          <button onClick={() => setDate(new Date())}>
            Today
          </button>
          <button onClick={() => setView({ lat: 15, lon: 100 }, 10)}>
            Focus Thailand
          </button>
          <button onClick={() => setProjection('equirectangular')}>
            Wall Map
          </button>
          <button onClick={() => setAdministrativeLevel('districts')}>
            Districts
          </button>
        </div>
      )}
    </div>
  );
}
```

---

## Messages Received from Fluid Earth

Fluid Earth will send these messages back to your Next.js app:

### `ready`
Sent when Fluid Earth is fully loaded and ready to receive commands.

```typescript
{
  source: 'fluid-earth',
  type: 'ready'
}
```

### `datasetChanged`
Sent when the dataset changes (either by user interaction or your command).

```typescript
{
  source: 'fluid-earth',
  type: 'datasetChanged',
  dataset: string  // The current dataset name
}
```

### `dateChanged`
Sent when the date changes.

```typescript
{
  source: 'fluid-earth',
  type: 'dateChanged',
  date: string  // ISO 8601 format
}
```

### `viewChanged`
Sent when the map view changes (pan/zoom).

```typescript
{
  source: 'fluid-earth',
  type: 'viewChanged',
  center: { lat: number, lon: number },
  zoom: number
}
```

### `projectionChanged`
Sent when the projection changes.

```typescript
{
  source: 'fluid-earth',
  type: 'projectionChanged',
  projection: string  // Projection name (lowercase, hyphens)
}
```

### `administrativeLevelChanged`
Sent when the administrative level changes.

```typescript
{
  source: 'fluid-earth',
  type: 'administrativeLevelChanged',
  level: 'provinces' | 'districts' | 'subdistricts'
}
```

---

## Important Notes

1. **Wait for Ready**: Always wait for the `ready` message before sending commands.

2. **Exact Dataset Names**: Dataset names must match exactly (case-sensitive). Check the Fluid Earth console for the full list.

3. **Projection Names**: Projection names are case-insensitive and spaces become hyphens.

4. **Date Format**: Always use ISO 8601 format for dates.

5. **Zoom Range**: Zoom level must be between 0.375 and 50.

6. **Latitude/Longitude**: 
   - Latitude: -90 to 90
   - Longitude: -180 to 180

7. **Message Source**: Always include `source: 'fluid-earth-parent'` in your messages.

8. **Security**: In production, specify the exact origin instead of `'*'`:
   ```typescript
   iframe.contentWindow?.postMessage(message, 'https://fluid-earth.example.com');
   ```

---

## Quick Reference Table

| Command | Required Parameters | Optional Parameters | Example Value |
|---------|-------------------|-------------------|---------------|
| `setDataset` | `dataset: string` | - | `'temperature at 2 m above ground'` |
| `setDate` | `date: string` | - | `'2024-01-15T12:00:00.000Z'` |
| `setView` | `center: {lat, lon}` | `zoom: number` | `{lat: 15, lon: 100, zoom: 10}` |
| `setProjection` | `projection: string` | - | `'equirectangular'` |
| `setAdministrativeLevel` | `level: string` | - | `'provinces'` |

---

## Troubleshooting

- **Commands not working?** Check that you're waiting for the `ready` message.
- **Dataset not found?** Verify the exact dataset name (check Fluid Earth console).
- **Projection not working?** Use lowercase with hyphens (e.g., `'vertical-perspective'`).
- **Messages not received?** Verify `source: 'fluid-earth-parent'` is included.



