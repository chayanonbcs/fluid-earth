# API Data Structure for Fluid Earth Visualization

This document describes the data structure your API needs to provide to make the Fluid Earth visualization work.

## Overview

The Fluid Earth application requires two main types of data:

1. **Inventory File** (`inventory.json.br`) - Metadata about available datasets
2. **Data Files** (`.fp16.br`) - Actual gridded data in binary format

## 1. Inventory File Structure

The inventory file is a **JSON array** of dataset objects, compressed with Brotli (`.br` extension). Your API should serve this at `/tera/inventory.json.br`.

### Example Inventory Structure

```json
[
  {
    "name": "temperature at 2 m above ground",
    "path": "/data/gfs-temperature-2m/",
    "width": 1440,
    "height": 721,
    "interval": "hourly",
    "projection": "GFS",
    "start": "2024-01-01T00:00:00.000Z",
    "end": "2024-12-31T23:00:00.000Z",
    "missing": [],
    "unit": "tempC",
    "originalUnit": "tempK",
    "domain": [193.15, 328.15],
    "colormap": "VIRIDIS",
    "scale": "linear"
  },
  {
    "name": "wind at 10 m above ground",
    "path": "/data/gfs-wind-10m/",
    "width": 1440,
    "height": 721,
    "interval": "hourly",
    "projection": "GFS",
    "start": "2024-01-01T00:00:00.000Z",
    "end": "2024-12-31T23:00:00.000Z",
    "missing": [],
    "particleLifetime": 2000,
    "particleCount": 100000,
    "particleDisplay": {
      "size": 0.8,
      "rate": 25000,
      "opacity": 0.3,
      "opacitySpeedDecay": 0.8,
      "fade": 0.98
    }
  }
]
```

## 2. Dataset Fields

### Fields Shared by Both Gridded and Particle Datasets

| Field | Type | Required | Description | Example |
|-------|------|----------|-------------|---------|
| `name` | string | Yes | Short phrase describing the data | `"temperature at 2 m above ground"` |
| `path` | string | Yes | Absolute path to data directory (must end with `/`) | `"/data/gfs-temperature-2m/"` |
| `width` | integer | Yes | Horizontal/longitude dimension (number of columns) | `1440` |
| `height` | integer | Yes | Vertical/latitude dimension (number of rows) | `721` |
| `interval` | string | Yes | Time between data files (see intervals below) | `"hourly"` |
| `projection` | string | Yes | Data projection type (see projections below) | `"GFS"` |
| `start` | string | Yes | ISO date string of earliest data file | `"2024-01-01T00:00:00.000Z"` |
| `end` | string | Yes | ISO date string of latest data file | `"2024-12-31T23:00:00.000Z"` |
| `missing` | array | No | Array of ISO date strings for missing data files | `["2024-01-15T12:00:00.000Z"]` |

### Gridded Dataset Only Fields

| Field | Type | Required | Description | Example |
|-------|------|----------|-------------|---------|
| `colormap` | string | Yes | Color scheme for visualization (see colormaps below) | `"VIRIDIS"` |
| `unit` | string | Yes | Display unit (js-quantities format) | `"tempC"` |
| `originalUnit` | string | Yes | Unit in data files (js-quantities format) | `"tempK"` |
| `domain` | array[2] | Yes | [min, max] values in `originalUnit` | `[193.15, 328.15]` |
| `scale` | string | No | `"linear"` or `"log"` (default: `"linear"`) | `"linear"` |

### Particle Dataset Only Fields

| Field | Type | Required | Description | Example |
|-------|------|----------|-------------|---------|
| `particleLifetime` | number | Yes | Milliseconds before particle is relocated | `2000` |
| `particleCount` | integer | Yes | Total number of particles simulated | `100000` |
| `particleDisplay` | object | Yes | Particle rendering configuration | See below |

#### particleDisplay Object

| Field | Type | Description | Example |
|-------|------|-------------|---------|
| `size` | number | Particle diameter in CSS pixels at zoom 1 | `0.8` |
| `rate` | number | Speed multiplier (how many times faster than reality) | `25000` |
| `opacity` | number | Base opacity (0 to 1) | `0.3` |
| `opacitySpeedDecay` | number | Transparency scale for slower particles | `0.8` |
| `fade` | number | Trail fade rate (0 to 1) | `0.98` |

## 3. Data File Format

Each data file must be:
- **Format**: Float16 (half-precision floating point) binary data
- **Compression**: Brotli compressed
- **Extension**: `.fp16.br`
- **Naming**: ISO 8601 date string (e.g., `2024-01-01T00:00:00.000Z.fp16.br`)

### File Structure

