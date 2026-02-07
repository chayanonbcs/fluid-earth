<script>
  import { labelByName, prettyValue } from '../units.js';
  import { scaleSequential, scaleSequentialLog } from 'd3-scale';
  import { interpolateRgbBasis } from 'd3-interpolate';
  import { color } from 'd3-color';
  import { hex } from 'wcag-contrast';

  export let forwardProjectionFunction;
  export let lonLat;
  export let griddedName;
  export let griddedData;
  export let griddedUnit;
  export let griddedDomain;
  export let griddedScale;
  export let griddedColormap;
  export let vectorData = { features: [] };
  export let administrativeLevel = 'provinces';

  let clientWidth, clientHeight;

  // Point-in-polygon check using ray casting algorithm
  function pointInPolygon(point, polygon) {
    const [lon, lat] = point;
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const [xi, yi] = polygon[i];
      const [xj, yj] = polygon[j];
      const intersect = ((yi > lat) !== (yj > lat)) && 
                       (lon < (xj - xi) * (lat - yi) / (yj - yi) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  // Check if point is in MultiPolygon
  function pointInMultiPolygon(point, coordinates) {
    for (const polygon of coordinates) {
      for (const ring of polygon) {
        if (pointInPolygon(point, ring)) {
          return true;
        }
      }
    }
    return false;
  }

  // Find which administrative boundary contains the point
  function findLocationName(lonLat, vectorData, level) {
    if (!vectorData || !vectorData.features || vectorData.features.length === 0) {
      return null;
    }

    const [lon, lat] = lonLat;
    
    for (const feature of vectorData.features) {
      const geometry = feature.geometry;
      if (!geometry || !geometry.coordinates) continue;

      let contains = false;
      
      if (geometry.type === 'Polygon') {
        contains = pointInPolygon(lonLat, geometry.coordinates[0]);
      } else if (geometry.type === 'MultiPolygon') {
        contains = pointInMultiPolygon(lonLat, geometry.coordinates);
      }

      if (contains) {
        // Extract the name based on administrative level
        if (level === 'provinces') {
          return feature.properties?.pro_en || feature.properties?.pro_th || null;
        } else if (level === 'districts') {
          return feature.properties?.amp_en || feature.properties?.amp_th || null;
        } else if (level === 'subdistricts') {
          return feature.properties?.tam_en || feature.properties?.tam_th || null;
        }
      }
    }
    
    return null;
  }

  $: scaleFn = griddedScale === 'log' ? scaleSequentialLog : scaleSequential;
  $: valueToColor = scaleFn(
    griddedDomain,
    interpolateRgbBasis(griddedColormap.lut.map(c => {
      return `rgb(${c.map(v => Math.round(v)).join(',')})`;
    }))
  );
  $: value = griddedData.get(lonLat);
  $: label = labelByName(value, griddedName);
  $: locationName = findLocationName(lonLat, vectorData, administrativeLevel);
  $: point = forwardProjectionFunction(lonLat);
  $: x = point?.[0] - clientWidth / 2;
  $: y = point?.[1] - clientHeight * 1.25;
  $: bgColor = isNaN(value) ? '#333' : valueToColor(value);
  $: bgHex = color(bgColor).formatHex();
  $: textColor = ['#000', '#fff'].reduce((a, b) => {
    return hex(a, bgHex) > hex(b, bgHex) ? a : b;
  });
</script>

<div
  bind:clientWidth
  bind:clientHeight
  class="hover-bubble"
  style="
    left: {isNaN(x) ? -100 : x}px;
    top: {isNaN(y) ? -100 : y}px;
    background: {bgColor};
    color: {textColor};
  "
>
  {#if locationName}
    <div class="location-name">{locationName}</div>
  {/if}
  <div class="temperature-value">{prettyValue(value, griddedData.originalUnit, griddedUnit, label)}</div>
</div>

<style>
  .hover-bubble {
    position: absolute;
    padding: 0.4em 0.6em;
    border-radius: 0.5em;
    font-size: 1em;
    white-space: nowrap;
    box-shadow: 0 0 0.25em black;
    display: flex;
    flex-direction: column;
    gap: 0.2em;
    line-height: 1.3;
    pointer-events: none;
  }

  .location-name {
    font-weight: bold;
    font-size: 0.95em;
    margin: 0;
    padding: 0;
    white-space: nowrap;
  }

  .temperature-value {
    font-size: 1.1em;
    margin: 0;
    padding: 0;
    white-space: nowrap;
  }
</style>
