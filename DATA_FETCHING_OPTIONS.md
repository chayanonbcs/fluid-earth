# Data Fetching Options for Fluid Earth

## Current Architecture

**Fluid Earth fetches data itself** - it doesn't accept raw data from external sources. When you send a `setDataset` command, Fluid Earth:

1. Looks up the dataset in the inventory file
2. Constructs a URL: `{API_BASE_URL}{dataset.path}{date}.fp16.br`
3. Fetches the Brotli-compressed Float16 binary file
4. Decompresses and renders it

## Option 1: Serve Data from Your API (Recommended) ✅

**Best approach**: Set up your API to serve data in the format Fluid Earth expects.

### How It Works

1. **Your Next.js API** serves data files at specific URLs
2. **Fluid Earth** fetches from those URLs automatically
3. **No changes needed** to Fluid Earth code

### Setup Steps

#### 1. Configure Fluid Earth API Base URL

Set the `__fev2r_api__` environment variable to point to your API:

```javascript
// In your Fluid Earth build config or at runtime
window.__fev2r_api__ = 'https://your-api.com';
```

Or set it in `vite.config.js`:

```javascript
define: {
  __fev2r_api__: JSON.stringify('https://your-api.com')
}
```

#### 2. Serve Inventory File

Your API should serve the inventory at:
```
GET https://your-api.com/tera/inventory.json.br
```

This is a Brotli-compressed JSON file. See `API_DATA_STRUCTURE.md` for the format.

#### 3. Serve Data Files

For each dataset in the inventory, serve data files at:
```
GET https://your-api.com{dataset.path}{date}.fp16.br
```

Example:
- Dataset path: `/data/temperature/`
- Date: `2024-01-15T12:00:00.000Z`
- URL: `https://your-api.com/data/temperature/2024-01-15T12:00:00.000Z.fp16.br`

### Data File Format

Each `.fp16.br` file must be:
1. **Float16Array** binary data (2 bytes per value)
2. **Brotli-compressed** (`.br` extension)
3. **Dimensions**: `width × height` values (as specified in inventory)

### Example Next.js API Route

```typescript
// app/api/tera/[path]/[date]/route.ts
import { NextResponse } from 'next/server';
import { brotliCompress } from 'zlib';
import { promisify } from 'util';

const compress = promisify(brotliCompress);

export async function GET(
  request: Request,
  { params }: { params: { path: string; date: string } }
) {
  const { path, date } = params;
  
  // Fetch your data (from database, external API, etc.)
  const rawData = await fetchYourData(path, date);
  
  // Convert to Float16Array
  const float16Data = convertToFloat16(rawData);
  
  // Compress with Brotli
  const compressed = await compress(Buffer.from(float16Data.buffer));
  
  // Return with correct headers
  return new NextResponse(compressed, {
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Encoding': 'br',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
```

### Advantages

✅ **No Fluid Earth code changes needed**  
✅ **Standard HTTP caching**  
✅ **Works with existing Fluid Earth architecture**  
✅ **Scalable** - can serve from CDN  
✅ **Secure** - can add authentication to API routes  

### Disadvantages

❌ Requires converting your data to Float16 format  
❌ Requires Brotli compression  
❌ Must match exact file naming convention  

---

## Option 2: Send Raw Data via postMessage (Advanced) ⚠️

**Alternative approach**: Add a new API command to accept raw data directly.

### How It Would Work

1. **Next.js** fetches/processes data
2. **Next.js** sends raw data via `postMessage`
3. **Fluid Earth** receives and renders it

### Implementation Required

This would require adding a new command to Fluid Earth:

```typescript
// New command in Next.js
iframe.contentWindow?.postMessage({
  source: 'fluid-earth-parent',
  type: 'setRawData',
  data: {
    // Float16Array as ArrayBuffer or base64
    buffer: arrayBuffer,
    width: 1440,
    height: 721,
    projection: 'GFS',
    // ... metadata
  }
}, '*');
```

### Challenges

⚠️ **Large data transfer** - Float16Array for 1440×721 = ~2MB uncompressed  
⚠️ **postMessage size limits** - May hit browser limits for large datasets  
⚠️ **Performance** - Transferring binary data via postMessage is slower than HTTP  
⚠️ **Code changes needed** - Must modify Fluid Earth to accept raw data  
⚠️ **No caching** - Each update requires full data transfer  

### When to Use This

Only consider this if:
- You cannot serve data files from your API
- Data is generated dynamically in Next.js
- Data size is small (< 1MB)
- You need real-time updates

---

## Recommendation

**Use Option 1** (serve data from your API). It's:
- More efficient (HTTP with compression)
- Better performance (browser caching)
- Standard architecture
- No Fluid Earth code changes needed

### Quick Start for Option 1

1. **Create Next.js API route** to serve inventory:
   ```typescript
   // app/api/tera/inventory/route.ts
   export async function GET() {
     const inventory = await getInventory(); // Your data
     const compressed = await compress(JSON.stringify(inventory));
     return new NextResponse(compressed, {
       headers: { 'Content-Encoding': 'br' }
     });
   }
   ```

2. **Create API route** to serve data files:
   ```typescript
   // app/api/tera/data/[...path]/route.ts
   export async function GET(request, { params }) {
     const data = await fetchDataForDate(params.path, params.date);
     const float16 = convertToFloat16(data);
     const compressed = await compress(float16);
     return new NextResponse(compressed, {
       headers: { 'Content-Encoding': 'br' }
     });
   }
   ```

3. **Point Fluid Earth to your API**:
   ```javascript
   window.__fev2r_api__ = 'https://your-nextjs-app.com/api';
   ```

4. **Update inventory paths** to match your API:
   ```json
   {
     "path": "/tera/data/temperature/",  // Will fetch from /api/tera/data/temperature/
     ...
   }
   ```

---

## Data Format Details

See `API_DATA_STRUCTURE.md` for complete specifications on:
- Inventory file structure
- Data file format (Float16, Brotli)
- Dataset metadata requirements
- Projection types
- Colormap options

---

## Summary

| Approach | Complexity | Performance | Recommended |
|----------|-----------|-------------|-------------|
| **Option 1: API Serving** | Medium | ⭐⭐⭐⭐⭐ | ✅ Yes |
| **Option 2: postMessage** | High | ⭐⭐ | ❌ Only if necessary |

**Bottom line**: Set up your Next.js API to serve data files in the format Fluid Earth expects. This is the standard, efficient approach.