- **Gridded datasets**: Single array of `width × height` Float16 values
- **Particle datasets**: Two arrays (u-velocities and v-velocities), each `width × height` Float16 values

### File Size Calculation

- **Gridded**: `width × height × 2` bytes (before Brotli compression)
- **Particle**: `width × height × 4` bytes (before Brotli compression)

### Data File URL Pattern

Your API should serve data files at:
```
{path}{ISO_DATE_STRING}.fp16.br
```

Example:
```
/data/gfs-temperature-2m/2024-01-01T00:00:00.000Z.fp16.br
```

## 4. Supported Intervals

Available interval strings (from `src/intervals.js`):

- `"hourly"` - Data every hour
- `"3-hourly"` - Data every 3 hours
- `"6-hourly"` - Data every 6 hours
- `"12-hourly"` - Data every 12 hours
- `"daily"` - Data once per day
- `"monthly"` - Data once per month
- `"custom:NONE"` - Single data point
- `"custom:OSCAR"` - Special interval for OSCAR ocean data

## 5. Supported Projections

Available projection strings (from `src/map/data-projections/index.js`):

- `"GFS"` - GFS grid projection (0.25° resolution)
- `"GEOS"` - GEOS grid projection
- `"ERA5"` - ERA5 reanalysis grid
- `"OSCAR"` - OSCAR ocean current grid

## 6. Supported Colormaps

Available colormap strings (from `src/map/colormaps/index.js`):

- `"VIRIDIS"` - Default green-blue colormap
- `"PLASMA"` - Purple-pink-yellow colormap
- `"INFERNO"` - Black-red-yellow colormap
- `"MAGMA"` - Black-purple-pink colormap
- `"TEMP"` - Temperature-specific colormap
- `"WIND"` - Wind speed colormap
- `"PRECIP_6H"` - Precipitation colormap
- `"SEA_SURFACE_TEMP"` - Sea surface temperature
- `"CURRENTS"` - Ocean currents colormap
- And many more...

## 7. Units (js-quantities format)

Common unit strings:
- `"tempC"` - Celsius
- `"tempK"` - Kelvin
- `"tempF"` - Fahrenheit
- `"m/s"` - Meters per second
- `"km/h"` - Kilometers per hour
- `"mm"` - Millimeters
- `"in"` - Inches
- `"hPa"` - Hectopascals
- `"Pa"` - Pascals

See [js-quantities](https://github.com/gentooboontoo/js-quantities) for full list.

## 8. API Endpoints Summary

Your API needs to provide:

1. **GET `/tera/inventory.json.br`**
   - Returns: Brotli-compressed JSON array of dataset metadata
   - Content-Type: `application/json` or `application/x-brotli`

2. **GET `{dataset.path}{ISO_DATE}.fp16.br`**
   - Returns: Brotli-compressed Float16 binary data
   - Example: `/data/gfs-temperature-2m/2024-01-01T00:00:00.000Z.fp16.br`
   - Content-Type: `application/octet-stream` or `application/x-brotli`

## 9. Example Complete Dataset Entry

### Gridded Dataset (Temperature)

```json
{
  "name": "temperature at 2 m above ground",
  "path": "/api/data/temperature-2m/",
  "width": 1440,
  "height": 721,
  "interval": "hourly",
  "projection": "GFS",
  "start": "2024-01-01T00:00:00.000Z",
  "end": "2024-12-31T23:00:00.000Z",
  "missing": [],
  "unit": "tempC",
  "originalUnit": "tempK",
  "domain": [193.15, 328.15],
  "colormap": "VIRIDIS",
  "scale": "linear"
}
```

### Particle Dataset (Wind)

```json
{
  "name": "wind at 10 m above ground",
  "path": "/api/data/wind-10m/",
  "width": 1440,
  "height": 721,
  "interval": "hourly",
  "projection": "GFS",
  "start": "2024-01-01T00:00:00.000Z",
  "end": "2024-12-31T23:00:00.000Z",
  "missing": [],
  "particleLifetime": 2000,
  "particleCount": 100000,
  "particleDisplay": {
    "size": 0.8,
    "rate": 25000,
    "opacity": 0.3,
    "opacitySpeedDecay": 0.8,
    "fade": 0.98
  }
}
```

## 10. Notes

- All dates must be in ISO 8601 format with timezone (Z for UTC)
- File paths must be absolute and end with `/`
- Data files are fetched dynamically as the user navigates through time
- The application caches data files in memory
- Missing dates should be listed in the `missing` array to avoid fetching attempts
- For Windows compatibility, colons (`:`) in filenames may be replaced with underscores (`_`)

## 11. Custom API Base URL

You can configure a custom API base URL by setting the `__fev2r_api__` environment variable during build, which will be prepended to all data file paths.



